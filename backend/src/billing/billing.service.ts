import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BillStatus } from '@prisma/client';

@Injectable()
export class BillingService {
    constructor(private prisma: PrismaService) { }

    async create(data: {
        patientId: string;
        items: { description: string; amount: number; itemId?: string }[];
    }) {
        const totalAmount = data.items.reduce((sum, item) => sum + item.amount, 0);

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
                patient: true,
                items: true,
            },
        });
    }

    async findAll() {
        return this.prisma.bill.findMany({
            include: {
                patient: true,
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
            orderBy: { createdAt: 'desc' },
        });
    }

    async findOne(id: string) {
        const bill = await this.prisma.bill.findUnique({
            where: { id },
            include: {
                patient: true,
                items: true,
            },
        });

        if (!bill) {
            throw new NotFoundException(`Bill with ID ${id} not found`);
        }

        return bill;
    }

    async recordPayment(id: string, amount: number) {
        const bill = await this.findOne(id);
        const newPaidAmount = bill.paidAmount + amount;
        const newStatus =
            newPaidAmount >= bill.totalAmount ? BillStatus.PAID : BillStatus.PENDING;

        return this.prisma.bill.update({
            where: { id },
            data: {
                paidAmount: newPaidAmount,
                status: newStatus,
            },
        });
    }

    async cancelBill(id: string) {
        return this.prisma.bill.update({
            where: { id },
            data: { status: BillStatus.CANCELLED },
        });
    }
}
