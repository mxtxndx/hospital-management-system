import {
    Injectable,
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InventoryService {
    constructor(private prisma: PrismaService) { }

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

    async updateStock(id: string, quantity: number) {
        const item = await this.findOne(id);
        const newStock = item.stock + quantity;

        if (newStock < 0) {
            throw new ConflictException('Insufficient stock');
        }

        return this.prisma.inventoryItem.update({
            where: { id },
            data: { stock: newStock },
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
