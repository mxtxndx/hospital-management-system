import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PatientsService {
  constructor(private prisma: PrismaService) {}

  async create(data: any) {
    return this.prisma.patient.create({ data });
  }

  async findAll(skip = 0, take = 10) {
    return this.prisma.patient.findMany({
      skip,
      take,
      include: { appointments: true, bills: true },
    });
  }

  async findById(id: string) {
    return this.prisma.patient.findUnique({
      where: { id },
      include: { appointments: true, bills: true, records: true },
    });
  }

  async update(id: string, data: any) {
    return this.prisma.patient.update({ where: { id }, data });
  }

  async delete(id: string) {
    return this.prisma.patient.delete({ where: { id } });
  }
}
