import { Query } from "@nestjs/common";
import { IsOptional, IsIn, Matches } from "class-validator";
import { dispatch, gateway, message } from "./reminder";
import { IsBoolean } from "class-validator";
class AccountState {
  @IsBoolean() suspended!: boolean;
}
class SmsChoice {
  @IsBoolean() enabled!: boolean;
}
import { schedule } from "./appointments/appointments.service";
import {
  Body,
  ConflictException,
  Header,
  NotFoundException,
} from "@nestjs/common";
import { IsUUID, IsISO8601, Length } from "class-validator";
class AuditFilter {
  @IsOptional() @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) through?: string;
  @IsOptional()
  @IsIn(["REQUEST", "SUCCESS", "FAILED", "DENIED"])
  outcome?: string;
  @IsOptional() @Length(1, 150) target?: string;
  @IsOptional() @IsUUID() actor?: string;
  @IsOptional() @IsUUID() cursor?: string;
}
class Cancellation {
  @IsISO8601({ strict: true }) date!: string;
}
class MoveRequest extends Cancellation {
  @IsISO8601({ strict: true }) previous!: string;
}
class BookingRequest {
  @IsUUID() doctorId!: string;
  @IsISO8601({ strict: true }) date!: string;
}
class Contact {
  @Length(3, 100) contact!: string;
}
class RemoveLink {
  @IsUUID() userId!: string;
}
class AccountLink {
  @IsUUID() patientId!: string;
  @IsUUID() userId!: string;
}
import {
  Controller,
  Post,
  Param,
  ParseUUIDPipe,
  Get,
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  Req,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { PrismaService } from "./prisma/prisma.service";
import { AuditService } from "./audit/audit.service";

const roles: Record<string, string[]> = {
  CASHIER: ["GET billing", "GET patients"],
  LAB: ["visits"],
  RADIOLOGY: ["visits"],
  NURSE: ["visits"],
  RECEPTIONIST: ["visits", "patients", "appointments", "GET doctors"],
  DOCTOR: [
    "pharmacy",
    "visits",
    "GET patients",
    "GET doctors",
    "appointments",
    "medical-records",
  ],
  PHARMACIST: ["inventory", "pharmacy"],
};
@Injectable()
export class Access extends AuthGuard("jwt") {
  constructor(
    private db: PrismaService,
    private audit: AuditService,
  ) {
    super();
  }
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const resource = ctx
      .getClass()
      .name.replace("Controller", "")
      .replace("MedicalRecords", "medical-records")
      .toLowerCase();
    const method = ctx.getHandler().name;
    if (resource === "auth" && method === "login") return true;
    await super.canActivate(ctx);
    const user = await this.db.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        role: true,
        sessionVersion: true,
        suspended: true,
        doctor: { select: { id: true } },
      },
    });
    if (!user || user.suspended || user.sessionVersion !== req.user.version)
      throw new UnauthorizedException();
    req.user = user;
    const permissions = roles[user.role] || [];
    let allowed =
      req.method !== "DELETE" &&
      (user.role === "ADMIN" ||
        (req.method !== "DELETE" &&
          ((resource === "summary" && method === "summary") ||
            permissions.includes(resource) ||
            permissions.includes(req.method + " " + resource))));

    if (
      resource === "summary" &&
      [
        "setConsent",
        "reports",
        "reminders",
        "demographics",
        "bundle",
        "portal",
        "book",
        "cancelBooking",
        "moveBooking",
        "directory",
        "availability",
        "details",
        "contact",
        "medicines",
        "receipts",
      ].includes(method) &&
      user.role === "PATIENT"
    )
      allowed = true;
    if (
      user.role === "CASHIER" &&
      resource === "billing" &&
      ["create", "recordPayment"].includes(method)
    )
      allowed = true;
    if (
      resource === "pharmacy" &&
      method === "visits" &&
      user.role === "PHARMACIST"
    )
      allowed = false;
    if (
      resource === "operations" &&
      user.role === "CASHIER" &&
      ["close", "closeouts"].includes(method)
    )
      allowed = true;
    if (
      resource === "operations" &&
      user.role !== "PATIENT" &&
      ["myLeave", "myShifts", "applyLeave", "myPay"].includes(method)
    )
      allowed = true;
    if (resource === "auth" && method === "changePassword") allowed = true;
    if (resource === "summary" && method === "logout") allowed = true;
    if (
      user.role === "DOCTOR" &&
      ["medical-records", "appointments", "patients"].includes(resource)
    ) {
      const doctorId = user.doctor?.id;
      if (!doctorId) allowed = false;
      else if (method === "create") {
        allowed =
          allowed &&
          req.body.doctorId === doctorId &&
          resource === "medical-records" &&
          typeof req.body.patientId === "string" &&
          !!(await this.db.appointment.findFirst({
            where: {
              doctorId,
              patientId: req.body.patientId,
              status: { in: ["BOOKED", "COMPLETED"] },
            },
          }));
      } else if (req.params.id || req.params.patientId) {
        const id = req.params.id;
        if (resource === "medical-records" && id)
          allowed =
            allowed &&
            !!(await this.db.medicalRecord.findFirst({
              where: { id, doctorId },
            }));
        else
          allowed =
            allowed &&
            !!(await this.db.appointment.findFirst({
              where: {
                doctorId,
                ...(resource === "appointments"
                  ? { id }
                  : { patientId: id || req.params.patientId }),
              },
            }));
      }
    }
    await this.audit.log(
      user.id,
      (allowed ? "REQUEST " : "DENIED ") + resource + "." + method,
      req.params.id || req.params.patientId || resource,
    );
    return allowed;
  }
}
@Controller("dashboard")
export class Summary {
  constructor(
    private db: PrismaService,
    private audit: AuditService,
  ) {}
  @Post("account/:id") async accountState(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: AccountState,
  ) {
    if (req.user.role !== "ADMIN" || id === req.user.id)
      throw new ConflictException("Cannot change this account");
    const result = await this.db.user.updateMany({
      where: { id, suspended: !input.suspended, role: { not: "ADMIN" } },
      data: { suspended: input.suspended, sessionVersion: { increment: 1 } },
    });
    if (!result.count)
      throw new ConflictException("Refresh users or check administrator role");
    return { suspended: input.suspended };
  }
  @Post("logout") logout(@Req() req: any) {
    return this.revoke(req.user.id);
  }
  @Post("revoke/:id") revoke(@Param("id", ParseUUIDPipe) id: string) {
    return this.db.user.update({
      where: { id },
      data: { sessionVersion: { increment: 1 } },
      select: { id: true },
    });
  }
  @Get("activity/:month")
  async activity(@Param("month") month: string) {
    if (!/^[1-9][0-9]{3}-(0[1-9]|1[012])$/.test(month))
      throw new ConflictException("Invalid month");
    const gte = new Date(month + "-01T00:00:00Z"),
      lt = new Date(gte);
    lt.setUTCMonth(lt.getUTCMonth() + 1);
    const createdAt = { gte, lt };
    const [site, visits, admissions, discharges] = await this.db.$transaction(
      [
        this.db.branchIdentity.findUniqueOrThrow({ where: { id: 1 } }),
        this.db.visit.count({ where: { createdAt } }),
        this.db.visitEvent.count({ where: { createdAt, kind: "ADMIT" } }),
        this.db.visitEvent.count({ where: { createdAt, kind: "DISCHARGE" } }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return { branch: site.code, month, visits, admissions, discharges };
  }
  @Get("operations") async operations() {
    const [visits, accounts, stock] = await Promise.all([
      this.db.visit.groupBy({
        by: ["status"],
        orderBy: { status: "asc" },
        _count: true,
      }),
      this.db.bill.groupBy({
        by: ["status"],
        orderBy: { status: "asc" },
        _count: true,
        _sum: { totalAmount: true, paidAmount: true },
      }),
      this.db.inventoryItem.findMany({
        where: { stock: { lte: this.db.inventoryItem.fields.lowStockAlert } },
        select: { name: true, stock: true },
      }),
    ]);
    return [
      ...visits.map((v) => ({
        category: "Visits",
        group: v.status,
        count: v._count,
        balance: null,
      })),
      ...accounts.map((a) => ({
        category: "Invoices",
        group: a.status,
        count: a._count,
        balance:
          a.status === "CANCELLED"
            ? null
            : a._sum?.totalAmount?.minus(a._sum?.paidAmount || 0).toFixed(2),
      })),
      ...stock.map((i) => ({
        category: "Low stock",
        group: i.name,
        count: i.stock,
        balance: null,
      })),
    ];
  }
  @Post("links") async link(@Body() data: AccountLink) {
    try {
      return await this.db.$transaction(async (tx) => {
        const account = await tx.user.updateMany({
          where: { id: data.userId, role: "PATIENT", suspended: false },
          data: { sessionVersion: { increment: 1 } },
        });
        if (!account.count)
          throw new ConflictException("Select an active patient account");
        const linked = await tx.patient.updateMany({
          where: { id: data.patientId, accountId: null },
          data: { accountId: data.userId, smsOptIn: false },
        });
        if (!linked.count)
          throw new ConflictException("Patient missing or already linked");
        return { id: data.patientId, count: linked.count };
      });
    } catch (error: any) {
      if (error.code === "P2002")
        throw new ConflictException("Account already linked");
      throw error;
    }
  }
  @Post("links/:id/remove") async unlink(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: RemoveLink,
  ) {
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.updateMany({
        where: { id: input.userId, role: "PATIENT" },
        data: { sessionVersion: { increment: 1 } },
      });
      if (!user.count) throw new ConflictException("Check patient account");
      const removed = await tx.patient.updateMany({
        where: { id, accountId: input.userId },
        data: { accountId: null, smsOptIn: false },
      });
      if (!removed.count)
        throw new ConflictException("Link changed. Refresh before removing.");
      return { id };
    });
  }
  @Get("links") links() {
    return this.db.patient.findMany({
      where: { accountId: { not: null } },
      select: {
        id: true,
        recordNumber: true,
        name: true,
        accountId: true,
        account: { select: { email: true } },
      },
    });
  }

  @Get("demographics")
  @Header("Content-Type", "application/fhir+json")
  @Header("Cache-Control", "no-store")
  async demographics(@Req() req: any) {
    const person = await this.db.patient.findUnique({
      where: { accountId: req.user.id },
      select: {
        id: true,
        name: true,
        gender: true,
        contact: true,
        birthDate: true,
        recordNumber: true,
      },
    });
    if (!person) throw new NotFoundException();
    const gender: Record<string, string> = {
      m: "male",
      f: "female",
      male: "male",
      female: "female",
      other: "other",
    };
    return {
      resourceType: "Patient",
      id: person.id,
      identifier: [{ value: String(person.recordNumber) }],
      birthDate: person.birthDate?.toISOString().slice(0, 10),
      name: [{ text: person.name }],
      telecom: [{ value: person.contact }],
      gender: gender[person.gender.trim().toLowerCase()] || "unknown",
    };
  }
  @Get("bundle")
  @Header("Content-Type", "application/fhir+json")
  @Header("Cache-Control", "no-store")
  async bundle(@Req() req: any) {
    if (req.user.role !== "PATIENT") throw new UnauthorizedException();
    const patient = await this.demographics(req);
    const reports = await this.db.releasedReport.findMany({
      where: { visit: { patient: { id: patient.id, accountId: req.user.id } } },
      select: {
        id: true,
        revision: true,
        revisedAt: true,
        summary: true,
        createdAt: true,
        event: { select: { kind: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const fullUrl = "urn:uuid:" + patient.id;
    return {
      resourceType: "Bundle",
      type: "collection",
      timestamp: new Date().toISOString(),
      entry: [
        { fullUrl, resource: patient },
        ...reports.map((r) => ({
          fullUrl: "urn:uuid:" + r.id,
          resource: {
            resourceType: "DocumentReference",
            meta: { versionId: String(r.revision) },
            id: r.id,
            status: "current",
            subject: { reference: fullUrl },
            date: (r.revisedAt ?? r.createdAt).toISOString(),
            type: {
              text:
                r.event.kind === "DISCHARGE"
                  ? "Discharge instructions"
                  : r.event.kind === "LAB_REVIEW"
                    ? "Laboratory summary"
                    : "Imaging summary",
            },
            content: [
              {
                attachment: {
                  contentType: "text/plain; charset=utf-8",
                  data: Buffer.from(r.summary, "utf8").toString("base64"),
                },
              },
            ],
          },
        })),
      ],
    };
  }
  @Get("reports") async reports(@Req() req: any) {
    const rows = await this.db.releasedReport.findMany({
      where: { visit: { patient: { accountId: req.user.id } } },
      select: {
        id: true,
        revision: true,
        revisedAt: true,
        createdAt: true,
        event: { select: { kind: true } },
        summary: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      date: r.revisedAt ?? r.createdAt,
      revision: r.revision,
      department:
        r.event.kind === "DISCHARGE"
          ? "Discharge"
          : r.event.kind === "LAB_REVIEW"
            ? "Laboratory"
            : "Imaging",
      summary: r.summary,
    }));
  }
  @Get("reminders") async reminders(@Req() req: any) {
    return this.db.appointment.findMany({
      where: {
        patient: { accountId: req.user.id },
        status: "BOOKED",
        date: { gte: new Date(), lte: new Date(Date.now() + 7 * 86400000) },
      },
      select: {
        id: true,
        date: true,
        duration: true,
        doctor: { select: { user: { select: { name: true } } } },
      },
      orderBy: { date: "asc" },
    });
  }
  @Get("availability/:id")
  async availability(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) doctorId: string,
  ) {
    if (req.user.role !== "PATIENT") throw new UnauthorizedException();
    const patient = await this.db.patient.findUnique({
      where: { accountId: req.user.id },
      select: { id: true },
    });
    const doctor = await this.db.doctor.findFirst({
      where: { id: doctorId, user: { suspended: false } },
      select: { userId: true },
    });
    if (!patient || !doctor) throw new NotFoundException();
    const now = new Date(),
      end = new Date(+now + 14 * 86400000),
      interval = 1800000;
    const window = {
      starts: { lt: end },
      ends: { gt: now },
      userId: doctor.userId,
    };
    const [shifts, leave, occupied] = await this.db.$transaction([
      this.db.shift.findMany({ where: window, orderBy: { starts: "asc" } }),
      this.db.staffLeave.findMany({ where: { ...window, status: "APPROVED" } }),
      this.db.appointment.findMany({
        where: {
          status: "BOOKED",
          OR: [{ doctorId }, { patientId: patient.id }],
          date: { gt: new Date(+now - 86400000), lt: end },
        },
        select: { date: true, duration: true },
      }),
    ]);
    const slots: string[] = [];
    for (const shift of shifts) {
      const start = +shift.starts;
      for (
        let t =
          start +
          Math.max(0, Math.floor((+now - start) / interval) + 1) * interval;
        t + interval <= Math.min(+shift.ends, +end);
        t += interval
      ) {
        if (
          leave.some((l) => +l.starts < t + interval && +l.ends > t) ||
          occupied.some(
            (a) => +a.date < t + interval && +a.date + a.duration * 60000 > t,
          )
        )
          continue;
        slots.push(new Date(t).toISOString());
        if (slots.length === 24) return slots;
      }
    }
    return slots;
  }
  @Get("directory") directory() {
    return this.db.doctor.findMany({
      select: {
        id: true,
        specialization: true,
        user: { select: { name: true } },
      },
    });
  }
  @Post("portal/:id/move") async moveBooking(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: MoveRequest,
  ) {
    if (req.user.role !== "PATIENT") throw new UnauthorizedException();
    const date = new Date(input.date),
      previous = new Date(input.previous);
    if (+date <= Date.now() || +date === +previous)
      throw new ConflictException("Choose a different future time");
    const moved = await schedule(this.db, {
      id,
      date,
      owner: { accountId: req.user.id, date: previous },
    });
    return { id: moved.id, date: moved.date };
  }
  @Post("portal/:id/cancel")
  async cancelBooking(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: Cancellation,
  ) {
    if (req.user.role !== "PATIENT") throw new UnauthorizedException();
    const result = await this.db.appointment.updateMany({
      where: {
        id,
        patient: { accountId: req.user.id },
        status: "BOOKED",
        date: { equals: new Date(input.date), gt: new Date() },
      },
      data: { status: "CANCELLED" },
    });
    if (!result.count)
      throw new ConflictException(
        "Appointment changed or unavailable. Refresh and check your bookings.",
      );
    return { status: "CANCELLED" };
  }
  @Post("portal") async book(@Req() req: any, @Body() data: BookingRequest) {
    const patient = await this.db.patient.findUniqueOrThrow({
      where: { accountId: req.user.id },
    });
    const date = new Date(data.date);
    if (+date <= Date.now())
      throw new ConflictException("Choose a future appointment");
    const booking = await schedule(this.db, {
      doctorId: data.doctorId,
      patientId: patient.id,
      date,
    });
    return { id: booking.id, date: booking.date };
  }
  @Post("contact") contact(@Req() req: any, @Body() data: Contact) {
    return this.db.patient.update({
      where: { accountId: req.user.id },
      data: { contact: data.contact },
      select: { contact: true },
    });
  }
  @Post("sms") async setConsent(@Req() req: any, @Body() choice: SmsChoice) {
    if (req.user.role !== "PATIENT") throw new UnauthorizedException();
    return this.db.patient.update({
      where: { accountId: req.user.id },
      data: {
        smsOptIn: choice.enabled,
        consentEvents: {
          create: { actorId: req.user.id, enabled: choice.enabled },
        },
      },
      select: { smsOptIn: true },
    });
  }
  @Post("previews/:id/send") sendReminder(
    @Req() req: any,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Cancellation,
  ) {
    if (req.user.role !== "ADMIN") throw new UnauthorizedException();
    return dispatch(this.db, id, req.user.id, new Date(body.date));
  }
  @Get("previews") async previews() {
    const now = new Date();
    const rows = await this.db.appointment.findMany({
      where: {
        status: "BOOKED",
        date: { gte: now, lt: new Date(+now + 86400000) },
        patient: { smsOptIn: true, accountId: { not: null } },
      },
      select: {
        id: true,
        date: true,
        reminderAttempt: { select: { state: true } },
        patient: { select: { contact: true } },
      },
      orderBy: { date: "asc" },
    });
    return rows.map((r) => ({
      id: r.id,
      destination: "••••" + r.patient.contact.slice(-3),
      date: r.date,
      preview: message,
      delivery:
        r.reminderAttempt?.state ?? (gateway() ? "Ready" : "Preview only"),
    }));
  }
  @Get("contact") async details(@Req() req: any) {
    return this.db.patient.findMany({
      where: { accountId: req.user.id },
      select: {
        contact: true,
        smsOptIn: true,
        consentEvents: {
          where: { actorId: req.user.id },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
          select: { createdAt: true, enabled: true },
        },
      },
    });
  }
  @Get("medicines") async medicines(@Req() req: any) {
    const orders = await this.db.prescription.findMany({
      where: { visit: { patient: { accountId: req.user.id } } },
      select: {
        id: true,
        item: { select: { name: true } },
        directions: true,
        quantity: true,
        remaining: true,
        stoppedAt: true,
      },
    });
    return orders.map((r) => ({
      ...r,
      remaining: r.stoppedAt ? 0 : r.remaining,
      status: r.stoppedAt ? "Stopped" : r.remaining ? "Open" : "Filled",
    }));
  }
  @Get("receipts") receipts(@Req() req: any) {
    return this.db.payment.findMany({
      where: { bill: { patient: { accountId: req.user.id } } },
      select: { id: true, billId: true, amount: true, createdAt: true },
    });
  }
  @Get("portal") async portal(@Req() req: any) {
    const patient = await this.db.patient.findUnique({
      where: { accountId: req.user.id },
      select: {
        appointments: {
          select: {
            id: true,
            date: true,
            status: true,
            doctor: { select: { user: { select: { name: true } } } },
          },
        },
        bills: {
          select: {
            createdAt: true,
            totalAmount: true,
            paidAmount: true,
            status: true,
          },
        },
      },
    });
    if (!patient) return [];
    return [
      ...patient.appointments.map((a) => ({
        id: a.id,
        type: "Appointment",
        date: a.date,
        status: a.status,
        doctor: a.doctor.user.name,
        total: null,
        paid: null,
      })),
      ...patient.bills.map((a) => ({
        type: "Invoice",
        date: a.createdAt,
        status: a.status,
        doctor: null,
        total: a.totalAmount,
        paid: a.paidAmount,
      })),
    ];
  }
  @Get("cashbook") async cashbook() {
    return this.db.$queryRaw<
      Array<{
        day: string;
        cashier: string;
        method: string;
        entries: number;
        net: string;
      }>
    >`
      SELECT to_char(p."createdAt",'YYYY-MM-DD') AS day, u.name AS cashier,
      p.method, count(*)::int AS entries, sum(p.amount)::text AS net
      FROM "Payment" p JOIN "User" u ON u.id=p."cashierId"
      GROUP BY 1,2,3,u.id ORDER BY 1 DESC,2,3
    `;
  }
  @Get("occupancy") async occupancy() {
    return this.db.$queryRaw<
      Array<{
        ward: string;
        beds: number;
        occupied: number;
        maintenance: number;
        available: number;
        occupancyPercent: number | null;
        availableBeds: { room: string; code: string }[];
      }>
    >`
 SELECT b.ward,count(*)::int AS beds,
 coalesce(jsonb_agg(jsonb_build_object('room', b.room, 'code', b.code)
    ORDER BY b.room, b.code) FILTER (WHERE b.serviceable AND v.id IS NULL),
    '[]'::jsonb) AS "availableBeds",
 count(v.id)::int AS occupied,
 (count(*) FILTER(WHERE NOT b.serviceable AND v.id IS NULL))::int AS maintenance,
 (count(*) FILTER(WHERE b.serviceable AND v.id IS NULL))::int AS available,
 round(count(v.id)*100.0/nullif(count(*) FILTER(WHERE b.serviceable OR v.id IS NOT NULL),0),1)::float8 AS "occupancyPercent"
 FROM "Bed" b LEFT JOIN "Visit" v ON v.bed=b.code
 GROUP BY b.ward ORDER BY b.ward
 `;
  }
  @Get("stock-outlook")
  async stockOutlook() {
    const now = new Date(),
      day = 86400000;
    const since = new Date(+now - 28 * day),
      end = new Date(+now + 7 * day);
    return this.db.$queryRaw`
      WITH use_history AS (
        SELECT b."itemId",sum(d.quantity) AS used
        FROM "Dispensing" d JOIN "Batch" b ON b.id=d."batchId"
        WHERE d."createdAt" >= ${since} AND d."createdAt" <= ${now}
        GROUP BY b."itemId"
      ), lots AS (
        SELECT "itemId",sum(quantity) AS available,
          sum(quantity) FILTER (WHERE expiry <= ${end}) AS expiring
        FROM "Batch" WHERE "recalledAt" IS NULL AND expiry > ${now} GROUP BY "itemId"
      )
      SELECT i.name,coalesce(l.available,0)::int AS "usableNow",
        coalesce(l.expiring,0)::int AS "expiringWithinWeek",
        coalesce(u.used,0)::int AS "dispensed28Days",
        ceil(coalesce(u.used,0)/4.0)::int AS "estimatedWeeklyUse",
        greatest(0,ceil(coalesce(u.used,0)/4.0)-coalesce(l.available,0))::int AS "weeklyGapBeforeExpiry"
      FROM "InventoryItem" i LEFT JOIN lots l ON l."itemId"=i.id
      LEFT JOIN use_history u ON u."itemId"=i.id
      ORDER BY "weeklyGapBeforeExpiry" DESC,i.name
    `;
  }
  @Get("forecast") async forecast() {
    const end = new Date();
    end.setUTCHours(0, 0, 0, 0);
    const day = 86400000;
    const visits = await this.db.visit.findMany({
      where: { createdAt: { gte: new Date(+end - 28 * day), lt: end } },
      select: { createdAt: true },
    });
    const daily = Array<number>(28).fill(0);
    for (const { createdAt } of visits) {
      const offset = Math.floor((+createdAt - +end) / day) + 28;
      if (offset >= 0 && offset < daily.length) daily[offset]++;
    }
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(+end + index * day);
      const counts = [21, 14, 7, 0].map(offset => daily[index + offset]);
      const volume = counts.reduce((sum, count) => sum + count, 0);
      return {
        dateUTC: date.toISOString().slice(0, 10),
        visitsLastFourMatchingWeekdays: volume,
        expectedVisits: Math.round(volume / 4),
        oneWeekAgo: counts[0],
        twoWeeksAgo: counts[1],
        threeWeeksAgo: counts[2],
        fourWeeksAgo: counts[3],
        daysWithVisits: counts.filter(count => count > 0).length,
      };
    });
  }
  @Get("audit") logs(@Query() filter: AuditFilter) {
    return this.audit.getLogs(filter);
  }
  @Get() async summary(@Req() req: any) {
    const role = req.user.role,
      admin = role === "ADMIN";
    const result: Record<string, number | string> = {};
    if (admin || ["DOCTOR", "RECEPTIONIST"].includes(role)) {
      result["Total patients"] = await this.db.patient.count({
        where:
          role === "DOCTOR"
            ? { appointments: { some: { doctor: { userId: req.user.id } } } }
            : {},
      });
      result["Pending appointments"] = await this.db.appointment.count({
        where: {
          status: "BOOKED",
          ...(role === "DOCTOR" ? { doctor: { userId: req.user.id } } : {}),
        },
      });
    }
    if (admin || role === "DOCTOR")
      result["Medical records"] = await this.db.medicalRecord.count({
        where: role === "DOCTOR" ? { doctor: { userId: req.user.id } } : {},
      });
    if (admin || role === "PHARMACIST")
      result["Low stock"] = await this.db.inventoryItem.count({
        where: { stock: { lte: this.db.inventoryItem.fields.lowStockAlert } },
      });
    if (admin) {
      const totals = await this.db.bill.aggregate({
        _sum: { totalAmount: true, paidAmount: true },
        where: { status: { not: "CANCELLED" } },
      });
      result["Billed"] = String(totals._sum.totalAmount || 0);
      result["Collected"] = String(totals._sum.paidAmount || 0);
    }
    return result;
  }
}
