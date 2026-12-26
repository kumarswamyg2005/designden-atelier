"use strict";
// An email address is private, so it never doubles as a name other people see.
const { setup, client, as, makeUser, makeProduct, makeDesign, makeOrder, model, PASSWORD } = require("./helpers.cjs");

setup();

describe("signing up", () => {
  const signUp = async (extra) => (await client()).post("/api/auth/signup", { password: PASSWORD, ...extra });

  test("without a username gives a neutral one", async () => {
    const { body } = await signUp({ email: "quiet@test.local" });
    expect(body.success).toBe(true);
    const { username, name } = await model("User").findOne({ email: "quiet@test.local" }).lean();
    expect(username).toMatch(/^user_[0-9a-f]{16}$/);
    expect(name).toBe(username);
  });

  test.each([
    ["username", { username: "own@test.local" }],
    ["name", { username: "own", email: "own2@test.local", name: "own2@test.local" }],
  ])("with an email address as the %s is refused", async (_field, extra) => {
    expect((await signUp({ email: "own@test.local", ...extra })).status).toBe(400);
  });
});

describe("an older account named after its email address", () => {
  const LEAK = /old-account/;
  const old = (role, n) => ({ username: `old-account${n}@test.local`, name: `old-account${n}@test.local`, email: `old-account${n}@test.local`, role });

  test("can still log in", async () => {
    expect((await as("customer", old("customer", 0))).id).toBeTruthy();
  });

  test("is not exposed in public designer pages, or found by its address", async () => {
    const designer = await makeUser("designer", old("designer", 1));
    const reviewer = await makeUser("customer", old("customer", 2));
    const item = await model("DesignerPortfolio").create({ designerId: designer._id, name: "Coat", category: "T-Shirt", basePrice: 900, isActive: true, inStock: true });
    await model("Review").create({ productId: item._id, userId: reviewer._id, orderId: item._id, rating: 5, comment: "Lovely" });
    const visitor = await client();
    const profile = await visitor.get(`/api/marketplace/designers/${designer._id}`);
    expect(profile.body.designer).toMatchObject({ name: "Designer", reviews: [{ comment: "Lovely" }] });
    const designs = await visitor.get("/api/marketplace/designs");
    expect(designs.body.designs[0].designerId._id).toBe(String(designer._id));
    for (const { body } of [profile, designs, await visitor.get("/api/marketplace/designers")]) expect(JSON.stringify(body)).not.toMatch(LEAK);
    expect((await visitor.get("/api/marketplace/designers?search=old-account")).body.designers).toEqual([]);
  });

  test("is not exposed by its reviews or feedback", async () => {
    const writer = await as("customer", old("customer", 3));
    const { _id: productId } = await makeProduct();
    await makeOrder(writer.id, { orderType: "shop", status: "delivered", items: [{ productId, quantity: 1, price: 1000 }] });
    const posted = await writer.post(`/api/products/${productId}/reviews`, { rating: 4, comment: "Good" });
    const edited = await writer.put(`/api/reviews/${posted.body.review._id}`, { rating: 5, comment: "Great" });
    await model("Feedback").create({ userId: writer.id, orderId: productId, rating: 5, comment: "Thanks" });
    const visitor = await client();
    const listed = await visitor.get(`/api/products/${productId}/reviews`);
    expect(listed.body.reviews).toMatchObject([{ comment: "Great", userId: { _id: writer.id } }]);
    const feedback = await visitor.get("/feedback/all");
    expect(feedback.body.feedbacks).toHaveLength(1);
    for (const { body } of [posted, edited, listed, feedback]) expect(JSON.stringify(body)).not.toMatch(LEAK);
  });

  test("is not exposed to the designer working on its order", async () => {
    const [customer, designer] = [await as("customer", old("customer", 4)), await as("designer")];
    const design = await makeDesign(customer.id);
    const order = await makeOrder(customer.id, { designerId: designer.id, items: [{ designId: design._id, quantity: 1, price: 1200 }] });
    expect((await customer.post(`/api/order/${order._id}/messages`, { message: "Hello" })).body.success).toBe(true);
    const seen = await Promise.all([`/designer/order/${order._id}`, `/api/order/${order._id}/messages`, `/api/order/${order._id}/track`, "/designer/api/orders", "/api/notifications"].map((url) => designer.get(url)));
    expect(seen.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    for (const { body } of seen) expect(JSON.stringify(body)).not.toMatch(LEAK);
  });
});
