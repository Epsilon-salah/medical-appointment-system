import type { ObjectId } from "mongodb";

/**
 * Doctor profile stored in the "doctors" MongoDB collection.
 * Each profile is linked to exactly one user account via userId (unique index).
 */
export interface DoctorDocument {
  _id?: ObjectId;
  userId: ObjectId;
  specialty: string;
  description: string;
  consultationPrice: number;
  isAvailable: boolean;
}

/**
 * Doctor profile combined with safe user information returned by the API.
 * Never includes the user's password hash.
 */
export interface DoctorPublicProfile {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  specialty: string;
  description: string;
  consultationPrice: number;
  isAvailable: boolean;
}
