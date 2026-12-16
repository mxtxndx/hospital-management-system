import * as D from '../inputs'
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
        createItemDto: D.CreateInventory,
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
        updateItemDto: D.UpdateInventory,
    ) {
        return this.inventoryService.update(id, updateItemDto);
    }

    @Patch(':id/stock')
    updateStock(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: D.Quantity,
    ) {
        return this.inventoryService.updateStock(id, body.quantity);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.inventoryService.remove(id);
    }
}
