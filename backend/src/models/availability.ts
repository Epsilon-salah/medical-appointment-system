import type { ObjectId } from "mongodb";

export type SlotStatus = "available" | "booked" | "unavailable";

/**
 * Appointment slot stored in the "availability" MongoDB collection.
 * Uses BSON Date values for startAt and endAt.
 */
export interface AvailabilityDocument {
  _id?: ObjectId;
  doctorId: ObjectId;
  startAt: Date;
  endAt: Date;
  status: SlotStatus;
  createdAt: Date;
}

/**
 * JSON-friendly version returned by the API.
 */
export interface AvailabilityPublic {
  id: string;
  doctorId: string;
  startAt: string;
  endAt: string;
  status: SlotStatus;
  createdAt: string;
}

export function toPublicSlot(slot: AvailabilityDocument): AvailabilityPublic {
  return {
    id: slot._id ? slot._id.toString() : "",
    doctorId: slot.doctorId.toString(),
    startAt: slot.startAt.toISOString(),
    endAt: slot.endAt.toISOString(),
    status: slot.status,
    createdAt: slot.createdAt.toISOString(),
  };
}
