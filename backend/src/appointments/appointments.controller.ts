import {
    Controller,
    Get,
    Post,
    Body,
    Patch,
    Param,
    Delete,
    ParseUUIDPipe,
} from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { AppointmentStatus } from '@prisma/client';

@Controller('appointments')
export class AppointmentsController {
    constructor(private readonly appointmentsService: AppointmentsService) { }

    @Post()
    create(
        @Body()
        createAppointmentDto: {
            patientId: string;
            doctorId: string;
            date: string;
            notes?: string;
        },
    ) {
        return this.appointmentsService.create({
            ...createAppointmentDto,
            date: new Date(createAppointmentDto.date),
        });
    }

    @Get()
    findAll() {
        return this.appointmentsService.findAll();
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.appointmentsService.findOne(id);
    }

    @Patch(':id/status')
    updateStatus(
        @Param('id', ParseUUIDPipe) id: string,
        @Body('status') status: AppointmentStatus,
    ) {
        return this.appointmentsService.updateStatus(id, status);
    }

    @Delete(':id')
    remove(@Param('id', ParseUUIDPipe) id: string) {
        return this.appointmentsService.remove(id);
    }
}
