# REST API Documentation (`MediRendez`)

Base URL: `http://localhost:3000`

Protected routes require the HTTP header:
```http
Authorization: Bearer <jwt_token>
```

## Health
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server and MongoDB status |

## Authentication
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a new **patient** account (public `admin`/`doctor` rejected) |
| `POST` | `/api/auth/login` | Public | Log in and receive a JWT token |
| `GET` | `/api/auth/me` | Authenticated | Get the logged-in user's profile (no password) |

## Doctors
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/doctors` | Public | List active doctors (optional `?specialty=...`) |
| `GET` | `/api/doctors/:id` | Public | Get a single doctor profile |
| `PUT` | `/api/doctors/:id` | Owner doctor / Admin | Update specialty, description, price, or availability |

## Availability
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/doctors/:id/availability` | Public (`?all=true` owner/admin) | List upcoming available slots (or all slots for owner/admin) |
| `POST` | `/api/availability` | Doctor | Create a new future slot |
| `PUT` | `/api/availability/:id` | Owner doctor / Admin | Update a non-booked slot |
| `DELETE` | `/api/availability/:id` | Owner doctor / Admin | Delete a non-booked slot |

## Appointments
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/appointments` | Patient | Atomically reserve a slot and create an appointment |
| `GET` | `/api/appointments/my` | Authenticated | List personal appointments (patient or doctor) |
| `GET` | `/api/appointments/:id` | Owner / Doctor / Admin | Get one appointment's details |
| `GET` | `/api/appointments/:id/pdf` | Owner / Doctor / Admin | Download PDF confirmation |
| `PUT` | `/api/appointments/:id/cancel` | Owner / Doctor / Admin | Cancel appointment and release the slot |
| `PUT` | `/api/appointments/:id/status` | Doctor / Admin | Update status (`pending`, `confirmed`, `cancelled`, `completed`) |

## Administration
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/admin/users` | Admin | List all registered users (no password) |
| `GET` | `/api/admin/appointments` | Admin | List all appointments across the platform |
| `GET` | `/api/admin/statistics` | Admin | Basic platform counts and appointment stats |
| `PUT` | `/api/admin/users/:id/status` | Admin | Activate/deactivate a user account |

## HTTP Status Codes
- `200`: Request succeeded
- `400`: Invalid input, duplicate record, or slot no longer available
- `401`: Missing, invalid, or expired JWT token (or deactivated account)
- `403`: Authenticated, but role/ownership does not permit this operation
- `404`: Resource or route not found
- `500`: Unexpected server error
