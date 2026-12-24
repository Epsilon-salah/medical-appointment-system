import { ObjectId } from "mongodb";
import { getDb } from "../config/database.js";
import type { AppointmentDocument, AppointmentPublic } from "../models/appointment.js";
import type { AvailabilityDocument } from "../models/availability.js";
import type { DoctorDocument } from "../models/doctor.js";
import { toPublicUser, type PublicUser, type UserDocument } from "../models/user.js";
import { HttpError } from "../utils/body.js";

export interface PlatformStatistics {
  totalUsers: number;
  totalPatients: number;
  totalDoctors: number;
  totalAdmins: number;
  totalAppointments: number;
  appointmentsByStatus: {
    pending: number;
    confirmed: number;
    cancelled: number;
    completed: number;
  };
  availableSlots: number;
  bookedSlots: number;
}

/**
 * Lists all registered users without password hashes.
 */
export async function listAllUsers(): Promise<PublicUser[]> {
  const users = await getDb()
    .collection<UserDocument>("users")
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  return users.map(toPublicUser);
}

/**
 * Activates or deactivates a user account.
 * Prevents an admin from locking themselves out.
 */
export async function setUserActiveStatus(
  targetUserId: string,
  isActive: unknown,
  currentAdmin: PublicUser
): Promise<PublicUser> {
  if (!ObjectId.isValid(targetUserId)) {
    throw new HttpError(400, "Identifiant utilisateur invalide.");
  }
  if (typeof isActive !== "boolean") {
    throw new HttpError(400, "Le champ isActive doit être un booléen.");
  }
  if (targetUserId === currentAdmin.id && !isActive) {
    throw new HttpError(
      400,
      "Vous ne pouvez pas désactiver votre propre compte administrateur."
    );
  }

  const usersCol = getDb().collection<UserDocument>("users");
  const updated = await usersCol.findOneAndUpdate(
    { _id: new ObjectId(targetUserId) },
    { $set: { isActive, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new HttpError(404, "Utilisateur introuvable.");
  }

  return toPublicUser(updated);
}

/**
 * Lists all appointments across the platform for administration monitoring.
 */
export async function listAllAppointments(): Promise<AppointmentPublic[]> {
  const db = getDb();
  const appointments = await db
    .collection<AppointmentDocument>("appointments")
    .find({})
    .sort({ startAt: -1 })
    .toArray();

  const usersCol = db.collection<UserDocument>("users");
  const doctorsCol = db.collection<DoctorDocument>("doctors");

  const results: AppointmentPublic[] = [];
  for (const appt of appointments) {
    const patient = await usersCol.findOne({ _id: appt.patientId });
    const doctor = await doctorsCol.findOne({ _id: appt.doctorId });
    const doctorUser = doctor
      ? await usersCol.findOne({ _id: doctor.userId })
      : null;

    results.push({
      id: appt._id ? appt._id.toString() : "",
      patientId: appt.patientId.toString(),
      patientName: patient?.fullName || "Patient inconnu",
      patientEmail: patient?.email || "",
      doctorId: appt.doctorId.toString(),
      doctorName: doctorUser?.fullName || "Médecin inconnu",
      doctorSpecialty: doctor?.specialty || "",
      consultationPrice: doctor?.consultationPrice ?? 0,
      slotId: appt.slotId.toString(),
      startAt: appt.startAt.toISOString(),
      endAt: appt.endAt.toISOString(),
      status: appt.status,
      confirmationCode: appt.confirmationCode,
      createdAt: appt.createdAt.toISOString(),
      updatedAt: appt.updatedAt.toISOString(),
    });
  }

  return results;
}

/**
 * Computes basic platform statistics using MongoDB countDocuments().
 */
export async function getPlatformStatistics(): Promise<PlatformStatistics> {
  const db = getDb();
  const usersCol = db.collection<UserDocument>("users");
  const apptsCol = db.collection<AppointmentDocument>("appointments");
  const slotsCol = db.collection<AvailabilityDocument>("availability");

  const [
    totalUsers,
    totalPatients,
    totalDoctors,
    totalAdmins,
    totalAppointments,
    pending,
    confirmed,
    cancelled,
    completed,
    availableSlots,
    bookedSlots,
  ] = await Promise.all([
    usersCol.countDocuments({}),
    usersCol.countDocuments({ role: "patient" }),
    usersCol.countDocuments({ role: "doctor" }),
    usersCol.countDocuments({ role: "admin" }),
    apptsCol.countDocuments({}),
    apptsCol.countDocuments({ status: "pending" }),
    apptsCol.countDocuments({ status: "confirmed" }),
    apptsCol.countDocuments({ status: "cancelled" }),
    apptsCol.countDocuments({ status: "completed" }),
    slotsCol.countDocuments({ status: "available" }),
    slotsCol.countDocuments({ status: "booked" }),
  ]);

  return {
    totalUsers,
    totalPatients,
    totalDoctors,
    totalAdmins,
    totalAppointments,
    appointmentsByStatus: {
      pending,
      confirmed,
      cancelled,
      completed,
    },
    availableSlots,
    bookedSlots,
  };
}
