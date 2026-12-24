import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  getDoctorById,
  listDoctors,
  updateDoctorProfile,
  type UpdateDoctorInput,
} from "../services/doctorService.js";
import { HttpError, readJsonBody } from "../utils/body.js";
import { sendError, sendJson } from "../utils/response.js";

/**
 * GET /api/doctors
 * Public route: returns the list of available doctors.
 * Supports optional query parameter: ?specialty=Cardiologie
 */
export async function handleListDoctors(
  res: ServerResponse,
  specialty?: string
): Promise<void> {
  try {
    const doctors = await listDoctors(specialty);
    sendJson(res, 200, {
      success: true,
      doctors,
    });
  } catch (error) {
    console.error("List doctors error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * GET /api/doctors/:id
 * Public route: returns details of a single doctor.
 */
export async function handleGetDoctor(
  res: ServerResponse,
  doctorId: string
): Promise<void> {
  try {
    const doctor = await getDoctorById(doctorId);
    if (!doctor) {
      sendError(res, 404, "Médecin introuvable.");
      return;
    }

    sendJson(res, 200, {
      success: true,
      doctor,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Get doctor error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * PUT /api/doctors/:id
 * Protected route: only the owner doctor or an admin can update the profile.
 */
export async function handleUpdateDoctor(
  req: IncomingMessage,
  res: ServerResponse,
  doctorId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) {
    return;
  }

  if (!requireRole(user, res, ["doctor", "admin"])) {
    return;
  }

  try {
    const body = await readJsonBody<UpdateDoctorInput>(req);
    const doctor = await updateDoctorProfile(doctorId, body, user);

    sendJson(res, 200, {
      success: true,
      message: "Profil médecin mis à jour avec succès.",
      doctor,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Update doctor error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}
