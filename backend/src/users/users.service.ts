import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async rotatePassword(
    id: string,
    sessionVersion: number,
    passwordHash: string,
  ) {
    return this.prisma.user.updateMany({
      where: { id, sessionVersion },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });
  }
  async consumeCode(id: string, counter: number) {
    const result = await this.prisma.user.updateMany({
      where: { id, otpCounter: { lt: counter } },
      data: { otpCounter: counter },
    });
    return result.count === 1;
  }
  async create(data: any) {
    return this.prisma.user.create({
      data,
    });
  }

  async findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        suspended: true,
      },
    });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async update(id: string, data: any) {
    return this.prisma.user.update({
      where: { id },
      data,
    });
  }

  async delete(id: string) {
    return this.prisma.user.delete({
      where: { id },
    });
  }
}
