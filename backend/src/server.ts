import http from "node:http";
import { closeDatabase, connectToDatabase } from "./config/database.js";
import { config, loadEnv } from "./config/env.js";
import { ensureIndexes } from "./config/indexes.js";
import { handleApiRequest } from "./router.js";
import { serveStaticFile } from "./static.js";

/**
 * Entry point of the backend server.
 * 1. Loads environment variables from .env
 * 2. Connects to MongoDB and ensures required indexes
 * 3. Starts the native Node.js HTTP server
 */
async function startServer(): Promise<void> {
  loadEnv();

  try {
    await connectToDatabase();
    await ensureIndexes();
  } catch (error) {
    console.error("Failed to connect to MongoDB. Is MongoDB running?");
    console.error(error);
    process.exit(1);
  }

  const server = http.createServer(async (req, res) => {
    const requestUrl = req.url || "/";

    if (requestUrl.startsWith("/api/")) {
      await handleApiRequest(req, res);
    } else {
      serveStaticFile(req, res);
    }
  });

  server.listen(config.port, () => {
    console.log(`Server is running at http://localhost:${config.port}`);
    console.log(`Health check: http://localhost:${config.port}/api/health`);
  });

  // Gracefully close MongoDB when pressing Ctrl+C
  const shutdown = async () => {
    console.log("\nShutting down server...");
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer();
