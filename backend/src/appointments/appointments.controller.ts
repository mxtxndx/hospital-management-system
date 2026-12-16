import { Req } from "@nestjs/common";
import * as D from "../inputs";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseUUIDPipe,
} from "@nestjs/common";
import { AppointmentsService } from "./appointments.service";
import { AppointmentStatus } from "@prisma/client";

@Controller("appointments")
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  create(
    @Body()
    createAppointmentDto: D.CreateAppointments,
  ) {
    return this.appointmentsService.create({
      ...createAppointmentDto,
      date: new Date(createAppointmentDto.date),
    });
  }

  @Get()
  findAll(@Req() req: any) {
    return this.appointmentsService.findAll(
      req.user.role === "DOCTOR" ? req.user.id : undefined,
    );
  }

  @Get(":id")
  findOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.appointmentsService.findOne(id);
  }

  @Patch(":id/reschedule")
  reschedule(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: D.MoveBooking,
  ) {
    return this.appointmentsService.move(
      id,
      new Date(input.date),
      input.duration,
      input.expectedUpdate,
    );
  }

  @Patch(":id/status")
  updateStatus(@Param("id", ParseUUIDPipe) id: string, @Body() body: D.Status) {
    return this.appointmentsService.updateStatus(
      id,
      body.status,
      body.expectedUpdate,
    );
  }

  @Delete(":id")
  remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.appointmentsService.remove(id);
  }
}
