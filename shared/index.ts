/**
 * Shared Types for HMS Frontend and Backend
 */

export enum UserRole {
  ADMIN = 'ADMIN',
  DOCTOR = 'DOCTOR',
  RECEPTIONIST = 'RECEPTIONIST',
  PHARMACIST = 'PHARMACIST',
  PATIENT = 'PATIENT',
}

export enum AppointmentStatus {
  BOOKED = 'BOOKED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
}

export enum BillStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
}

export interface IUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface IPatient {
  id: string;
  name: string;
  age: number;
  gender: string;
  contact: string;
  medicalHistory?: string;
  createdAt: Date;
}

export interface IDoctor {
  id: string;
  userId: string;
  user: IUser;
  specialization: string;
  createdAt: Date;
}

export interface IAppointment {
  id: string;
  patientId: string;
  patient: IPatient;
  doctorId: string;
  doctor: IDoctor;
  date: Date;
  status: AppointmentStatus;
  notes?: string;
  createdAt: Date;
}

export interface IMedicalRecord {
  id: string;
  patientId: string;
  patient: IPatient;
  doctorId: string;
  doctor: IDoctor;
  diagnosis: string;
  prescription: string;
  attachments: IAttachment[];
  createdAt: Date;
}

export interface IAttachment {
  id: string;
  recordId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  checksum: string;
  uploadedBy: string;
  uploadedAt: Date;
}

export interface IInventoryItem {
  id: string;
  name: string;
  stock: number;
  lowStockAlert: number;
  createdAt: Date;
}

export interface IBill {
  id: string;
  patientId: string;
  patient: IPatient;
  totalAmount: number;
  paidAmount: number;
  status: BillStatus;
  items: IBillItem[];
  createdAt: Date;
}

export interface IBillItem {
  id: string;
  billId: string;
  description: string;
  amount: number;
  itemId?: string;
}

export interface IAuditLog {
  id: string;
  userId: string;
  action: string;
  targetId: string;
  meta?: Record<string, any>;
  createdAt: Date;
}

export interface IAuthResponse {
  access_token: string;
  user: IUser;
}

export interface ILoginRequest {
  email: string;
  password: string;
}
