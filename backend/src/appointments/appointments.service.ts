import {
  Injectable,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AppointmentStatus } from "@prisma/client";

@Injectable()
export class AppointmentsService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    patientId: string;
    doctorId: string;
    date: Date;
    notes?: string;
  }) {
    // Check for conflicts: Does this doctor have another appointment at the same time?
    const existingAppointment = await this.prisma.appointment.findFirst({
      where: {
        doctorId: data.doctorId,
        date: data.date,
        status: { not: AppointmentStatus.CANCELLED },
      },
    });

    if (existingAppointment) {
      throw new ConflictException(
        "Doctor already has an appointment at this time",
      );
    }

    return this.prisma.appointment.create({
      data: {
        ...data,
        status: AppointmentStatus.BOOKED,
      },
      include: {
        patient: { select: { id: true, name: true } },
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });
  }

  async move(id: string, date: Date) {
    try {
      const moved = await this.prisma.appointment.updateMany({
        where: { id, status: "BOOKED" },
        data: { date },
      });
      if (!moved.count)
        throw new ConflictException("Only active bookings can move");
      return moved;
    } catch (error: any) {
      if (error.code === "P2002")
        throw new ConflictException("Time already booked");
      throw error;
    }
  }

  async findAll(userId: string | undefined) {
    return this.prisma.appointment.findMany({
      where: userId ? { doctor: { userId } } : {},
      include: {
        patient: { select: { id: true, name: true } },
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });
  }

  async findOne(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, name: true } },
        doctor: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });

    if (!appointment) {
      throw new NotFoundException(`Appointment with ID ${id} not found`);
    }

    return appointment;
  }

  async updateStatus(id: string, status: AppointmentStatus) {
    return this.prisma.appointment.update({
      where: { id },
      data: { status },
    });
  }

  async remove(id: string) {
    return this.prisma.appointment.delete({
      where: { id },
    });
  }
}
