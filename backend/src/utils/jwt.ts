import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { config } from "../config/env.js";
import type { UserRole } from "../models/user.js";

/**
 * Information stored inside the signed JWT payload.
 * Never put passwords or sensitive secrets inside a JWT (it is only encoded, not encrypted).
 */
export interface TokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

/**
 * Creates a signed JWT token valid for config.jwtExpiresIn (default: 24h).
 */
export function signToken(payload: TokenPayload): string {
  const options: SignOptions = {
    expiresIn: config.jwtExpiresIn as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, config.jwtSecret, options);
}

/**
 * Verifies a JWT token signature and expiration.
 * Returns the decoded payload if valid, or throws an error if invalid/expired.
 */
export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, config.jwtSecret);
  if (typeof decoded === "string") {
    throw new Error("Invalid token payload");
  }

  return {
    userId: String(decoded.userId),
    email: String(decoded.email),
    role: decoded.role as UserRole,
  };
}
