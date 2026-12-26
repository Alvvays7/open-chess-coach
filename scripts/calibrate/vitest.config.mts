// Runs the measuring step with the app's own code (the "@/" imports).
//   npx vitest run --config scripts/calibrate/vitest.config.mts measure
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) },
  },
  test: { include: ["scripts/calibrate/*.calib.ts"], testTimeout: 120_000 },
});
