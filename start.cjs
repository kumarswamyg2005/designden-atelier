/**
 * DesignDen Smart Startup
 * Starts backend first, waits for it to bind a port, then starts Vite.
 * This ensures the Vite proxy points at the port the backend actually got.
 */

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const portFile = path.join(__dirname, ".port");

// Remove stale .port file from previous run
try {
  fs.unlinkSync(portFile);
} catch (_) {}

console.log("🚀 Starting DesignDen...\n");

// ── 1. Start backend ─────────────────────────────────────────
const server = spawn(process.execPath, ["server.cjs"], {
  stdio: "inherit",
  cwd: __dirname,
});

server.on("error", (err) => {
  console.error("❌ Failed to start backend:", err.message);
  process.exit(1);
});

let vite;
const stop = (code) => {
  vite?.kill();
  server.kill();
  process.exit(code);
};
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

// Neither half is useful alone, and a leftover Vite would block the next start
server.on("exit", (code) => {
  console.error(`❌ Backend stopped (code ${code})`);
  stop(code || 1);
});

// ── 2. Wait for .port file (max 15 seconds) ──────────────────
let elapsed = 0;
const INTERVAL = 100;
const MAX_WAIT = 15000;

const poll = setInterval(() => {
  elapsed += INTERVAL;

  if (fs.existsSync(portFile)) {
    clearInterval(poll);
    const port = fs.readFileSync(portFile, "utf8").trim();
    console.log(`\n🎨 Backend ready on port ${port} — starting frontend...\n`);

    // ── 3. Start Vite ───────────────────────────────────────
    vite = spawn(process.execPath, [path.join(__dirname, "node_modules/vite/bin/vite.js")], {
      stdio: "inherit",
      cwd: __dirname,
    });
    vite.on("exit", (code) => stop(code || 0));
  } else if (elapsed >= MAX_WAIT) {
    clearInterval(poll);
    console.error("❌ Backend did not start within 15 seconds. Aborting.");
    stop(1);
  }
}, INTERVAL);
