# Database Design (`medical_appointment_db`)

Uses MongoDB with the official MongoDB Node.js Driver (no Mongoose).

## Collections

### 1. `users`
- `_id`: `ObjectId`
- `fullName`: `string`
- `email`: `string` (lowercased, unique)
- `password`: `string` (bcrypt hash)
- `phone`: `string`
- `role`: `"patient" | "doctor" | "admin"`
- `isActive`: `boolean`
- `createdAt`, `updatedAt`: `Date`

### 2. `doctors`
- `_id`: `ObjectId`
- `userId`: `ObjectId` → references `users._id`
- `specialty`: `string`
- `description`: `string`
- `consultationPrice`: `number`
- `isAvailable`: `boolean`

### 3. `availability`
- `_id`: `ObjectId`
- `doctorId`: `ObjectId` → references `doctors._id`
- `startAt`: BSON `Date`
- `endAt`: BSON `Date`
- `status`: `"available" | "booked" | "unavailable"`
- `createdAt`: BSON `Date`

### 4. `appointments`
- `_id`: `ObjectId`
- `patientId`: `ObjectId` → references `users._id`
- `doctorId`: `ObjectId` → references `doctors._id`
- `slotId`: `ObjectId` → references `availability._id`
- `startAt`: BSON `Date` (snapshot at booking time)
- `endAt`: BSON `Date` (snapshot at booking time)
- `status`: `"pending" | "confirmed" | "cancelled" | "completed"`
- `confirmationCode`: `string` (e.g. `RDV-2026-4F8A9C`)
- `createdAt`, `updatedAt`: BSON `Date`

## Indexes (created automatically by `backend/src/config/indexes.ts`)
- `users`: unique index on `{ email: 1 }`
- `doctors`: unique index on `{ userId: 1 }`
- `availability`: unique compound index on `{ doctorId: 1, startAt: 1 }`
- `appointments`:
  - **partial unique index** on `{ slotId: 1 }` for `status ∈ ["pending", "confirmed", "completed"]` (allows cancelled slots to be re-booked safely while preventing two active bookings on the same slot)
  - index on `{ patientId: 1, startAt: 1 }`
  - index on `{ doctorId: 1, startAt: 1 }`
  - unique index on `{ confirmationCode: 1 }`
