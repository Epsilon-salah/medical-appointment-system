import { ObjectId } from "mongodb";
import { getDb } from "../config/database.js";
import type { DoctorDocument, DoctorPublicProfile } from "../models/doctor.js";
import type { PublicUser, UserDocument } from "../models/user.js";
import { HttpError } from "../utils/body.js";
import { isNonEmptyString } from "../utils/validation.js";

export interface UpdateDoctorInput {
  specialty?: unknown;
  description?: unknown;
  consultationPrice?: unknown;
  isAvailable?: unknown;
}

function getDoctorsCollection() {
  return getDb().collection<DoctorDocument>("doctors");
}

function getUsersCollection() {
  return getDb().collection<UserDocument>("users");
}

/**
 * Helper: combines a DoctorDocument with its matching UserDocument
 * into a safe public object (no password field).
 */
function buildDoctorProfile(
  doctor: DoctorDocument,
  user: UserDocument
): DoctorPublicProfile {
  return {
    id: doctor._id ? doctor._id.toString() : "",
    userId: doctor.userId.toString(),
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    specialty: doctor.specialty,
    description: doctor.description,
    consultationPrice: doctor.consultationPrice,
    isAvailable: doctor.isAvailable,
  };
}

/**
 * Lists all active doctors, optionally filtered by specialty.
 */
export async function listDoctors(specialtyFilter?: string): Promise<DoctorPublicProfile[]> {
  const filter: Record<string, unknown> = {};
  if (specialtyFilter && specialtyFilter.trim()) {
    // Simple case-insensitive exact/partial match
    filter.specialty = { $regex: specialtyFilter.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  }

  const doctors = await getDoctorsCollection().find(filter).toArray();
  const usersCol = getUsersCollection();
  const profiles: DoctorPublicProfile[] = [];

  for (const doctor of doctors) {
    const user = await usersCol.findOne({ _id: doctor.userId });
    if (!user || !user.isActive) {
      continue;
    }
    profiles.push(buildDoctorProfile(doctor, user));
  }

  // Sort alphabetically by doctor's full name
  profiles.sort((a, b) => a.fullName.localeCompare(b.fullName, "fr"));
  return profiles;
}

/**
 * Returns one doctor profile by doctor ID.
 */
export async function getDoctorById(doctorId: string): Promise<DoctorPublicProfile | null> {
  if (!ObjectId.isValid(doctorId)) {
    throw new HttpError(400, "Identifiant de médecin invalide.");
  }

  const doctor = await getDoctorsCollection().findOne({
    _id: new ObjectId(doctorId),
  });
  if (!doctor) {
    return null;
  }

  const user = await getUsersCollection().findOne({ _id: doctor.userId });
  if (!user) {
    return null;
  }

  return buildDoctorProfile(doctor, user);
}

/**
 * Finds the doctor profile linked to a given userId (used in later phases too).
 */
export async function getDoctorByUserId(userId: string): Promise<DoctorDocument | null> {
  if (!ObjectId.isValid(userId)) {
    return null;
  }
  return getDoctorsCollection().findOne({ userId: new ObjectId(userId) });
}

/**
 * Updates a doctor's profile.
 * Allowed ONLY for the doctor who owns this profile, or an administrator.
 */
export async function updateDoctorProfile(
  doctorId: string,
  input: UpdateDoctorInput,
  currentUser: PublicUser
): Promise<DoctorPublicProfile> {
  if (!ObjectId.isValid(doctorId)) {
    throw new HttpError(400, "Identifiant de médecin invalide.");
  }

  const doctorsCol = getDoctorsCollection();
  const doctor = await doctorsCol.findOne({ _id: new ObjectId(doctorId) });
  if (!doctor) {
    throw new HttpError(404, "Médecin introuvable.");
  }

  const isOwner = doctor.userId.toString() === currentUser.id;
  const isAdmin = currentUser.role === "admin";
  if (!isOwner && !isAdmin) {
    throw new HttpError(
      403,
      "Vous n'êtes pas autorisé à modifier ce profil médecin."
    );
  }

  const updates: Partial<DoctorDocument> = {};

  if (input.specialty !== undefined) {
    if (!isNonEmptyString(input.specialty)) {
      throw new HttpError(400, "La spécialité ne peut pas être vide.");
    }
    updates.specialty = input.specialty.trim();
  }

  if (input.description !== undefined) {
    if (!isNonEmptyString(input.description)) {
      throw new HttpError(400, "La description ne peut pas être vide.");
    }
    updates.description = input.description.trim();
  }

  if (input.consultationPrice !== undefined) {
    const price = Number(input.consultationPrice);
    if (!Number.isFinite(price) || price < 0) {
      throw new HttpError(400, "Le tarif de consultation doit être un nombre positif.");
    }
    updates.consultationPrice = price;
  }

  if (input.isAvailable !== undefined) {
    if (typeof input.isAvailable !== "boolean") {
      throw new HttpError(400, "Le statut de disponibilité doit être un booléen.");
    }
    updates.isAvailable = input.isAvailable;
  }

  if (Object.keys(updates).length === 0) {
    throw new HttpError(400, "Aucune donnée valide à mettre à jour.");
  }

  await doctorsCol.updateOne({ _id: doctor._id }, { $set: updates });

  const updated = await getDoctorById(doctorId);
  if (!updated) {
    throw new HttpError(404, "Médecin introuvable.");
  }
  return updated;
}
