"use strict";
const { setup, client, as, makeUser, model, PASSWORD } = require("./helpers.cjs");

setup();

const code = async (email) => (await model("OtpCode").findOne({ email }))?.code;
const sessionId = (res) => res.headers["set-cookie"]?.join().match(/connect\.sid=s%3A([^.]+)/)?.[1];
const me = async (c) => (await c.get("/api/auth/session")).body.user;

// Pretend email works, so two-factor codes count as delivered.
beforeAll(() => { process.env.LOG_DEV_CODES = "true"; });

test.each(["customer", "designer", "manager", "delivery", "admin"])("%s can log in and out", async (role) => {
  const c = await as(role);
  expect(await me(c)).toMatchObject({ role, email: c.user.email });
  await c.post("/api/auth/logout");
  expect(await me(c)).toBeNull();
});

test.each(["/api/auth/login", "/api/login"])("%s asks for a two-factor code but never returns it", async (url) => {
  const user = await makeUser("customer", { twoFactorEnabled: true });
  const c = await client();
  const res = await c.post(url, { email: user.email, password: PASSWORD });
  expect(res.body).toMatchObject({ success: false, requires2FA: true });
  const sent = await code(user.email);
  expect(sent).toMatch(/^\d{6}$/);
  expect(JSON.stringify(res.body)).not.toContain(sent);
  expect(res.body).not.toHaveProperty("devCode");
  expect(await me(c)).toBeNull();

  const done = await c.post(url, { email: user.email, password: PASSWORD, twoFactorCode: sent });
  expect(done.body.success).toBe(true);
  expect(await code(user.email)).toBeUndefined();
});

test("setting up two-factor never returns the code", async () => {
  const c = await as("customer");
  const res = await c.post("/api/auth/2fa/setup");
  const sent = await code(c.user.email);
  expect(res.status).toBe(200);
  expect(JSON.stringify(res.body)).not.toContain(sent);
  expect((await c.post("/api/auth/2fa/verify", { token: sent })).body.success).toBe(true);
});

test("two-factor setup reports a clear error when no code can be delivered", async () => {
  process.env.LOG_DEV_CODES = "";
  const res = await (await as("customer")).post("/api/auth/2fa/setup");
  process.env.LOG_DEV_CODES = "true";
  expect(res.status).toBe(503);
});

test("five wrong codes discard the code", async () => {
  const user = await makeUser("customer", { twoFactorEnabled: true });
  const login = (c, twoFactorCode) => c.post("/api/auth/login", { email: user.email, password: PASSWORD, twoFactorCode });
  await login(await client());
  const sent = await code(user.email);
  const wrong = sent === "111111" ? "222222" : "111111";
  // A new address each time, as an attacker would use.
  for (let i = 0; i < 5; i += 1) expect((await login(await client(), wrong)).status).toBe(401);
  expect((await login(await client(), sent)).status).toBe(401);
});

test("asking for new codes does not give more guesses", async () => {
  const user = await makeUser("customer", { twoFactorEnabled: true });
  const login = async (twoFactorCode) => (await client()).post("/api/auth/login", { email: user.email, password: PASSWORD, twoFactorCode });
  for (let i = 0; i < 4; i += 1) {
    await login();
    await login("000000");
  }
  await login("000000");
  expect((await login()).status).toBe(429);
  expect((await login(await code(user.email))).status).toBe(401);
});

test("resending a login code needs the password step first, and gives nothing away", async () => {
  const user = await makeUser("customer", { twoFactorEnabled: true });
  const stranger = await client();
  const real = await stranger.post("/api/auth/2fa/send-login-code", { email: user.email });
  const fake = await stranger.post("/api/auth/2fa/send-login-code", { email: "nobody@test.local" });
  expect(fake.body).toEqual(real.body);
  expect(await code(user.email)).toBeUndefined();

  const c = await client();
  await c.post("/api/auth/login", { email: user.email, password: PASSWORD });
  const first = await code(user.email);
  await c.post("/api/auth/2fa/send-login-code", { email: user.email });
  expect(await code(user.email)).not.toBe(first);
});

test("nobody can take a username that looks like someone else's email", async () => {
  const victim = await makeUser("customer");
  const c = await client();
  const taken = await c.post("/api/auth/signup", { username: victim.email, email: "x1@test.local", password: PASSWORD });
  const future = await c.post("/api/auth/signup", { username: "future@test.local", email: "x2@test.local", password: PASSWORD });
  expect([taken.status, future.status]).toEqual([400, 400]);
});

describe.each(["/api/auth/signup", "/api/signup"])("%s", (url) => {
  const form = (extra) => ({ username: `u${Math.random()}`, email: `u${Math.random()}@test.local`, password: PASSWORD, ...extra });

  test("a customer is signed in straight away", async () => {
    const c = await client();
    expect((await c.post(url, form())).body).toMatchObject({ success: true, requiresApproval: false, user: { role: "customer" } });
    expect(await me(c)).toMatchObject({ role: "customer" });
  });

  test.each(["designer", "manager", "delivery"])("a new %s waits for approval with no session", async (role) => {
    const c = await client();
    const body = form({ role });
    expect((await c.post(url, body)).body).toMatchObject({ success: true, requiresApproval: true });
    expect(await me(c)).toBeNull();
    const login = await c.post("/api/auth/login", body);
    expect(login.status).toBe(403);
    expect(login.body.pendingApproval).toBe(true);
  });

  test("nobody can sign up as admin", async () => {
    const body = form({ role: "admin" });
    expect((await (await client()).post(url, body)).status).toBe(400);
    expect(await model("User").countDocuments({ email: body.email })).toBe(0);
  });

  test("bad input is refused, not stored", async () => {
    const c = await client();
    for (const extra of [{ email: "nope" }, { email: { $gt: "" } }, { password: "123" }, { password: undefined }, { username: { $ne: 1 } }]) {
      expect((await c.post(url, form(extra))).status).toBe(400);
    }
  });
});

test("login refuses query objects", async () => {
  const c = await client();
  await makeUser("admin");
  expect((await c.post("/api/auth/login", { email: { $gt: "" }, password: PASSWORD })).status).toBe(400);
  expect((await c.post("/api/auth/login", { email: "a@test.local", password: { $gt: "" } })).status).toBe(400);
});

test("logging in starts a new session id", async () => {
  const user = await makeUser("customer");
  const c = await client();
  const before = sessionId(await c.get("/api/csrf-token"));
  const res = await c.post("/api/auth/login", { email: user.email, password: PASSWORD });
  expect(sessionId(res)).toBeTruthy();
  expect(sessionId(res)).not.toBe(before);
});

test("the header session used by Safari works and ends at logout", async () => {
  const user = await makeUser("customer");
  const token = sessionId(await (await client()).post("/api/auth/login", { email: user.email, password: PASSWORD }));
  const session = async () => (await (await client()).get("/api/auth/session").set("X-Auth-Token", token)).body.user;
  expect(await session()).toMatchObject({ email: user.email });
  const c = await client();
  const csrf = (await c.get("/api/csrf-token").set("X-Auth-Token", token)).body.csrfToken;
  await c.http.post("/api/auth/logout").set("X-Auth-Token", token).set("X-CSRF-Token", csrf);
  expect(await session()).toBeNull();
});

test("debug endpoints are gone", async () => {
  const c = await client();
  for (const url of ["/api/session-debug", "/api/redis-debug"]) expect((await c.get(url)).status).toBe(404);
});

test("a designer cannot sign up with a design fee outside the allowed range", async () => {
  const guest = await client();
  const signup = (designFee, i) => guest.post("/api/auth/signup", {
    username: `fee${i}`, name: "Fee", email: `fee${i}@test.local`, password: PASSWORD, role: "designer", designerProfile: { designFee },
  });
  for (const [i, fee] of [-5000, 50, 1e9, "abc"].entries()) expect((await signup(fee, i)).status).toBe(400);
  expect((await signup(900, 9)).status).toBe(200);
});
