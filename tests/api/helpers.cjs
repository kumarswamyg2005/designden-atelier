"use strict";
// Shared setup for API tests. Each test process gets its own throwaway local database.
process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test-only-secret";
process.env.TRUST_PROXY = "1"; // lets each test client have its own address
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/designden_test_${process.pid}_${Date.now()}`;
for (const key of ["REDIS_URL", "REDIS_HOST", "EMAIL_USER", "EMAIL_PASS", "RENDER", "LOG_DEV_CODES"]) process.env[key] = "";

const bcrypt = require("bcryptjs");
const http = require("http");
const mongoose = require("mongoose");
const request = require("supertest");
const server = require("../../server.cjs");

// One server per test file, on 127.0.0.1 only. Supertest's own choice, a port on all interfaces, can be
// one another program already holds on 127.0.0.1, and that program would then answer the requests.
const app = http.createServer(server.app);

const PASSWORD = "Passw0rd!";
const hash = bcrypt.hashSync(PASSWORD, 4);
let n = 0;

const model = (name) => mongoose.model(name);

/** Call once per test file. */
function setup() {
  beforeAll(async () => {
    await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
    await server.connect();
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  }, 30000);
  afterAll(async () => {
    app.closeAllConnections();
    app.close();
    await mongoose.connection.dropDatabase();
    await server.close();
  });
}

const makeUser = (role, extra = {}) => {
  n += 1;
  return model("User").create({
    username: `${role}${n}`, name: `${role} ${n}`, email: `${role}${n}@test.local`,
    password: hash, role, approved: true, ...extra,
  });
};

/** A session that sends the CSRF token on every write, as the frontend does. */
async function client(user) {
  // Own address per client, so one test's rate limits never affect another's.
  n += 1;
  const agent = request.agent(app).set("X-Forwarded-For", `10.0.${n >> 8}.${n & 255}`);
  let token = (await agent.get("/api/csrf-token")).body.csrfToken;
  if (user) {
    const res = await agent.post("/api/auth/login").set("X-CSRF-Token", token).send({ email: user.email, password: PASSWORD });
    if (!res.body.success) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
    token = (await agent.get("/api/csrf-token")).body.csrfToken;
  }
  const call = (method) => (url, body) => {
    const req = agent[method](url).set("X-CSRF-Token", token);
    return body === undefined ? req : req.send(body);
  };
  return {
    user, id: user && String(user._id), http: agent,
    get: (url) => agent.get(url), post: call("post"), put: call("put"), patch: call("patch"), delete: call("delete"),
  };
}

/** A new user of the given role, logged in. */
const as = async (role, extra) => client(await makeUser(role, extra));

const makeProduct = (extra = {}) =>
  model("Product").create({
    name: `Product ${(n += 1)}`, category: "T-Shirt", gender: "Men", price: 1000,
    sizes: ["M"], colors: ["Black"], images: [], inStock: true, stockQuantity: 10, ...extra,
  });

const makeDesign = (userId, extra = {}) =>
  model("Design").create({
    userId, name: "Test design", category: "T-Shirt", fabric: "Cotton", color: "#ffffff",
    size: "M", basePrice: 1200, estimatedPrice: 1200, ...extra,
  });

const makeOrder = (userId, extra = {}) =>
  model("Order").create({
    userId, orderNumber: `T-${Date.now()}-${(n += 1)}`, items: [{ quantity: 1, price: 1000 }],
    totalAmount: 1280, orderType: "custom", chatEnabled: true, status: "assigned_to_designer",
    paymentStatus: "completed", shippingAddress: { name: "A", phone: "9000000000", street: "1 Road", city: "Pune", state: "MH", zipCode: "411001" },
    ...extra,
  });

module.exports = { setup, client, as, makeUser, makeProduct, makeDesign, makeOrder, model, PASSWORD, app, request };
