import type { ObjectId } from "mongodb";

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed";

/**
 * Appointment document stored in the "appointments" MongoDB collection.
 * startAt and endAt are stored as a snapshot so original booking info
 * stays available even if anything changes later.
 */
export interface AppointmentDocument {
  _id?: ObjectId;
  patientId: ObjectId;
  doctorId: ObjectId;
  slotId: ObjectId;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  confirmationCode: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Rich JSON representation returned by the API (includes patient & doctor names).
 */
export interface AppointmentPublic {
  id: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  consultationPrice: number;
  slotId: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  confirmationCode: string;
  createdAt: string;
  updatedAt: string;
}
