"use strict";
// Problems found in the code review of the revamp, each with the case that showed it.
const { setup, as, makeUser, makeProduct, makeDesign, makeOrder, model, request, app } = require("./helpers.cjs");

setup();
afterEach(() => jest.restoreAllMocks());

const ADDRESS = { name: "A", phone: "9000000000", deliveryAddress: "1 Road", city: "Pune", state: "MH", pincode: "411001" };
const fresh = (name, id) => model(name).findById(id).lean();

describe("the designer at checkout", () => {
  const start = async (profile = {}) => {
    const [customer, designer] = [await as("customer"), await makeUser("designer", { designerProfile: { designFee: 2000, ...profile } })];
    await makeUser("manager");
    const design = await makeDesign(customer.id, { designerId: designer._id });
    await customer.post("/api/customer/cart", { designId: design._id, quantity: 1 });
    const quoted = async (query) => customer.get(`/customer/api/quote${query}`);
    const place = (extra) => customer.post("/customer/api/process-checkout", { ...ADDRESS, ...extra });
    return { designer, quoted, place };
  };

  test("the design's own designer is used only when no choice was made", async () => {
    const { designer, quoted, place } = await start();
    expect((await quoted("")).body.quote.designerFee).toBe(2000);
    expect((await quoted("?designerId=")).body.quote.designerFee).toBe(500);
    const { body } = await place({ selectedDesignerId: "" }); // "match me with someone"
    expect(await fresh("Order", body.orderId)).toMatchObject({ designerFee: 500, status: "assigned_to_manager" });
    expect((await fresh("Order", body.orderId)).designerId).not.toEqual(designer._id);
  });

  test("nobody gets an order while they are not taking orders", async () => {
    const { designer, quoted, place } = await start({ isAvailable: false, availabilityStatus: "not_accepting" });
    expect((await quoted("")).body.quote.designerFee).toBe(500);
    const refused = await place({ selectedDesignerId: designer._id });
    expect([refused.status, refused.body.message]).toEqual([409, expect.stringMatching(/not taking orders/)]);
    expect((await place({})).body.order.status).toBe("assigned_to_manager"); // the cart was kept
  });
});

test("a busy designer is still taking orders", async () => {
  const designer = await as("designer");
  await designer.put("/api/designer/availability", { status: "busy" });
  expect((await fresh("User", designer.id)).designerProfile).toMatchObject({ isAvailable: true, availabilityStatus: "busy" });
});

test("counting stock does not put a product back on sale", async () => {
  const [manager, admin] = [await as("manager"), await as("admin")];
  const { _id: id } = await makeProduct({ stockQuantity: 20, inStock: false });
  await manager.put(`/manager/api/product/${id}/stock`, { stockQuantity: 18 });
  expect(await fresh("Product", id)).toMatchObject({ stockQuantity: 18, inStock: false });
  await admin.patch(`/admin/api/products/${id}/stock`, { stock: 0 });
  await admin.patch(`/admin/api/products/${id}/stock`, { stock: 5 });
  expect(await fresh("Product", id)).toMatchObject({ stockQuantity: 5, inStock: true }); // new stock is sold again
});

test("a cart quantity can always go down", async () => {
  const customer = await as("customer");
  const { _id: id } = await makeProduct({ stockQuantity: 5 });
  const { body } = await customer.post("/api/customer/cart", { productId: id, quantity: 5, size: "M" });
  await model("Product").updateOne({ _id: id }, { stockQuantity: 2 });
  const set = (quantity) => customer.put(`/api/customer/cart/${body.cart.items[0]._id}`, { quantity });
  expect((await set(4)).status).toBe(200);
  expect((await set(5)).status).toBe(400);
});

test("a review does not need a title", async () => {
  const customer = await as("customer");
  const { _id: productId } = await makeProduct();
  await makeOrder(customer.id, { status: "delivered", orderType: "shop", items: [{ productId, quantity: 1, price: 1 }] });
  expect((await customer.post(`/api/products/${productId}/reviews`, { rating: 5, title: "", comment: "Good" })).body.success).toBe(true);
});

test("the customer hears about every finished stage", async () => {
  const [customer, designer] = [await as("customer"), await as("designer")];
  const { _id: id } = await makeOrder(customer.id, { designerId: designer.id, status: "in_production" });
  const { body } = await designer.post(`/api/order/${id}/milestones`, { milestone: "stitching", notes: "Double seams" });
  expect(body.success).toBe(true);
  const notes = await model("Notification").find({ userId: customer.id }).lean();
  expect(notes.map((note) => note.message)).toEqual([expect.stringMatching(/stitching/i)]);
});

describe("an admin's correction", () => {
  test("to returned gives the stock and the money back", async () => {
    const [customer, admin] = [await as("customer"), await as("admin")];
    const { _id: productId } = await makeProduct({ stockQuantity: 1 });
    const { _id: id } = await makeOrder(customer.id, { orderType: "shop", status: "out_for_delivery", items: [{ productId, quantity: 3, price: 1 }] });
    await admin.put(`/admin/order/${id}/status`, { status: "returned" });
    expect((await fresh("Product", productId)).stockQuantity).toBe(4);
    expect((await fresh("Order", id)).paymentStatus).toBe("refunded");
  });

  test("to out for delivery gives the customer a code that works", async () => {
    const [customer, admin, courier] = [await as("customer"), await as("admin"), await as("delivery")];
    const { _id: id } = await makeOrder(customer.id, { status: "ready_for_pickup", deliveryPersonId: courier.id });
    await admin.put(`/admin/order/${id}/status`, { status: "out_for_delivery" });
    const { order } = (await customer.get(`/customer/order/${id}`)).body;
    expect(order.deliveryOTPCode).toMatch(/^\d{4}$/);
    expect((await courier.post(`/delivery/api/order/${id}/deliver`, { otp: order.deliveryOTPCode, receivedBy: "A" })).status).toBe(200);
  });
});

describe("a payout that fails half-way", () => {
  const earn = async (amount) => {
    const designer = await as("designer");
    const { _id: orderId } = await makeOrder(designer.id);
    await model("DesignerEarning").create({ designerId: designer.id, orderId, orderAmount: amount, designerEarning: amount, status: "available", availableDate: new Date(), commissionRate: 100, platformFee: 0 });
    const ask = (part) => designer.post("/api/designer/payout/request", { amount: part, paymentMethod: "upi", paymentDetails: { upiId: "a@b" } });
    const state = async () => (await model("DesignerEarning").find({ designerId: designer.id }).lean()).map((e) => `${e.status} ${e.designerEarning}`);
    const requests = () => model("PayoutRequest").countDocuments({ designerId: designer.id });
    return { ask, state, requests };
  };

  test("while splitting an earning neither loses nor doubles the money", async () => {
    const { ask, state, requests } = await earn(2000);
    jest.spyOn(model("DesignerEarning"), "create").mockRejectedValueOnce(new Error("connection lost"));
    expect((await ask(600)).status).toBe(500);
    expect(await state()).toEqual(["available 2000"]);
    expect(await requests()).toBe(0);
  });

  test("while saving the request leaves the money available", async () => {
    const { ask, state } = await earn(1000);
    jest.spyOn(model("PayoutRequest").prototype, "save").mockRejectedValueOnce(new Error("connection lost"));
    expect((await ask(1000)).status).toBe(500);
    expect(await state()).toEqual(["available 1000"]);
  });
});

test("a request still running at logout does not bring the session back", async () => {
  const customer = await as("customer");
  const sessions = model("User").db.collection("sessions");
  const { _id: token } = await sessions.findOne({ session: new RegExp(customer.id) });
  const { exists } = model("User");
  jest.spyOn(model("User"), "exists").mockImplementationOnce(async function (...args) {
    await sessions.deleteOne({ _id: token }); // the other tab logs out now
    return exists.apply(model("User"), args);
  });
  await request(app).get("/customer/designs").set("X-Auth-Token", token).expect(200);
  expect(await sessions.countDocuments({ _id: token })).toBe(0);
});
