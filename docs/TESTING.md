# Testing Summary

All phases were verified live against the native Node.js HTTP server and MongoDB (`medical_appointment_db`).

| Scenario | Expected | Verified |
|---|---|---|
| Server startup & MongoDB health check | `200`, `connected: true` | PASS |
| Public `admin` registration | Blocked (`400`) | PASS |
| Patient registration (no password leaked) | `200`, bcrypt hash in DB | PASS |
| Duplicate email registration | `400` | PASS |
| Invalid password login | `401` | PASS |
| Valid login | `200`, JWT returned | PASS |
| Protected route without/invalid token | `401` | PASS |
| Protected route with valid token | `200` | PASS |
| Doctor listing & specialty filter | `200` | PASS |
| Updating another doctor's profile | `403` | PASS |
| Creating slot as patient | `403` | PASS |
| Creating duplicate slot (`doctorId`, `startAt`) | `400` | PASS |
| **Two patients booking the same slot simultaneously** | **1 × `200`, 1 × `400`** | **PASS** |
| Viewing/cancelling another patient's appointment | `403` | PASS |
| Cancellation releases slot & allows re-booking | `200` | PASS |
| PDF confirmation download (auth + ownership) | `200`, valid `%PDF-` buffer | PASS |
| Admin routes accessed by patient / doctor | `403` | PASS |
| Admin users, appointments, statistics & toggle status | `200` | PASS |
