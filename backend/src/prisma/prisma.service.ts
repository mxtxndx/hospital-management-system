import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient {
  constructor() {
    super();
  }

  async bindBranch(code: string) {
    if (!/^[a-z][a-z0-9-]{0,47}$/.test(code))
      throw Error("Invalid branch code");
    const identity = await this.branchIdentity.upsert({
      where: { id: 1 },
      create: { id: 1, code },
      update: {},
    });
    if (identity.code !== code)
      throw Error("Database is already assigned to a different branch");
  }
  async onModuleInit() {
    await this.$connect();
    if (process.env.NODE_ENV === "production" && !process.env.HMS_BRANCH)
      throw Error("Set HMS_BRANCH for this database");
    await this.bindBranch(process.env.HMS_BRANCH || "local");
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
