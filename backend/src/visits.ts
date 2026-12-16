import {IsNumber,ValidateNested,IsObject} from 'class-validator'
import {Type} from 'class-transformer'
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
  LAB_RESULT: ["LAB_PENDING", "LAB_REVIEW"],
  LAB_REVIEW: ["LAB_REVIEW", "CONSULTED"],
  IMAGING_ORDER: ["CONSULTED", "IMAGING_PENDING"],
  IMAGING_REPORT: ["IMAGING_PENDING", "IMAGING_REVIEW"],
  IMAGING_REVIEW: ["IMAGING_REVIEW", "CONSULTED"],
  TRIAGE: ["WAITING", "TRIAGED"],
  CONSULT: ["TRIAGED", "CONSULTED"],
  CLOSE: ["CONSULTED", "CLOSED"],
};
class Observations {
 @IsOptional() @IsNumber() temperatureC?:number
 @IsOptional() @IsNumber() pulseBpm?:number
 @IsOptional() @IsNumber() systolicMmHg?:number
 @IsOptional() @IsNumber() diastolicMmHg?:number
 @IsOptional() @IsNumber() weightKg?:number
}
class Action {
 @IsOptional() @IsObject() @ValidateNested() @Type(()=>Observations) observations?:Observations
  @IsOptional() @Length(0, 60) bed?: string;
  @IsIn(Object.keys(steps)) kind!: keyof typeof steps;
  @Length(1, 4000) note!: string;
}
@Controller("visits")
export class VisitsController {
  constructor(private db: PrismaService) {}
  @Post() create(@Req() req: any, @Body() data: CheckIn) {
    if (["DOCTOR","NURSE"].includes(req.user.role)) throw new ForbiddenException();
    return this.db.visit.create({ data });
  }
  @Get() queue(@Req() req: any) {
    return this.db.visit.findMany({
      where:
        req.user.role === "DOCTOR" ? { doctor: { userId: req.user.id } } : {},
      include: {
        patient: { select: { name: true } },
        doctor: { select: { user: { select: { name: true } } } },
        events:
          req.user.role !== "RECEPTIONIST"
            ? { orderBy: { createdAt: "asc" } }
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
    if(req.user.role==='NURSE'&&!['TRIAGE','WARD_ROUND'].includes(data.kind))throw new ForbiddenException()
    const {bed,observations,...rest}=data
    if(observations&&!['TRIAGE','WARD_ROUND'].includes(data.kind))throw new ConflictException('Observations require triage or a ward round')
    const event={...rest,...(observations?{observations:{...observations}}:{})}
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
