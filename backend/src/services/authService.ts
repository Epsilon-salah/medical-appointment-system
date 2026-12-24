import { MongoServerError, ObjectId } from "mongodb";
import { getDb } from "../config/database.js";
import { toPublicUser } from "../models/user.js";
import type { PublicUser, UserDocument } from "../models/user.js";
import { HttpError } from "../utils/body.js";
import { signToken } from "../utils/jwt.js";
import { comparePassword, hashPassword } from "../utils/password.js";
import {
  isNonEmptyString,
  isValidEmail,
  isValidPassword,
  isValidPhone,
} from "../utils/validation.js";

export interface RegisterInput {
  fullName?: unknown;
  email?: unknown;
  password?: unknown;
  phone?: unknown;
  role?: unknown; // Checked only to block attempts to register as admin/doctor
}

export interface LoginInput {
  email?: unknown;
  password?: unknown;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

function getUsersCollection() {
  return getDb().collection<UserDocument>("users");
}

/**
 * Public registration: creates a PATIENT account only.
 * Public users are never allowed to create an admin (or doctor) account.
 */
export async function registerPatient(input: RegisterInput): Promise<AuthResult> {
  if (!isNonEmptyString(input.fullName)) {
    throw new HttpError(400, "Le nom complet est obligatoire.");
  }
  if (!isNonEmptyString(input.email) || !isValidEmail(input.email.trim())) {
    throw new HttpError(400, "Adresse e-mail invalide.");
  }
  if (!isNonEmptyString(input.password) || !isValidPassword(input.password)) {
    throw new HttpError(
      400,
      "Le mot de passe doit contenir au moins 6 caractères."
    );
  }
  if (!isNonEmptyString(input.phone) || !isValidPhone(input.phone.trim())) {
    throw new HttpError(400, "Numéro de téléphone invalide.");
  }

  // Reject any attempt to pick a privileged role during public signup
  if (input.role !== undefined && input.role !== "patient") {
    throw new HttpError(
      400,
      "L'inscription publique est réservée uniquement aux patients."
    );
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const users = getUsersCollection();

  const existing = await users.findOne({ email: normalizedEmail });
  if (existing) {
    throw new HttpError(400, "Cette adresse e-mail est déjà utilisée.");
  }

  const now = new Date();
  const hashedPassword = await hashPassword(input.password);

  const newUser: UserDocument = {
    fullName: input.fullName.trim(),
    email: normalizedEmail,
    password: hashedPassword,
    phone: input.phone.trim(),
    role: "patient", // Hardcoded for security
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await users.insertOne(newUser);
    newUser._id = result.insertedId;
  } catch (error) {
    // Handle race condition where two users register the same email simultaneously
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new HttpError(400, "Cette adresse e-mail est déjà utilisée.");
    }
    throw error;
  }

  const publicUser = toPublicUser(newUser);
  const token = signToken({
    userId: publicUser.id,
    email: publicUser.email,
    role: publicUser.role,
  });

  return { token, user: publicUser };
}

/**
 * Authenticates an existing user (patient, doctor, or admin) with email & password.
 */
export async function loginUser(input: LoginInput): Promise<AuthResult> {
  if (!isNonEmptyString(input.email) || !isNonEmptyString(input.password)) {
    throw new HttpError(400, "Veuillez saisir votre e-mail et votre mot de passe.");
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await getUsersCollection().findOne({ email: normalizedEmail });

  // Use the same generic error message so attackers cannot guess valid emails
  if (!user) {
    throw new HttpError(401, "E-mail ou mot de passe incorrect.");
  }

  const isPasswordMatch = await comparePassword(input.password, user.password);
  if (!isPasswordMatch) {
    throw new HttpError(401, "E-mail ou mot de passe incorrect.");
  }

  if (!user.isActive) {
    throw new HttpError(
      401,
      "Votre compte est désactivé. Contactez l'administrateur."
    );
  }

  const publicUser = toPublicUser(user);
  const token = signToken({
    userId: publicUser.id,
    email: publicUser.email,
    role: publicUser.role,
  });

  return { token, user: publicUser };
}

/**
 * Fetches a user by MongoDB ID and returns the safe PublicUser object.
 */
export async function getUserById(userId: string): Promise<PublicUser | null> {
  if (!ObjectId.isValid(userId)) {
    return null;
  }

  const user = await getUsersCollection().findOne({ _id: new ObjectId(userId) });
  return user ? toPublicUser(user) : null;
}
