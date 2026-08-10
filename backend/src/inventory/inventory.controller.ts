import {
    Controller,
    Get,
    Post,
    Body,
    Put,
    Param,
    Delete,
    Patch,
    ParseUUIDPipe,
} from '@nestjs/common';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
    constructor(private readonly inventoryService: InventoryService) { }

    @Post()
    create(
        @Body()
        createItemDto: {
            name: string;
            stock: number;
            lowStockAlert?: number;
        },
    ) {
        return this.inventoryService.create(createItemDto);
    }

    @Get()
    findAll() {
        return this.inventoryService.findAll();
    }

    @Get('low-stock')
    getLowStockItems() {
        return this.inventoryService.getLowStockItems();
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.inventoryService.findOne(id);
    }

    @Put(':id')
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body()
        updateItemDto: {
            name?: string;
            stock?: number;
            lowStockAlert?: number;
        },
    ) {
        return this.inventoryService.update(id, updateItemDto);
    }

    @Patch(':id/stock')
    updateStock(
        @Param('id', ParseUUIDPipe) id: string,
        @Body('quantity') quantity: number,
    ) {
        return this.inventoryService.updateStock(id, quantity);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.inventoryService.remove(id);
    }
}
