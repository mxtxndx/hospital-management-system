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
    return this.writePatient(data);
  }
  private async writePatient(data: any, id?: string) {
    const prepared = this.prepare({ ...data });
    for (const field of ["name", "contact", "gender"]) {
      if (prepared[field] !== undefined && !prepared[field].trim())
        throw new BadRequestException("Enter " + field);
    }
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existing = id
            ? await tx.patient.findUniqueOrThrow({ where: { id } })
            : null;
          const next = { ...existing, ...prepared };
          if (
            next.birthDate &&
            (await tx.patient.findFirst({
              where: {
                ...(id ? { id: { not: id } } : {}),
                name: { equals: next.name, mode: "insensitive" },
                birthDate: next.birthDate,
                contact: next.contact,
              },
              select: { id: true },
            }))
          )
            throw new ConflictException(
              "Matching patient found. Search before registering.",
            );
          return id
            ? tx.patient.update({ where: { id }, data: prepared })
            : tx.patient.create({ data: prepared });
        },
        { isolationLevel: "Serializable" },
      );
    } catch (e: any) {
      if (e.code === "P2034")
        throw new ConflictException(
          "Concurrent patient change. Search again before saving.",
        );
      throw e;
    }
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
    return this.writePatient(data, id);
  }

  async delete(id: string) {
    return this.prisma.patient.delete({ where: { id } });
  }
}
