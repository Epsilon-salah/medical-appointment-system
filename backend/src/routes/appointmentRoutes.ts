import type { IncomingMessage, ServerResponse } from "node:http";
import {
  handleBookAppointment,
  handleCancelAppointment,
  handleDownloadAppointmentPdf,
  handleGetAppointment,
  handleMyAppointments,
  handleUpdateAppointmentStatus,
} from "../controllers/appointmentController.js";

/**
 * Handles /api/appointments routes:
 * - POST /api/appointments
 * - GET /api/appointments/my
 * - GET /api/appointments/:id
 * - GET /api/appointments/:id/pdf
 * - PUT /api/appointments/:id/cancel
 * - PUT /api/appointments/:id/status
 */
export async function handleAppointmentRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string
): Promise<boolean> {
  if (method === "POST" && pathname === "/api/appointments") {
    await handleBookAppointment(req, res);
    return true;
  }

  if (method === "GET" && pathname === "/api/appointments/my") {
    await handleMyAppointments(req, res);
    return true;
  }

  const cancelMatch = pathname.match(/^\/api\/appointments\/([^/]+)\/cancel$/);
  if (cancelMatch && cancelMatch[1] && method === "PUT") {
    await handleCancelAppointment(req, res, cancelMatch[1]);
    return true;
  }

  const statusMatch = pathname.match(/^\/api\/appointments\/([^/]+)\/status$/);
  if (statusMatch && statusMatch[1] && method === "PUT") {
    await handleUpdateAppointmentStatus(req, res, statusMatch[1]);
    return true;
  }

  const pdfMatch = pathname.match(/^\/api\/appointments\/([^/]+)\/pdf$/);
  if (pdfMatch && pdfMatch[1] && method === "GET") {
    await handleDownloadAppointmentPdf(req, res, pdfMatch[1]);
    return true;
  }

  const singleMatch = pathname.match(/^\/api\/appointments\/([^/]+)$/);
  if (singleMatch && singleMatch[1] && method === "GET") {
    await handleGetAppointment(req, res, singleMatch[1]);
    return true;
  }

  return false;
}
