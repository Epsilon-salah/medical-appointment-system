import type { ObjectId } from "mongodb";

export type UserRole = "patient" | "doctor" | "admin";

/**
 * Full user document stored in the "users" MongoDB collection.
 */
export interface UserDocument {
  _id?: ObjectId;
  fullName: string;
  email: string;
  password: string; // bcrypt hash, never sent to the frontend
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Safe version of a user returned in API responses (no password field).
 */
export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Removes sensitive fields (password) before sending a user to the client.
 */
export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user._id ? user._id.toString() : "",
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
