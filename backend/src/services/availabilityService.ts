import { MongoServerError, ObjectId } from "mongodb";
import { getDb } from "../config/database.js";
import {
  toPublicSlot,
  type AvailabilityDocument,
  type AvailabilityPublic,
  type SlotStatus,
} from "../models/availability.js";
import type { DoctorDocument } from "../models/doctor.js";
import type { PublicUser } from "../models/user.js";
import { HttpError } from "../utils/body.js";
import { getDoctorByUserId } from "./doctorService.js";

export interface CreateSlotInput {
  startAt?: unknown;
  endAt?: unknown;
}

export interface UpdateSlotInput {
  startAt?: unknown;
  endAt?: unknown;
  status?: unknown;
}

function getAvailabilityCollection() {
  return getDb().collection<AvailabilityDocument>("availability");
}

function getDoctorsCollection() {
  return getDb().collection<DoctorDocument>("doctors");
}

function parseDate(value: unknown, fieldLabel: string): Date {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `Le champ « ${fieldLabel} » est obligatoire.`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, `Format de date invalide pour « ${fieldLabel} ».`);
  }
  return date;
}

/**
 * Lists slots for a given doctor.
 * - By default (public view): returns only upcoming "available" slots.
 * - If includeAll is true: returns all slots (used by the doctor dashboard / admin).
 */
export async function listDoctorAvailability(
  doctorId: string,
  includeAll: boolean
): Promise<AvailabilityPublic[]> {
  if (!ObjectId.isValid(doctorId)) {
    throw new HttpError(400, "Identifiant de médecin invalide.");
  }

  const doctor = await getDoctorsCollection().findOne({
    _id: new ObjectId(doctorId),
  });
  if (!doctor) {
    throw new HttpError(404, "Médecin introuvable.");
  }

  const filter: Record<string, unknown> = {
    doctorId: new ObjectId(doctorId),
  };

  if (!includeAll) {
    filter.status = "available";
    filter.startAt = { $gte: new Date() };
  }

  const slots = await getAvailabilityCollection()
    .find(filter)
    .sort({ startAt: 1 })
    .toArray();

  return slots.map(toPublicSlot);
}

/**
 * Creates a new appointment slot for the currently logged-in doctor.
 */
export async function createAvailabilitySlot(
  input: CreateSlotInput,
  currentUser: PublicUser
): Promise<AvailabilityPublic> {
  const doctor = await getDoctorByUserId(currentUser.id);
  if (!doctor || !doctor._id) {
    throw new HttpError(404, "Profil médecin introuvable pour ce compte.");
  }

  const startAt = parseDate(input.startAt, "startAt");
  const endAt = parseDate(input.endAt, "endAt");

  if (startAt <= new Date()) {
    throw new HttpError(400, "Le créneau doit commencer dans le futur.");
  }
  if (endAt <= startAt) {
    throw new HttpError(400, "L'heure de fin doit être après l'heure de début.");
  }

  const newSlot: AvailabilityDocument = {
    doctorId: doctor._id,
    startAt,
    endAt,
    status: "available",
    createdAt: new Date(),
  };

  try {
    const result = await getAvailabilityCollection().insertOne(newSlot);
    newSlot._id = result.insertedId;
  } catch (error) {
    // Unique compound index { doctorId, startAt } triggers error code 11000
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new HttpError(
        400,
        "Un créneau existe déjà à cette date et heure pour ce médecin."
      );
    }
    throw error;
  }

  return toPublicSlot(newSlot);
}

/**
 * Updates an existing slot.
 * Allowed ONLY for the owner doctor or an admin.
 * Booked slots cannot be edited directly (must be cancelled via appointments).
 */
export async function updateAvailabilitySlot(
  slotId: string,
  input: UpdateSlotInput,
  currentUser: PublicUser
): Promise<AvailabilityPublic> {
  if (!ObjectId.isValid(slotId)) {
    throw new HttpError(400, "Identifiant de créneau invalide.");
  }

  const slotsCol = getAvailabilityCollection();
  const slot = await slotsCol.findOne({ _id: new ObjectId(slotId) });
  if (!slot) {
    throw new HttpError(404, "Créneau introuvable.");
  }

  const doctor = await getDoctorsCollection().findOne({ _id: slot.doctorId });
  const isOwner = doctor?.userId.toString() === currentUser.id;
  const isAdmin = currentUser.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new HttpError(
      403,
      "Vous n'êtes pas autorisé à modifier ce créneau."
    );
  }

  if (slot.status === "booked") {
    throw new HttpError(
      400,
      "Un créneau déjà réservé ne peut pas être modifié directement."
    );
  }

  const updates: Partial<AvailabilityDocument> = {};
  const nextStartAt =
    input.startAt !== undefined ? parseDate(input.startAt, "startAt") : slot.startAt;
  const nextEndAt =
    input.endAt !== undefined ? parseDate(input.endAt, "endAt") : slot.endAt;

  if (input.startAt !== undefined || input.endAt !== undefined) {
    if (nextEndAt <= nextStartAt) {
      throw new HttpError(400, "L'heure de fin doit être après l'heure de début.");
    }
    if (input.startAt !== undefined) updates.startAt = nextStartAt;
    if (input.endAt !== undefined) updates.endAt = nextEndAt;
  }

  if (input.status !== undefined) {
    const allowed: SlotStatus[] = ["available", "unavailable"];
    if (typeof input.status !== "string" || !allowed.includes(input.status as SlotStatus)) {
      throw new HttpError(
        400,
        "Statut invalide. Valeurs autorisées : available, unavailable."
      );
    }
    updates.status = input.status as SlotStatus;
  }

  if (Object.keys(updates).length === 0) {
    throw new HttpError(400, "Aucune donnée valide à mettre à jour.");
  }

  try {
    await slotsCol.updateOne({ _id: slot._id }, { $set: updates });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new HttpError(
        400,
        "Un créneau existe déjà à cette date et heure pour ce médecin."
      );
    }
    throw error;
  }

  const updated = await slotsCol.findOne({ _id: slot._id });
  if (!updated) {
    throw new HttpError(404, "Créneau introuvable.");
  }
  return toPublicSlot(updated);
}

/**
 * Deletes an availability slot.
 * Allowed ONLY for the owner doctor or an admin.
 * Booked slots cannot be deleted.
 */
export async function deleteAvailabilitySlot(
  slotId: string,
  currentUser: PublicUser
): Promise<void> {
  if (!ObjectId.isValid(slotId)) {
    throw new HttpError(400, "Identifiant de créneau invalide.");
  }

  const slotsCol = getAvailabilityCollection();
  const slot = await slotsCol.findOne({ _id: new ObjectId(slotId) });
  if (!slot) {
    throw new HttpError(404, "Créneau introuvable.");
  }

  const doctor = await getDoctorsCollection().findOne({ _id: slot.doctorId });
  const isOwner = doctor?.userId.toString() === currentUser.id;
  const isAdmin = currentUser.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new HttpError(
      403,
      "Vous n'êtes pas autorisé à supprimer ce créneau."
    );
  }

  if (slot.status === "booked") {
    throw new HttpError(
      400,
      "Impossible de supprimer un créneau déjà réservé."
    );
  }

  await slotsCol.deleteOne({ _id: slot._id });
}
