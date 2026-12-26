"use strict";
const crypto = require("crypto");
const { newRouter } = require("../lib/http.cjs");

// Custom CSRF Protection (Session-based)
// Critical for secure checkout and payment forms

// Generate CSRF Token for checkout security
const generateCsrfToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

// CSRF Protection Middleware - every write in a logged-in session must carry the session's token.
// Before login there is nothing to forge, and CORS already refuses other origins.
const csrfProtection = (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !req.session.user) return next();

  const given = Buffer.from(req.get("x-csrf-token") || "");
  const expected = Buffer.from(req.session.csrfToken || "");
  if (!expected.length || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(403).json({
      success: false,
      code: "CSRF",
      message: "Your session was refreshed. Please try again.",
    });
  }
  next();
};

console.log("✅ CSRF protection middleware configured (Hari - Checkout Security)");

const router = newRouter();

// =============================================================================
// CSRF TOKEN ENDPOINT (Hari)
// =============================================================================

// Get CSRF Token - Frontend should call this before making POST/PUT/DELETE requests
router.get("/api/csrf-token", (req, res) => {
  // One token per session, so several open tabs keep working
  req.session.csrfToken ??= generateCsrfToken();
  res.json({ success: true, csrfToken: req.session.csrfToken });
});

module.exports = { csrfProtection, csrfTokenRoute: router };
