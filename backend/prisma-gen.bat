@echo off
setlocal
set DATABASE_URL=postgresql://hms_user:hms_password@localhost:5432/hms_db
set NODE_ENV=development
set PORT=3000
cd /d "%~dp0"
npx prisma generate
pause
