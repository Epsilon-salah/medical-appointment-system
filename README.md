# Medical Appointment Management System (`MediRendez`)

Web application for managing medical appointments online (**French UI**, **English code**).

## Tech Stack

- **Frontend:** HTML, CSS, TypeScript (no frameworks)
- **Backend:** Node.js, TypeScript, native `http` module (no Express.js)
- **Database:** MongoDB (`medical_appointment_db`) via official MongoDB Node.js Driver (no Mongoose)
- **Security:** `bcrypt`, `jsonwebtoken` (JWT)
- **PDF generation:** `pdfkit`

## Implementation Status

- [x] **Phase 1:** Project foundation, MongoDB connection, native HTTP server, health check page
- [x] **Phase 2:** Authentication (register, login, JWT, roles)
- [x] **Phase 3:** Doctor management & seed script
- [x] **Phase 4:** Availability management
- [x] **Phase 5:** Appointment booking & double-booking prevention
- [x] **Phase 6:** PDF confirmation
- [x] **Phase 7:** Patient, doctor & admin dashboards, final tests, and documentation

## Quick Start

1. Make sure MongoDB is running locally on `mongodb://127.0.0.1:27017`.
2. Install dependencies:
   ```powershell
   cd medical-appointment-system\backend
   npm install
   ```
3. Compile backend and frontend TypeScript:
   ```powershell
   npm run build:all
   ```
4. Seed sample accounts and upcoming slots (safe to run multiple times):
   ```powershell
   npm run seed
   ```
5. Start the server:
   ```powershell
   npm start
   ```
6. Open `http://localhost:3000` in your browser.

## Demo Accounts (created by `npm run seed`)

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@medirendez.ma` | `admin123` |
| **Patient** | `patient@medirendez.ma` | `patient123` |
| **Doctor (Cardiologie)** | `karim.benali@medirendez.ma` | `doctor123` |
| **Doctor (Pédiatrie)** | `nadia.tazi@medirendez.ma` | `doctor123` |
| **Doctor (Dermatologie)** | `youssef.berrada@medirendez.ma` | `doctor123` |
| **Doctor (Médecine générale)** | `salma.idrissi@medirendez.ma` | `doctor123` |

## Documentation

- [REST API Documentation](docs/API.md)
- [Database Design](docs/DATABASE.md)
- [Testing Summary](docs/TESTING.md)
