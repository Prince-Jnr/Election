import { defineConfig } from "drizzle-kit";
import { loadServerEnv } from "@ewn/config";

const env = loadServerEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "../drizzle",
  dbCredentials: { url: env.databaseUrl },
  strict: true,
  verbose: true,
});
