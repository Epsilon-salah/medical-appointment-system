import { Db, MongoClient } from "mongodb";
import { config } from "./env.js";

// Keep one shared MongoClient and Db instance for the whole application
let client: MongoClient | null = null;
let database: Db | null = null;

/**
 * Connects to MongoDB using the official MongoDB Node.js Driver.
 * Called once when the server starts.
 */
export async function connectToDatabase(): Promise<Db> {
  if (database) {
    return database;
  }

  client = new MongoClient(config.mongoUri);
  await client.connect();

  database = client.db(config.dbName);

  // Quick ping to confirm the connection is alive
  await database.command({ ping: 1 });
  console.log(`Connected to MongoDB database: ${config.dbName}`);

  return database;
}

/**
 * Returns the active database instance.
 * Throws a clear error if connectToDatabase() was not called first.
 */
export function getDb(): Db {
  if (!database) {
    throw new Error("Database not initialized. Call connectToDatabase() first.");
  }
  return database;
}

/**
 * Checks whether MongoDB currently responds to a ping command.
 * Used by GET /api/health.
 */
export async function isDatabaseConnected(): Promise<boolean> {
  if (!database) {
    return false;
  }

  try {
    await database.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Cleanly closes the MongoDB connection when the server stops.
 */
export async function closeDatabase(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    database = null;
    console.log("MongoDB connection closed.");
  }
}
