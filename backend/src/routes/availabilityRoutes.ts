import type { IncomingMessage, ServerResponse } from "node:http";
import {
  handleCreateSlot,
  handleDeleteSlot,
  handleListDoctorAvailability,
  handleUpdateSlot,
} from "../controllers/availabilityController.js";

/**
 * Handles availability routes:
 * - GET /api/doctors/:id/availability
 * - POST /api/availability
 * - PUT /api/availability/:id
 * - DELETE /api/availability/:id
 */
export async function handleAvailabilityRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string,
  url: URL
): Promise<boolean> {
  // GET /api/doctors/:id/availability
  const doctorSlotsMatch = pathname.match(/^\/api\/doctors\/([^/]+)\/availability$/);
  if (doctorSlotsMatch && doctorSlotsMatch[1] && method === "GET") {
    const includeAll = url.searchParams.get("all") === "true";
    await handleListDoctorAvailability(req, res, doctorSlotsMatch[1], includeAll);
    return true;
  }

  // POST /api/availability
  if (method === "POST" && pathname === "/api/availability") {
    await handleCreateSlot(req, res);
    return true;
  }

  // PUT or DELETE /api/availability/:id
  const slotMatch = pathname.match(/^\/api\/availability\/([^/]+)$/);
  if (slotMatch && slotMatch[1]) {
    const slotId = slotMatch[1];

    if (method === "PUT") {
      await handleUpdateSlot(req, res, slotId);
      return true;
    }

    if (method === "DELETE") {
      await handleDeleteSlot(req, res, slotId);
      return true;
    }
  }

  return false;
}
