import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(userId: string, action: string, targetId: string, meta?: any) {
    return this.prisma.auditLog.create({
      data: { userId, action, targetId, meta },
    });
  }

  async getLogs(skip = 0, take = 10) {
    return this.prisma.auditLog.findMany({
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    });
  }
}
