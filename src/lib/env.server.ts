import "server-only";
import { z } from "zod";

/** Server-only secrets. Importing this file from client code fails the build. */
const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
});

export const serverEnv = serverSchema.parse({
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
});
