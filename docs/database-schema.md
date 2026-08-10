# Database Schema

The Hospital Management System uses PostgreSQL through Prisma. The schema is designed around operational hospital workflows: users and roles, patients, doctors, appointments, consultations, billing, inventory, attachments, and audit logs.

## Entity Relationship Diagram

```mermaid
erDiagram
  User {
    string id PK
    string name
    string email UK
    UserRole role
    string passwordHash
    datetime createdAt
    datetime updatedAt
  }

  Patient {
    string id PK
    string name
    int age
    string gender
    string contact
    string medicalHistory
    datetime createdAt
    datetime updatedAt
  }

  Doctor {
    string id PK
    string userId UK,FK
    string specialization
    datetime createdAt
    datetime updatedAt
  }

  Appointment {
    string id PK
    string patientId FK
    string doctorId FK
    datetime date
    AppointmentStatus status
    string notes
    datetime createdAt
    datetime updatedAt
  }

  MedicalRecord {
    string id PK
    string patientId FK
    string doctorId FK
    string diagnosis
    string prescription
    datetime createdAt
    datetime updatedAt
  }

  Attachment {
    string id PK
    string recordId FK
    string filename
    string originalName
    string mimeType
    bigint size
    string checksum
    string uploadedBy FK
    datetime uploadedAt
  }

  InventoryItem {
    string id PK
    string name UK
    int stock
    int lowStockAlert
    datetime createdAt
    datetime updatedAt
  }

  Bill {
    string id PK
    string patientId FK
    float totalAmount
    float paidAmount
    BillStatus status
    datetime createdAt
    datetime updatedAt
  }

  BillItem {
    string id PK
    string billId FK
    string itemId FK
    string description
    float amount
    datetime createdAt
  }

  AuditLog {
    string id PK
    string userId FK
    string action
    string targetId
    json meta
    datetime createdAt
  }

  User ||--o| Doctor : "doctor profile"
  User ||--o{ AuditLog : "performs actions"
  User ||--o{ Attachment : "uploads"
  Patient ||--o{ Appointment : "books"
  Patient ||--o{ MedicalRecord : "has"
  Patient ||--o{ Bill : "receives"
  Doctor ||--o{ Appointment : "attends"
  Doctor ||--o{ MedicalRecord : "writes"
  MedicalRecord ||--o{ Attachment : "contains"
  Bill ||--o{ BillItem : "contains"
  InventoryItem ||--o{ BillItem : "can be billed"
```

## Core Design Decisions

- `User.role` supports role-based workflows for admins, doctors, receptionists, pharmacists, and patients.
- `Doctor` is separated from `User` so doctor-specific data can evolve without bloating the general user account model.
- `Appointment` has a uniqueness constraint on `patientId`, `doctorId`, and `date` to reduce double-booking mistakes.
- `MedicalRecord` links patients and doctors directly, keeping diagnosis and prescription history traceable.
- `Attachment` stores file metadata and checksums instead of mixing file details directly into medical records.
- `Bill` and `BillItem` separate invoice-level totals from individual charge lines.
- `InventoryItem` can link to billing line items, which supports pharmacy-stock-aware billing workflows.
- `AuditLog` records user actions against target records, creating a foundation for accountability and compliance-focused review.

## Indexing and Constraints

- `User.email` is unique and indexed for authentication lookup.
- `Patient` is indexed by `name` and `contact` for practical reception/search workflows.
- `Appointment` is indexed by patient, doctor, and date for scheduling queries.
- `Bill.status` is indexed to support payment-status views.
- `AuditLog` is indexed by user, action, and target record for review and investigation.

## Source of Truth

The implemented schema lives in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).
