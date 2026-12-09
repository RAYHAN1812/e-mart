import { defineConfig } from "vitest/config";

// Database tests run against a throwaway Postgres rebuilt by scripts/db-local-reset.sh.
export default defineConfig({
  test: {
    environment: "node",
    include: ["supabase/tests/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
