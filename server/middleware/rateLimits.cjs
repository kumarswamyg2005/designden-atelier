"use strict";
// Chetan - Admin & Delivery Admin Dashboard Security
// Responsible for: Admin Dashboard, Delivery Dashboard, User Management
const rateLimit = require("express-rate-limit"); // Prevent brute-force attacks on admin/auth routes

// CHETAN - Admin Rate Limiting & Brute-Force Protection
// Role: Admin Dashboard, Delivery Admin Dashboard, User Management

// General API Rate Limiter - Protects all admin API endpoints
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  // One screen makes about ten requests, so 100 would lock out normal use within minutes
  limit: () => Number(process.env.RATE_LIMIT_MAX) || 1000,
  skip: (req) => req.path === "/api/health",
  message: {
    success: false,
    message: "Too many requests, please try again in a few minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict Admin Login Rate Limiter (Brute-force protection)
// Prevents unauthorized access to Admin and Delivery dashboards
const loginLimiter = rateLimit({
  windowMs: 30 * 1000, // 30 seconds
  max: 5, // Limit each IP to 5 login attempts per windowMs
  message: {
    success: false,
    message: "Too many login attempts, please try again after 30 seconds",
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Don't count successful logins
});

// One-time codes: enough for resends, too few to flood someone's inbox
const codeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  message: { success: false, message: "Too many code requests, please try again in 10 minutes" },
  standardHeaders: true,
  legacyHeaders: false,
});

console.log("✅ Rate limiting middleware configured (Chetan - Admin Protection)");

module.exports = { apiLimiter, loginLimiter, codeLimiter };
