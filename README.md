# Wardline Hospital Management System (HMS)

> Development branch. Use synthetic data. Read [current setup, testing and limitations](FOUNDATION.md) before running the application. The original overview below predates the roadmap migrations.

A modern, secure, and scalable Hospital Management System built with **NestJS**, **React**, **TypeScript**, **Prisma**, and **PostgreSQL**.

## Wardline frontend design

[**Open the Wardline Brand Kit 1.0 (PDF)**](docs/Wardline-Brand-Kit.pdf) · [Frontend contribution rules](frontend/AGENTS.md) · [Design tokens](frontend/src/theme/tokens.css)

All frontend changes follow Wardline’s Clinical Glass design system. Use the official logos, locally hosted Outfit, shared theme tokens and labelled outline icons. Reserve glass for navigation and summary surfaces. Keep clinical data, forms and alerts opaque in both themes.

![Wardline sign-in screen in the light theme](docs/screenshots/wardline-login.png)

Before submitting a frontend change, run the following from the repository root after installing dependencies and the Playwright browser.

```sh
cd frontend
npx playwright test wardline.spec.ts
```

The local configuration defaults to Microsoft Edge. Set `HMS_BROWSER=chromium` to use Playwright Chromium as GitHub Actions does. The [HMS verification workflow](.github/workflows/hms.yml) runs these checks alongside the full browser suite. Include desktop and mobile examples with synthetic data for visual changes.

## Engineering Evidence

This repository is intended to show full-stack/backend engineering depth, not just a UI concept:

- **10 PostgreSQL/Prisma models** covering users, patients, doctors, appointments, medical records, attachments, billing, inventory, bill items, and audit logs.
- **5 user roles** modeled through RBAC: Admin, Doctor, Receptionist, Pharmacist, and Patient.
- **NestJS backend modules** for auth, users, patients, doctors, appointments, medical records, billing, inventory, audit logging, and Prisma data access.
- **React + TypeScript frontend** with authenticated layout, dashboard flow, API service layer, and typed application models.
- **Operational documentation** included in `ARCHITECTURE.md`, `SETUP.md`, `PROJECT-SUMMARY.md`, `QUICK-REFERENCE.md`, and `INDEX.md`.
- **Database schema documentation** with an ER diagram and design notes in [`docs/database-schema.md`](docs/database-schema.md).
- **Safe public setup pattern** using `.env.example` files while keeping local `.env.local` files out of Git.

## 🏥 Features

- **Multi-role Access Control** (RBAC): Admin, Doctor, Receptionist, Pharmacist, Patient
- **Patient Management**: Registration, profiles, medical history
- **Appointment Scheduling**: Doctor availability, conflict detection
- **Medical Records**: Consultations, diagnoses, prescriptions with file attachments
- **Billing System**: Invoice generation, payment tracking
- **Inventory Management**: Pharmacy stock tracking with low-stock alerts
- **Audit Logging**: Track all critical actions for compliance
- **Secure File Uploads**: Checksum validation, metadata storage
- **JWT Authentication**: Secure token-based authentication
- **Responsive Design**: Mobile-friendly Chakra UI components

## 🛠️ Tech Stack

### Backend
- **Framework**: NestJS with TypeScript
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Authentication**: JWT with Passport
- **Password Hashing**: bcrypt
- **Validation**: class-validator

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **UI Library**: Chakra UI
- **HTTP Client**: Axios
- **Routing**: React Router

### DevOps
- **Containerization**: Docker
- **Database Admin**: pgAdmin
- **Package Manager**: npm (monorepo with workspaces)

## 📋 Prerequisites

- Node.js 18+ 
- Docker & Docker Compose
- PostgreSQL 14+ (or use Docker)

## 🚀 Quick Start

### 1. Clone and Install Dependencies

```bash
cd hms-project
npm install
```

### 2. Set Up Environment Variables

Create `.env.local` files in the backend and frontend directories:

**Backend (`backend/.env.local`):**
```bash
DATABASE_URL=postgresql://hms_user:hms_password@localhost:5432/hms_db
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
JWT_EXPIRATION=24h
NODE_ENV=development
PORT=3000
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=52428800
```

**Frontend (`frontend/.env.local`):**
```bash
VITE_API_BASE_URL=http://localhost:3000
VITE_APP_NAME=HMS
```

### 3. Start PostgreSQL

```bash
npm run docker:up
```

This starts PostgreSQL and pgAdmin:
- **Database**: localhost:5432
- **pgAdmin**: http://localhost:5050 (admin@hms.local / admin)

### 4. Run Prisma Migrations

```bash
cd backend
npm run prisma:generate
npm run prisma:migrate
```

### 5. Start Development Servers

In separate terminals:

```bash
# Terminal 1: Backend
npm run backend:dev
# Server runs on http://localhost:3000

# Terminal 2: Frontend
npm run frontend:dev
# App runs on http://localhost:5173
```

## 📁 Project Structure

```
hms-project/
├── backend/                    # NestJS backend
│   ├── src/
│   │   ├── auth/              # JWT authentication
│   │   ├── users/             # User management
│   │   ├── patients/          # Patient module
│   │   ├── doctors/           # Doctor module
│   │   ├── appointments/      # Appointment scheduling
│   │   ├── medical-records/   # Medical records & consultations
│   │   ├── billing/           # Billing & payments
│   │   ├── inventory/         # Pharmacy inventory
│   │   ├── audit/             # Audit logging
│   │   ├── prisma/            # Prisma service
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── prisma/
│   │   └── schema.prisma      # Database schema
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                   # React + Vite frontend
│   ├── src/
│   │   ├── components/        # Reusable React components
│   │   ├── pages/             # Page components
│   │   ├── services/          # API services
│   │   ├── hooks/             # Custom React hooks
│   │   ├── store/             # State management
│   │   ├── types/             # TypeScript types
│   │   ├── theme/             # Chakra UI theme
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── public/
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── shared/                     # Shared types
│   ├── index.ts               # Shared interfaces & enums
│   └── package.json
│
├── .github/
│   └── copilot-instructions.md
├── docker-compose.yml         # Docker development setup
├── package.json               # Root monorepo config
└── README.md
```

## 🔐 Authentication & Authorization

- **JWT Tokens**: Access tokens issued on login, stored securely
- **Password Security**: bcrypt hashing with salt rounds
- **Role-based Guards**: Route protection based on user roles
- **Audit Trail**: All sensitive operations logged

### User Roles

| Role | Permissions |
|------|------------|
| **ADMIN** | Full system access, user management, system settings |
| **DOCTOR** | View/create appointments, write medical records, prescribe |
| **RECEPTIONIST** | Register patients, manage appointments, billing |
| **PHARMACIST** | Manage inventory, process prescriptions |
| **PATIENT** | View own records, book appointments, pay bills |

## 🔌 API Endpoints (Examples)

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user

### Patients
- `POST /api/patients` - Create patient
- `GET /api/patients` - List patients (paginated)
- `GET /api/patients/:id` - Get patient details
- `PUT /api/patients/:id` - Update patient

### Appointments
- `POST /api/appointments` - Book appointment
- `GET /api/appointments` - List appointments
- `PATCH /api/appointments/:id` - Update status

### Medical Records
- `POST /api/records` - Create medical record
- `POST /api/records/:id/attachments` - Upload attachment
- `GET /api/records/:id` - Get record with attachments

### Billing
- `POST /api/bills` - Create bill
- `PATCH /api/bills/:id/payment` - Record payment
- `GET /api/bills/:id/pdf` - Export as PDF

## 🧪 Testing

```bash
# Run tests
npm test --workspace=backend

# Watch mode
npm run test:watch --workspace=backend

# Coverage
npm run test:cov --workspace=backend
```

## 📦 Building for Production

```bash
# Build backend
npm run backend:build

# Build frontend
npm run frontend:build

# Output in:
# - backend/dist/
# - frontend/dist/
```

## 🔒 Security Best Practices

- ✅ Input validation on all API endpoints
- ✅ SQL injection prevention (Prisma parameterized queries)
- ✅ CORS configuration for frontend
- ✅ JWT expiration and refresh tokens (expandable)
- ✅ Password hashing with bcrypt
- ✅ Audit logging for sensitive operations
- ✅ File upload validation and checksum verification
- ✅ Role-based access control on all endpoints

## 📝 Development Workflow

1. **Create a feature branch**: `git checkout -b feature/patient-registration`
2. **Make changes** in backend/frontend
3. **Test** via Postman (backend) or React DevTools (frontend)
4. **Commit** with descriptive messages
5. **Push** and create a PR for review

## 🐛 Troubleshooting

### Database Connection Issues
```bash
# Check if PostgreSQL is running
docker ps

# View logs
docker-compose logs postgres

# Reset database
docker-compose down -v
docker-compose up -d
npm run prisma:migrate
```

### Port Already in Use
- Backend (3000): `npx kill-port 3000`
- Frontend (5173): `npx kill-port 5173`
- PostgreSQL (5432): `npx kill-port 5432`

### Prisma Issues
```bash
# Regenerate Prisma client
npm run prisma:generate

# Reset migrations
npx prisma migrate reset
```

## 📚 Additional Resources

- [NestJS Documentation](https://docs.nestjs.com)
- [Prisma Documentation](https://www.prisma.io/docs)
- [React Documentation](https://react.dev)
- [Chakra UI Documentation](https://chakra-ui.com/docs)

## 📄 License

MIT

## 👥 Contributing

Contributions are welcome! Please follow the code standards outlined in [copilot-instructions.md](.github/copilot-instructions.md).

---

**Need Help?** Check the [Copilot Instructions](.github/copilot-instructions.md) for detailed development guidelines.
