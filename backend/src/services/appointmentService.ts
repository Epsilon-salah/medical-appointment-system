import crypto from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import { getDb } from "../config/database.js";
import type {
  AppointmentDocument,
  AppointmentPublic,
  AppointmentStatus,
} from "../models/appointment.js";
import type { AvailabilityDocument } from "../models/availability.js";
import type { DoctorDocument } from "../models/doctor.js";
import type { PublicUser, UserDocument } from "../models/user.js";
import { HttpError } from "../utils/body.js";
import { getDoctorByUserId } from "./doctorService.js";

function getAppointmentsCollection() {
  return getDb().collection<AppointmentDocument>("appointments");
}

function getAvailabilityCollection() {
  return getDb().collection<AvailabilityDocument>("availability");
}

function getDoctorsCollection() {
  return getDb().collection<DoctorDocument>("doctors");
}

function getUsersCollection() {
  return getDb().collection<UserDocument>("users");
}

/**
 * Generates a readable unique confirmation number, e.g. "RDV-2026-4F8A9C".
 */
function generateConfirmationCode(): string {
  const year = new Date().getFullYear();
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `RDV-${year}-${randomPart}`;
}

/**
 * Builds the full public appointment object by joining patient & doctor info.
 */
async function buildPublicAppointment(
  appointment: AppointmentDocument
): Promise<AppointmentPublic> {
  const usersCol = getUsersCollection();
  const doctorsCol = getDoctorsCollection();

  const patient = await usersCol.findOne({ _id: appointment.patientId });
  const doctor = await doctorsCol.findOne({ _id: appointment.doctorId });
  const doctorUser = doctor
    ? await usersCol.findOne({ _id: doctor.userId })
    : null;

  return {
    id: appointment._id ? appointment._id.toString() : "",
    patientId: appointment.patientId.toString(),
    patientName: patient?.fullName || "Patient inconnu",
    patientEmail: patient?.email || "",
    doctorId: appointment.doctorId.toString(),
    doctorName: doctorUser?.fullName || "Médecin inconnu",
    doctorSpecialty: doctor?.specialty || "",
    consultationPrice: doctor?.consultationPrice ?? 0,
    slotId: appointment.slotId.toString(),
    startAt: appointment.startAt.toISOString(),
    endAt: appointment.endAt.toISOString(),
    status: appointment.status,
    confirmationCode: appointment.confirmationCode,
    createdAt: appointment.createdAt.toISOString(),
    updatedAt: appointment.updatedAt.toISOString(),
  };
}

/**
 * Books an appointment slot safely with double-booking prevention:
 *
 * Step 1: Atomically update the slot from "available" to "booked".
 *         MongoDB guarantees only ONE concurrent request can succeed.
 * Step 2: Insert the appointment document (protected by unique partial index on slotId).
 * Step 3: If insertion fails, restore the slot back to "available" so it is not stuck.
 */
export async function bookAppointment(
  slotId: string,
  patient: PublicUser
): Promise<AppointmentPublic> {
  if (!ObjectId.isValid(slotId)) {
    throw new HttpError(400, "Identifiant de créneau invalide.");
  }

  const slotObjectId = new ObjectId(slotId);
  const availabilityCol = getAvailabilityCollection();
  const appointmentsCol = getAppointmentsCollection();

  // Check if the slot exists and is in the future before reserving
  const existingSlot = await availabilityCol.findOne({ _id: slotObjectId });
  if (!existingSlot) {
    throw new HttpError(404, "Créneau introuvable.");
  }
  if (existingSlot.startAt <= new Date()) {
    throw new HttpError(400, "Ce créneau est déjà passé.");
  }

  // ATOMIC RESERVATION: only succeeds if status is STILL "available"
  const reservedSlot = await availabilityCol.findOneAndUpdate(
    { _id: slotObjectId, status: "available" },
    { $set: { status: "booked" } },
    { returnDocument: "after" }
  );

  if (!reservedSlot) {
    throw new HttpError(
      400,
      "Ce créneau n'est plus disponible. Veuillez en choisir un autre."
    );
  }

  const now = new Date();
  const newAppointment: AppointmentDocument = {
    patientId: new ObjectId(patient.id),
    doctorId: reservedSlot.doctorId,
    slotId: slotObjectId,
    startAt: reservedSlot.startAt,
    endAt: reservedSlot.endAt,
    status: "confirmed",
    confirmationCode: generateConfirmationCode(),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await appointmentsCol.insertOne(newAppointment);
    newAppointment._id = result.insertedId;
  } catch (error) {
    // Safe rollback: restore the slot back to "available"
    await availabilityCol.updateOne(
      { _id: slotObjectId },
      { $set: { status: "available" } }
    );

    if (error instanceof MongoServerError && error.code === 11000) {
      throw new HttpError(
        400,
        "Ce créneau vient déjà d'être réservé par un autre patient."
      );
    }
    throw error;
  }

  return buildPublicAppointment(newAppointment);
}

/**
 * Lists appointments belonging to the current user:
 * - For a patient: returns their booked appointments.
 * - For a doctor: returns appointments assigned to their doctor profile.
 */
export async function listMyAppointments(
  currentUser: PublicUser
): Promise<AppointmentPublic[]> {
  const appointmentsCol = getAppointmentsCollection();
  let filter: Record<string, unknown>;

  if (currentUser.role === "doctor") {
    const doctor = await getDoctorByUserId(currentUser.id);
    if (!doctor || !doctor._id) {
      return [];
    }
    filter = { doctorId: doctor._id };
  } else {
    filter = { patientId: new ObjectId(currentUser.id) };
  }

  const docs = await appointmentsCol
    .find(filter)
    .sort({ startAt: 1 })
    .toArray();

  const results: AppointmentPublic[] = [];
  for (const doc of docs) {
    results.push(await buildPublicAppointment(doc));
  }
  return results;
}

/**
 * Fetches one appointment by ID with ownership check.
 * Allowed for: owning patient, assigned doctor, or admin.
 */
export async function getAppointmentByIdAuthorized(
  appointmentId: string,
  currentUser: PublicUser
): Promise<AppointmentPublic> {
  if (!ObjectId.isValid(appointmentId)) {
    throw new HttpError(400, "Identifiant de rendez-vous invalide.");
  }

  const doc = await getAppointmentsCollection().findOne({
    _id: new ObjectId(appointmentId),
  });
  if (!doc) {
    throw new HttpError(404, "Rendez-vous introuvable.");
  }

  const isPatientOwner = doc.patientId.toString() === currentUser.id;
  const isAdmin = currentUser.role === "admin";
  let isDoctorOwner = false;

  if (currentUser.role === "doctor") {
    const doctor = await getDoctorByUserId(currentUser.id);
    isDoctorOwner = Boolean(doctor?._id && doctor._id.equals(doc.doctorId));
  }

  if (!isPatientOwner && !isDoctorOwner && !isAdmin) {
    throw new HttpError(
      403,
      "Vous n'êtes pas autorisé à consulter ce rendez-vous."
    );
  }

  return buildPublicAppointment(doc);
}

/**
 * Cancels an appointment and frees the slot back to "available" (if in the future).
 * Allowed for: owning patient, assigned doctor, or admin.
 */
export async function cancelAppointment(
  appointmentId: string,
  currentUser: PublicUser
): Promise<AppointmentPublic> {
  if (!ObjectId.isValid(appointmentId)) {
    throw new HttpError(400, "Identifiant de rendez-vous invalide.");
  }

  const appointmentsCol = getAppointmentsCollection();
  const doc = await appointmentsCol.findOne({ _id: new ObjectId(appointmentId) });
  if (!doc) {
    throw new HttpError(404, "Rendez-vous introuvable.");
  }

  const isPatientOwner = doc.patientId.toString() === currentUser.id;
  const isAdmin = currentUser.role === "admin";
  let isDoctorOwner = false;

  if (currentUser.role === "doctor") {
    const doctor = await getDoctorByUserId(currentUser.id);
    isDoctorOwner = Boolean(doctor?._id && doctor._id.equals(doc.doctorId));
  }

  if (!isPatientOwner && !isDoctorOwner && !isAdmin) {
    throw new HttpError(
      403,
      "Vous n'êtes pas autorisé à annuler ce rendez-vous."
    );
  }

  if (doc.status === "cancelled") {
    throw new HttpError(400, "Ce rendez-vous est déjà annulé.");
  }
  if (doc.status === "completed") {
    throw new HttpError(400, "Un rendez-vous déjà terminé ne peut pas être annulé.");
  }

  const now = new Date();
  await appointmentsCol.updateOne(
    { _id: doc._id },
    { $set: { status: "cancelled", updatedAt: now } }
  );

  // Release the slot back to "available" so another patient can book it
  if (doc.startAt > now) {
    await getAvailabilityCollection().updateOne(
      { _id: doc.slotId, status: "booked" },
      { $set: { status: "available" } }
    );
  }

  const updated = await appointmentsCol.findOne({ _id: doc._id });
  if (!updated) {
    throw new HttpError(404, "Rendez-vous introuvable.");
  }
  return buildPublicAppointment(updated);
}

/**
 * Updates an appointment status (doctor owner or admin only).
 */
export async function updateAppointmentStatus(
  appointmentId: string,
  newStatus: unknown,
  currentUser: PublicUser
): Promise<AppointmentPublic> {
  if (!ObjectId.isValid(appointmentId)) {
    throw new HttpError(400, "Identifiant de rendez-vous invalide.");
  }

  const allowed: AppointmentStatus[] = [
    "pending",
    "confirmed",
    "cancelled",
    "completed",
  ];
  if (
    typeof newStatus !== "string" ||
    !allowed.includes(newStatus as AppointmentStatus)
  ) {
    throw new HttpError(
      400,
      "Statut invalide. Valeurs autorisées : pending, confirmed, cancelled, completed."
    );
  }

  if (newStatus === "cancelled") {
    return cancelAppointment(appointmentId, currentUser);
  }

  const appointmentsCol = getAppointmentsCollection();
  const doc = await appointmentsCol.findOne({ _id: new ObjectId(appointmentId) });
  if (!doc) {
    throw new HttpError(404, "Rendez-vous introuvable.");
  }

  const isAdmin = currentUser.role === "admin";
  let isDoctorOwner = false;
  if (currentUser.role === "doctor") {
    const doctor = await getDoctorByUserId(currentUser.id);
    isDoctorOwner = Boolean(doctor?._id && doctor._id.equals(doc.doctorId));
  }

  if (!isDoctorOwner && !isAdmin) {
    throw new HttpError(
      403,
      "Vous n'êtes pas autorisé à modifier le statut de ce rendez-vous."
    );
  }

  await appointmentsCol.updateOne(
    { _id: doc._id },
    { $set: { status: newStatus as AppointmentStatus, updatedAt: new Date() } }
  );

  const updated = await appointmentsCol.findOne({ _id: doc._id });
  if (!updated) {
    throw new HttpError(404, "Rendez-vous introuvable.");
  }
  return buildPublicAppointment(updated);
}
