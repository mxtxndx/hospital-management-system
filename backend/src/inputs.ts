import { IsIn, Matches } from "class-validator";
import {
  IsUUID,
  IsInt,
  Min,
  Max,
  Length,
  IsISO8601,
  ValidateIf,
  IsArray,
  ArrayNotEmpty,
  ValidateNested,
  IsNumber,
  IsEnum,
} from "class-validator";
import { Type } from "class-transformer";
import { AppointmentStatus } from "@prisma/client";
export class Status {
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  expectedUpdate?: string;
  @IsEnum(AppointmentStatus) status!: AppointmentStatus;
}
export class Payment {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
}
export class Quantity {
  @IsInt() quantity!: number;
}
export class Adjustment extends Quantity {
  @IsInt() @Min(0) before!: number;
  @Length(3, 300) reason!: string;
}
class Line extends Payment {
  @Length(1, 200) description!: string;
  @ValidateIf((_, v) => v !== undefined) @IsUUID() itemId?: string;
}
class Demographics {
  @ValidateIf((_, v) => v !== undefined)
  @Length(0, 160)
  emergencyContact?: string;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  birthDate?: string;
}
export class CreatePatients extends Demographics {
  @Length(1, 2000) name!: string;
  @ValidateIf((o) => !o.birthDate || o.age !== undefined)
  @IsInt()
  @Min(0)
  @Max(130)
  age?: number;
  @Length(1, 2000) gender!: string;
  @Length(1, 2000) contact!: string;
}
export class UpdatePatients extends Demographics {
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) name?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(130)
  age?: number;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) gender?: string;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) contact?: string;
}
export class CreateAppointments {
  @ValidateIf((_, v) => v !== undefined) @IsUUID() requestId?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(1440)
  duration?: number;
  @IsUUID() patientId!: string;
  @IsUUID() doctorId!: string;
  @IsISO8601({ strict: true }) date!: string;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) notes?: string;
}
export class UpdateAppointments {
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  date?: string;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) notes?: string;
}
export class CreateDoctors {
  @IsUUID() userId!: string;
  @Length(1, 2000) specialization!: string;
}
export class UpdateDoctors {
  @ValidateIf((_, v) => v !== undefined)
  @Length(1, 2000)
  specialization?: string;
}
export class CreateMedicalRecords {
  @IsUUID() patientId!: string;
  @IsUUID() doctorId!: string;
  @Length(1, 2000) diagnosis!: string;
  @Length(1, 2000) prescription!: string;
}
export class UpdateMedicalRecords {
  @Length(3, 500) reason!: string;
  @IsInt() @Min(0) revision!: number;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) diagnosis?: string;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) prescription?: string;
}
export class CreateInventory {
  @Length(1, 2000) name!: string;
  @IsInt() @Min(0) @Max(2147483647) stock!: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  lowStockAlert?: number;
}
export class UpdateInventory {
  @ValidateIf((_, v) => v !== undefined) @Length(1, 2000) name?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  lowStockAlert?: number;
}
export class CreateBilling {
  @IsUUID() patientId!: string;
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => Line)
  items!: Line[];
}
export class UpdateBilling {
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => Line)
  items?: Line[];
}

export class MoveBooking {
  @ValidateIf((_, v) => v !== undefined)
  @IsISO8601({ strict: true })
  expectedUpdate?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(1440)
  duration?: number;
  @IsISO8601({ strict: true }) date!: string;
}

export class Settlement extends Payment {
  @ValidateIf((_, v) => v !== undefined) @IsUUID("4") requestId?: string;
  @IsIn(["CASH", "CARD", "BANK", "MTN", "AIRTEL", "INSURANCE"]) method!: string;
  @ValidateIf((_, v) => v !== undefined) @Length(1, 128) reference?: string;
}
export class Reversal {
  @Length(3, 300) reason!: string;
}
