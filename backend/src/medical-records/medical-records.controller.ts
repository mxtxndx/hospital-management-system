import * as D from '../inputs'
import {
    Controller,
    Get,
    Post,
    Body,
    Put,
    Param,
    Delete,
    ParseUUIDPipe,
} from '@nestjs/common';
import { MedicalRecordsService } from './medical-records.service';

@Controller('medical-records')
export class MedicalRecordsController {
    constructor(private readonly recordsService: MedicalRecordsService) { }

    @Post()
    create(
        @Body()
        createRecordDto: D.CreateMedicalRecords,
    ) {
        return this.recordsService.create(createRecordDto);
    }

    @Get()
    findAll() {
        return this.recordsService.findAll();
    }

    @Get('patient/:patientId')
    findByPatient(@Param('patientId', ParseUUIDPipe) patientId: string) {
        return this.recordsService.findByPatient(patientId);
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.recordsService.findOne(id);
    }

    @Put(':id')
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() updateRecordDto: D.UpdateMedicalRecords,
    ) {
        return this.recordsService.update(id, updateRecordDto);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.recordsService.remove(id);
    }
}
