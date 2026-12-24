import type { IncomingMessage, ServerResponse } from "node:http";
import {
  handleAdminListAppointments,
  handleAdminListUsers,
  handleAdminStatistics,
  handleAdminUpdateUserStatus,
} from "../controllers/adminController.js";

/**
 * Handles /api/admin/* routes:
 * - GET /api/admin/users
 * - GET /api/admin/appointments
 * - GET /api/admin/statistics
 * - PUT /api/admin/users/:id/status
 */
export async function handleAdminRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string
): Promise<boolean> {
  if (method === "GET" && pathname === "/api/admin/users") {
    await handleAdminListUsers(req, res);
    return true;
  }

  if (method === "GET" && pathname === "/api/admin/appointments") {
    await handleAdminListAppointments(req, res);
    return true;
  }

  if (method === "GET" && pathname === "/api/admin/statistics") {
    await handleAdminStatistics(req, res);
    return true;
  }

  const statusMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
  if (statusMatch && statusMatch[1] && method === "PUT") {
    await handleAdminUpdateUserStatus(req, res, statusMatch[1]);
    return true;
  }

  return false;
}
