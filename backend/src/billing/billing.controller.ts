import {
    Controller,
    Get,
    Post,
    Body,
    Patch,
    Param,
    ParseUUIDPipe,
} from '@nestjs/common';
import { BillingService } from './billing.service';

@Controller('billing')
export class BillingController {
    constructor(private readonly billingService: BillingService) { }

    @Post()
    create(
        @Body()
        createBillDto: {
            patientId: string;
            items: { description: string; amount: number; itemId?: string }[];
        },
    ) {
        return this.billingService.create(createBillDto);
    }

    @Get()
    findAll() {
        return this.billingService.findAll();
    }

    @Get('patient/:patientId')
    findByPatient(@Param('patientId', ParseUUIDPipe) patientId: string) {
        return this.billingService.findByPatient(patientId);
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.billingService.findOne(id);
    }

    @Patch(':id/payment')
    recordPayment(
        @Param('id', ParseUUIDPipe) id: string,
        @Body('amount') amount: number,
    ) {
        return this.billingService.recordPayment(id, amount);
    }

    @Patch(':id/cancel')
    cancelBill(@Param('id', ParseUUIDPipe) id: string) {
        return this.billingService.cancelBill(id);
    }
}
