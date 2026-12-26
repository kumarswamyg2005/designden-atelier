"use strict";
// Builds the Express app. Nothing here connects to a database or opens a port.
const path = require("path");
const express = require("express");
const { apiLimiter } = require("./middleware/rateLimits.cjs");
const { csrfProtection, csrfTokenRoute } = require("./middleware/csrf.cjs");
const { loadSession, loadSessionFromHeader, dropClosedAccounts } = require("./middleware/session.cjs");
const { servePages } = require("./middleware/pages.cjs");

const ROOT = path.join(__dirname, "..");
const app = express();

// Trust X-Forwarded-* only behind a real proxy (Render needs it for secure cookies). Trusting it
// elsewhere would let a client invent addresses and dodge the rate limits.
app.set("trust proxy", Number(process.env.TRUST_PROXY || (process.env.RENDER ? 1 : 0)));

require("./middleware/common.cjs")(app);
app.use(require("./middleware/cors.cjs"));

// Serve static files
app.use("/images", express.static(path.join(ROOT, "public/images")));
app.use("/models", express.static(path.join(ROOT, "public/models")));
app.use("/uploads", express.static(path.join(ROOT, "public/uploads")));

// Serve React frontend in production (Docker / Render), and in the browser tests
if (process.env.NODE_ENV === "production" || process.env.SERVE_FRONTEND) app.use(servePages(path.join(ROOT, "dist")));

app.use(loadSession, loadSessionFromHeader, apiLimiter, csrfProtection, dropClosedAccounts);

require("./config/openapi.cjs")(app);

app.use(csrfTokenRoute);
app.use(require("./routes/auth.cjs"));
app.use(require("./routes/system.cjs"));
app.use(require("./routes/shop.cjs"));
app.use(require("./routes/designers.cjs"));
app.use(require("./routes/customer.cjs"));
app.use(require("./routes/people.cjs"));
app.use(require("./routes/orders.cjs"));
app.use(require("./routes/cart.cjs"));
app.use(require("./routes/payouts.cjs"));

app.use(require("./middleware/errors.cjs"));

module.exports = { app };
