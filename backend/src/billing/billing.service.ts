import { Prisma } from "@prisma/client";
import { ConflictException } from "@nestjs/common";
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { BillStatus } from "@prisma/client";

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

  async recordPayment(id: string, amount: number, cashierId: string) {
    return this.prisma.$transaction(async (tx) => {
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
      return tx.payment.create({ data: { amount, cashierId, billId: id } });
    });
  }
  receipts(){
    return this.prisma.payment.findMany({
      orderBy:{createdAt:'desc'},
      select:{id:true,billId:true,amount:true,createdAt:true,cashierId:true,bill:{select:{patient:{select:{name:true}}}}}
    }).then(rows=>rows.map(({id,bill,...payment})=>({receipt:id,patient:bill.patient.name,...payment})))
  }
  async cancelBill(id: string) {
    return this.prisma.bill.update({
      where: { id, status: "PENDING", paidAmount: 0 },
      data: { status: "CANCELLED" },
    });
  }
}
