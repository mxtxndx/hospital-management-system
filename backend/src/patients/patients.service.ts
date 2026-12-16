import {
  Injectable,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class PatientsService {
  constructor(private prisma: PrismaService) {}

  age(d: Date) {
    const now = new Date();
    const years =
      now.getUTCFullYear() -
      d.getUTCFullYear() -
      (now.toISOString().slice(5, 10) < d.toISOString().slice(5, 10) ? 1 : 0);
    if (years < 0 || years > 130)
      throw new BadRequestException("Check date of birth");
    return years;
  }
  prepare(data: any) {
    if (data.birthDate) {
      data.birthDate = new Date(data.birthDate);
      data.age = this.age(data.birthDate);
    }
    if (data.name) data.name = data.name.trim();
    if (data.contact) data.contact = data.contact.trim();
    return data;
  }
  async create(data: any) {
    this.prepare(data);
    if (
      data.birthDate &&
      (await this.prisma.patient.findFirst({
        where: {
          name: { equals: data.name, mode: "insensitive" },
          birthDate: data.birthDate,
          contact: data.contact,
        },
      }))
    )
      throw new ConflictException(
        "Matching patient found. Search before registering.",
      );
    return this.prisma.patient.create({ data });
  }

  async findAll(userId: string | undefined, skip = 0, take = 10, search = "") {
    const rows = await this.prisma.patient.findMany({
      where: {
        ...(userId ? { appointments: { some: { doctor: { userId } } } } : {}),
        OR: [
          ...(/^\d{1,9}$/.test(search)
            ? [{ recordNumber: Number(search) }]
            : []),
          { name: { contains: search, mode: "insensitive" } },
          { contact: { contains: search } },
        ],
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: {
        id: true,
        recordNumber: true,
        name: true,
        birthDate: true,
        age: true,
        gender: true,
        contact: true,
        emergencyContact: true,
      },
    });
    return rows.map((r) => ({
      ...r,
      birthDate: r.birthDate?.toISOString().slice(0, 10) ?? null,
      age: r.birthDate ? this.age(r.birthDate) : r.age,
    }));
  }

  async findById(id: string) {
    return this.prisma.patient.findUnique({
      where: { id },
      select: {
        id: true,
        recordNumber: true,
        name: true,
        birthDate: true,
        age: true,
        gender: true,
        contact: true,
        emergencyContact: true,
      },
    });
  }

  async update(id: string, data: any) {
    this.prepare(data);
    return this.prisma.patient.update({ where: { id }, data });
  }

  async delete(id: string) {
    return this.prisma.patient.delete({ where: { id } });
  }
}
