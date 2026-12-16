import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(userId: string, action: string, targetId: string, meta?: any) {
    return this.prisma.auditLog.create({
      data: { userId, action, targetId, meta },
    });
  }

  async getLogs(
    filter: {
      outcome?: string;
      target?: string;
      cursor?: string;
      actor?: string;
    } = {},
  ) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        action: filter.outcome
          ? { startsWith: filter.outcome + " " }
          : undefined,
        targetId: filter.target,
        userId: filter.actor,
      },
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
      take: 100,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        userId: true,
        user: { select: { name: true } },
        action: true,
        targetId: true,
        createdAt: true,
      },
    });
    return rows.map(({ user, userId, ...r }) => ({
      ...r,
      actor: user.name,
      actorId: userId,
    }));
  }
}
