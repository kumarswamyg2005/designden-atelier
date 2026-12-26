"use strict";
const path = require("path");
const express = require("express");

const NOT_PAGES = /^\/(api|api-docs|openapi\.json|images|models|uploads|assets)(\/|$)/;

/**
 * Serve the built frontend. Some pages share their address with an API route (/customer/dashboard), so a
 * browser opening a page gets the app, and the app's own requests, which ask for JSON, go on to the API.
 */
const servePages = (distPath) => {
  const router = express.Router();
  // Built files carry a hash in their name, so a browser may keep them; index.html is always checked again
  router.use("/assets", express.static(path.join(distPath, "assets"), { immutable: true, maxAge: "1y" }));
  router.use(express.static(distPath));
  router.get("*", (req, res, next) => {
    if (NOT_PAGES.test(req.path) || !req.get("accept")?.includes("text/html")) return next();
    res.sendFile(path.join(distPath, "index.html"));
  });
  return router;
};

module.exports = { servePages };
