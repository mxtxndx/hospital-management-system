import * as D from '../inputs'
import {
    Controller, Req,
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
        createBillDto: D.CreateBilling,
    ) {
        return this.billingService.create(createBillDto);
    }

    @Get('receipts')
    receipts(){return this.billingService.receipts()}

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
        @Req() req:any, @Body() body: D.Settlement,
    ) {
        return this.billingService.recordPayment(id, body.amount, req.user.id,body.method,body.reference);
    }

    @Patch('receipts/:id/reverse')
    reverse(@Param('id',ParseUUIDPipe) id:string,@Req() req:any,@Body() body:D.Reversal){
      return this.billingService.reverse(id,body.reason,req.user.id)
    }
    @Patch(':id/cancel')
    cancelBill(@Param('id', ParseUUIDPipe) id: string) {
        return this.billingService.cancelBill(id);
    }
}

