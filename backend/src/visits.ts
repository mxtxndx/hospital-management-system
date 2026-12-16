import {
  IsInt,
  Min,
  IsBoolean,
  IsNumber,
  ValidateNested,
  IsObject,
} from "class-validator";
import { Type } from "class-transformer";
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Req,
  ForbiddenException,
  Param,
  ParseUUIDPipe,
  ConflictException,
} from "@nestjs/common";
import { IsOptional, IsUUID, Length, IsIn } from "class-validator";
import { PrismaService } from "./prisma/prisma.service";
class BedState {
  @IsBoolean() serviceable!: boolean;
}
class BedDetails {
  @Length(1, 60) ward!: string;
  @Length(1, 60) room!: string;
  @Length(1, 60) code!: string;
}
class Release {
  @Length(1, 4000) summary!: string;
}
class ReportEdit extends Release {
  @IsInt() @Min(0) revision!: number;
  @Length(3, 500) reason!: string;
}
class CheckIn {
  @IsUUID() patientId!: string;
  @IsUUID() doctorId!: string;
}
export const steps = {
  ADMIT: ["CONSULTED", "INPATIENT"],
  WARD_ROUND: ["INPATIENT", "INPATIENT"],
  TRANSFER: ["INPATIENT", "INPATIENT"],
  DISCHARGE: ["INPATIENT", "CONSULTED"],
  LAB_ORDER: ["CONSULTED", "LAB_PENDING"],
  LAB_RESULT: ["LAB_PENDING", "LAB_VERIFY"],
  LAB_RETURN: ["LAB_VERIFY", "LAB_PENDING"],
  LAB_VERIFY: ["LAB_VERIFY", "LAB_REVIEW"],
  LAB_REVIEW: ["LAB_REVIEW", "CONSULTED"],
  IMAGING_ORDER: ["CONSULTED", "IMAGING_PENDING"],
  IMAGING_REPORT: ["IMAGING_PENDING", "IMAGING_VERIFY"],
  IMAGING_RETURN: ["IMAGING_VERIFY", "IMAGING_PENDING"],
  IMAGING_VERIFY: ["IMAGING_VERIFY", "IMAGING_REVIEW"],
  IMAGING_REVIEW: ["IMAGING_REVIEW", "CONSULTED"],
  TRIAGE: ["WAITING", "TRIAGED"],
  CONSULT: ["TRIAGED", "CONSULTED"],
  CLOSE: ["CONSULTED", "CLOSED"],
};
class Observations {
  @IsOptional() @IsNumber() temperatureC?: number;
  @IsOptional() @IsNumber() pulseBpm?: number;
  @IsOptional() @IsNumber() systolicMmHg?: number;
  @IsOptional() @IsNumber() diastolicMmHg?: number;
  @IsOptional() @IsNumber() weightKg?: number;
}
class Action {
  @IsOptional() @Length(36, 36) resultId?: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => Observations)
  observations?: Observations;
  @IsOptional() @Length(3, 64) studyUid?: string;
  @IsOptional() @Length(0, 60) bed?: string;
  @IsIn(Object.keys(steps)) kind!: keyof typeof steps;
  @Length(1, 4000) note!: string;
}
@Controller("visits")
export class VisitsController {
  constructor(private db: PrismaService) {}

  @Get("beds") async beds(@Req() req: any) {
    if (!["ADMIN", "NURSE", "DOCTOR"].includes(req.user.role))
      throw new ForbiddenException();
    const [beds, occupied] = await this.db.$transaction([
      this.db.bed.findMany({
        orderBy: [{ ward: "asc" }, { room: "asc" }, { code: "asc" }],
      }),
      this.db.visit.findMany({
        where: { bed: { not: null } },
        select: { bed: true },
      }),
    ]);
    const used = new Set(occupied.map((o) => o.bed));
    return beds.map((b) => ({
      id: b.id,
      ward: b.ward,
      room: b.room,
      code: b.code,
      status: used.has(b.code)
        ? "Occupied"
        : b.serviceable
          ? "Available"
          : "Maintenance",
    }));
  }
  @Patch("beds/:id")
  async changeBed(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: BedState,
  ) {
    if (req.user.role !== "ADMIN") throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      const changed = await tx.bed.updateMany({
        where: { id, serviceable: !input.serviceable },
        data: { serviceable: input.serviceable },
      });
      if (!changed.count) throw new ConflictException("Bed status changed");
      const bed = await tx.bed.findUniqueOrThrow({ where: { id } });
      if (await tx.visit.findFirst({ where: { bed: bed.code } }))
        throw new ConflictException("Bed occupied");
      return bed;
    });
  }
  @Post("beds") registerBed(@Req() req: any, @Body() data: BedDetails) {
    if (req.user.role !== "ADMIN") throw new ForbiddenException();
    const code = data.code.trim().toUpperCase();
    if (!code) throw new ConflictException();
    return this.db.bed.create({ data: { ...data, code } });
  }
  @Post() create(@Req() req: any, @Body() data: CheckIn) {
    if (["DOCTOR", "NURSE", "LAB", "RADIOLOGY"].includes(req.user.role))
      throw new ForbiddenException();
    return this.db.visit.create({ data });
  }
  @Post(":id/release") async release(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: Release,
  ) {
    if (req.user.role !== "DOCTOR") throw new ForbiddenException();
    const event = await this.db.visitEvent.findFirst({
      where: {
        id,
        kind: { in: ["LAB_REVIEW", "IMAGING_REVIEW", "DISCHARGE"] },
        visit: { doctor: { userId: req.user.id } },
      },
    });
    if (!event) throw new ForbiddenException();
    if (!input.summary.trim()) throw new ConflictException("Enter a summary");
    if (event.kind !== "DISCHARGE") {
      const verified = await this.db.visitEvent.findFirst({
        where: {
          visitId: event.visitId,
          kind: event.kind.replace("REVIEW", "VERIFY"),
          createdAt: { lte: event.createdAt },
        },
        orderBy: { createdAt: "desc" },
      });
      if (!verified) throw new ConflictException("No verified report");
    }
    try {
      return await this.db.releasedReport.create({
        data: {
          visitId: event.visitId,
          eventId: id,
          releasedBy: req.user.id,
          summary: input.summary.trim(),
        },
      });
    } catch (error: any) {
      if (error.code === "P2002")
        throw new ConflictException("Summary already released");
      throw error;
    }
  }
  @Patch("reports/:id")
  async correctReport(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ReportEdit,
  ) {
    if (req.user.role !== "DOCTOR") throw new ForbiddenException();
    const summary = input.summary.trim(),
      reason = input.reason.trim();
    return this.db.$transaction(async (tx) => {
      const old = await tx.releasedReport.findFirst({
        where: { id, visit: { doctor: { userId: req.user.id } } },
      });
      if (!old) throw new ForbiddenException();
      if (!summary || summary === old.summary || reason.length < 3)
        throw new ConflictException("Provide a changed summary and reason");
      const changed = await tx.releasedReport.updateMany({
        where: { id, revision: input.revision },
        data: { revision: { increment: 1 }, summary, revisedAt: new Date() },
      });
      if (!changed.count)
        throw new ConflictException("Refresh the report before correcting");
      await tx.reportRevision.create({
        data: {
          reportId: id,
          revision: old.revision,
          previous: old.summary,
          actorId: req.user.id,
          reason,
        },
      });
      return { revision: old.revision + 1 };
    });
  }
  @Get() queue(@Req() req: any) {
    const prefix =
      req.user.role === "LAB"
        ? "LAB"
        : req.user.role === "RADIOLOGY"
          ? "IMAGING"
          : null;
    if (prefix)
      return this.db.visit.findMany({
        where: { status: { in: [prefix + "_PENDING", prefix + "_VERIFY"] } },
        select: {
          id: true,
          ticket: true,
          status: true,
          patient: { select: { name: true } },
          doctor: { select: { user: { select: { name: true } } } },
          events: {
            where: { kind: { startsWith: prefix + "_" } },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { ticket: "asc" },
      });
    return this.db.visit.findMany({
      where:
        req.user.role === "DOCTOR" ? { doctor: { userId: req.user.id } } : {},
      include: {
        patient: { select: { name: true } },
        doctor: { select: { user: { select: { name: true } } } },
        events:
          req.user.role !== "RECEPTIONIST"
            ? {
                orderBy: { createdAt: "asc" },
                select: {
                  id: true,
                  kind: true,
                  note: true,
                  observations: true,
                  createdAt: true,
                  studyUid: req.user.role === "DOCTOR",
                  report:
                    req.user.role === "DOCTOR"
                      ? {
                          select: {
                            id: true,
                            summary: true,
                            revision: true,
                            history: { orderBy: { revision: "desc" } },
                          },
                        }
                      : false,
                },
              }
            : false,
      },
      orderBy: { ticket: "asc" },
    });
  }
  @Patch(":id/event") event(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: Action,
  ) {
    if (req.user.role === "RECEPTIONIST") throw new ForbiddenException();
    if (
      req.user.role === "NURSE" &&
      !["TRIAGE", "WARD_ROUND"].includes(data.kind)
    )
      throw new ForbiddenException();
    if (
      req.user.role === "LAB" &&
      !["LAB_RESULT", "LAB_VERIFY", "LAB_RETURN"].includes(data.kind)
    )
      throw new ForbiddenException();
    if (
      req.user.role === "RADIOLOGY" &&
      !["IMAGING_REPORT", "IMAGING_VERIFY", "IMAGING_RETURN"].includes(
        data.kind,
      )
    )
      throw new ForbiddenException();
    if (
      req.user.role === "DOCTOR" &&
      [
        "LAB_RESULT",
        "LAB_VERIFY",
        "LAB_RETURN",
        "IMAGING_REPORT",
        "IMAGING_VERIFY",
        "IMAGING_RETURN",
      ].includes(data.kind)
    )
      throw new ForbiddenException();
    const { bed, observations, resultId, ...rest } = data;
    if (
      data.studyUid != null &&
      (req.user.role !== "RADIOLOGY" ||
        data.kind !== "IMAGING_REPORT" ||
        data.studyUid.length > 64 ||
        !/^(?:0|[1-9][0-9]*)(?:[.](?:0|[1-9][0-9]*))+$/.test(data.studyUid))
    )
      throw new ConflictException("Invalid imaging study UID or workflow");
    if (observations && !["TRIAGE", "WARD_ROUND"].includes(data.kind))
      throw new ConflictException(
        "Observations require triage or a ward round",
      );
    const event = {
      ...rest,
      ...(observations ? { observations: { ...observations } } : {}),
    };
    const moving = ["ADMIT", "TRANSFER"].includes(data.kind);
    if (moving && !bed?.trim())
      throw new ConflictException("Specify ward and bed");
    const newBed = moving
      ? bed!.trim().toUpperCase()
      : data.kind === "DISCHARGE"
        ? null
        : undefined;
    const [from, to] = steps[data.kind];
    return this.db.$transaction(async (tx) => {
      if (
        newBed &&
        !(
          await tx.bed.updateMany({
            // Hold this bed row until the visit update commits, serializing maintenance and assignment.
            where: { code: newBed, serviceable: true },
            data: { serviceable: true },
          })
        ).count
      )
        throw new ConflictException("Select an available, serviceable bed");
      if (
        newBed &&
        (await tx.visit.findUnique({
          where: { bed: newBed },
          select: { id: true },
        }))
      )
        throw new ConflictException(
          "Bed occupied. Refresh and select an available bed.",
        );
      const changed = await tx.visit.updateMany({
        where: {
          id,
          status: from,
          ...(req.user.role === "DOCTOR"
            ? { doctor: { userId: req.user.id } }
            : {}),
        },
        data: { status: to, bed: newBed },
      });
      if (!changed.count) throw new ConflictException("Refresh visit status");
      // Check the reviewed version while holding the visit row lock. A mismatch rolls back the transition.
      if (data.kind.endsWith("_VERIFY") || data.kind.endsWith("_RETURN")) {
        if (!data.note.trim())
          throw new ConflictException(
            "Enter a verification note or return reason",
          );
        const previous = await tx.visitEvent.findFirst({
          where: {
            visitId: id,
            kind: data.kind.startsWith("LAB_")
              ? "LAB_RESULT"
              : "IMAGING_REPORT",
          },
          orderBy: { createdAt: "desc" },
        });
        if (!previous || !resultId || previous.id !== resultId)
          throw new ConflictException(
            "Result changed. Refresh and review the current result.",
          );
        if (previous.actorId === req.user.id)
          throw new ForbiddenException("A different staff member must verify");
      }
      return tx.visitEvent.create({
        data: {
          visitId: id,
          actorId: req.user.id,
          ...event,
          note: newBed ? newBed + " — " + event.note : event.note,
        },
      });
    });
  }
}
