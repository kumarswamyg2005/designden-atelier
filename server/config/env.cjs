"use strict";
// isProd: true when running on Render (RENDER env var) or NODE_ENV=production
const isProd = process.env.NODE_ENV === "production" || !!process.env.RENDER;

module.exports = { isProd };
