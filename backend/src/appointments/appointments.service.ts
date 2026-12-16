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
    requestId?: string;
    doctorId: string;
    patientId: string;
    date: Date;
    duration?: number;
    notes?: string;
  }) {
    try {
      return await schedule(this.prisma, data);
    } catch (error) {
      if (!data.requestId || !(error instanceof ConflictException)) throw error;
      const prior = await this.prisma.appointment.findUnique({
        where: { requestId: data.requestId },
      });
      if (
        !prior ||
        prior.status !== "BOOKED" ||
        prior.doctorId !== data.doctorId ||
        prior.patientId !== data.patientId ||
        +prior.date !== +data.date ||
        prior.duration !== (data.duration ?? 30) ||
        (prior.notes ?? undefined) !== data.notes
      )
        throw error;
      return prior;
    }
  }
  move(id: string, date: Date, duration?: number, expectedUpdate?: string) {
    return schedule(this.prisma, { id, date, duration, expectedUpdate });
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

  async updateStatus(
    id: string,
    status: AppointmentStatus,
    expectedUpdate?: string,
  ) {
    try {
      return await this.prisma.appointment.update({
        where: {
          id,
          status: "BOOKED",
          updatedAt: expectedUpdate ? new Date(expectedUpdate) : undefined,
        },
        data: { status },
      });
    } catch (e: any) {
      if (e.code === "P2025")
        throw new ConflictException("Refresh the schedule");
      throw e;
    }
  }

  async remove(id: string) {
    return this.prisma.appointment.delete({
      where: { id },
    });
  }
}

type Booking = { date: Date; duration?: number } & (
  | {
      id: string;
      expectedUpdate?: string;
      owner?: { accountId: string; date: Date };
    }
  | { doctorId: string; patientId: string; notes?: string }
);
export async function schedule(db: PrismaService, input: Booking) {
  try {
    return await db.$transaction(
      async (tx) => {
        if (
          "requestId" in input &&
          input.requestId &&
          (await tx.appointment.findUnique({
            where: { requestId: String(input.requestId) },
          }))
        )
          throw new ConflictException("Booking request already used");
        const previous =
          "id" in input
            ? await tx.appointment.findUnique({
                where: {
                  id: input.id,
                  ...(input.owner
                    ? {
                        patient: { accountId: input.owner.accountId },
                        date: { equals: input.owner.date, gt: new Date() },
                      }
                    : {}),
                  status: "BOOKED",
                  updatedAt: input.expectedUpdate
                    ? new Date(input.expectedUpdate)
                    : undefined,
                },
              })
            : input;
        if (!previous)
          throw new ConflictException("Only active bookings can move");
        const { doctorId, patientId } = previous;
        const duration = input.duration ?? previous.duration ?? 30;
        const date = input.date;
        const end = new Date(+date + duration * 60000);
        const doctor = await tx.doctor.findUniqueOrThrow({
          where: { id: doctorId, user: { suspended: false } },
        });
        if (
          await tx.staffLeave.findFirst({
            where: {
              userId: doctor.userId,
              status: "APPROVED",
              starts: { lt: end },
              ends: { gt: date },
            },
          })
        )
          throw new ConflictException("Doctor on leave");
        const shifts = await tx.shift.findMany({
          where: { userId: doctor.userId, ends: { gt: new Date() } },
        });
        if (
          shifts.length &&
          !shifts.some((s) => s.starts <= date && s.ends >= end)
        )
          throw new ConflictException("Outside scheduled hours");
        const candidates = await tx.appointment.findMany({
          where: {
            status: "BOOKED",
            OR: [{ doctorId }, { patientId }],
            date: { gt: new Date(+date - 86400000), lt: end },
            ...("id" in input ? { id: { not: input.id } } : {}),
          },
          select: { date: true, duration: true },
        });
        if (candidates.some((s) => +s.date + s.duration * 60000 > +date))
          throw new ConflictException("Appointment overlaps");
        return "id" in input
          ? tx.appointment.update({
              where: {
                id: input.id,
                status: "BOOKED",
                updatedAt: input.expectedUpdate
                  ? new Date(input.expectedUpdate)
                  : undefined,
              },
              data: { date, duration },
            })
          : tx.appointment.create({ data: { ...input, duration } });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e: any) {
    if (["P2002", "P2034", "P2025"].includes(e.code))
      throw new ConflictException("Refresh the schedule");
    throw e;
  }
}
