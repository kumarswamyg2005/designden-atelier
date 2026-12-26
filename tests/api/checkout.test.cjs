"use strict";
const { setup, as, makeProduct, makeDesign, makeOrder, makeUser, model } = require("./helpers.cjs");

setup();

const address = { name: "Asha", email: "a@test.local", phone: "9000000000", deliveryAddress: "1 Road", city: "Pune", state: "MH", pincode: "411001" };
const add = (c, body) => c.post("/api/customer/cart", { quantity: 1, size: "M", color: "Black", ...body });
const buy = (c, extra) => c.post("/customer/api/process-checkout", { ...address, paymentMethod: "card", ...extra });
const stock = async (p) => model("Product").findById(p._id).lean();

test("a design is priced by the server from its fabric", async () => {
  const c = await as("customer");
  const expected = { Cotton: 1200, Linen: 1560, Silk: 2400, Polyester: 960, Wool: 1800, Denim: 1440 };
  for (const [fabric, price] of Object.entries(expected)) {
    const res = await c.post("/customer/save-design", { name: "d", category: "T-Shirt", fabric, basePrice: 1, estimatedPrice: 1, price: 1 });
    expect(res.body.design).toMatchObject({ estimatedPrice: price });
  }
  expect((await c.post("/customer/save-design", { name: "d", category: "T-Shirt", fabric: "Gold" })).status).toBe(400);
});

test("the quote equals what is charged: fabric price, designer fee, tax and shipping", async () => {
  const c = await as("customer");
  const designer = await makeUser("designer", { designerProfile: { designFee: 750 } });
  const design = await makeDesign(c.id, { fabric: "Silk", basePrice: 1, estimatedPrice: 1 });
  await add(c, { designId: design._id, quantity: 2, price: 1 });
  const { body } = await c.get(`/customer/api/quote?designerId=${designer._id}`);
  expect(body.quote).toMatchObject({ subtotal: 4800, designerFee: 750, tax: 999, shipping: 100, total: 6649 });

  const res = await buy(c, { selectedDesignerId: designer._id, totalAmount: 1, price: 1 });
  expect(res.body.order).toMatchObject({ totalAmount: 6649, designerFee: 750, orderType: "custom", status: "assigned_to_designer", chatEnabled: true });
});

test("a custom order without a designer is still a custom order", async () => {
  await makeUser("manager");
  const c = await as("customer");
  await add(c, { designId: (await makeDesign(c.id))._id });
  expect((await buy(c)).body.order).toMatchObject({ orderType: "custom", chatEnabled: true, status: "assigned_to_manager", designerFee: 500, totalAmount: 2106 });
});

test("the browser cannot decide the payment state", async () => {
  const c = await as("customer");
  const product = await makeProduct();
  await add(c, { productId: product._id });
  const cod = await buy(c, { paymentMethod: "cod", paymentStatus: "completed" });
  expect(cod.body.order.paymentStatus).toBe("pending");
  await add(c, { productId: product._id });
  const card = await buy(c, { paymentStatus: "refunded" });
  expect(card.body.order).toMatchObject({ paymentStatus: "completed", paymentDetails: { amount: 1280, transactionId: expect.stringMatching(/^SIMULATED-/) } });
  await add(c, { productId: product._id });
  expect((await buy(c, { paymentMethod: "gold" })).status).toBe(400);
});

test("ten buyers racing for three items: three orders, no stock below zero", async () => {
  const product = await makeProduct({ stockQuantity: 3 });
  const buyers = await Promise.all(Array.from({ length: 10 }, () => as("customer")));
  await Promise.all(buyers.map((c) => add(c, { productId: product._id })));
  const results = await Promise.all(buyers.map((c) => buy(c)));
  expect(results.filter((r) => r.body.success)).toHaveLength(3);
  expect(results.filter((r) => r.status === 409)).toHaveLength(7);
  expect(await stock(product)).toMatchObject({ stockQuantity: 0, inStock: false });
  expect(await model("Order").countDocuments({ "items.productId": product._id })).toBe(3);
});

test("when one item has sold out nothing is charged, and stock and cart are kept", async () => {
  const c = await as("customer");
  const [plenty, scarce] = [await makeProduct({ stockQuantity: 5 }), await makeProduct({ stockQuantity: 1, name: "Rare coat" })];
  await add(c, { productId: plenty._id, quantity: 2 });
  await add(c, { productId: scarce._id });
  await model("Product").updateOne({ _id: scarce._id }, { stockQuantity: 0 });
  const res = await buy(c);
  expect(res.status).toBe(409);
  expect(res.body.message).toContain("Rare coat");
  expect((await stock(plenty)).stockQuantity).toBe(5);
  expect((await c.get("/api/customer/cart")).body.cart.items).toHaveLength(2);
  expect(await model("Order").countDocuments({ userId: c.id })).toBe(0);
});

test("a double click on pay makes one order", async () => {
  const c = await as("customer");
  const product = await makeProduct({ stockQuantity: 10 });
  await add(c, { productId: product._id });
  const results = await Promise.all([buy(c), buy(c), buy(c)]);
  expect(results.filter((r) => r.body.success)).toHaveLength(1);
  expect((await stock(product)).stockQuantity).toBe(9);
});

test("quantities must be whole and positive", async () => {
  const c = await as("customer");
  const product = await makeProduct();
  for (const quantity of [-1, 0, 1.5, "x", null, 1e9]) {
    expect((await add(c, { productId: product._id, quantity })).status).toBe(400);
  }
  await add(c, { productId: product._id });
  const item = (await c.get("/api/customer/cart")).body.cart.items[0];
  for (const quantity of [-1, 0, 1.5, "x"]) {
    expect((await c.put(`/api/customer/cart/${item._id}`, { quantity })).status).toBe(400);
  }
  expect((await c.put(`/api/customer/cart/${item._id}`, { quantity: 3 })).status).toBe(200);
});

test("nobody can order someone else's design", async () => {
  const [owner, thief] = [await as("customer"), await as("customer")];
  const design = await makeDesign(owner.id);
  expect((await add(thief, { designId: design._id })).status).toBe(404);
});

test("the address is checked", async () => {
  const c = await as("customer");
  await add(c, { productId: (await makeProduct())._id });
  for (const bad of [{ name: "" }, { phone: "12" }, { deliveryAddress: undefined }, { pincode: "0" }, { city: { $gt: "" } }]) {
    expect((await buy(c, bad)).status).toBe(400);
  }
});

test("cancelling returns the stock once and refunds a paid order", async () => {
  const c = await as("customer");
  const product = await makeProduct({ stockQuantity: 2 });
  await add(c, { productId: product._id, quantity: 2 });
  const { orderId } = (await buy(c)).body;
  expect((await stock(product)).inStock).toBe(false);
  const results = await Promise.all([1, 2].map(() => c.post(`/customer/order/${orderId}/cancel`)));
  expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  expect(await stock(product)).toMatchObject({ stockQuantity: 2, inStock: true });
  expect(await model("Order").findById(orderId).lean()).toMatchObject({ status: "cancelled", paymentStatus: "refunded" });
});

test("the older cart addresses behave the same", async () => {
  const c = await as("customer");
  const product = await makeProduct();
  expect((await c.post("/customer/api/cart/add", { productId: product._id, quantity: 1, size: "M" })).body.success).toBe(true);
  const item = (await c.get("/customer/api/cart")).body.cart.items[0];
  expect((await c.put(`/customer/api/cart/update/${item._id}`, { quantity: -1 })).status).toBe(400);
  expect((await c.delete(`/customer/api/cart/remove/${item._id}`)).body.success).toBe(true);
  await add(c, { productId: product._id });
  expect((await c.delete("/customer/api/cart/clear")).body.success).toBe(true);
  expect((await c.get("/api/customer/cart")).body.cart.items).toHaveLength(0);
});

test("a designer's fee can never lower the price", async () => {
  const { quote, designPrice } = require("../../server/services/pricing.cjs");
  const items = [{ quantity: 1, designId: { fabric: "Cotton" } }];
  const total = (designFee) => quote(items, { designerProfile: { designFee } }).total;
  for (const bad of [-5000, NaN, Infinity, "x"]) expect(total(bad)).toBe(total(500));
  expect(total(0)).toBe(1516);
  expect(designPrice("constructor")).toBe(1200);
});

test("where the artwork goes is saved, and reaches the designer", async () => {
  const [customer, designer] = [await as("customer"), await as("designer")];
  const save = (placement) => customer.post("/customer/save-design", { name: "d", category: "T-Shirt", fabric: "Cotton", graphic: "dragon_1.jpg", placement });
  expect((await save(undefined)).body.design.placement).toBe("Front");
  expect((await save("Sideways")).status).toBe(400);
  const { design } = (await save("All over")).body;
  const order = await makeOrder(customer.id, { designerId: designer.id, items: [{ designId: design._id, quantity: 1, price: 1200 }] });
  const seen = await designer.get(`/designer/order/${order._id}`);
  expect(JSON.stringify(seen.body)).toContain('"placement":"All over"');
});
