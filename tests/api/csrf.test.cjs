"use strict";
const { setup, client, as, app, request } = require("./helpers.cjs");

setup();

const address = { street: "1 Road", city: "Pune", state: "MH", pincode: "411001" };

test("a logged-in write needs the CSRF token", async () => {
  const c = await as("customer");
  for (const token of ["", "wrong"]) {
    const res = await c.http.post("/api/customer/addresses").set("X-CSRF-Token", token).send(address);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("CSRF");
  }
  // Same goes for a token hidden in the body, or none at all
  expect((await c.http.put("/api/customer/profile").send({ name: "x" })).body.code).toBe("CSRF");
  expect((await c.http.delete("/api/customer/addresses/1")).body.code).toBe("CSRF");
  expect((await c.post("/api/customer/addresses", address)).status).toBeLessThan(300);
});

test("reading needs no token", async () => {
  const c = await as("customer");
  expect((await c.http.get("/customer/api/orders")).status).toBe(200);
});

test("the token stays the same within a session, so two tabs both work", async () => {
  const c = await as("customer");
  const token = async () => (await c.get("/api/csrf-token")).body.csrfToken;
  expect(await token()).toBe(await token());
});

test("other websites cannot post, even before login", async () => {
  const res = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send({ email: "a", password: "b" });
  expect(res.status).toBe(403);
});

test("only our own origins are allowed", async () => {
  const status = async (origin) => (await request(app).get("/api/health").set("Host", "shop.example").set("Origin", origin)).status;
  expect(await status("https://design-den1.vercel.app")).toBe(200);
  expect(await status("http://localhost:5173")).toBe(200);
  expect(await status("https://shop.example")).toBe(200);
  // Anyone can register a name like this
  expect(await status("https://design-den1-evil.vercel.app")).toBe(403);
  process.env.CORS_ORIGINS = "https://preview.example, https://design-den1-evil.vercel.app";
  expect(await status("https://design-den1-evil.vercel.app")).toBe(200);
  delete process.env.CORS_ORIGINS;
});

test("too many requests from one address get 429", async () => {
  process.env.RATE_LIMIT_MAX = "5";
  const c = await client();
  const statuses = [];
  for (let i = 0; i < 6; i += 1) statuses.push((await c.get("/api/auth/session")).status);
  delete process.env.RATE_LIMIT_MAX;
  expect(statuses).toContain(429);
  expect(statuses[0]).toBe(200);
});
