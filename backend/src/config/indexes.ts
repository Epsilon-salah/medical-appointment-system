import { getDb } from "./database.js";

/**
 * Creates required MongoDB indexes when the server starts.
 * Running createIndex() repeatedly is safe (MongoDB skips indexes that already exist).
 *
 * Future phases will add the remaining indexes here:
 * - Phase 3: doctors.userId (unique)
 * - Phase 4: availability { doctorId, startAt } (unique)
 * - Phase 5: appointments.slotId (unique), patientId/startAt, doctorId/startAt
 */
export async function ensureIndexes(): Promise<void> {
  const db = getDb();

  // Phase 2: Two users cannot share the same email address
  await db.collection("users").createIndex({ email: 1 }, { unique: true });

  // Phase 3: Each user account can have at most one doctor profile
  await db.collection("doctors").createIndex({ userId: 1 }, { unique: true });

  // Phase 4: A doctor cannot have duplicate slots starting at the same date/time
  await db
    .collection("availability")
    .createIndex({ doctorId: 1, startAt: 1 }, { unique: true });

  // Phase 5: Only one ACTIVE appointment can reference the same slotId
  // Using a partial unique index allows a cancelled slot to be re-booked later
  await db.collection("appointments").createIndex(
    { slotId: 1 },
    {
      unique: true,
      partialFilterExpression: {
        status: { $in: ["pending", "confirmed", "completed"] },
      },
    }
  );
  await db.collection("appointments").createIndex({ patientId: 1, startAt: 1 });
  await db.collection("appointments").createIndex({ doctorId: 1, startAt: 1 });
  await db
    .collection("appointments")
    .createIndex({ confirmationCode: 1 }, { unique: true });

  console.log("Database indexes verified.");
}
