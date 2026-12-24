import type { IncomingMessage, ServerResponse } from "node:http";
import {
  handleLogin,
  handleMe,
  handleRegister,
} from "../controllers/authController.js";

/**
 * Handles all /api/auth/* routes.
 * Returns true if a route matched, or false otherwise.
 */
export async function handleAuthRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string
): Promise<boolean> {
  if (method === "POST" && pathname === "/api/auth/register") {
    await handleRegister(req, res);
    return true;
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    await handleLogin(req, res);
    return true;
  }

  if (method === "GET" && pathname === "/api/auth/me") {
    await handleMe(req, res);
    return true;
  }

  return false;
}
