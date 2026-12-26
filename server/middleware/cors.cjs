"use strict";
const cors = require("cors");
const { isProd } = require("../config/env.cjs");

const isAllowedOrigin = (origin, host) => {
  const extra = (process.env.CORS_ORIGINS || "").split(",").map((entry) => entry.trim());
  return (
    origin === "https://design-den1.vercel.app" ||
    extra.includes(origin) || // for example one Vercel preview address
    (URL.canParse(origin) && new URL(origin).host === host) || // the server's own pages
    (!isProd && /^http:\/\/localhost:\d+$/.test(origin))
  );
};

module.exports = cors((req, callback) => {
  const origin = req.get("origin");
  // No Origin header: not a cross-site browser request
  if (origin && !isAllowedOrigin(origin, req.get("host"))) {
    console.log("⚠️  CORS blocked origin:", origin);
    return callback(Object.assign(new Error("Not allowed by CORS"), { status: 403 }));
  }
  callback(null, {
    origin: true,
    credentials: true,
    exposedHeaders: ["X-Cache", "X-Cache-Key", "X-Cache-TTL", "X-Auth-Token"],
  });
});
