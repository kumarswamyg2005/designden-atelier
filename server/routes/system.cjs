"use strict";
// Pincode lookup, health and the cache benchmark.
const mongoose = require("mongoose");
const { Product } = require("../models/index.cjs");
const { HttpError, newRouter, route } = require("../lib/http.cjs");
const { cacheAvailable, cacheGet, cacheSet } = require("../lib/cache.cjs");

const router = newRouter();

router.get("/api/pincode/:pincode", route(async (req, res) => {
  const { pincode } = req.params;
  if (!/^[1-9][0-9]{5}$/.test(pincode)) throw new HttpError(400, "Invalid pincode format");
  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, { signal: AbortSignal.timeout(5000) });
    const office = (await response.json())?.[0]?.PostOffice?.[0];
    if (!office) return res.json({ success: false, message: "Pincode not found. Please enter city and state manually." });
    res.json({ success: true, data: { city: office.District, state: office.State, area: office.Name } });
  } catch {
    res.json({ success: false, message: "Unable to lookup pincode. Please enter city and state manually." });
  }
}));

router.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    mongodb: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    redis: cacheAvailable() ? "connected" : "unavailable",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

router.get("/api/cache/benchmark", route(async (_req, res) => {
  const timed = async (work) => {
    const from = performance.now();
    const result = await work();
    return [Math.round((performance.now() - from) * 100) / 100, result];
  };
  const [dbQueryMs, products] = await timed(() => Product.find({ featured: true }).limit(6).lean());
  if (!cacheAvailable()) {
    return res.json({ success: true, benchmark: { dbQueryMs, cacheHitMs: null, note: "Redis not running — start Redis to see cache benchmark" } });
  }
  await cacheSet("bench:featured", products, 30);
  const [cacheHitMs] = await timed(() => cacheGet("bench:featured"));
  res.json({ success: true, benchmark: { dbQueryMs, cacheHitMs, improvementPct: Math.round((1 - cacheHitMs / dbQueryMs) * 100) } });
}));

module.exports = router;
