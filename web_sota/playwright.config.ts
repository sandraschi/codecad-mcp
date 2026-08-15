import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  retries: 1,
  use: {
    baseURL: "http://127.0.0.1:11083",
    headless: true,
  },
  webServer: {
    command: "uv run uvicorn codecad_mcp.server:app --host 127.0.0.1 --port 11082 --log-level warning",
    port: 11082,
    cwd: "../",
    timeout: 60000,
    reuseExistingServer: false,
  },
});
