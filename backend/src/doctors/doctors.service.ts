import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DoctorsService {
    constructor(private prisma: PrismaService) { }

    async create(data: { userId: string; specialization: string }) {
        return this.prisma.doctor.create({
            data,
            include: { user: true },
        });
    }

    async findAll() {
        return this.prisma.doctor.findMany({
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        role: true,
                    },
                },
            },
        });
    }

    async findOne(id: string) {
        const doctor = await this.prisma.doctor.findUnique({
            where: { id },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        role: true,
                    },
                },
                appointments: true,
                records: true,
            },
        });

        if (!doctor) {
            throw new NotFoundException(`Doctor with ID ${id} not found`);
        }

        return doctor;
    }

    async update(id: string, data: { specialization?: string }) {
        return this.prisma.doctor.update({
            where: { id },
            data,
            include: { user: true },
        });
    }

    async remove(id: string) {
        return this.prisma.doctor.delete({
            where: { id },
        });
    }
}
