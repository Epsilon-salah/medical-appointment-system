import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  bookAppointment,
  cancelAppointment,
  getAppointmentByIdAuthorized,
  listMyAppointments,
  updateAppointmentStatus,
} from "../services/appointmentService.js";
import { generateAppointmentPdf } from "../services/pdfService.js";
import { HttpError, readJsonBody } from "../utils/body.js";
import { sendError, sendJson } from "../utils/response.js";

/**
 * POST /api/appointments
 * Protected (patient only): books an available slot atomically.
 */
export async function handleBookAppointment(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["patient"])) return;

  try {
    const body = await readJsonBody<{ slotId?: unknown }>(req);
    if (typeof body.slotId !== "string" || !body.slotId.trim()) {
      sendError(res, 400, "Le champ slotId est obligatoire.");
      return;
    }

    const appointment = await bookAppointment(body.slotId.trim(), user);
    sendJson(res, 200, {
      success: true,
      message: "Rendez-vous confirmé avec succès.",
      appointment,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Book appointment error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/appointments/my
 * Protected: returns appointments of the logged-in patient or doctor.
 */
export async function handleMyAppointments(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const appointments = await listMyAppointments(user);
    sendJson(res, 200, {
      success: true,
      appointments,
    });
  } catch (error) {
    console.error("List my appointments error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/appointments/:id
 * Protected: owning patient, assigned doctor, or admin only.
 */
export async function handleGetAppointment(
  req: IncomingMessage,
  res: ServerResponse,
  appointmentId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const appointment = await getAppointmentByIdAuthorized(appointmentId, user);
    sendJson(res, 200, {
      success: true,
      appointment,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Get appointment error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * PUT /api/appointments/:id/cancel
 * Protected: owning patient, assigned doctor, or admin.
 */
export async function handleCancelAppointment(
  req: IncomingMessage,
  res: ServerResponse,
  appointmentId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const appointment = await cancelAppointment(appointmentId, user);
    sendJson(res, 200, {
      success: true,
      message: "Rendez-vous annulé et créneau libéré.",
      appointment,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Cancel appointment error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * PUT /api/appointments/:id/status
 * Protected: assigned doctor or admin.
 */
export async function handleUpdateAppointmentStatus(
  req: IncomingMessage,
  res: ServerResponse,
  appointmentId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["doctor", "admin"])) return;

  try {
    const body = await readJsonBody<{ status?: unknown }>(req);
    const appointment = await updateAppointmentStatus(
      appointmentId,
      body.status,
      user
    );
    sendJson(res, 200, {
      success: true,
      message: "Statut du rendez-vous mis à jour.",
      appointment,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Update appointment status error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/appointments/:id/pdf
 * Protected: owning patient, assigned doctor, or admin.
 * Generates and downloads the appointment confirmation as a PDF file.
 */
export async function handleDownloadAppointmentPdf(
  req: IncomingMessage,
  res: ServerResponse,
  appointmentId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;

  try {
    const appointment = await getAppointmentByIdAuthorized(appointmentId, user);
    const pdfBuffer = await generateAppointmentPdf(appointment);
    const fileName = `confirmation-${appointment.confirmationCode}.pdf`;

    res.writeHead(200, {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": pdfBuffer.length,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    res.end(pdfBuffer);
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("PDF generation error:", error);
    sendError(res, 500, "Impossible de générer le PDF de confirmation.");
  }
}
