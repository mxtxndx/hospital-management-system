import { Req } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Matches, IsNumber } from "class-validator";
import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  ConflictException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { IsUUID, IsInt, Min, IsISO8601, Length, IsIn } from "class-validator";
import { PrismaService } from "./prisma/prisma.service";
class Shift {
  @IsUUID() userId!: string;
  @Length(1, 100) department!: string;
  @IsISO8601() starts!: string;
  @IsISO8601() ends!: string;
}
class ReceiveOrder {
  @Length(1, 80) lot!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) expiry!: string;
}
class Purchase {
  @IsUUID() itemId!: string;
  @Length(1, 150) supplier!: string;
  @IsInt() @Min(1) quantity!: number;
}
class Claim {
  @IsUUID() billId!: string;
  @Length(1, 150) insurer!: string;
  @Length(1, 120) reference!: string;
}
class Decision {
  @IsIn([
    "SUBMITTED",
    "APPROVED",
    "REJECTED",
    "ORDERED",
    "RECEIVED",
    "CANCELLED",
  ])
  status!: string;
}
class SelfLeave {
  @Length(1, 80) category!: string;
  @IsISO8601({ strict: true }) starts!: string;
  @IsISO8601({ strict: true }) ends!: string;
}
class LeaveRequest {
  @IsUUID() userId!: string;
  @Length(1, 80) category!: string;
  @IsISO8601() starts!: string;
  @IsISO8601() ends!: string;
}
class Salary {
  @IsUUID() userId!: string;
  @Matches(/^[0-9]{4}-(0[1-9]|1[012])$/) period!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) base!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) allowances!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) deductions!: number;
}
class SupplierAmount {
  @Length(1, 120) reference!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
}
class SupplierInvoiceInput extends SupplierAmount {
  @IsUUID() purchaseId!: string;
  @IsISO8601({ strict: true }) due!: string;
}
class SupplierPaymentInput extends SupplierAmount {
  @IsUUID() invoiceId!: string;
}
class Drawer {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) opening!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) counted!: number;
}
@Controller("operations")
export class OperationsController {
  constructor(private db: PrismaService) {}

  @Get("my-leave") myLeave(@Req() req: any) {
    return this.db.staffLeave.findMany({
      where: { userId: req.user.id },
      select: {
        id: true,
        category: true,
        starts: true,
        ends: true,
        status: true,
      },
      orderBy: { starts: "desc" },
    });
  }
  @Post("my-leave") applyLeave(@Req() req: any, @Body() input: SelfLeave) {
    if (!input.category.trim()) throw new ConflictException("Enter a category");
    return this.requestLeave({ ...input, userId: req.user.id });
  }
  @Get("my-shifts") myShifts(@Req() req: any) {
    return this.db.shift.findMany({
      where: { userId: req.user.id, ends: { gt: new Date() } },
      select: { id: true, department: true, starts: true, ends: true },
      orderBy: { starts: "asc" },
    });
  }
  @Get("my-pay") myPay(@Req() req: any) {
    return this.db.payroll.findMany({
      where: { userId: req.user.id, status: "APPROVED" },
      select: {
        id: true,
        period: true,
        base: true,
        allowances: true,
        deductions: true,
        net: true,
        status: true,
      },
      orderBy: { period: "desc" },
    });
  }
  @Get("leave") leaveList() {
    return this.db.staffLeave.findMany({
      include: { user: { select: { name: true } } },
      orderBy: { starts: "desc" },
    });
  }
  @Post("leave") async requestLeave(@Body() data: LeaveRequest) {
    const starts = new Date(data.starts),
      ends = new Date(data.ends);
    if (
      starts >= ends ||
      !(await this.db.user.findFirst({
        where: { id: data.userId, role: { not: "PATIENT" } },
      }))
    )
      throw new ConflictException("Check employee and dates");
    return this.db.staffLeave.create({ data: { ...data, starts, ends } });
  }
  @Patch("leave/:id/status") leaveDecision(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: Decision,
  ) {
    return this.db.$transaction(
      async (tx) => {
        const row = await tx.staffLeave.findUniqueOrThrow({ where: { id } });
        if (
          row.status !== "SUBMITTED" ||
          !["APPROVED", "REJECTED"].includes(input.status)
        )
          throw new ConflictException(
            "Leave already decided or invalid decision",
          );
        if (input.status === "APPROVED") {
          const { starts, ends, userId } = row;
          const overlap = {
            userId,
            starts: { lt: ends },
            ends: { gt: starts },
          };
          if (
            (await tx.shift.findFirst({ where: overlap })) ||
            (await tx.staffLeave.findFirst({
              where: { ...overlap, status: "APPROVED" },
            }))
          )
            throw new ConflictException("Overlapping leave or shift");
          const bookings = await tx.appointment.findMany({
            where: {
              doctor: { userId },
              date: { gt: new Date(+starts - 86400000), lt: ends },
              status: "BOOKED",
            },
          });
          if (bookings.some((a) => +a.date + a.duration * 60000 > +starts))
            throw new ConflictException("Reschedule booked appointments first");
        }
        return tx.staffLeave.update({
          where: { id, status: "SUBMITTED" },
          data: { status: input.status },
        });
      },
      { isolationLevel: "Serializable" },
    );
  }

  @Get("payroll") payroll() {
    return this.db.payroll.findMany({
      include: { user: { select: { name: true } } },
      orderBy: { period: "desc" },
    });
  }
  @Post("payroll") async salary(@Body() input: Salary) {
    if (
      !(await this.db.user.findFirst({
        where: { id: input.userId, role: { not: "PATIENT" } },
      }))
    )
      throw new ConflictException("Select staff");
    const net = new Prisma.Decimal(input.base)
      .plus(input.allowances)
      .minus(input.deductions);
    if (net.lt(0)) throw new ConflictException("Deductions exceed earnings");
    try {
      return await this.db.payroll.create({ data: { ...input, net } });
    } catch (e: any) {
      if (e.code === "P2002")
        throw new ConflictException("Payroll already recorded for this period");
      throw e;
    }
  }
  @Patch("payroll/:id/status") async reviewSalary(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: Decision,
  ) {
    if (!["APPROVED", "REJECTED"].includes(input.status))
      throw new ConflictException();
    const result = await this.db.payroll.updateMany({
      where: { id, status: "SUBMITTED" },
      data: { status: input.status },
    });
    if (!result.count) throw new ConflictException("Already reviewed");
    return result;
  }

  @Get("received") async received() {
    const purchases = await this.db.purchase.findMany({
      where: { status: "RECEIVED", invoice: null },
      include: { item: true },
    });
    return purchases.map((p) => ({
      id: p.id,
      name:
        p.supplier + " · " + p.item.name + " × " + p.quantity + " · " + p.id,
    }));
  }
  @Post("payables") async invoice(@Body() data: SupplierInvoiceInput) {
    if (
      !(await this.db.purchase.findFirst({
        where: { id: data.purchaseId, status: "RECEIVED", invoice: null },
      }))
    )
      throw new ConflictException(
        "Choose a received purchase without an invoice",
      );
    return this.db.supplierInvoice.create({
      data: { ...data, due: new Date(data.due) },
    });
  }
  @Get("payables") async payables() {
    const rows = await this.db.supplierInvoice.findMany({
      orderBy: { due: "asc" },
      include: { purchase: true },
    });
    return rows.map((i) => ({
      id: i.id,
      name: i.purchase.supplier + " · " + i.reference,
      amount: i.amount,
      paid: i.paid,
      balance: i.amount.minus(i.paid),
      due: i.due.toISOString().slice(0, 10),
      status: i.amount.equals(i.paid)
        ? "SETTLED"
        : i.due.toISOString().slice(0, 10) <
            new Date().toISOString().slice(0, 10)
          ? "OVERDUE"
          : "OPEN",
    }));
  }
  @Get("settlements") async settlements() {
    const rows = await this.db.supplierPayment.findMany({
      orderBy: { createdAt: "desc" },
      include: { invoice: { include: { purchase: true } } },
    });
    return rows.map((p) => ({
      id: p.id,
      supplier: p.invoice.purchase.supplier,
      invoice: p.invoice.reference,
      amount: p.amount,
      reference: p.reference,
      createdAt: p.createdAt,
    }));
  }
  @Post("settlements") async settle(@Body() data: SupplierPaymentInput) {
    return this.db
      .$transaction(async (tx) => {
        const invoice = await tx.supplierInvoice.findUniqueOrThrow({
          where: { id: data.invoiceId },
        });
        if (invoice.paid.plus(data.amount).gt(invoice.amount))
          throw new ConflictException("Payment exceeds outstanding balance");
        const result = await tx.supplierInvoice.updateMany({
          where: { id: invoice.id, paid: invoice.paid },
          data: { paid: { increment: data.amount } },
        });
        if (!result.count) throw new ConflictException("Refresh the balance");
        return tx.supplierPayment.create({ data });
      })
      .catch((e) => {
        if (e.code === "P2002")
          throw new ConflictException("Payment reference already recorded");
        throw e;
      });
  }

  @Get("closeouts") closeouts(@Req() req: any) {
    return this.db.closeout.findMany({
      where: req.user.role === "ADMIN" ? {} : { cashierId: req.user.id },
      include: { cashier: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
  }
  @Post("closeouts") close(@Req() req: any, @Body() input: Drawer) {
    const cashierId = req.user.id;
    return this.db.$transaction(
      async (tx) => {
        const where = { cashierId, method: "CASH", closeoutId: null };
        const entries = await tx.payment.findMany({
          where,
          select: { id: true, amount: true },
        });
        if (!entries.length)
          throw new ConflictException("No unreconciled cash transactions");
        const expected = entries.reduce(
          (sum, p) => sum.plus(p.amount),
          new Prisma.Decimal(input.opening),
        );
        const record = await tx.closeout.create({
          data: {
            ...input,
            cashierId,
            expected,
            variance: new Prisma.Decimal(input.counted).minus(expected),
          },
        });
        const updated = await tx.payment.updateMany({
          where: { ...where, id: { in: entries.map((p) => p.id) } },
          data: { closeoutId: record.id },
        });
        if (updated.count !== entries.length)
          throw new ConflictException("Another closeout was posted");
        return record;
      },
      { isolationLevel: "Serializable" },
    );
  }
  @Post("shifts") shift(@Body() input: Shift) {
    const starts = new Date(input.starts),
      ends = new Date(input.ends);
    if (starts >= ends) throw new ConflictException("End must be after start");
    return this.db.$transaction(
      async (tx) => {
        const where = {
          userId: input.userId,
          starts: { lt: ends },
          ends: { gt: starts },
        };
        if (
          await tx.staffLeave.findFirst({
            where: { ...where, status: "APPROVED" },
          })
        )
          throw new ConflictException("Approved leave");
        if (await tx.shift.findFirst({ where }))
          throw new ConflictException("Shift overlaps");
        return tx.shift.create({ data: { ...input, starts, ends } });
      },
      { isolationLevel: "Serializable" },
    );
  }
  @Get("shifts") shifts() {
    return this.db.shift.findMany({
      include: { user: { select: { name: true } } },
      orderBy: { starts: "asc" },
    });
  }
  @Get("bills") async invoices() {
    return (
      await this.db.bill.findMany({
        where: { claim: null, status: "PENDING" },
        include: { patient: { select: { name: true } } },
      })
    ).map((b) => ({
      id: b.id,
      name:
        b.patient.name +
        " · " +
        b.id +
        " · " +
        b.totalAmount.minus(b.paidAmount),
    }));
  }
  @Post("claims") async claim(@Body() data: Claim) {
    if (
      !(await this.db.bill.findFirst({
        where: { id: data.billId, status: "PENDING" },
      }))
    )
      throw new ConflictException();
    return this.db.claim.create({ data });
  }
  @Get("claims") async claims() {
    const rows = await this.db.claim.findMany({
      include: {
        bill: {
          select: {
            status: true,
            totalAmount: true,
            paidAmount: true,
            payments: {
              where: { method: "INSURANCE" },
              select: { amount: true },
            },
          },
        },
      },
      orderBy: [{ insurer: "asc" }, { reference: "asc" }],
    });
    return rows.map(({ bill, ...claim }) => ({
      ...claim,
      invoiceStatus: bill.status,
      invoiceTotal: bill.totalAmount.toFixed(2),
      insurerNet: bill.payments
        .reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0))
        .toFixed(2),
      invoiceOutstanding:
        bill.status === "CANCELLED"
          ? "0.00"
          : bill.totalAmount.minus(bill.paidAmount).toFixed(2),
    }));
  }
  @Post("purchases") order(@Body() data: Purchase) {
    return this.db.purchase.create({ data });
  }
  @Get("purchases") purchases() {
    return this.db.purchase.findMany({
      include: { item: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
  }
  @Post("claims/:id/check")
  async checkClaim(@Param("id", ParseUUIDPipe) id: string) {
    const claim = await this.db.claim.findUniqueOrThrow({
      where: { id },
      select: { insurer: true, reference: true, status: true },
    });
    if (claim.status !== "SUBMITTED")
      throw new ConflictException("Submit the claim before checking");
    return lookupClaim(claim.insurer, claim.reference);
  }
  @Patch("claims/:id/status") async decide(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() d: Decision,
  ) {
    if (!["SUBMITTED", "APPROVED", "REJECTED"].includes(d.status))
      throw new ConflictException();
    const from = d.status === "SUBMITTED" ? "DRAFT" : "SUBMITTED";
    const result = await this.db.claim.updateMany({
      where: { id, status: from },
      data: d,
    });
    if (!result.count) throw new ConflictException();
    return result;
  }
  @Patch("purchases/:id/receive")
  async receiveOrder(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ReceiveOrder,
  ) {
    const lot = input.lot.trim(),
      expiry = new Date(input.expiry);
    if (!lot || !(expiry > new Date()))
      throw new ConflictException("Check lot and expiry");
    try {
      return await this.db.$transaction(async (tx) => {
        const changed = await tx.purchase.updateMany({
          where: { id, status: "ORDERED" },
          data: { status: "RECEIVED" },
        });
        if (!changed.count)
          throw new ConflictException("Refresh purchase status");
        const { quantity, itemId } = await tx.purchase.findUniqueOrThrow({
          where: { id },
        });
        await tx.inventoryItem.update({
          where: { id: itemId },
          data: { stock: { increment: quantity } },
        });
        return tx.batch.create({
          data: {
            purchaseId: id,
            quantity,
            itemId,
            lot,
            expiry,
            receivedBy: req.user.id,
          },
        });
      });
    } catch (e: any) {
      if (e.code === "P2002")
        throw new ConflictException("Duplicate lot or receipt");
      throw e;
    }
  }
  @Patch("purchases/:id/status") async advance(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() d: Decision,
  ) {
    if (!["ORDERED", "RECEIVED", "CANCELLED"].includes(d.status))
      throw new ConflictException();
    const result = await this.db.purchase.updateMany({
      where: { id, status: d.status === "RECEIVED" ? "ORDERED" : "REQUESTED" },
      data: d,
    });
    if (!result.count) throw new ConflictException();
    return result;
  }
}

export async function lookupClaim(
  insurer: string,
  reference: string,
  env: NodeJS.ProcessEnv = process.env,
  request: typeof fetch = fetch,
) {
  const { HMS_CLAIMS_LOOKUP_URL: url, HMS_CLAIMS_TOKEN: token } = env;
  if (!url || !token) throw new ConflictException("Insurer lookup is disabled");
  try {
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
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ insurer, reference }),
    });
    if (!response.ok) throw Error();
    const result = (await response.json()) as Record<string, unknown>;
    if (
      result.insurer !== insurer ||
      result.reference !== reference ||
      typeof result.status !== "string" ||
      !["PENDING", "APPROVED", "REJECTED"].includes(result.status)
    )
      throw Error();
    return { status: result.status, checkedAt: new Date() };
  } catch {
    throw new ConflictException("Cannot confirm the insurer response");
  }
}
