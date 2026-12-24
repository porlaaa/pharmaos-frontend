import { defineConfig } from "@playwright/test";
export default defineConfig({
  workers: 1,
  testDir: "e2e",
  timeout: 120000,
  use: {
    baseURL: "http://127.0.0.1:35173",
    viewport: { width: 1440, height: 920 },
    trace: "off",
    video: "off",
  },
});
