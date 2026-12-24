import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  listDoctorAvailability,
  updateAvailabilitySlot,
  type CreateSlotInput,
  type UpdateSlotInput,
} from "../services/availabilityService.js";
import { getDoctorById } from "../services/doctorService.js";
import { HttpError, readJsonBody } from "../utils/body.js";
import { sendError, sendJson } from "../utils/response.js";

/**
 * GET /api/doctors/:id/availability
 * Public: returns upcoming available slots.
 * If ?all=true is requested, only the owning doctor or an admin can see all slots.
 */
export async function handleListDoctorAvailability(
  req: IncomingMessage,
  res: ServerResponse,
  doctorId: string,
  includeAllRequested: boolean
): Promise<void> {
  try {
    let includeAll = false;

    if (includeAllRequested) {
      const user = await requireAuth(req, res);
      if (!user) {
        return;
      }
      const doctor = await getDoctorById(doctorId);
      if (!doctor) {
        sendError(res, 404, "Médecin introuvable.");
        return;
      }
      if (user.role !== "admin" && doctor.userId !== user.id) {
        sendError(res, 403, "Accès refusé à l'ensemble du planning.");
        return;
      }
      includeAll = true;
    }

    const slots = await listDoctorAvailability(doctorId, includeAll);
    sendJson(res, 200, {
      success: true,
      slots,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("List availability error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * POST /api/availability
 * Protected (doctor only): creates a new slot for the logged-in doctor.
 */
export async function handleCreateSlot(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["doctor"])) return;

  try {
    const body = await readJsonBody<CreateSlotInput>(req);
    const slot = await createAvailabilitySlot(body, user);

    sendJson(res, 200, {
      success: true,
      message: "Créneau ajouté avec succès.",
      slot,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Create slot error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * PUT /api/availability/:id
 * Protected (owner doctor or admin): updates a slot.
 */
export async function handleUpdateSlot(
  req: IncomingMessage,
  res: ServerResponse,
  slotId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["doctor", "admin"])) return;

  try {
    const body = await readJsonBody<UpdateSlotInput>(req);
    const slot = await updateAvailabilitySlot(slotId, body, user);

    sendJson(res, 200, {
      success: true,
      message: "Créneau mis à jour avec succès.",
      slot,
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Update slot error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}

/**
 * DELETE /api/availability/:id
 * Protected (owner doctor or admin): deletes a non-booked slot.
 */
export async function handleDeleteSlot(
  req: IncomingMessage,
  res: ServerResponse,
  slotId: string
): Promise<void> {
  const user = await requireAuth(req, res);
  if (!user) return;
  if (!requireRole(user, res, ["doctor", "admin"])) return;

  try {
    await deleteAvailabilitySlot(slotId, user);
    sendJson(res, 200, {
      success: true,
      message: "Créneau supprimé avec succès.",
    });
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error.statusCode, error.message);
      return;
    }
    console.error("Delete slot error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}
