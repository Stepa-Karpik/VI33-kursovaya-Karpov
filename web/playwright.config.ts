import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:8049";
export default defineConfig({
  testDir: "./tests",
  timeout: 45000,
  workers: 1,
  use: {
    baseURL,
    channel: "msedge",
    locale: "ru-RU",
    screenshot: "only-on-failure",
  },
  webServer: {
    cwd: "..",
    command:
      ".venv\\Scripts\\python.exe -m uvicorn app.main:app --port 8049 --no-proxy-headers --no-access-log",
    url: baseURL,
    env: { POLIS_TEST: "1", POLIS_ORIGIN: baseURL },
    reuseExistingServer: false,
  },
});
