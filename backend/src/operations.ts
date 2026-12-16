import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  ConflictException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { IsUUID, IsInt, Min, IsISO8601, Length, IsIn } from "class-validator";
import { PrismaService } from "./prisma/prisma.service";
class Shift {
  @IsUUID() userId!: string;
  @Length(1, 100) department!: string;
  @IsISO8601() starts!: string;
  @IsISO8601() ends!: string;
}
class Purchase {
  @IsUUID() itemId!: string;
  @Length(1, 150) supplier!: string;
  @IsInt() @Min(1) quantity!: number;
}
class Claim {
  @IsUUID() billId!: string;
  @Length(1, 150) insurer!: string;
  @Length(1, 120) reference!: string;
}
class Decision {
  @IsIn([
    "SUBMITTED",
    "APPROVED",
    "REJECTED",
    "ORDERED",
    "RECEIVED",
    "CANCELLED",
  ])
  status!: string;
}
@Controller("operations")
export class OperationsController {
  constructor(private db: PrismaService) {}
  @Post("shifts") shift(@Body() input: Shift) {
    const starts = new Date(input.starts),
      ends = new Date(input.ends);
    if (starts >= ends) throw new ConflictException("End must be after start");
    return this.db.$transaction(
      async (tx) => {
        const where = {
          userId: input.userId,
          starts: { lt: ends },
          ends: { gt: starts },
        };
        if (await tx.shift.findFirst({ where }))
          throw new ConflictException("Shift overlaps");
        return tx.shift.create({ data: { ...input, starts, ends } });
      },
      { isolationLevel: "Serializable" },
    );
  }
  @Get("shifts") shifts() {
    return this.db.shift.findMany({
      include: { user: { select: { name: true } } },
      orderBy: { starts: "asc" },
    });
  }
  @Get("bills") async invoices() {
    return (
      await this.db.bill.findMany({
        where: { claim: null, status: "PENDING" },
        include: { patient: { select: { name: true } } },
      })
    ).map((b) => ({
      id: b.id,
      name:
        b.patient.name +
        " · " +
        b.id +
        " · " +
        b.totalAmount.minus(b.paidAmount),
    }));
  }
  @Post("claims") async claim(@Body() data: Claim) {
    if (
      !(await this.db.bill.findFirst({
        where: { id: data.billId, status: "PENDING" },
      }))
    )
      throw new ConflictException();
    return this.db.claim.create({ data });
  }
  @Get("claims") claims() {
    return this.db.claim.findMany();
  }
  @Post("purchases") order(@Body() data: Purchase) {
    return this.db.purchase.create({ data });
  }
  @Get("purchases") purchases() {
    return this.db.purchase.findMany({
      include: { item: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
  }
  @Patch("claims/:id/status") async decide(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() d: Decision,
  ) {
    if (!["SUBMITTED", "APPROVED", "REJECTED"].includes(d.status))
      throw new ConflictException();
    const from = d.status === "SUBMITTED" ? "DRAFT" : "SUBMITTED";
    const result = await this.db.claim.updateMany({
      where: { id, status: from },
      data: d,
    });
    if (!result.count) throw new ConflictException();
    return result;
  }
  @Patch("purchases/:id/status") async advance(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() d: Decision,
  ) {
    if (!["ORDERED", "RECEIVED", "CANCELLED"].includes(d.status))
      throw new ConflictException();
    const result = await this.db.purchase.updateMany({
      where: { id, status: d.status === "RECEIVED" ? "ORDERED" : "REQUESTED" },
      data: d,
    });
    if (!result.count) throw new ConflictException();
    return result;
  }
}
