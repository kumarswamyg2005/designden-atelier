"use strict";
// A stand-in for Redis, so caching can be tested without one.
const mockStore = new Map();
jest.mock("ioredis", () => class {
  on() {}
  async ping() { return "PONG"; }
  async get(key) { return mockStore.get(key) ?? null; }
  async setex(key, _ttl, value) { mockStore.set(key, value); }
  async keys(pattern) { return [...mockStore.keys()].filter((key) => key.startsWith(pattern.replace("*", ""))); }
  async del(...keys) { keys.forEach((key) => mockStore.delete(key)); }
  disconnect() {}
});

const { setup, client, as, makeUser, makeProduct, makeDesign, model } = require("./helpers.cjs");
process.env.REDIS_URL = "redis://fake";
setup();

const who = {};
beforeAll(async () => {
  who.guest = await client();
  for (const role of ["customer", "designer", "manager", "delivery", "admin"]) who[role] = await as(role);
});

const names = async (url = "/api/shop/products") => (await who.guest.get(url)).body.products.map((p) => p.name);

test("the shop list is cached, and every product change clears it", async () => {
  await names();
  expect((await who.guest.get("/api/shop/products")).headers["x-cache"]).toBe("HIT");

  const created = await who.manager.post("/manager/api/product", { name: "New coat", category: "Coat", gender: "Women", price: 3000, stockQuantity: 5, images: ["/a.jpg"] });
  expect(created.status).toBe(200);
  const { _id: id } = created.body.product;
  expect(await names()).toContain("New coat");
  const inList = async () => (await who.guest.get("/api/shop/products")).body.products.find((p) => p._id === id);

  await who.manager.put(`/manager/api/product/${id}/stock`, { stockQuantity: 2 });
  expect((await inList()).stockQuantity).toBe(2);
  await who.admin.put(`/api/admin/products/${id}/stock`, { inStock: false });
  expect((await inList()).inStock).toBe(false);
  await who.admin.patch(`/admin/api/products/${id}/stock`, { stock: 1 });
  expect(await inList()).toMatchObject({ inStock: false, stockQuantity: 1 }); // counting does not undo the switch
  await who.admin.put(`/api/admin/products/${id}/stock`, { inStock: true });
  expect((await inList()).inStock).toBe(true);

  await who.customer.post("/api/customer/cart", { productId: id, quantity: 1 });
  const order = await who.customer.post("/customer/api/process-checkout", { name: "A", phone: "9000000000", deliveryAddress: "1", city: "P", state: "M", pincode: "411001" });
  expect((await inList()).stockQuantity).toBe(0);
  await who.customer.post(`/customer/order/${order.body.orderId}/cancel`);
  expect((await inList()).stockQuantity).toBe(1);

  await who.manager.delete(`/manager/api/product/${id}`);
  expect(await names()).not.toContain("New coat");
});

test("designer changes clear the marketplace list", async () => {
  const me = async () => (await who.guest.get("/api/marketplace/designers")).body.designers.find((d) => d._id === who.designer.id);
  expect(await me()).toBeTruthy();
  expect((await who.guest.get("/api/marketplace/designers")).headers["x-cache"]).toBe("HIT");
  await who.designer.put("/api/designer/profile", { bio: "Hand embroidery", designFee: 900 });
  expect(await me()).toMatchObject({ bio: "Hand embroidery", designFee: 900 });
  await who.designer.put("/api/designer/availability", { status: "not_accepting" });
  expect((await me()).isAvailable).toBe(false);
  await who.admin.put(`/api/admin/designers/${who.designer.id}/approve`, { approved: false });
  expect(await me()).toBeUndefined();
  // Being put on hold also ends the session
  expect((await who.designer.get("/api/designer/profile")).status).toBe(401);
  await who.admin.put(`/api/admin/designers/${who.designer.id}/approve`, { approved: true });
  expect(await me()).toBeTruthy();
  who.designer = await client(who.designer.user);
});

test("stock and prices must make sense", async () => {
  const product = await makeProduct();
  for (const stockQuantity of [-1, 1.5, "x", null]) {
    expect((await who.manager.put(`/manager/api/product/${product._id}/stock`, { stockQuantity })).status).toBe(400);
  }
  for (const bad of [{ price: -1 }, { price: "x" }, { name: "" }, { stockQuantity: -2 }]) {
    expect((await who.manager.post("/manager/api/product", { name: "P", category: "C", price: 10, stockQuantity: 1, ...bad })).status).toBe(400);
  }
});

test("search text is plain text", async () => {
  await makeProduct({ name: "Tee (navy)", category: "T-Shirt" });
  for (const search of ["(", "[", "*", ".*+?"]) {
    expect((await who.guest.get(`/api/shop/products?search=${encodeURIComponent(search)}`)).status).toBe(200);
    expect((await who.guest.get(`/api/marketplace/designers?search=${encodeURIComponent(search)}`)).status).toBe(200);
    expect((await who.guest.get(`/api/designers?specialization=${encodeURIComponent(search)}`)).status).toBe(200);
  }
  expect(await names(`/api/shop/products?search=${encodeURIComponent("(navy)")}`)).toEqual(["Tee (navy)"]);
  expect(await names("/api/shop/products?category=.*")).toEqual([]);
});

test("the older product addresses give the same products", async () => {
  const product = await makeProduct({ name: "Same thing" });
  const [a, b] = [await who.guest.get(`/api/products/${product._id}`), await who.guest.get(`/api/shop/products/${product._id}`)];
  expect(a.body).toEqual(b.body);
  expect(await names("/api/products")).toContain("Same thing");
  expect((await who.guest.get("/api/shop/products/nonsense")).status).toBe(404);
});

test("an admin can see, approve and turn down people waiting for approval", async () => {
  const [manager, courier, unwanted] = await Promise.all([makeUser("manager", { approved: false }), makeUser("delivery", { approved: false }), makeUser("manager", { approved: false })]);
  const waiting = async () => (await who.admin.get("/admin/pending-managers")).body.managers.map((m) => m._id);
  expect(await waiting()).toEqual(expect.arrayContaining([manager.id, courier.id, unwanted.id]));
  await who.admin.post(`/admin/approve-manager/${manager.id}`);
  await who.admin.post(`/admin/approve-manager/${courier.id}`);
  await who.admin.post(`/admin/reject-manager/${unwanted.id}`);
  expect(await waiting()).toEqual([]);
  expect((await client(manager)).user.email).toBe(manager.email);
  // Turning down never touches a working account
  expect((await who.admin.post(`/admin/reject-manager/${manager.id}`)).status).toBe(404);
  expect(await model("User").exists({ _id: manager.id })).toBeTruthy();
  expect(await model("User").exists({ _id: unwanted.id })).toBeNull();
});

test("notifications can be listed and marked as read, by their owner only", async () => {
  const mine = await model("Notification").create({ userId: who.customer.id, message: "Hello" });
  expect((await who.customer.get("/api/notifications")).body.notifications.map((n) => n.message)).toContain("Hello");
  expect((await who.manager.patch(`/api/notifications/${mine._id}/read`)).status).toBe(404);
  expect((await who.customer.patch(`/api/notifications/${mine._id}/read`)).status).toBe(200);
  await who.customer.patch("/api/notifications/read-all");
  expect((await who.customer.get("/api/notifications")).body.unreadCount).toBe(0);
});

test("no response ever holds a password hash", async () => {
  const urls = {
    admin: ["/admin/api/users", "/api/admin/designers", `/api/admin/designers/${who.designer.id}`, "/admin/pending-managers"],
    manager: ["/manager/api/designers", `/manager/api/designers/${who.designer.id}`, "/manager/designers", "/manager/api/delivery-persons"],
    designer: ["/api/designer/profile"],
  };
  for (const [role, list] of Object.entries(urls)) {
    for (const url of list) {
      const res = await who[role].get(url);
      expect(`${url} ${res.status}`).toBe(`${url} 200`);
      expect(JSON.stringify(res.body)).not.toContain(who.designer.user.password);
    }
  }
});

// Every page that is not public, with the one role that may open it
const PRIVATE = {
  customer: ["get /customer/designs", "get /customer/wishlist/list", "get /api/customer/addresses", "post /api/customer/addresses", "put /api/customer/profile", "post /customer/save-design", "post /customer/wishlist/add", "get /api/customer/cart", "post /customer/api/process-checkout", "get /customer/api/quote"],
  designer: ["get /api/designer/products", "put /api/designer/products/graphic_1/stock", "get /api/designer/profile", "put /api/designer/profile", "put /api/designer/availability", "get /api/designer/portfolio", "post /designer/products", "get /api/designer/earnings", "post /api/designer/payout/request", "get /api/designer/payout/requests"],
  manager: ["get /manager/dashboard", "get /manager/designers", "get /manager/api/designers", "get /manager/api/delivery-persons", "get /manager/api/products", "post /manager/api/product", "get /manager/api/payout/requests", "post /manager/api/payout/create"],
  delivery: ["get /delivery/dashboard", "get /delivery/api/statistics"],
  admin: ["get /admin/dashboard", "get /admin/api/users", "get /admin/api/products", "get /admin/api/user-stats", "get /api/admin/products", "get /api/admin/designers", "get /admin/feedbacks", "get /admin/pending-managers", "get /api/admin/payout/requests"],
};

test.each(Object.keys(PRIVATE))("pages for the %s are closed to everyone else", async (owner) => {
  for (const line of PRIVATE[owner]) {
    const [method, url] = line.split(" ");
    for (const [name, c] of Object.entries(who)) {
      const { status } = await (method === "get" ? c.get(url) : c[method](url, {}));
      const refused = status === 401 || status === 403;
      expect(`${name} ${line} refused: ${refused}`).toBe(`${name} ${line} refused: ${name !== owner}`);
    }
  }
});

test("people can only change their own things", async () => {
  const [other, otherDesigner] = [await as("customer"), await as("designer")];
  const design = await makeDesign(who.customer.id);
  expect((await other.get(`/customer/designs/${design._id}`)).status).toBe(404);
  const { portfolio } = (await who.designer.post("/designer/products", { name: "Mine" })).body;
  expect((await otherDesigner.put(`/api/designer/portfolio/${portfolio._id}`, { name: "Stolen" })).status).toBe(404);
  expect((await otherDesigner.delete(`/api/designer/portfolio/${portfolio._id}`)).status).toBe(404);
  const { addresses } = (await who.customer.post("/api/customer/addresses", { street: "1 Road", city: "Pune", state: "MH", pincode: "411001" })).body;
  expect((await other.delete(`/api/customer/addresses/${addresses[0]._id}`)).status).toBe(404);
  const product = await makeProduct();
  const review = await model("Review").create({ productId: product._id, userId: who.customer.id, rating: 5, title: "t", comment: "c" });
  expect((await other.put(`/api/reviews/${review._id}`, { rating: 1, title: "x", comment: "x" })).status).toBe(404);
  expect((await other.delete(`/api/reviews/${review._id}`)).status).toBe(404);
});

test("only a buyer who received the product can review it", async () => {
  const product = await makeProduct();
  const review = { rating: 5, title: "Good", comment: "Fits well" };
  const post = () => who.customer.post(`/api/products/${product._id}/reviews`, review);
  expect((await post()).status).toBe(403);
  await model("Order").create({ userId: who.customer.id, orderNumber: "R-1", items: [{ productId: product._id, quantity: 1 }], totalAmount: 1, status: "delivered" });
  expect((await post()).body.review).toMatchObject({ verified: true });
  expect((await post()).status).toBe(400);
  expect((await who.guest.get(`/api/products/${product._id}/reviews`)).body.stats).toMatchObject({ averageRating: 5, totalReviews: 1 });
});

test("a graphic a designer switches off stays off for the studio", async () => {
  await who.designer.put("/api/designer/products/graphic_3/stock", { inStock: false });
  const { graphics } = (await who.guest.get("/api/graphics/all")).body;
  expect(graphics.find((g) => g._id === "graphic_3").inStock).toBe(false);
  expect(graphics.find((g) => g._id === "graphic_4").inStock).toBe(true);
  expect((await who.designer.put("/api/designer/products/constructor/stock", { inStock: false })).status).toBe(404);
});
