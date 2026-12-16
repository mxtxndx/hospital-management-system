import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  use: {
    channel: process.env.HMS_BROWSER === "chromium" ? undefined : "msedge",
    baseURL: "http://127.0.0.1:5189",
    timezoneId: "Africa/Kampala",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5189 --strictPort",
    url: "http://127.0.0.1:5189",
    env: { VITE_API_BASE_URL: "http://127.0.0.1:5189/api" },
  },
});
