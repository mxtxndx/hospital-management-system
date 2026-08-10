# HMS System Architecture

## High-Level Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Browser / Client                                │
│                    (React + Chakra UI + TypeScript)                     │
│                          Port: 5173                                      │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │
                                   │ HTTP/REST API
                                   │ (Axios with JWT)
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      NestJS Backend Server                              │
│                    (Port: 3000, TypeScript)                             │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ Controllers (HTTP Endpoints)                                     │  │
│  │ ├─ Auth        (register, login)                                │  │
│  │ ├─ Users       (CRUD)                                          │  │
│  │ ├─ Patients    (CRUD, search)                                 │  │
│  │ ├─ Doctors     (list, specialization)                         │  │
│  │ ├─ Appointments(book, list, cancel)                          │  │
│  │ ├─ Medical Records (create, attach files)                   │  │
│  │ ├─ Billing     (generate, payment)                          │  │
│  │ └─ Inventory   (stock, alerts)                              │  │
│  └──────────────────┬───────────────────────────────────────────┘  │
│                     │                                                │
│  ┌──────────────────▼───────────────────────────────────────────┐  │
│  │ Services (Business Logic)                                    │  │
│  │ ├─ AuthService (JWT, bcrypt)                               │  │
│  │ ├─ UsersService                                            │  │
│  │ ├─ PatientsService                                         │  │
│  │ ├─ AppointmentsService (conflict detection)               │  │
│  │ ├─ MedicalRecordsService (attachments)                    │  │
│  │ ├─ BillingService (invoices)                              │  │
│  │ ├─ InventoryService (stock management)                    │  │
│  │ └─ AuditService (logging)                                 │  │
│  └──────────────────┬───────────────────────────────────────────┘  │
│                     │                                                │
│  ┌──────────────────▼───────────────────────────────────────────┐  │
│  │ Middleware & Guards                                          │  │
│  │ ├─ JWT Strategy (authentication)                            │  │
│  │ ├─ Role Guards (RBAC)                                       │  │
│  │ ├─ Validation Pipe (input validation)                       │  │
│  │ └─ CORS middleware                                          │  │
│  └──────────────────┬───────────────────────────────────────────┘  │
│                     │                                                │
│  ┌──────────────────▼───────────────────────────────────────────┐  │
│  │ Prisma ORM (Database Access Layer)                           │  │
│  └──────────────────┬───────────────────────────────────────────┘  │
└─────────────────────┼────────────────────────────────────────────────┘
                      │
                      │ SQL Queries
                      ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    PostgreSQL 16 Database                               │
│                         Port: 5432                                       │
│                                                                          │
│  Tables:                                                                │
│  ├─ users           (System users with roles)                         │
│  ├─ patients        (Patient information)                             │
│  ├─ doctors         (Doctor details & specialization)                │
│  ├─ appointments    (Doctor-Patient bookings)                        │
│  ├─ medical_records (Consultations & prescriptions)                 │
│  ├─ attachments     (File metadata & checksums)                     │
│  ├─ bills           (Invoices & payments)                            │
│  ├─ bill_items      (Line items in bills)                            │
│  ├─ inventory_items (Pharmacy stock)                                │
│  └─ audit_logs      (Activity tracking)                              │
└─────────────────────────────────────────────────────────────────────────┘

                        ┌─────────────────┐
                        │   pgAdmin UI    │
                        │   Port: 5050    │
                        │ (Database GUI)  │
                        └─────────────────┘
```

---

## Authentication & Authorization Flow

```
┌─────────────┐
│ Client      │
│ (Browser)   │
└──────┬──────┘
       │
       │ 1. POST /auth/register
       │    { email, password, name, role }
       ▼
┌─────────────────────┐
│ Auth Controller     │
└─────────┬───────────┘
          │
          │ 2. AuthService.register()
          ▼
┌─────────────────────┐
│ bcrypt.hash()       │ ← Hash password with salt
└─────────┬───────────┘
          │
          │ 3. User.create()
          ▼
┌─────────────────────┐
│ Prisma/Database     │ ← Store user with hashed password
└─────────┬───────────┘
          │
          │ 4. AuthService.login()
          ▼
┌─────────────────────┐
│ JWT.sign()          │ ← Create JWT token with payload
│ payload: {          │   (id, email, role)
│   sub, email, role  │
│ }                   │
└─────────┬───────────┘
          │
          │ 5. Return to Client
          │ { access_token, user }
          ▼
┌─────────────┐
│ Client      │
│ localStorage│ ← Store token
└──────┬──────┘
       │
       │ 6. Next API Request
       │ Authorization: Bearer <TOKEN>
       ▼
┌─────────────────────┐
│ Request Interceptor │ ← Axios adds token to header
└─────────┬───────────┘
          │
          │ 7. JwtStrategy validates token
          ▼
┌─────────────────────┐
│ JWT Verify & Decode │ ← Extract user info from token
└─────────┬───────────┘
          │
          │ 8. Role Guard checks
          │    @UseGuards(RoleGuard('DOCTOR'))
          ▼
┌─────────────────────┐
│ Route Handler       │ ← Execute if authorized
│ (Controller)        │
└─────────────────────┘
```

---

## Module Dependencies

```
┌─────────────────────────────────────────┐
│ AppModule (Root)                        │
├─────────────────────────────────────────┤
│ ├─ PrismaModule                         │
│ ├─ ConfigModule                         │
│ ├─ AuthModule                           │
│ │   ├─ imports: UsersModule, JwtModule │
│ │   └─ provides: JwtStrategy            │
│ ├─ UsersModule                          │
│ │   ├─ imports: PrismaModule            │
│ │   └─ exports: UsersService            │
│ ├─ PatientsModule                       │
│ │   ├─ imports: PrismaModule, AuditMod  │
│ │   └─ provides: PatientsService        │
│ ├─ DoctorsModule                        │
│ ├─ AppointmentsModule                   │
│ ├─ MedicalRecordsModule                 │
│ ├─ BillingModule                        │
│ ├─ InventoryModule                      │
│ └─ AuditModule                          │
│     ├─ imports: PrismaModule            │
│     └─ exports: AuditService            │
└─────────────────────────────────────────┘
```

---

## Frontend Architecture

```
┌──────────────────────────────────────────────────┐
│ React App (src/App.tsx)                          │
│ ├─ Router Setup                                  │
│ │  ├─ PrivateRoute (guards authenticated routes) │
│ │  └─ PublicRoute                                │
│ └─ Providers                                     │
│    ├─ ChakraProvider (UI)                        │
│    └─ AuthContext (state management)             │
└────────────┬─────────────────────────────────────┘
             │
    ┌────────┴────────┐
    ▼                 ▼
┌─────────────┐  ┌──────────────┐
│ Pages       │  │ Components   │
│ ├─ Login    │  │ ├─ NavBar    │
│ ├─ Dashboard│  │ ├─ Forms     │
│ ├─ Patients │  │ ├─ Tables    │
│ ├─ Schedule │  │ ├─ Modals    │
│ ├─ Records  │  │ └─ Cards     │
│ └─ Billing  │  └──────────────┘
└──────┬──────┘
       │
       ▼
┌──────────────────────────────────┐
│ API Services (services/api.ts)   │
│ ├─ authAPI                       │
│ ├─ patientsAPI                   │
│ ├─ doctorsAPI                    │
│ ├─ appointmentsAPI               │
│ ├─ recordsAPI                    │
│ ├─ billingAPI                    │
│ └─ inventoryAPI                  │
└────────────┬─────────────────────┘
             │
       ┌─────▼─────────────────┐
       │ Axios Interceptor     │
       │ ├─ Request: Add JWT   │
       │ └─ Response: Handle   │
       │    errors             │
       └─────┬─────────────────┘
             │
             ▼
    http://localhost:3000
```

---

## Data Flow Example: Create Patient

```
UI (Component)
     │
     │ 1. User fills form & clicks submit
     │    { name, age, gender, contact }
     ▼
Patient Registration Form (React Component)
     │
     │ 2. validate input
     │    handleSubmit()
     ▼
API Service Call
     │ patientsAPI.create(data)
     │
     │ 3. POST /api/patients
     │    Authorization: Bearer <TOKEN>
     ▼
Backend: Patients Controller
     │
     │ 4. @UseGuards(AuthGuard('jwt'), RoleGuard('RECEPTIONIST', 'ADMIN'))
     │    @Post()
     ▼
Backend: Patients Service
     │
     │ 5. validateInput(data)
     │    hashSensitiveData()
     ▼
Backend: Prisma ORM
     │
     │ 6. prisma.patient.create({ data })
     ▼
PostgreSQL: INSERT INTO patients (...)
     │
     │ 7. Return created record
     ▼
Backend: Audit Service
     │
     │ 8. auditLog.create({
     │       userId,
     │       action: 'CREATE_PATIENT',
     │       targetId: patientId,
     │       meta: { ... }
     │    })
     ▼
Response to Client
     │
     │ 9. { id, name, age, gender, ... }
     │    status: 201 Created
     ▼
Frontend: API Service
     │
     │ 10. Promise resolved
     ▼
React Component
     │
     │ 11. Update state, show success
     │     Clear form, redirect
     ▼
UI Updates
     │
     │ 12. Show patient in list
     │     Display confirmation
```

---

## File Storage & Attachment Handling

```
User uploads file
     │
     │ 1. Frontend: FormData + File
     │    POST /api/records/{id}/attachments
     ▼
Backend: Files Controller
     │
     │ 2. @UseInterceptors(FileInterceptor())
     │    Extract file from multipart
     ▼
File Processing Service
     │
     ├─ 3a. Validate file type & size
     │
     ├─ 3b. Generate checksum (SHA256)
     │
     └─ 3c. Store file on disk/cloud
     │     Save to: uploads/
     ▼
Save Metadata to Database
     │ Attachment.create({
     │   recordId,
     │   filename,
     │   originalName,
     │   mimeType,
     │   size,
     │   checksum,    ← Verify integrity
     │   uploadedBy,
     │   uploadedAt
     │ })
     ▼
Return to Client
     │ {
     │   id,
     │   filename,
     │   size,
     │   checksum
     │ }
```

---

## RBAC (Role-Based Access Control)

```
Request comes in
     │
     │ 1. Extract JWT token
     ▼
Verify token & extract role
     │
     │ 2. role = 'DOCTOR'
     ▼
Check required roles for route
     │
     │ @UseGuards(RoleGuard('DOCTOR', 'ADMIN'))
     │ 3. Is user role in required roles?
     ▼
   YES          NO
    │            │
    │            ▼
    │      401 Unauthorized
    │      "User does not have required role"
    │
    ▼
Execute Route Handler
(doctor can view their patients)
```

### Permission Matrix

```
                │ ADMIN │ DOCTOR │ RECEPTIONIST │ PHARMACIST │ PATIENT
────────────────┼───────┼────────┼──────────────┼────────────┼────────
Create User     │   ✓   │   ✗    │      ✗       │     ✗      │   ✗
View All Users  │   ✓   │   ✗    │      ✗       │     ✗      │   ✗
Create Patient  │   ✓   │   ✗    │      ✓       │     ✗      │   ✗
View Patient    │   ✓   │   ✓    │      ✓       │     ✗      │   ✓*
Book Appt       │   ✓   │   ✗    │      ✓       │     ✗      │   ✓
Write Record    │   ✓   │   ✓    │      ✗       │     ✗      │   ✗
View Record     │   ✓   │   ✓    │      ✓       │     ✓      │   ✓*
Create Bill     │   ✓   │   ✗    │      ✓       │     ✗      │   ✗
Manage Stock    │   ✓   │   ✗    │      ✗       │     ✓      │   ✗
View Audit Logs │   ✓   │   ✗    │      ✗       │     ✗      │   ✗

* = only own records
```

---

## Performance Optimizations

```
Database
├─ Indexes on frequently queried fields
│  ├─ users.email
│  ├─ patients.name
│  ├─ appointments.date
│  └─ audit_logs.createdAt
│
├─ Pagination for list endpoints
│  └─ skip & take parameters
│
└─ Selective field loading
   └─ Only include needed relations

Frontend
├─ Lazy loading pages (React.lazy)
├─ Code splitting (Vite)
├─ Image optimization
└─ Request caching (localStorage for tokens)

Backend
├─ Connection pooling (Prisma)
├─ Caching layer (future: Redis)
├─ Batch operations (prisma.transaction)
└─ Eager loading to avoid N+1 queries
```

---

## Deployment Architecture (Future)

```
┌────────────────────────────────────────────┐
│ Docker Container Registry                  │
│ (or GitHub Container Registry)             │
└────────────────────┬───────────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
┌─────────────────┐      ┌──────────────────┐
│ Backend Image   │      │ Frontend Image   │
│ (NestJS)        │      │ (React + Vite)   │
└────────┬────────┘      └────────┬─────────┘
         │                        │
         ├────────────┬───────────┤
         │            │           │
    ┌────▼────┐  ┌────▼────┐  ┌──▼────────┐
    │ Dev     │  │ Staging │  │ Production│
    │ Server  │  │ Server  │  │ Server    │
    └────┬────┘  └────┬────┘  └──┬────────┘
         │            │           │
         └────────────┴───────────┘
                │
                ▼
         ┌──────────────────┐
         │ PostgreSQL       │
         │ (Managed DB)     │
         └──────────────────┘
                │
                ▼
         ┌──────────────────┐
         │ File Storage     │
         │ (S3 / Cloud)     │
         └──────────────────┘
```

---

## Technology Stack Summary

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React 18 | UI framework |
| | TypeScript | Type safety |
| | Vite | Build tool |
| | Chakra UI | Component library |
| | Axios | HTTP client |
| | React Router | Navigation |
| **Backend** | NestJS | Framework |
| | TypeScript | Type safety |
| | Prisma | ORM |
| | JWT + Passport | Authentication |
| | bcrypt | Password hashing |
| | Class Validator | Input validation |
| **Database** | PostgreSQL | Data storage |
| | Prisma Client | Query builder |
| **DevOps** | Docker | Containerization |
| | Docker Compose | Orchestration |
| | pgAdmin | Database UI |

---

This architecture is designed for:
- ✅ **Scalability**: Modular, independent services
- ✅ **Security**: JWT auth, RBAC, encrypted passwords
- ✅ **Maintainability**: Clear separation of concerns
- ✅ **Testability**: Service layer for unit tests
- ✅ **Performance**: Indexed queries, pagination
- ✅ **Compliance**: Audit logging, data protection
