import {
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  async create(data: { name: string; stock: number; lowStockAlert?: number }) {
    const existing = await this.prisma.inventoryItem.findUnique({
      where: { name: data.name },
    });

    if (existing) {
      throw new ConflictException(`Item with name ${data.name} already exists`);
    }

    return this.prisma.inventoryItem.create({ data });
  }

  async findAll() {
    return this.prisma.inventoryItem.findMany();
  }

  async findOne(id: string) {
    const item = await this.prisma.inventoryItem.findUnique({
      where: { id },
    });

    if (!item) {
      throw new NotFoundException(`Inventory item with ID ${id} not found`);
    }

    return item;
  }

  async update(
    id: string,
    data: { name?: string; stock?: number; lowStockAlert?: number },
  ) {
    return this.prisma.inventoryItem.update({
      where: { id },
      data,
    });
  }

  async updateStock(
    id: string,
    quantity: number,
    actorId: string,
    reason: string,
    before: number,
  ) {
    const after = before + quantity;
    if (
      !quantity ||
      after < 0 ||
      after > 2147483647 ||
      reason.trim().length < 3
    )
      throw new ConflictException("Check adjustment and reason");
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.inventoryItem.updateMany({
        where: { id, stock: before },
        data: { stock: after },
      });
      if (!locked.count)
        throw new ConflictException("Stock changed. Refresh before adjusting.");
      const total = await tx.batch.aggregate({
        where: { itemId: id },
        _sum: { quantity: true },
      });
      if (after < (total._sum.quantity ?? 0))
        throw new ConflictException("Cannot reduce stock below recorded lots");
      await tx.stockAdjustment.create({
        data: { itemId: id, actorId, before, after, reason: reason.trim() },
      });
      return tx.inventoryItem.findUniqueOrThrow({ where: { id } });
    });
  }
  async adjustments() {
    return this.prisma.stockAdjustment.findMany({
      select: {
        id: true,
        item: { select: { name: true } },
        actor: { select: { name: true } },
        before: true,
        after: true,
        reason: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
  async getLowStockItems() {
    return this.prisma.inventoryItem.findMany({
      where: {
        stock: {
          lte: this.prisma.inventoryItem.fields.lowStockAlert,
        },
      },
    });
  }

  async remove(id: string) {
    return this.prisma.inventoryItem.delete({
      where: { id },
    });
  }
}
