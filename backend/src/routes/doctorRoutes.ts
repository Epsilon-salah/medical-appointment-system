import type { IncomingMessage, ServerResponse } from "node:http";
import {
  handleGetDoctor,
  handleListDoctors,
  handleUpdateDoctor,
} from "../controllers/doctorController.js";

/**
 * Handles /api/doctors routes:
 * - GET /api/doctors
 * - GET /api/doctors/:id
 * - PUT /api/doctors/:id
 *
 * (Note: /api/doctors/:id/availability will be added in Phase 4.)
 */
export async function handleDoctorRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string,
  url: URL
): Promise<boolean> {
  // GET /api/doctors
  if (method === "GET" && pathname === "/api/doctors") {
    const specialty = url.searchParams.get("specialty") || undefined;
    await handleListDoctors(res, specialty);
    return true;
  }

  // Match /api/doctors/:id (exactly 4 parts when split on "/")
  const match = pathname.match(/^\/api\/doctors\/([^/]+)$/);
  if (match && match[1]) {
    const doctorId = match[1];

    if (method === "GET") {
      await handleGetDoctor(res, doctorId);
      return true;
    }

    if (method === "PUT") {
      await handleUpdateDoctor(req, res, doctorId);
      return true;
    }
  }

  return false;
}
