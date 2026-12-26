"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const express = require("express");
const request = require("supertest");
const { servePages } = require("../../server/middleware/pages.cjs");

const dist = fs.mkdtempSync(path.join(os.tmpdir(), "designden-dist-"));
fs.writeFileSync(path.join(dist, "index.html"), "<title>app</title>");
fs.writeFileSync(path.join(dist, "app.js"), "js");
const app = express().use(servePages(dist));
const server = app.listen(0, "127.0.0.1");
app.get("/customer/dashboard", (_req, res) => res.json({ success: true }));
app.get("/api/thing", (_req, res) => res.json({ success: true }));
app.get("/api-docs/", (_req, res) => res.send("docs"));
afterAll(() => {
  server.close();
  fs.rmSync(dist, { recursive: true });
});

const BROWSER = "text/html,application/xhtml+xml,*/*;q=0.8";
const get = (url, accept) => request(server).get(url).set("Accept", accept);

test("opening or refreshing a page gives the app, while the app's own requests reach the API", async () => {
  expect((await get("/customer/dashboard", BROWSER)).text).toContain("app");
  expect((await get("/shop/123", BROWSER)).text).toContain("app");
  expect((await get("/customer/dashboard", "application/json, text/plain, */*")).body).toEqual({ success: true });
  expect((await get("/api/thing", BROWSER)).body).toEqual({ success: true });
  expect((await get("/api-docs/", BROWSER)).text).toBe("docs");
  expect((await get("/app.js", "*/*")).text).toBe("js");
  expect((await get("/api/missing", BROWSER)).status).toBe(404);
  expect((await get("/assets/missing.js", "*/*")).status).toBe(404);
});
