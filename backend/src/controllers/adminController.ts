import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  getPlatformStatistics,
  listAllAppointments,
  listAllUsers,
  setUserActiveStatus,
} from "../services/adminService.js";
import { HttpError, readJsonBody } from "../utils/body.js";
import { sendError, sendJson } from "../utils/response.js";

/**
 * GET /api/admin/users
 */
export async function handleAdminListUsers(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["admin"])) return;

  try {
    const users = await listAllUsers();
    sendJson(res, 200, { success: true, users });
  } catch (error) {
    console.error("Admin list users error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/admin/appointments
 */
export async function handleAdminListAppointments(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["admin"])) return;

  try {
    const appointments = await listAllAppointments();
    sendJson(res, 200, { success: true, appointments });
  } catch (error) {
    console.error("Admin list appointments error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/admin/statistics
 */
export async function handleAdminStatistics(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["admin"])) return;

  try {
    const statistics = await getPlatformStatistics();
    sendJson(res, 200, { success: true, statistics });
  } catch (error) {
    console.error("Admin statistics error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * PUT /api/admin/users/:id/status
 */
export async function handleAdminUpdateUserStatus(
  req: IncomingMessage,
  res: ServerResponse,
  targetUserId: string
): Promise<void> {
  const admin = await requireAuth(req, res);
  if (!admin) return;
  if (!requireRole(admin, res, ["admin"])) return;

  try {
    const body = await readJsonBody<{ isActive?: unknown }>(req);
    const updatedUser = await setUserActiveStatus(
      targetUserId,
      body.isActive,
      admin
    );
    sendJson(res, 200, {
      success: true,
      message: updatedUser.isActive
        ? "Compte utilisateur activé."
        : "Compte utilisateur désactivé.",
      user: updatedUser,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Admin update user status error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}
