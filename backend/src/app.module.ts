import { APP_INTERCEPTOR } from "@nestjs/core";
import { Outcomes } from "./audit/outcomes";
import { OperationsController } from "./operations";
import { PharmacyController } from "./pharmacy";
import { VisitsController } from "./visits";
import { APP_GUARD } from "@nestjs/core";
import { Access, Summary } from "./access";
import type { Request, Response, NextFunction } from "express";
import { Module, MiddlewareConsumer, NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { PatientsModule } from "./patients/patients.module";
import { DoctorsModule } from "./doctors/doctors.module";
import { AppointmentsModule } from "./appointments/appointments.module";
import { MedicalRecordsModule } from "./medical-records/medical-records.module";
import { BillingModule } from "./billing/billing.module";
import { InventoryModule } from "./inventory/inventory.module";
import { AuditModule } from "./audit/audit.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env.local",
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    PatientsModule,
    DoctorsModule,
    AppointmentsModule,
    MedicalRecordsModule,
    BillingModule,
    InventoryModule,
    AuditModule,
  ],
  controllers: [
    OperationsController,
    Summary,
    VisitsController,
    PharmacyController,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: Outcomes },
    { provide: APP_GUARD, useClass: Access },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((_req: Request, res: Response, next: NextFunction) => {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        next();
      })
      .forRoutes("*");
  }
}
