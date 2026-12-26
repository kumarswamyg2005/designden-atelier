// The app as in production (built frontend and API on one port) on a fresh local test database.
const { DATABASE } = require("./helpers.cjs");

Object.assign(process.env, {
  NODE_ENV: "test",
  SERVE_FRONTEND: "true",
  MONGODB_URI: DATABASE,
  SESSION_SECRET: "browser-tests-only",
  RATE_LIMIT_MAX: "100000",
  TRUST_PROXY: "1", // lets each test visitor have an address of its own, see helpers.cjs
  LOG_DEV_CODES: "true",
  REDIS_URL: "",
  EMAIL_USER: "",
  EMAIL_PASS: "",
});

const mongoose = require("mongoose");

(async () => {
  // Erase before the app loads: its session store starts building an index at once
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  const { app, connect } = require("../../server.cjs");
  const { seed } = require("../../scripts/seed-local.cjs");
  await connect();
  await seed(mongoose.connection);
  app.listen(Number(process.env.PORT), "127.0.0.1");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
