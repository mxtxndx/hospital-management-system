# HMS Project - Copilot Instructions

For every frontend change, follow [Wardline frontend rules](../frontend/AGENTS.md) and the [brand kit](../docs/Wardline-Brand-Kit.pdf). Run the Wardline browser checks before submitting.

## Project Overview
Hospital Management System (HMS) - A monorepo project with:
- **Backend**: NestJS + Prisma + PostgreSQL
- **Frontend**: React + TypeScript + Vite + Chakra UI
- **Authentication**: JWT with RBAC (roles: admin, doctor, receptionist, pharmacist, patient)
- **Security**: bcrypt password hashing, audit logging, file attachments with checksums

## Setup Checklist

- [ ] Initialize Node.js dependencies (npm install in root)
- [ ] Set up backend NestJS project
- [ ] Set up frontend React/Vite project
- [ ] Create shared types package
- [ ] Configure PostgreSQL and Docker Compose
- [ ] Set up Prisma schema and migrations
- [ ] Implement authentication module (JWT + RBAC)
- [ ] Build core modules (Patients, Appointments, Doctors, Records, Billing, Inventory)
- [ ] Configure frontend routing and layout
- [ ] Create Chakra UI theme and components
- [ ] Test integration and security
- [ ] Documentation complete

## Key Features
- RBAC with 5 roles (Admin, Doctor, Nurse/Receptionist, Pharmacist, Patient)
- Patient registration and management
- Appointment scheduling with conflict detection
- Medical record creation with file attachments
- Billing and payment tracking
- Inventory management with stock alerts
- Audit logging for all critical actions
- Secure file uploads with checksum validation

## Tech Stack
- **Backend**: NestJS, Prisma, PostgreSQL, JWT, bcrypt
- **Frontend**: React, TypeScript, Vite, Chakra UI, Axios
- **DevOps**: Docker Compose, pgAdmin
- **Testing**: Jest, Supertest (planned)

## Development Workflow
1. Run `npm install` in root (installs all workspace dependencies)
2. Start PostgreSQL: `npm run docker:up`
3. Run migrations: `npm run backend:migrate`
4. Start backend: `npm run backend:dev` (port 3000)
5. Start frontend: `npm run frontend:dev` (port 5173)

## Code Standards
- Use TypeScript strictly
- Implement proper error handling
- Add JSDoc comments for complex functions
- Follow REST conventions in API design
- Security first: validate all inputs, use prepared statements (Prisma)
- Audit log all sensitive operations (create/update/delete user data)
