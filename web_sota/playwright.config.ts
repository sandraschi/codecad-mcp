import { defineConfig, devices } from "@playwright/test";

const BACKEND = "http://127.0.0.1:11082";
const FRONTEND = "http://127.0.0.1:11083";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  retries: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: FRONTEND,
    headless: true,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Specs navigate the SPA, so BOTH the backend and the frontend must be served.
  webServer: [
    {
      command:
        "uv run uvicorn codecad_mcp.server:app --host 127.0.0.1 --port 11082 --log-level warning",
      url: `${BACKEND}/api/health`,
      cwd: "../",
      timeout: 180000,
      reuseExistingServer: !process.env.CI,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "bun run dev -- --port 11083 --host 127.0.0.1",
      url: FRONTEND,
      timeout: 180000,
      reuseExistingServer: !process.env.CI,
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
