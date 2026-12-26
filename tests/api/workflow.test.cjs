"use strict";
const { setup, as, makeOrder, makeUser, model } = require("./helpers.cjs");

setup();

const who = {};
beforeAll(async () => {
  for (const role of ["customer", "designer", "manager", "delivery", "admin"]) who[role] = await as(role);
});

const get = (id) => model("Order").findById(id).select("+deliveryOTP.code").lean();
const custom = (extra) => makeOrder(who.customer.id, { designerId: who.designer.id, designerFee: 750, ...extra });
const at = (status, extra) => custom({ status, managerId: who.manager.id, deliveryPersonId: who.delivery.id, ...extra });
const files = [{ url: "/images/a.png", name: "a.png", type: "image/png" }];

test("a custom order goes from designer to doorstep", async () => {
  const { _id: id } = await custom();
  const steps = [
    ["designer", "post", `/designer/api/order/${id}/accept`, {}, "designer_accepted"],
    ["designer", "put", `/designer/api/order/${id}/design-progress`, { designProgress: 100, note: "Done" }, "design_in_progress"],
    ["designer", "post", `/designer/api/order/${id}/submit-design`, { designFiles: files }, "design_pending_customer_approval"],
    ["customer", "put", `/api/orders/${id}/design/customer-reject`, { reason: "Bigger logo" }, "design_rejected_by_customer"],
    ["designer", "put", `/designer/api/order/${id}/design-progress`, { designProgress: 100 }, "design_in_progress"],
    ["designer", "post", `/designer/api/order/${id}/submit-design`, { designFiles: files }, "design_pending_customer_approval"],
    ["customer", "put", `/api/orders/${id}/design/customer-approve`, {}, "design_approved_by_customer"],
    ["designer", "put", `/api/orders/${id}/design/submit-to-manager`, {}, "design_ready"],
    ["manager", "post", `/manager/api/order/${id}/approve-design`, {}, "design_approved"],
    ["manager", "post", `/manager/api/order/${id}/start-production`, {}, "in_production"],
    ["manager", "put", `/manager/api/order/${id}/production-progress`, { progressPercentage: 60, note: "Cutting" }, "in_production"],
    ["manager", "post", `/manager/api/order/${id}/complete-production`, {}, "production_completed"],
    ["manager", "post", `/manager/api/order/${id}/assign-delivery`, { deliveryPersonId: who.delivery.id }, "ready_for_pickup"],
    ["delivery", "post", `/delivery/api/order/${id}/pickup`, {}, "picked_up"],
    ["delivery", "post", `/delivery/api/order/${id}/in-transit`, {}, "in_transit"],
    ["delivery", "post", `/delivery/api/order/${id}/out-for-delivery`, {}, "out_for_delivery"],
  ];
  for (const [role, method, url, body, status] of steps) {
    const res = await who[role][method](url, body);
    expect(`${url} ${res.status}`).toBe(`${url} 200`);
    expect((await get(id)).status).toBe(status);
  }
  const { code } = (await get(id)).deliveryOTP;
  const deliver = (otp) => who.delivery.post(`/delivery/api/order/${id}/deliver`, { otp, receivedBy: "Asha" });
  expect((await deliver(code === "0000" ? "1111" : "0000")).status).toBe(400);
  const results = await Promise.all([deliver(code), deliver(code)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 400]);

  const done = await get(id);
  expect(done).toMatchObject({ status: "delivered", managerId: who.manager.user._id, proofOfDelivery: { receivedBy: "Asha" } });
  expect(done.timeline.map((t) => t.status)).toEqual(expect.arrayContaining(steps.map((s) => s[4])));
  // One payment to the designer: the whole fee the customer paid
  const earnings = await model("DesignerEarning").find({ orderId: id }).lean();
  expect(earnings.map((e) => e.designerEarning)).toEqual([750]);
});

test.each([
  ["designer", "post", "/designer/api/order/:id/start-production", "designer_accepted"],
  ["designer", "post", "/designer/order/:id/start-production", "assigned_to_designer"],
  ["designer", "post", "/designer/api/order/:id/complete", "design_in_progress"],
  ["designer", "post", "/designer/order/:id/mark-ready", "designer_accepted"],
  ["designer", "post", "/designer/api/order/:id/submit-design", "design_approved"],
  ["designer", "put", "/designer/api/order/:id/design-progress", "in_production"],
  ["designer", "put", "/api/orders/:id/design/submit-to-manager", "design_pending_customer_approval"],
  ["designer", "put", "/designer/order/:id/status", "design_in_progress"],
  ["customer", "put", "/api/orders/:id/design/customer-approve", "design_in_progress"],
  ["manager", "post", "/manager/api/order/:id/approve-design", "design_in_progress"],
  ["manager", "post", "/manager/api/order/:id/start-production", "design_ready"],
  ["manager", "post", "/manager/api/order/:id/complete-production", "design_approved"],
  ["manager", "put", "/manager/order/:id/status", "design_in_progress"],
  ["manager", "post", "/manager/api/order/:id/assign-delivery", "design_approved"],
  ["manager", "post", "/manager/api/order/:id/ship", "design_approved"],
  ["manager", "post", "/manager/order/:id/deliver", "in_production"],
  ["delivery", "post", "/delivery/api/order/:id/out-for-delivery", "ready_for_pickup"],
  ["delivery", "post", "/delivery/api/order/:id/deliver", "picked_up"],
  ["delivery", "post", "/delivery/order/:id/update-status", "out_for_delivery"],
  ["customer", "post", "/customer/order/:id/cancel", "in_production"],
])("%s cannot jump ahead: %s %s from %s", async (role, method, url, status) => {
  const { _id: id } = await at(status, { designProgress: 100, deliveryOTP: { code: "1234" } });
  const res = await who[role][method](url.replace(":id", id), {
    status: "delivered", designProgress: 10, designFiles: files, deliveryPersonId: who.delivery.id, otp: "9999",
  });
  expect(res.status).toBe(400);
  expect((await get(id)).status).toBe(status);
});

test("progress must be 0 to 100", async () => {
  const { _id: id } = await at("in_production");
  for (const progressPercentage of [-5, 101, "lots", null]) {
    expect((await who.manager.put(`/manager/api/order/${id}/production-progress`, { progressPercentage })).status).toBe(400);
  }
});

test("a courier cannot guess the delivery code", async () => {
  const { _id: id } = await at("out_for_delivery", { deliveryOTP: { code: "1234" } });
  const guess = (otp) => who.delivery.post(`/delivery/api/order/${id}/deliver`, { otp });
  for (let i = 0; i < 5; i += 1) expect((await guess("0000")).status).toBe(400);
  expect((await guess("1234")).status).toBe(429);
  // The manager can still close the order, on the record
  expect((await who.manager.post(`/manager/order/${id}/deliver`)).status).toBe(200);
  expect((await get(id)).timeline.at(-1)).toMatchObject({ status: "delivered", byRole: "manager" });
});

test("a shop order skips the designer", async () => {
  const { _id: id } = await makeOrder(who.customer.id, { orderType: "shop", status: "assigned_to_manager", managerId: who.manager.id });
  expect((await who.manager.post(`/manager/api/order/${id}/assign-designer`, { designerId: who.designer.id })).status).toBe(400);
  const res = await who.manager.post(`/manager/api/order/${id}/ship`, { deliveryPersonId: who.delivery.id });
  expect(res.status).toBe(200);
  expect(res.body.tracking.trackingNumber).toBeTruthy();
  expect((await get(id)).status).toBe("ready_for_pickup");
  await who.delivery.post(`/delivery/order/${id}/update-status`, { status: "picked_up" });
  await who.delivery.post(`/delivery/order/${id}/update-status`, { status: "in_transit" });
  await who.delivery.post(`/delivery/order/${id}/update-status`, { status: "out_for_delivery" });
  const { code } = (await get(id)).deliveryOTP;
  expect((await who.delivery.post(`/delivery/order/${id}/update-status`, { status: "delivered", otp: code })).status).toBe(200);
  expect(await model("DesignerEarning").countDocuments({ orderId: id })).toBe(0);
});

test("an unassigned order belongs to the first manager who acts on it", async () => {
  const other = await as("manager");
  const { _id: id } = await makeOrder(who.customer.id, { status: "assigned_to_manager" });
  expect((await who.manager.post(`/manager/order/${id}/assign`, { designerId: who.designer.id })).status).toBe(200);
  expect((await get(id)).managerId).toEqual(who.manager.user._id);
  expect((await other.get(`/manager/order/${id}`)).status).toBe(403);
});

test("only approved designers can be given work", async () => {
  const pending = await makeUser("designer", { approved: false });
  const { _id: id } = await makeOrder(who.customer.id, { status: "assigned_to_manager" });
  expect((await who.manager.post(`/manager/api/order/${id}/assign-designer`, { designerId: pending._id })).status).toBe(404);
});

test("an admin can correct a status, but not to nonsense and not after the end", async () => {
  const { _id: id } = await at("in_production");
  const set = (status) => who.admin.put(`/admin/order/${id}/status`, { status });
  expect((await set("shipped")).status).toBe(400);
  expect((await set("production_completed")).status).toBe(200);
  expect((await set("delivered")).status).toBe(200);
  expect((await set("pending")).status).toBe(400);
  expect(await model("DesignerEarning").countDocuments({ orderId: id })).toBe(1);
});

describe("payouts", () => {
  const earn = (designerId, designerEarning) =>
    model("DesignerEarning").create({ designerId, orderId: designerId, orderAmount: 1, commissionRate: 100, platformFee: 0, designerEarning, status: "available" });
  const available = async (designerId) =>
    (await model("DesignerEarning").find({ designerId, status: "available" }).lean()).reduce((sum, e) => sum + e.designerEarning, 0);
  const ask = (c, amount) => c.post("/api/designer/payout/request", { amount, paymentMethod: "upi", paymentDetails: { upiId: "a@b" } });

  test("a part payout reserves exactly that amount", async () => {
    const c = await as("designer");
    await earn(c.id, 2000);
    expect((await ask(c, 600)).status).toBe(200);
    expect(await available(c.id)).toBe(1400);
    expect((await ask(c, 1500)).status).toBe(400);
    expect(await available(c.id)).toBe(1400);
  });

  test("requests at the same moment cannot spend the money twice", async () => {
    const c = await as("designer");
    await earn(c.id, 600);
    await earn(c.id, 400);
    const results = await Promise.all([ask(c, 1000), ask(c, 1000), ask(c, 1000)]);
    expect(results.filter((r) => r.status === 200).length).toBeLessThanOrEqual(1);
    const reserved = await model("DesignerEarning").find({ designerId: c.id, status: "processing" }).lean();
    expect(reserved.reduce((s, e) => s + e.designerEarning, 0) + (await available(c.id))).toBe(1000);
  });

  test("amounts must be real", async () => {
    const c = await as("designer");
    await earn(c.id, 1000);
    for (const amount of [-1, 0, "600; drop", null, 499]) expect((await ask(c, amount)).status).toBe(400);
    for (const amount of [-500, 0, "x", 5000]) {
      expect((await who.manager.post("/manager/api/payout/create", { designerId: c.id, amount })).status).toBe(400);
    }
    expect((await who.manager.post("/manager/api/payout/create", { designerId: c.id, amount: 300 })).status).toBe(200);
    expect(await available(c.id)).toBe(700);
  });

  test("a finished payout cannot be processed again", async () => {
    const c = await as("designer");
    await earn(c.id, 1000);
    const { request } = (await ask(c, 1000)).body;
    const act = (action) => who.admin.put(`/api/admin/payout/${request._id}/process`, { action });
    expect((await act("destroy")).status).toBe(400);
    expect((await act("approve")).status).toBe(200);
    expect((await act("complete")).status).toBe(200);
    expect((await act("reject")).status).toBe(400);
    expect((await who.manager.put(`/manager/api/payout/${request._id}/process`, { action: "complete" })).status).toBe(400);
    expect(await available(c.id)).toBe(0);
  });

  test("a rejected payout returns the money", async () => {
    const c = await as("designer");
    await earn(c.id, 1000);
    const { request } = (await ask(c, 700)).body;
    expect((await who.admin.put(`/api/admin/payout/${request._id}/process`, { action: "reject" })).status).toBe(200);
    expect(await available(c.id)).toBe(1000);
  });
});

test("dashboard numbers match the orders", async () => {
  const c = await as("customer");
  await makeOrder(c.id, { status: "assigned_to_manager" });
  await makeOrder(c.id, { status: "delivered" });
  expect((await c.get("/customer/dashboard")).body.stats).toEqual({ totalOrders: 2, pendingOrders: 1, completedOrders: 1 });
  const count = (q) => model("Order").countDocuments(q);
  const admin = (await who.admin.get("/admin/dashboard")).body.stats;
  expect(admin.completedOrders).toBe(await count({ status: "delivered" }));
  expect(admin.totalOrders).toBe(await count({}));
  const manager = (await who.manager.get("/manager/dashboard")).body.stats;
  const mine = { managerId: { $in: [null, who.manager.id] } };
  expect(manager.completedOrders).toBe(await count({ ...mine, status: "delivered" }));
  expect(manager.inProductionOrders).toBe(await count({ ...mine, status: { $in: ["in_production", "production_milestone"] } }));
});

test("a step with nothing to add can be sent without a body", async () => {
  const { _id: id } = await at("design_ready");
  expect((await who.manager.post(`/manager/api/order/${id}/approve-design`)).status).toBe(200);
  expect((await who.manager.post(`/manager/api/order/${id}/start-production`)).status).toBe(200);
  expect((await who.manager.post(`/manager/api/order/${id}/complete-production`)).status).toBe(200);
});
