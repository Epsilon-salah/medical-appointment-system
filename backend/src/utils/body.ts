import type { IncomingMessage } from "node:http";

const MAX_BODY_SIZE = 1024 * 1024; // 1 MB limit to protect the server

/**
 * Custom error with an HTTP status code so controllers can return
 * clean 400/413 errors instead of generic 500 errors.
 */
export class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Reads and parses the JSON body of a native Node.js HTTP request.
 * In Express, express.json() does this automatically.
 * Here we collect the incoming data chunks ourselves so we see how HTTP works.
 */
export function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage
): Promise<T> {
  return new Promise((resolve, reject) => {
    let rawBody = "";
    let totalSize = 0;

    req.on("data", (chunk: Buffer) => {
      totalSize += chunk.length;
      if (totalSize > MAX_BODY_SIZE) {
        req.destroy();
        reject(new HttpError(400, "Le corps de la requête est trop volumineux."));
        return;
      }
      rawBody += chunk.toString("utf-8");
    });

    req.on("end", () => {
      if (!rawBody.trim()) {
        resolve({} as T);
        return;
      }

      try {
        const parsed = JSON.parse(rawBody) as T;
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
          reject(new HttpError(400, "Le corps JSON doit être un objet."));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, "Format JSON invalide."));
      }
    });

    req.on("error", () => {
      reject(new HttpError(400, "Erreur lors de la lecture de la requête."));
    });
  });
}
