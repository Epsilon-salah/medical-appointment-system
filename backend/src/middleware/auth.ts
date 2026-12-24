import type { IncomingMessage, ServerResponse } from "node:http";
import type { PublicUser, UserRole } from "../models/user.js";
import { getUserById } from "../services/authService.js";
import { verifyToken } from "../utils/jwt.js";
import { sendError } from "../utils/response.js";

/**
 * Verifies the JWT sent in the Authorization header: "Bearer <token>".
 * Also checks MongoDB to make sure the user still exists and is active.
 *
 * Returns the authenticated PublicUser, or null if it already sent a 401 response.
 */
export async function requireAuth(
  req: IncomingMessage,
  res: ServerResponse
): Promise<PublicUser | null> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    sendError(res, 401, "Authentification requise. Jeton manquant.");
    return null;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    sendError(res, 401, "Authentification requise. Jeton manquant.");
    return null;
  }

  try {
    const payload = verifyToken(token);
    const user = await getUserById(payload.userId);

    if (!user) {
      sendError(res, 401, "Compte utilisateur introuvable.");
      return null;
    }

    if (!user.isActive) {
      sendError(res, 401, "Votre compte a été désactivé.");
      return null;
    }

    return user;
  } catch {
    sendError(res, 401, "Jeton invalide ou expiré.");
    return null;
  }
}

/**
 * Checks if the authenticated user has one of the allowed roles.
 * Returns true if authorized, or false if it already sent a 403 response.
 */
export function requireRole(
  user: PublicUser,
  res: ServerResponse,
  allowedRoles: UserRole[]
): boolean {
  if (!allowedRoles.includes(user.role)) {
    sendError(res, 403, "Accès refusé : permissions insuffisantes.");
    return false;
  }
  return true;
}
