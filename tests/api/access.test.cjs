"use strict";
const { setup, client, as, makeOrder, makeProduct, makeUser, model } = require("./helpers.cjs");

setup();

const OTP = "7391";
const who = {};
let order;

beforeAll(async () => {
  who.guest = await client();
  for (const role of ["customer", "designer", "manager", "delivery", "admin"]) {
    who[role] = await as(role);
    who[`other ${role}`] = await as(role);
  }
  order = await makeOrder(who.customer.id, {
    status: "out_for_delivery", designerId: who.designer.id, managerId: who.manager.id, deliveryPersonId: who.delivery.id,
    deliveryOTP: { code: OTP, generatedAt: new Date() },
    designFiles: [{ url: "/images/a.png", name: "a.png", type: "image/png" }],
  });
});

const everyone = ["guest", "customer", "other customer", "designer", "other designer", "manager", "other manager", "delivery", "other delivery", "admin"];

// Who may read each order page. Everyone else must be refused.
const READS = {
  "/customer/order/:id": ["customer"],
  "/customer/api/order/:id/tracking": ["customer", "designer", "manager", "delivery", "admin"],
  "/api/order/:id/track": ["customer", "designer", "manager", "delivery", "admin"],
  "/api/order/:id/messages": ["customer", "designer", "manager"],
  "/api/order/:id/milestones": ["customer", "designer", "manager", "admin"],
  "/designer/order/:id": ["designer"],
  "/manager/order/:id": ["manager"],
  "/delivery/order/:id": ["delivery"],
  "/admin/order/:id": ["admin"],
};

test.each(Object.entries(READS))("GET %s", async (path, allowed) => {
  for (const name of everyone) {
    const res = await who[name].get(path.replace(":id", order._id));
    expect(`${name} ${allowed.includes(name) ? res.status : res.status >= 400}`).toBe(`${name} ${allowed.includes(name) ? 200 : true}`);
    // Only the buyer ever sees the delivery code
    if (name !== "customer") expect(JSON.stringify(res.body)).not.toContain(OTP);
  }
});

test("the buyer does see the delivery code", async () => {
  for (const path of ["/customer/order/:id", "/api/order/:id/track"]) {
    expect(JSON.stringify((await who.customer.get(path.replace(":id", order._id))).body)).toContain(OTP);
  }
});

test("order lists only hold your own orders and no delivery codes", async () => {
  const lists = { designer: ["/designer/api/orders", "/designer/dashboard"], manager: ["/manager/api/orders"], delivery: ["/delivery/api/orders", "/delivery/orders", "/delivery/dashboard"] };
  for (const [role, paths] of Object.entries(lists)) {
    for (const path of paths) {
      const mine = await who[role].get(path);
      const theirs = await who[`other ${role}`].get(path);
      expect(mine.body.orders.map((o) => o._id)).toContain(String(order._id));
      expect(theirs.body.orders.map((o) => o._id)).not.toContain(String(order._id));
      expect(JSON.stringify(mine.body)).not.toContain(OTP);
    }
  }
  expect(JSON.stringify((await who.admin.get("/admin/api/orders")).body)).not.toContain(OTP);
});

// Every order write, with the only party that may use it
const WRITES = [
  ["put", "/api/orders/:id/design/progress", "designer"], ["put", "/api/orders/:id/design/submit", "designer"],
  ["put", "/api/orders/:id/design/submit-to-manager", "designer"], ["put", "/api/orders/:id/design/customer-approve", "customer"],
  ["put", "/api/orders/:id/design/customer-reject", "customer"], ["put", "/api/orders/:id/design/approve", "manager"],
  ["put", "/api/orders/:id/design/reject", "manager"], ["put", "/api/orders/:id/production/start", "manager"],
  ["put", "/api/orders/:id/production/progress", "manager"], ["put", "/api/orders/:id/production/complete", "manager"],
  ["post", "/designer/api/order/:id/accept", "designer"], ["post", "/designer/api/order/:id/start-production", "designer"],
  ["put", "/designer/api/order/:id/progress", "designer"], ["post", "/designer/api/order/:id/complete", "designer"],
  ["put", "/designer/api/order/:id/design-progress", "designer"], ["post", "/designer/api/order/:id/submit-design", "designer"],
  ["put", "/designer/order/:id/status", "designer"], ["post", "/designer/order/:id/start-production", "designer"], ["post", "/designer/order/:id/mark-ready", "designer"],
  ["post", "/manager/api/order/:id/assign-designer", "manager"], ["post", "/manager/api/order/:id/assign-delivery", "manager"],
  ["post", "/manager/api/order/:id/approve-design", "manager"], ["post", "/manager/api/order/:id/reject-design", "manager"],
  ["post", "/manager/api/order/:id/start-production", "manager"], ["put", "/manager/api/order/:id/production-progress", "manager"],
  ["post", "/manager/api/order/:id/complete-production", "manager"], ["post", "/manager/api/order/:id/ship", "manager"],
  ["put", "/manager/order/:id/status", "manager"], ["post", "/manager/order/:id/assign", "manager"], ["post", "/manager/order/:id/deliver", "manager"],
  ["post", "/delivery/api/order/:id/pickup", "delivery"], ["put", "/delivery/api/order/:id/location", "delivery"],
  ["post", "/delivery/api/order/:id/in-transit", "delivery"], ["post", "/delivery/api/order/:id/out-for-delivery", "delivery"],
  ["post", "/delivery/api/order/:id/deliver", "delivery"], ["post", "/delivery/order/:id/update-status", "delivery"],
  ["put", "/admin/order/:id/status", "admin"], ["post", "/customer/order/:id/cancel", "customer"],
  ["post", "/api/order/:id/messages", "customer designer"], ["post", "/api/order/:id/milestones", "designer"],
];

test.each(WRITES)("%s %s refuses everyone but the %s on the order", async (method, path, owner) => {
  const before = await model("Order").findById(order._id).lean();
  const body = { status: "delivered", reason: "no", progress: 50, progressPercentage: 50, designProgress: 50, message: "hi", milestone: "cutting", otp: OTP };
  for (const name of everyone.filter((n) => !owner.split(" ").includes(n))) {
    const res = await who[name][method](path.replace(":id", order._id), body);
    expect(`${name} ${[401, 403, 404].includes(res.status)}`).toBe(`${name} true`);
  }
  expect(await model("Order").findById(order._id).lean()).toEqual(before);
});

test("only the buyer of a delivered order can leave feedback, once", async () => {
  const product = await makeProduct();
  const delivered = await makeOrder(who.customer.id, { status: "delivered", items: [{ productId: product._id, quantity: 1, price: 1 }] });
  const send = (c, id) => c.post("/feedback/submit", { orderId: id, rating: 5, comment: "Lovely" });
  expect((await send(who["other customer"], delivered._id)).status).toBe(404);
  expect((await send(who.customer, order._id)).status).toBe(400);
  expect(await model("Review").countDocuments()).toBe(0);
  expect((await send(who.customer, delivered._id)).status).toBe(200);
  expect((await send(who.customer, delivered._id)).status).toBe(400);
  expect(await model("Review").countDocuments()).toBe(1);
  expect(await model("Feedback").countDocuments()).toBe(1);
});

test("public pages do not expose email addresses", async () => {
  await makeUser("designer", { designerProfile: { bio: "x" } });
  for (const path of ["/feedback/all", "/api/designers", `/api/designers/${who.designer.id}`, "/api/marketplace/designers", `/api/marketplace/designers/${who.designer.id}`]) {
    const res = await who.guest.get(path);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain("@test.local");
  }
});

test("designer profiles cannot be rewritten in bulk by strangers", async () => {
  for (const path of ["/api/designers/init-profiles", "/api/designers/update-portfolios"]) {
    expect((await who.guest.post(path)).status).toBe(404);
  }
});

test("an admin edit of a designer cannot change role, password or earned stats", async () => {
  const res = await who.admin.put(`/api/admin/designers/${who.designer.id}`, { role: "admin", password: "x", name: "New name", designerProfile: { bio: "New bio" } });
  expect(res.status).toBe(200);
  const user = await model("User").findById(who.designer.id).lean();
  expect(user).toMatchObject({ role: "designer", password: who.designer.user.password, name: "New name", designerProfile: { bio: "New bio" } });
});

test("each role gets only the personal details its work needs", async () => {
  const [buyer, designer, courier] = [await as("customer", { contactNumber: "9111111111" }), await as("designer"), await as("delivery")];
  const order = await makeOrder(buyer.id, {
    designerId: designer.id, deliveryPersonId: courier.id, status: "in_transit", ipAddress: "203.0.113.9", userAgent: "TestBrowser",
    paymentDetails: { transactionId: "SECRET-TXN" }, proofOfDelivery: { receivedBy: "RECIPIENT" },
    liveTracking: { isActive: true, currentLocation: { lat: 12.34567, lng: 1, address: "NEAR-HOME" } },
  });
  await model("Message").create({ orderId: order._id, senderId: buyer.id, senderRole: "customer", receiverId: designer.id, receiverRole: "designer", message: "PRIVATE-CHAT" });

  const seen = {};
  for (const [name, c, urls] of [
    ["buyer", buyer, ["/customer/api/orders", `/customer/order/${order._id}`]],
    ["designer", designer, ["/designer/api/orders", "/designer/dashboard", `/designer/order/${order._id}`]],
    ["courier", courier, ["/delivery/api/orders", "/delivery/dashboard", `/delivery/order/${order._id}`]],
  ]) {
    const bodies = await Promise.all([...urls, `/api/order/${order._id}/track`].map((url) => c.get(url)));
    seen[name] = JSON.stringify(bodies.map((res) => res.body));
  }
  for (const text of Object.values(seen)) expect(text).not.toMatch(/203\.0\.113\.9|TestBrowser/);
  expect(seen.designer).not.toMatch(/SECRET-TXN|9000000000|9111111111|1 Road|RECIPIENT|NEAR-HOME/);
  expect(seen.designer).not.toContain(buyer.user.email);
  expect(seen.courier).not.toMatch(/SECRET-TXN|PRIVATE-CHAT/);
  expect(seen.courier).toMatch(/9000000000/); // has to find and call the customer
  expect(seen.buyer).toMatch(/SECRET-TXN/);
});
