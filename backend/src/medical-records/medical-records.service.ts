import { ConflictException } from "@nestjs/common";
import { UpdateMedicalRecords } from "../inputs";
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class MedicalRecordsService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    patientId: string;
    doctorId: string;
    diagnosis: string;
    prescription: string;
  }) {
    return this.prisma.medicalRecord.create({
      data,
      include: {
        patient: { select: { id: true, name: true } },
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });
  }

  async findAll(userId: string | undefined) {
    return this.prisma.medicalRecord.findMany({
      where: userId ? { doctor: { userId } } : {},
      include: {
        patient: { select: { id: true, name: true } },
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
        attachments: true,
        amendments: {
          orderBy: { revision: "desc" },
          include: { actor: { select: { name: true } } },
        },
      },
    });
  }

  async findByPatient(patientId: string, userId?: string) {
    return this.prisma.medicalRecord.findMany({
      where: { patientId, ...(userId ? { doctor: { userId } } : {}) },
      include: {
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
        attachments: true,
        amendments: {
          orderBy: { revision: "desc" },
          include: { actor: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string) {
    const record = await this.prisma.medicalRecord.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, name: true } },
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
        attachments: true,
        amendments: {
          orderBy: { revision: "desc" },
          include: { actor: { select: { name: true } } },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(`Medical record with ID ${id} not found`);
    }

    return record;
  }

  async update(id: string, input: UpdateMedicalRecords, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.medicalRecord.findUniqueOrThrow({
        where: { id },
      });
      const {
        diagnosis = previous.diagnosis,
        prescription = previous.prescription,
        reason,
        revision,
      } = input;
      if (
        !reason.trim() ||
        !diagnosis.trim() ||
        !prescription.trim() ||
        (diagnosis === previous.diagnosis &&
          prescription === previous.prescription)
      )
        throw new ConflictException("Provide a change and correction reason");
      const changed = await tx.medicalRecord.updateMany({
        where: { id, revision },
        data: { diagnosis, prescription, revision: { increment: 1 } },
      });
      if (!changed.count)
        throw new ConflictException(
          "This record changed. Refresh before editing.",
        );
      return tx.amendment.create({
        data: {
          recordId: id,
          actorId,
          revision,
          diagnosis: previous.diagnosis,
          prescription: previous.prescription,
          reason,
        },
      });
    });
  }
  async remove(id: string) {
    return this.prisma.medicalRecord.delete({
      where: { id },
    });
  }
}
