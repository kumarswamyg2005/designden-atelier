// Browser tests. They build the app and run it on their own port with their own local database.
const { defineConfig } = require("@playwright/test");

const PORT = 5280;

module.exports = defineConfig({
  testDir: "tests/e2e",
  timeout: 90000,
  expect: { timeout: 15000 },
  fullyParallel: true,
  workers: 2, // several 3D pages at once are heavy: more workers are slower, not faster
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    actionTimeout: 10000, // a missing button fails in seconds, not at the test timeout
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
    launchOptions: { args: ["--use-gl=angle", "--enable-gpu"] }, // the 3D studio needs WebGL
  },
  webServer: {
    command: "npx vite build --logLevel warn && node tests/e2e/server.cjs",
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 240000, // building takes long on a busy machine
    env: { PORT: String(PORT), VITE_API_URL: "" },
  },
});
