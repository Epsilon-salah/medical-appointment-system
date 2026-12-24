import type { IncomingMessage, ServerResponse } from "node:http";
import { isDatabaseConnected } from "./config/database.js";
import { config } from "./config/env.js";
import { handleAdminRoutes } from "./routes/adminRoutes.js";
import { handleAppointmentRoutes } from "./routes/appointmentRoutes.js";
import { handleAuthRoutes } from "./routes/authRoutes.js";
import { handleAvailabilityRoutes } from "./routes/availabilityRoutes.js";
import { handleDoctorRoutes } from "./routes/doctorRoutes.js";
import { sendError, sendJson } from "./utils/response.js";

/**
 * Central API router using Node.js native http module.
 * All requests starting with /api/ are handled here.
 *
 * Future phases will add routes for:
 * - Phase 3: /api/doctors/*
 * - Phase 4: /api/availability/*
 * - Phase 5: /api/appointments/*
 * - Phase 7: /api/admin/*
 */
export async function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const method = req.method || "GET";
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  // Handle browser CORS preflight requests
  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    res.end();
    return;
  }

  try {
    // Phase 1 health check route to verify server + MongoDB status
    if (method === "GET" && pathname === "/api/health") {
      const dbConnected = await isDatabaseConnected();
      sendJson(res, 200, {
        success: true,
        message: "API opérationnelle",
        database: {
          name: config.dbName,
          connected: dbConnected,
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Phase 2: Authentication routes
    if (pathname.startsWith("/api/auth/")) {
      const handled = await handleAuthRoutes(req, res, method, pathname);
      if (handled) {
        return;
      }
    }

    // Phase 4: Availability routes (check /api/doctors/:id/availability before /api/doctors/:id)
    if (
      pathname === "/api/availability" ||
      pathname.startsWith("/api/availability/") ||
      /^\/api\/doctors\/[^/]+\/availability$/.test(pathname)
    ) {
      const handled = await handleAvailabilityRoutes(req, res, method, pathname, url);
      if (handled) {
        return;
      }
    }

    // Phase 3: Doctor routes
    if (pathname === "/api/doctors" || pathname.startsWith("/api/doctors/")) {
      const handled = await handleDoctorRoutes(req, res, method, pathname, url);
      if (handled) {
        return;
      }
    }

    // Phase 5: Appointment routes
    if (
      pathname === "/api/appointments" ||
      pathname.startsWith("/api/appointments/")
    ) {
      const handled = await handleAppointmentRoutes(req, res, method, pathname);
      if (handled) {
        return;
      }
    }

    // Phase 7: Administration routes
    if (pathname.startsWith("/api/admin/")) {
      const handled = await handleAdminRoutes(req, res, method, pathname);
      if (handled) {
        return;
      }
    }

    // No matching API route found
    sendError(res, 404, `Route API introuvable : ${method} ${pathname}`);
  } catch (error) {
    console.error("Unhandled API error:", error);
    sendError(res, 500, "Erreur interne du serveur.");
  }
}
