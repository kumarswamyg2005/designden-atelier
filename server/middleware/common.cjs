"use strict";
// Middleware every request passes first: security headers, compression, logging and parsing.
const fs = require("fs");
const path = require("path");
// Chetan - Admin & Delivery Admin Dashboard Security
// Responsible for: Admin Dashboard, Delivery Dashboard, User Management
const helmet = require("helmet"); // Security headers for admin panels (XSS, clickjacking protection)

// Harsha - Manager Dashboard Middleware
// Responsible for: Manager Dashboard, Production Milestones, Assign Delivery
const bodyParser = require("body-parser"); // Parse production/milestone form data
const morgan = require("morgan"); // HTTP logging for tracking production activities

// Kumar - 3D Design Studio Performance
// Responsible for: 3D Design Studio, Three.js Preview, Designer Selection, Customization
const compression = require("compression"); // Compress 3D models, images, and design assets

// Hari - Customer Checkout & Session Security
// Responsible for: Home, Shop, Cart, Checkout, Order Tracking, OTP Verification
const cookieParser = require("cookie-parser"); // Manage cart sessions and cookies
// Custom CSRF protection for secure checkout process

const ROOT = path.join(__dirname, "../..");

module.exports = (app) => {
  // CHETAN - Admin & Delivery Dashboard Security Middleware
  // Role: Admin Dashboard, Delivery Admin Dashboard, User Management

  // Helmet: Sets various HTTP headers for security
  // Essential for Admin panels - Protects against: XSS, clickjacking, MIME sniffing
  app.use(
    helmet({
      // Everything comes from this server. WebAssembly unpacks the 3D models; blob: carries their textures.
      contentSecurityPolicy: {
        directives: {
          "script-src": ["'self'", "'wasm-unsafe-eval'"],
          "img-src": ["'self'", "data:", "blob:", "https:"],
          "connect-src": ["'self'", "data:", "blob:"],
          "upgrade-insecure-requests": null, // Docker serves plain http on localhost
        },
      },
      crossOriginEmbedderPolicy: false, // Allow 3D models loading
      crossOriginResourcePolicy: { policy: "cross-origin" }, // Allow images from different origin
    }),
  );
  console.log("✅ Helmet security middleware enabled (Chetan - Admin Security)");

  // KUMAR - 3D Design Studio Performance Middleware
  // Role: 3D Design Studio, Three.js Preview, Designer Selection, Customization

  // Compression: Gzip compress 3D models, textures, and design assets
  // Critical for 3D Design Studio performance with large model files
  app.use(
    compression({
      level: 6, // Compression level (1-9) - balanced for 3D assets
      threshold: 1024, // Only compress responses > 1KB
      filter: (req, res) => {
        // Enable compression for 3D model routes and design assets
        if (req.headers["x-no-compression"]) return false;
        return compression.filter(req, res);
      },
    }),
  );
  console.log("✅ Compression middleware enabled (Kumar - 3D Design Studio)");

  // HARSHA - Manager Dashboard Middleware
  // Role: Manager Dashboard, Production Milestones, Assign Delivery

  // Create logs directory if it doesn't exist
  const logsDir = path.join(ROOT, "logs");
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  // Morgan: HTTP request logging to file
  // Essential for Manager to track production activities and delivery assignments
  const accessLogStream = fs.createWriteStream(
    path.join(ROOT, "logs", "access.log"),
    { flags: "a" }, // Append mode
  );

  // Morgan format: Combined Apache-style logs for production tracking
  if (process.env.NODE_ENV !== "test") {
    app.use(morgan("combined", { stream: accessLogStream })); // Log to file
    app.use(morgan("dev")); // Log to console (colored)
  }
  console.log("✅ Morgan logging middleware enabled (Harsha - Manager Production Tracking)");

  // Body Parser: Parse production milestone and delivery assignment form data
  app.use(bodyParser.json({ limit: "50mb" }));
  app.use(bodyParser.urlencoded({ extended: true, limit: "50mb" }));
  // The parsers leave the body undefined when a request has none. Routes read fields from it either way.
  app.use((req, _res, next) => { req.body ??= {}; next(); });
  console.log("✅ Body-parser middleware enabled (Harsha - Manager Forms)");

  // HARI - Customer Checkout & Session Security Middleware
  // Role: Home, Shop, Cart, Checkout, Order Tracking, OTP Verification

  // Cookie Parser: Manage cart sessions and user preferences
  // Essential for shopping cart persistence and checkout process
  app.use(cookieParser());
  console.log("✅ Cookie-parser middleware enabled (Hari - Cart Sessions)");
};
