import {
  Body,
  Controller,
  Patch,
  Param,
  ParseUUIDPipe,
  Get,
  Post,
  Req,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import { IsUUID, Length, IsDateString, IsInt, Min } from "class-validator";
import { PrismaService } from "./prisma/prisma.service";
class Recall {
  @Length(3, 300) reason!: string;
}
class Quantity {
  @IsInt() @Min(1) quantity!: number;
}
class WriteOff extends Quantity {
  @Length(3, 300) reason!: string;
}
class Receive extends Quantity {
  @IsUUID() itemId!: string;
  @Length(1, 80) lot!: string;
  @IsDateString({ strict: true }) expiry!: string;
}
class Order extends Quantity {
  @IsUUID() visitId!: string;
  @IsUUID() itemId!: string;
  @Length(1, 500) directions!: string;
}
class Fill extends Quantity {
  @IsUUID() prescriptionId!: string;
  @IsUUID() batchId!: string;
}
@Controller("pharmacy")
export class PharmacyController {
  constructor(private db: PrismaService) {}
  @Get("items") items() {
    return this.db.inventoryItem.findMany({ select: { id: true, name: true } });
  }
  @Get("visits") async visits(@Req() req: any) {
    const rows = await this.db.visit.findMany({
      where: {
        status: { in: ["CONSULTED", "INPATIENT"] },
        ...(req.user.role === "DOCTOR"
          ? { doctor: { userId: req.user.id } }
          : {}),
      },
      include: { patient: true },
    });
    return rows.map((r) => ({
      id: r.id,
      name: "#" + r.ticket + " " + r.patient.name,
    }));
  }
  @Post("batches") receive(@Body() data: Receive, @Req() req: any) {
    if (req.user.role === "DOCTOR") throw new ForbiddenException();
    const expiry = new Date(data.expiry);
    if (expiry <= new Date()) throw new ConflictException("Expired batch");
    return this.db.$transaction(async (tx) => {
      await tx.inventoryItem.update({
        where: { id: data.itemId },
        data: { stock: { increment: data.quantity } },
      });
      return tx.batch.create({
        data: { ...data, expiry, receivedBy: req.user.id },
      });
    });
  }
  @Patch("batches/:id/recall") async recall(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Recall,
  ) {
    if (!["ADMIN", "PHARMACIST"].includes(req.user.role))
      throw new ForbiddenException();
    if (body.reason.trim().length < 3)
      throw new ConflictException("Enter the recall reason");
    const result = await this.db.batch.updateMany({
      where: { id, recalledAt: null },
      data: {
        recalledAt: new Date(),
        recalledBy: req.user.id,
        recallReason: body.reason.trim(),
      },
    });
    if (!result.count) throw new ConflictException("Check batch recall status");
    return result;
  }
  @Patch("batches/:id/write-off")
  async writeOff(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: WriteOff,
  ) {
    if (!["ADMIN", "PHARMACIST"].includes(req.user.role))
      throw new ForbiddenException();
    if (
      !Number.isInteger(data.quantity) ||
      data.quantity < 1 ||
      data.reason.trim().length < 3
    )
      throw new ConflictException("Enter the full quantity and reason");
    return this.db.$transaction(async (tx) => {
      const now = new Date();
      const changed = await tx.batch.updateMany({
        where: {
          id,
          quantity: data.quantity,
          writtenOffAt: null,
          OR: [{ recalledAt: { not: null } }, { expiry: { lte: now } }],
        },
        data: {
          quantity: 0,
          writtenOffAt: now,
          writtenOffBy: req.user.id,
          writtenOffUnits: data.quantity,
          writeOffReason: data.reason.trim(),
        },
      });
      if (!changed.count)
        throw new ConflictException("Review lot status and remaining quantity");
      const batch = await tx.batch.findUniqueOrThrow({ where: { id } });
      const stock = await tx.inventoryItem.updateMany({
        where: { id: batch.itemId, stock: { gte: data.quantity } },
        data: { stock: { decrement: data.quantity } },
      });
      if (!stock.count)
        throw new ConflictException("Reconcile physical stock first");
      return { id, quantity: 0 };
    });
  }
  @Get("batches") async batches() {
    const rows = await this.db.batch.findMany({
      include: { item: true, _count: { select: { fills: true } } },
      orderBy: { expiry: "asc" },
    });
    return rows.map((r) => ({
      id: r.id,
      itemId: r.itemId,
      name: r.item.name + " · " + r.lot,
      quantity: r.quantity,
      expiry: r.expiry.toISOString().slice(0, 10),
      priorFills: r._count.fills,
      recallReason: r.recallReason,
      recalledAt: r.recalledAt,
      writtenOffAt: r.writtenOffAt,
      writtenOffUnits: r.writtenOffUnits,
      writeOffReason: r.writeOffReason,
      state: r.writtenOffAt
        ? "Written off"
        : r.recalledAt
          ? "Recalled"
          : +r.expiry <= Date.now()
            ? "Expired"
            : +r.expiry < Date.now() + 2592000000
              ? "Expires within 30 days"
              : "Current",
    }));
  }
  @Post("prescriptions") async prescribe(@Body() data: Order, @Req() req: any) {
    if (req.user.role === "PHARMACIST") throw new ForbiddenException();
    if (!(await this.visits(req)).some((v) => v.id === data.visitId))
      throw new ForbiddenException();
    return this.db.prescription.create({
      data: { ...data, remaining: data.quantity, authorId: req.user.id },
    });
  }
  @Patch("prescriptions/:id/stop")
  async stopOrder(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: Recall,
  ) {
    if (req.user.role !== "DOCTOR") throw new ForbiddenException();
    const reason = input.reason.trim();
    if (reason.length < 3) throw new ConflictException("Record a reason");
    const changed = await this.db.prescription.updateMany({
      where: {
        id,
        authorId: req.user.id,
        stoppedAt: null,
        remaining: { gt: 0 },
      },
      data: { stoppedAt: new Date(), stopReason: reason },
    });
    if (!changed.count)
      throw new ConflictException("Review the prescription status");
    return changed;
  }
  @Get("prescriptions") async prescriptions(@Req() req: any) {
    const rows = await this.db.prescription.findMany({
      where: req.user.role === "DOCTOR" ? { authorId: req.user.id } : {},
      include: { item: true, visit: { include: { patient: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      itemId: r.itemId,
      name:
        "#" + r.visit.ticket + " " + r.visit.patient.name + " · " + r.item.name,
      directions: r.directions,
      quantity: r.quantity,
      remaining: r.remaining,
      status: r.stoppedAt ? "Stopped" : r.remaining ? "Open" : "Filled",
      stoppedAt: r.stoppedAt,
      stopReason: r.stopReason,
    }));
  }
  @Post("dispensing") dispense(@Body() data: Fill, @Req() req: any) {
    if (req.user.role === "DOCTOR") throw new ForbiddenException();
    const { quantity, batchId, prescriptionId } = data;
    return this.db.$transaction(async (tx) => {
      const rx = await tx.prescription.findUniqueOrThrow({
        where: { id: prescriptionId },
      });
      const decrease = { decrement: quantity };
      const order = await tx.prescription.updateMany({
        where: { id: rx.id, stoppedAt: null, remaining: { gte: quantity } },
        data: { remaining: decrease },
      });
      const batch = await tx.batch.updateMany({
        where: {
          id: batchId,
          recalledAt: null,
          itemId: rx.itemId,
          expiry: { gt: new Date() },
          quantity: { gte: quantity },
        },
        data: { quantity: decrease },
      });
      const stock = await tx.inventoryItem.updateMany({
        where: { id: rx.itemId, stock: { gte: quantity } },
        data: { stock: decrease },
      });
      if (!order.count || !batch.count || !stock.count)
        throw new ConflictException(
          "Check prescription, lot, expiry and available quantity",
        );
      return tx.dispensing.create({ data: { ...data, actorId: req.user.id } });
    });
  }
  @Get("recalls") async trace(@Req() req: any) {
    if (!["ADMIN", "PHARMACIST"].includes(req.user.role))
      throw new ForbiddenException();
    const rows = await this.db.dispensing.findMany({
      where: { batch: { recalledAt: { not: null } } },
      select: {
        id: true,
        quantity: true,
        createdAt: true,
        recallReview: true,
        recallReviewedAt: true,
        batch: {
          select: {
            lot: true,
            item: { select: { name: true } },
            recalledAt: true,
            recallReason: true,
          },
        },
        prescription: { select: { visit: { select: { ticket: true } } } },
      },
      orderBy: [
        { recallReviewedAt: { sort: "asc", nulls: "first" } },
        { createdAt: "desc" },
      ],
    });
    return rows.map((r) => ({
      id: r.id,
      ticket: r.prescription.visit.ticket,
      medicine: r.batch.item.name,
      lot: r.batch.lot,
      quantity: r.quantity,
      date: r.createdAt,
      recallReason: r.batch.recallReason,
      recalledAt: r.batch.recalledAt,
      review: r.recallReview,
      reviewedAt: r.recallReviewedAt,
    }));
  }
  @Patch("recalls/:id") async reviewRecall(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: Recall,
  ) {
    if (!["ADMIN", "PHARMACIST"].includes(req.user.role))
      throw new ForbiddenException();
    if (input.reason.trim().length < 3)
      throw new ConflictException("Record the review outcome");
    const result = await this.db.dispensing.updateMany({
      where: {
        id,
        recallReviewedAt: null,
        batch: { recalledAt: { not: null } },
      },
      data: {
        recallReviewedBy: req.user.id,
        recallReviewedAt: new Date(),
        recallReview: input.reason.trim(),
      },
    });
    if (!result.count) throw new ConflictException("Check recall status");
    return result;
  }
  @Get("dispensing") async history(@Req() req: any) {
    if (req.user.role === "DOCTOR") throw new ForbiddenException();
    return (
      await this.db.dispensing.findMany({
        include: {
          batch: { include: { item: true } },
          prescription: { include: { visit: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    ).map((d) => ({
      id: d.id,
      ticket: d.prescription.visit.ticket,
      medicine: d.batch.item.name,
      lot: d.batch.lot,
      quantity: d.quantity,
      date: d.createdAt,
    }));
  }
}
