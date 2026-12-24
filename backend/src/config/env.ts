import fs from "node:fs";
import path from "node:path";

/**
 * Loads environment variables from backend/.env into process.env.
 * We write this simple helper instead of installing a package like dotenv,
 * so the code stays easy to read and understand.
 */
export function loadEnv(): void {
  const envPath = path.resolve(process.cwd(), ".env");

  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, "utf-8");
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Skip empty lines and comments
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();

    // Do not overwrite variables already set in the system environment
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export const config = {
  get port(): number {
    return Number(process.env.PORT) || 3000;
  },
  get mongoUri(): string {
    return process.env.MONGO_URI || "mongodb://127.0.0.1:27017";
  },
  get dbName(): string {
    return process.env.DB_NAME || "medical_appointment_db";
  },
  get jwtSecret(): string {
    return process.env.JWT_SECRET || "dev_secret_key_change_me_in_production";
  },
  get jwtExpiresIn(): string {
    return process.env.JWT_EXPIRES_IN || "24h";
  },
};
