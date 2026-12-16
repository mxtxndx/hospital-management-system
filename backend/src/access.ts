import {
  Controller,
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
  RECEPTIONIST: ["patients", "appointments", "GET doctors"],
  DOCTOR: ["GET patients", "GET doctors", "appointments", "medical-records"],
  PHARMACIST: ["inventory"],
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
      select: { id: true, role: true },
    });
    if (!user) throw new UnauthorizedException();
    req.user = user;
    const permissions = roles[user.role] || [];
    const allowed =
      req.method !== "DELETE" &&
      (user.role === "ADMIN" ||
        (req.method !== "DELETE" &&
          ((resource === "summary" && method === "summary") ||
            permissions.includes(resource) ||
            permissions.includes(req.method + " " + resource))));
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
  @Get("audit") logs() {
    return this.audit.getLogs(0, 100);
  }
  @Get() async summary(@Req() req: any) {
    const role = req.user.role,
      admin = role === "ADMIN";
    const result: Record<string, number | string> = {};
    if (admin || ["DOCTOR", "RECEPTIONIST"].includes(role)) {
      result["Total patients"] = await this.db.patient.count();
      result["Pending appointments"] = await this.db.appointment.count({
        where: { status: "BOOKED" },
      });
    }
    if (admin || role === "DOCTOR")
      result["Medical records"] = await this.db.medicalRecord.count();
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
