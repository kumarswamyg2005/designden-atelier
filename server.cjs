// Load a local .env when there is one. Values already in the environment win.
try {
  process.loadEnvFile(require("path").join(__dirname, ".env"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

if (!process.env.SESSION_SECRET) {
  console.error(
    "SESSION_SECRET is not set. Copy .env.example to .env and set it before starting the server.",
  );
  process.exit(1);
}

const fs = require("fs");
const net = require("net");
const path = require("path");
const { app } = require("./server/app.cjs");
const { connect, close } = require("./server/config/database.cjs");
const { initializeDeliveryPartners } = require("./server/services/deliveryPartners.cjs");

const PREFERRED_PORT = parseInt(process.env.PORT, 10) || 5174;

function findFreePort(startPort) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(startPort, "0.0.0.0", () => {
      srv.close(() => resolve(startPort));
    });
    srv.on("error", () => resolve(findFreePort(startPort + 1)));
  });
}

async function start() {
  try {
    await connect();
  } catch (error) {
    console.error(`Could not connect to MongoDB (${error.message}). Is it running? Try: docker compose up -d mongodb`);
    process.exit(1);
  }
  await initializeDeliveryPartners();
  const PORT = await findFreePort(PREFERRED_PORT);
  app.listen(PORT, "0.0.0.0", () => {
    // Vite and start.cjs read the actual port from this file
    fs.writeFileSync(path.join(__dirname, ".port"), String(PORT));
    console.log(`✅ Server running on port ${PORT}`);
    if (PORT !== PREFERRED_PORT) {
      console.log(`ℹ️  Port ${PREFERRED_PORT} was busy — using port ${PORT} instead`);
    }
  });
}

if (require.main === module) start();

module.exports = { app, connect, close, start };
