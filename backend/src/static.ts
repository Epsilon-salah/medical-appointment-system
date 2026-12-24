import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { sendError } from "./utils/response.js";

// Resolve the frontend directory relative to backend/
const FRONTEND_DIR = path.resolve(process.cwd(), "..", "frontend");

// Simple map from file extensions to HTTP Content-Type headers
const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

/**
 * Serves static files from the frontend/ folder.
 * Example URLs:
 *   /                    -> frontend/pages/index.html
 *   /pages/login.html    -> frontend/pages/login.html
 *   /css/style.css       -> frontend/css/style.css
 *   /js/api.js           -> frontend/js/api.js
 */
export function serveStaticFile(
  req: IncomingMessage,
  res: ServerResponse
): void {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  let requestPath = decodeURIComponent(url.pathname);

  // Default home page
  if (requestPath === "/") {
    requestPath = "/pages/index.html";
  }

  // Build absolute file path and protect against path traversal (e.g. ../../)
  const filePath = path.resolve(FRONTEND_DIR, `.${requestPath}`);
  if (!filePath.startsWith(FRONTEND_DIR + path.sep)) {
    sendError(res, 400, "Chemin de fichier invalide.");
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      sendError(res, 404, "Page ou ressource introuvable.");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        sendError(res, 500, "Impossible de lire le fichier demandé.");
        return;
      }

      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    });
  });
}
