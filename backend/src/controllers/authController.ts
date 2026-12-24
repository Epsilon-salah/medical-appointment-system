import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth } from "../middleware/auth.js";
import {
  loginUser,
  registerPatient,
  type LoginInput,
  type RegisterInput,
} from "../services/authService.js";
import { HttpError, readJsonBody } from "../utils/body.js";
import { sendError, sendJson } from "../utils/response.js";

/**
 * POST /api/auth/register
 * Creates a new patient account and returns a JWT token.
 */
export async function handleRegister(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const body = await readJsonBody<RegisterInput>(req);
    const result = await registerPatient(body);

    sendJson(res, 200, {
      success: true,
      message: "Compte patient créé avec succès.",
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Register error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * POST /api/auth/login
 * Verifies email and password and returns a JWT token.
 */
export async function handleLogin(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const body = await readJsonBody<LoginInput>(req);
    const result = await loginUser(body);

    sendJson(res, 200, {
      success: true,
      message: "Connexion réussie.",
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Login error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/auth/me
 * Protected route: returns the currently logged-in user profile.
 */
export async function handleMe(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) {
    return; // requireAuth already sent the 401 response
  }

  sendJson(res, 200, {
    success: true,
    user,
  });
}
