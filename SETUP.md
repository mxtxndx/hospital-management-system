# HMS Project - Setup Guide

## Prerequisites Installation

### 1. Install Node.js and npm

**Windows:**
- Download from https://nodejs.org (LTS version recommended - 18.x or higher)
- Run the installer and follow the steps
- Verify installation:
  ```powershell
  node --version
  npm --version
  ```

### 2. Install Docker and Docker Compose

**Windows:**
- Download Docker Desktop from https://www.docker.com/products/docker-desktop
- Run installer and follow instructions
- Verify installation:
  ```powershell
  docker --version
  docker-compose --version
  ```

## Project Setup Steps

### Step 1: Initialize the Project

```powershell
cd c:\Users\matanda\Downloads\hms-project
npm install
```

This installs all dependencies for:
- Backend (NestJS)
- Frontend (React + Vite)
- Shared types package

### Step 2: Set Up Environment Files

Create `.env.local` in the `backend` folder with:

```env
DATABASE_URL=postgresql://hms_user:hms_password@localhost:5432/hms_db
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
JWT_EXPIRATION=24h
NODE_ENV=development
PORT=3000
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=52428800
```

Create `.env.local` in the `frontend` folder with:

```env
VITE_API_BASE_URL=http://localhost:3000
VITE_APP_NAME=HMS
```

### Step 3: Start PostgreSQL with Docker

```powershell
npm run docker:up
```

This starts:
- PostgreSQL on port 5432
- pgAdmin on port 5050 (admin@hms.local / admin)

### Step 4: Set Up Database

```powershell
cd backend
npm run prisma:generate
npm run prisma:migrate
```

This creates the database schema and tables.

### Step 5: Start Development Servers

**Terminal 1 - Backend:**
```powershell
cd c:\Users\matanda\Downloads\hms-project
npm run backend:dev
# Server runs on http://localhost:3000
```

**Terminal 2 - Frontend:**
```powershell
cd c:\Users\matanda\Downloads\hms-project
npm run frontend:dev
# App runs on http://localhost:5173
```

## Project Structure Overview

```
hms-project/
├── backend/           # NestJS backend
├── frontend/          # React + Vite frontend
├── shared/            # Shared types
├── docker-compose.yml # PostgreSQL + pgAdmin setup
├── package.json       # Root monorepo config
└── README.md          # Full documentation
```

## What's Been Set Up

### Backend (NestJS)
✅ Prisma ORM with PostgreSQL schema
✅ JWT authentication with Passport
✅ RBAC guards for role-based access
✅ Users module with CRUD
✅ Patients module with pagination
✅ Audit logging service
✅ Placeholder modules for:
  - Doctors
  - Appointments
  - Medical Records
  - Billing
  - Inventory

### Frontend (React + Chakra UI)
✅ Vite dev server configured
✅ Axios API client with interceptors
✅ Chakra UI theme setup
✅ React Router configured
✅ TypeScript strict mode
✅ Placeholder pages for:
  - Dashboard
  - Login

### Infrastructure
✅ Docker Compose with PostgreSQL + pgAdmin
✅ Root npm workspace configuration
✅ Shared TypeScript types
✅ Environment file templates
✅ ESLint configuration

## Next Steps

After completing the above setup:

1. **Test the backend:**
   - Login: `POST http://localhost:3000/auth/login`
   - Create patient: `POST http://localhost:3000/patients`
   - Use Postman or VS Code REST Client

2. **Build the frontend:**
   - Create login page component
   - Implement patient registration form
   - Build dashboard with role-based views

3. **Expand modules:**
   - Implement full Appointments module
   - Build Medical Records with file uploads
   - Create Billing system with invoices
   - Set up Inventory management

4. **Add testing:**
   - Write Jest tests for services
   - Add integration tests with Supertest
   - Configure code coverage

## Troubleshooting

### npm not found
- Install Node.js from https://nodejs.org
- Restart terminal after installation

### Docker issues
- Install Docker Desktop from https://www.docker.com/products/docker-desktop
- On Windows, enable WSL 2 backend

### Database connection errors
```powershell
# Check if PostgreSQL is running
docker ps

# View logs
docker-compose logs postgres

# Reset database
docker-compose down -v
docker-compose up -d
```

## Useful Commands

```powershell
# Install all dependencies
npm install

# Start PostgreSQL
npm run docker:up

# Stop PostgreSQL
npm run docker:down

# Run backend dev server
npm run backend:dev

# Run frontend dev server
npm run frontend:dev

# Build for production
npm run backend:build
npm run frontend:build

# Access database studio
npm run backend:prisma:studio

# Run tests
npm test --workspace=backend
```

---

**Questions?** Check the main [README.md](./README.md) or [Copilot Instructions](./.github/copilot-instructions.md) for detailed guidance.
