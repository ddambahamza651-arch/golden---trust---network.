import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured");
}

export const database = new Pool({
  connectionString,
  connectionTimeoutMillis: 5_000,
  ssl: process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: true }
    : false
});

database.on("error", (error) => {
  console.error("GTN database error:", error);
});
