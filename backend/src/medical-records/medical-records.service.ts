import { createHash, randomUUID } from "node:crypto";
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
        attachments: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            uploadedAt: true,
            checksum: true,
          },
        },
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
        attachments: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            uploadedAt: true,
            checksum: true,
          },
        },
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
        attachments: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            uploadedAt: true,
            checksum: true,
          },
        },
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
  async attach(
    recordId: string,
    actor: string,
    file?: { buffer: Buffer; originalname: string },
  ) {
    if (!file?.buffer.length || file.buffer.length > 5 * 1024 * 1024)
      throw new ConflictException("Choose a file up to 5 MiB");
    const bytes = file.buffer;
    const type =
      bytes.subarray(0, 5).toString("hex") === "255044462d"
        ? "pdf"
        : bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
          ? "png"
          : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
            ? "jpg"
            : null;
    if (!type) throw new ConflictException("Select a PDF, JPEG or PNG");
    const checksum = createHash("sha256").update(bytes).digest("hex");
    return this.prisma.attachment.create({
      data: {
        recordId,
        uploadedBy: actor,
        originalName: file.originalname
          .replace(/[^A-Za-z0-9._ -]/g, "_")
          .slice(0, 150),
        filename: randomUUID() + "." + type,
        mimeType:
          type === "pdf"
            ? "application/pdf"
            : type === "png"
              ? "image/png"
              : "image/jpeg",
        size: BigInt(bytes.length),
        checksum,
        payload: bytes,
      },
      select: { id: true, checksum: true },
    });
  }
  async download(recordId: string, id: string) {
    const file = await this.prisma.attachment.findFirst({
      where: { recordId, id },
      select: { payload: true, checksum: true, mimeType: true },
    });
    if (!file?.payload) throw new NotFoundException();
    if (
      createHash("sha256").update(file.payload).digest("hex") !== file.checksum
    )
      throw new ConflictException("File integrity check failed");
    return file;
  }
  async remove(id: string) {
    return this.prisma.medicalRecord.delete({
      where: { id },
    });
  }
}
