# 🏥 HMS - Quick Reference Guide

## Essential Commands

```bash
# First Time Setup (run once)
npm install
npm run docker:up
cd backend && npm run prisma:migrate && cd ..

# Daily Development
npm run backend:dev    # Terminal 1
npm run frontend:dev   # Terminal 2

# Useful Commands
npm run docker:down              # Stop databases
npm run backend:build            # Build for production
npm run frontend:build           # Build for production
npm run backend:prisma:studio    # Open database UI
```

## Project Paths

| Component | Location | Port |
|-----------|----------|------|
| Frontend | `http://localhost:5173` | 5173 |
| Backend | `http://localhost:3000` | 3000 |
| PostgreSQL | `localhost:5432` | 5432 |
| pgAdmin | `http://localhost:5050` | 5050 |

## Environment Variables

### Backend (.env.local)
```env
DATABASE_URL=postgresql://hms_user:hms_password@localhost:5432/hms_db
JWT_SECRET=change_this_in_production
JWT_EXPIRATION=24h
PORT=3000
```

### Frontend (.env.local)
```env
VITE_API_BASE_URL=http://localhost:3000
VITE_APP_NAME=HMS
```

## Database Access
- **URL**: postgresql://hms_user:hms_password@localhost:5432/hms_db
- **pgAdmin**: http://localhost:5050
- **User**: admin@hms.local
- **Password**: admin

## API Quick Test

### Create Admin User
```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hms.local",
    "password": "admin123",
    "name": "Admin User",
    "role": "ADMIN"
  }'
```

### Login & Get Token
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hms.local",
    "password": "admin123"
  }'
# Response includes access_token
```

### Create Patient (with token)
```bash
curl -X POST http://localhost:3000/patients \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d '{
    "name": "John Doe",
    "age": 45,
    "gender": "Male",
    "contact": "555-1234"
  }'
```

## File Locations

### Backend Modules
- **Auth**: `backend/src/auth/`
- **Users**: `backend/src/users/`
- **Patients**: `backend/src/patients/`
- **Database Schema**: `backend/prisma/schema.prisma`
- **Config**: `backend/.env.local`

### Frontend
- **Main App**: `frontend/src/App.tsx`
- **API Client**: `frontend/src/services/api.ts`
- **Config**: `frontend/vite.config.ts`
- **Theme**: `frontend/src/theme/theme.ts`

### Shared
- **Types & Enums**: `shared/index.ts`

## Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| `npm: command not found` | Install Node.js from nodejs.org |
| `docker not found` | Install Docker Desktop |
| `Connection refused (5432)` | Run `npm run docker:up` |
| `Port 3000 in use` | Kill process: `npx kill-port 3000` |
| `Port 5173 in use` | Kill process: `npx kill-port 5173` |
| `Database migration error` | Run `npx prisma migrate reset` |

## Useful VS Code Extensions
- ESLint
- Prettier
- Thunder Client (API testing)
- Database Client
- REST Client
- GitLens

## Database Models

| Model | Purpose |
|-------|---------|
| `User` | System users (all roles) |
| `Patient` | Patient profiles |
| `Doctor` | Doctor info + specialization |
| `Appointment` | Booking system |
| `MedicalRecord` | Consultations + prescriptions |
| `Attachment` | File storage metadata |
| `Bill` | Billing system |
| `BillItem` | Line items in bills |
| `InventoryItem` | Pharmacy stock |
| `AuditLog` | Activity tracking |

## User Roles & Permissions

| Role | Can Do |
|------|--------|
| ADMIN | Everything, user management |
| DOCTOR | View appointments, write records, prescribe |
| RECEPTIONIST | Register patients, book appointments, billing |
| PHARMACIST | Manage inventory, process prescriptions |
| PATIENT | View own records, book appointments |

## Next Module to Build

**Recommended Order:**
1. ✅ Auth (done)
2. ✅ Users (done)
3. ✅ Patients (done)
4. → **Appointments** (next - has conflict detection)
5. Medical Records (with file upload)
6. Billing
7. Inventory
8. Dashboard/Reports

## Resources
- 📖 [README.md](./README.md) - Full documentation
- 📋 [SETUP.md](./SETUP.md) - Detailed setup guide
- 📊 [PROJECT-SUMMARY.md](./PROJECT-SUMMARY.md) - Architecture overview
- 🎯 [.github/copilot-instructions.md](./.github/copilot-instructions.md) - Coding standards

## Emergency Commands
```bash
# Reset everything
docker-compose down -v
docker-compose up -d
cd backend && npm run prisma:migrate && cd ..

# Kill stuck processes
npx kill-port 3000 5173 5432

# Clear npm cache
npm cache clean --force

# Reinstall dependencies
rm -r node_modules
npm install
```

---

**Bookmark this file for quick reference during development!** ⭐
