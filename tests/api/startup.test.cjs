"use strict";
const { spawnSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const { setup, app, request } = require("./helpers.cjs");

setup();

test("health answers without opening a port", async () => {
  const res = await request(app).get("/api/health");
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ status: "ok", mongodb: "connected", redis: "unavailable" });
});

test("the server refuses to start without SESSION_SECRET", () => {
  const env = { PATH: process.env.PATH, SESSION_SECRET: "" };
  const result = spawnSync(process.execPath, [path.join(__dirname, "../../server.cjs")], { env, cwd: os.tmpdir(), encoding: "utf8", timeout: 10000 });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("SESSION_SECRET is not set");
});
