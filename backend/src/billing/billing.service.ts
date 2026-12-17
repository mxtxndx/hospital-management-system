import { Prisma } from "@prisma/client";
import { ConflictException } from "@nestjs/common";
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BillStatus } from "@prisma/client";

export async function verifyMobile(
  billId: string,
  method: string,
  reference: string,
  amount: number,
  config: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = fetch,
) {
  if (!["MTN", "AIRTEL"].includes(method)) return;
  const {
    HMS_PAYMENT_LOOKUP_URL: url,
    HMS_PAYMENT_TOKEN: token,
    HMS_PAYMENT_CURRENCY: currency,
    HMS_PAYMENT_MERCHANT: merchant,
  } = config;
  if (!url && !token && !merchant && !currency) return;
  try {
    if (
      !url ||
      !token ||
      !merchant ||
      !currency ||
      !/^([A-Z]{3})$/.test(currency)
    )
      throw Error();
    const endpoint = new URL(url);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    )
      throw Error();
    const response = await request(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ method, reference }),
    });
    if (!response.ok) throw Error();
    const result = (await response.json()) as Record<string, unknown>;
    if (
      result.status !== "SETTLED" ||
      result.reference !== reference ||
      result.method !== method ||
      result.billId !== billId ||
      result.merchant !== merchant ||
      result.currency !== currency ||
      typeof result.amount !== "string" ||
      !/^[0-9]{1,14}([.][0-9]{1,2})?$/.test(result.amount) ||
      !new Prisma.Decimal(result.amount).equals(amount)
    )
      throw Error();
    return new Date();
  } catch {
    throw new ConflictException(
      "Mobile payment could not be verified. Check the gateway and transaction details.",
    );
  }
}
@Injectable()
export class BillingService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    patientId: string;
    items: { description: string; amount: number; itemId?: string }[];
  }) {
    const totalAmount = data.items.reduce(
      (sum, item) => sum.plus(item.amount),
      new Prisma.Decimal(0),
    );

    return this.prisma.bill.create({
      data: {
        patientId: data.patientId,
        totalAmount,
        status: BillStatus.PENDING,
        items: {
          create: data.items,
        },
      },
      include: {
        patient: { select: { id: true, name: true } },
        items: true,
      },
    });
  }

  async findAll() {
    return this.prisma.bill.findMany({
      include: {
        patient: { select: { id: true, name: true } },
        items: true,
      },
    });
  }

  async findByPatient(patientId: string) {
    return this.prisma.bill.findMany({
      where: { patientId },
      include: {
        items: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string) {
    const bill = await this.prisma.bill.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, name: true } },
        items: true,
      },
    });

    if (!bill) {
      throw new NotFoundException(`Bill with ID ${id} not found`);
    }

    return bill;
  }

  async recordPayment(
    id: string,
    amount: number,
    cashierId: string,
    method = "CASH",
    reference?: string,
    requestId?: string,
  ) {
    const replay = async () => {
      if (!requestId) return null;
      const receipt = await this.prisma.payment.findUnique({
        where: { id: requestId },
      });
      if (!receipt) return null;
      if (
        receipt.billId !== id ||
        receipt.cashierId !== cashierId ||
        receipt.method !== method ||
        receipt.reference !== (reference?.trim() || null) ||
        !receipt.amount.equals(amount) ||
        receipt.reversesId ||
        (await this.prisma.payment.findUnique({
          where: { reversesId: requestId },
        }))
      )
        throw new ConflictException(
          "Payment changed or reversed. Check receipts before retrying.",
        );
      return receipt;
    };
    const existing = await replay();
    if (existing) return existing;
    if (method !== "CASH" && !reference?.trim())
      throw new ConflictException("Reference required");
    const gatewayVerifiedAt = await verifyMobile(
      id,
      method,
      reference?.trim() || "",
      amount,
    );
    return this.prisma
      .$transaction(async (tx) => {
        const bill = await tx.bill.findUniqueOrThrow({ where: { id } });
        const paid = bill.paidAmount.plus(amount);
        if (bill.status !== "PENDING" || paid.gt(bill.totalAmount))
          throw new ConflictException("Check outstanding balance");
        const changed = await tx.bill.updateMany({
          where: { id, status: "PENDING", paidAmount: bill.paidAmount },
          data: {
            paidAmount: paid,
            status: paid.equals(bill.totalAmount) ? "PAID" : "PENDING",
          },
        });
        if (!changed.count) throw new ConflictException("Refresh balance");
        return tx.payment.create({
          data: {
            ...(requestId ? { id: requestId } : {}),
            amount,
            cashierId,
            billId: id,
            method,
            reference: reference?.trim() || null,
            gatewayVerifiedAt,
          },
        });
      })
      .catch(async (error: unknown) => {
        if (
          requestId &&
          (error instanceof ConflictException ||
            (error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === "P2002"))
        ) {
          const receipt = await replay();
          if (receipt) return receipt;
        }
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002" &&
          Array.isArray(error.meta?.target) &&
          error.meta.target.includes("reference")
        )
          throw new ConflictException(
            "Payment reference already recorded. Check receipts before retrying.",
          );
        throw error;
      });
  }
  receipts() {
    return this.prisma.payment
      .findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          method: true,
          reference: true,
          gatewayVerifiedAt: true,
          reversesId: true,
          reason: true,
          billId: true,
          amount: true,
          createdAt: true,
          cashierId: true,
          bill: { select: { patient: { select: { name: true } } } },
        },
      })
      .then((rows) =>
        rows.map(({ id, bill, ...payment }) => ({
          id,
          receipt: id,
          patient: bill.patient.name,
          ...payment,
        })),
      );
  }
  reverse(id: string, reason: string, cashierId: string) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUniqueOrThrow({ where: { id } });
      if (payment.amount.lte(0) || !reason.trim())
        throw new ConflictException();
      const updated = await tx.bill.updateMany({
        where: {
          id: payment.billId,
          status: { not: "CANCELLED" },
          paidAmount: { gte: payment.amount },
        },
        data: { paidAmount: { decrement: payment.amount }, status: "PENDING" },
      });
      if (!updated.count) throw new ConflictException("Check invoice balance");
      return tx.payment.create({
        data: {
          reversesId: id,
          reason,
          amount: payment.amount.negated(),
          billId: payment.billId,
          cashierId,
          method: payment.method,
        },
      });
    });
  }
  async cancelBill(id: string) {
    return this.prisma.bill.update({
      where: { id, status: "PENDING", paidAmount: 0 },
      data: { status: "CANCELLED" },
    });
  }
}
