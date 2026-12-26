"use strict";
// Products, their stock and their reviews.
const { Order, Product, Review } = require("../models/index.cjs");
const { HttpError, newRouter, route, isText, literal } = require("../lib/http.cjs");
const { publicly } = require("../lib/names.cjs");
const { cached, clearProducts } = require("../lib/cache.cjs");
const { requireAuth, requireRole } = require("../middleware/auth.cjs");

const router = newRouter();
const customer = requireRole("customer");
const manager = requireRole("manager");
const admin = requireRole("admin");

const exactly = (text) => new RegExp(`^${literal(text).source}$`, "i");
const isStock = (value) => Number.isInteger(value) && value >= 0;

const SORTS = {
  "price-low-high": { price: 1 },
  "price-asc": { price: 1 },
  "price-high-low": { price: -1 },
  "price-desc": { price: -1 },
  name: { name: 1 },
};

// ---- Browsing ----

router.get("/api/shop/products", route(async (req, res) => {
  const { category, gender, size, minPrice, maxPrice, sort, search, featured } = req.query;
  const load = async () => {
    const price = { ...(minPrice && { $gte: Number(minPrice) }), ...(maxPrice && { $lte: Number(maxPrice) }) };
    const products = await Product.find({
      ...(category && { category: exactly(category) }),
      ...(gender && { gender: exactly(gender) }),
      ...(size && { sizes: String(size) }),
      ...(Object.keys(price).length && { price }),
      ...(search && { $or: [{ name: literal(search) }, { description: literal(search) }] }),
      ...(featured === "true" && { featured: true }),
    }).sort(SORTS[sort] || { createdAt: -1 });
    return { success: true, products };
  };
  // Free text has endless variations, so searches are not cached
  if (search) return res.set("X-Cache", "BYPASS").json(await load());
  await cached(res, `products:${JSON.stringify(req.query)}`, 120, load);
}));

router.get("/api/shop/featured", route((_req, res) =>
  cached(res, "products:featured", 300, async () => ({ success: true, products: await Product.find({ featured: true }).limit(6) }))));

router.get("/api/products", route(async (_req, res) => {
  res.json({ success: true, products: await Product.find({}).sort({ createdAt: -1 }) });
}));

router.get(["/api/shop/products/:id", "/api/products/:id"], route(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new HttpError(404, "Product not found");
  res.json({ success: true, product });
}));

router.get("/api/categories", route(async (_req, res) => {
  const categories = await Product.distinct("category");
  res.json({ success: true, categories: categories.filter(Boolean).sort() });
}));

// ---- Stock and products, for managers and admins ----

const changeStock = async (id, change) => {
  const product = await Product.findByIdAndUpdate(id, change, { new: true });
  if (!product) throw new HttpError(404, "Product not found");
  await clearProducts();
  return product;
};

/** Set the count. Unless told otherwise, a product someone took off sale stays off, and one that had run out is sold again. */
const countStock = (id, count, inStock) => {
  if (!isStock(count)) throw new HttpError(400, "Stock must be a whole number, 0 or more");
  const kept = { $and: [count > 0, { $or: [{ $lte: ["$stockQuantity", 0] }, "$inStock"] }] };
  return changeStock(id, [{ $set: { stockQuantity: count, inStock: inStock === undefined ? kept : Boolean(inStock) } }]);
};

const listFor = (fields) => route(async (_req, res) => {
  res.json({ success: true, products: await Product.find({}).select(fields).sort({ name: 1 }).lean() });
});
router.get("/manager/api/products", manager, listFor("name category price stockQuantity inStock images"));
router.get("/admin/api/products", admin, listFor("name category price stockQuantity inStock images gender"));
router.get("/api/admin/products", admin, route(async (_req, res) => {
  res.json({ success: true, products: await Product.find().sort({ createdAt: -1 }) });
}));

router.put("/manager/api/product/:id/stock", manager, route(async (req, res) => {
  const product = await countStock(req.params.id, req.body.stockQuantity, req.body.inStock);
  res.json({ success: true, message: "Stock updated successfully", product });
}));

router.patch("/admin/api/products/:id/stock", admin, route(async (req, res) => {
  const product = await countStock(req.params.id, req.body.stock, req.body.inStock);
  res.json({ success: true, message: "Product stock updated successfully", product });
}));

// Switches sale on or off. The number in stock is a count of real garments, so it is left alone.
router.put("/api/admin/products/:id/stock", admin, route(async (req, res) => {
  const inStock = Boolean(req.body.inStock);
  if (inStock && !(await Product.exists({ _id: req.params.id, stockQuantity: { $gt: 0 } }))) {
    throw new HttpError(400, "Set how many are in stock first");
  }
  const product = await changeStock(req.params.id, { inStock });
  res.json({ success: true, message: `Product marked as ${inStock ? "in stock" : "out of stock"}`, product });
}));

router.post("/manager/api/product", manager, route(async (req, res) => {
  const { name, description, category, gender, price, stockQuantity = 0, sizes, colors, patterns, fabrics, images, featured, customizable, modelPath } = req.body;
  if (!isText(name) || !isText(category)) throw new HttpError(400, "A product needs a name and a category");
  if (!Number.isFinite(price) || price < 0) throw new HttpError(400, "The price must be 0 or more");
  if (!isStock(stockQuantity)) throw new HttpError(400, "Stock must be a whole number, 0 or more");
  const product = await Product.create({
    name, description, category, gender, price, stockQuantity, inStock: stockQuantity > 0,
    sizes, colors, patterns, fabrics, images, featured, customizable, modelPath,
  });
  await clearProducts();
  res.json({ success: true, message: "Product created successfully", product });
}));

router.delete("/manager/api/product/:id", manager, route(async (req, res) => {
  if (!(await Product.findByIdAndDelete(req.params.id))) throw new HttpError(404, "Product not found");
  await clearProducts();
  res.json({ success: true, message: "Product deleted successfully" });
}));

// ---- Reviews ----

const REVIEW_SORTS = ["-createdAt", "createdAt", "-rating", "rating"];

router.get("/api/products/:productId/reviews", route(async (req, res) => {
  const { productId } = req.params;
  const sort = REVIEW_SORTS.includes(req.query.sort) ? req.query.sort : "-createdAt";
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const [reviews, all] = await Promise.all([
    Review.find({ productId }).populate(publicly("userId", "username")).sort(sort).limit(limit),
    Review.find({ productId }).select("rating").lean(),
  ]);
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const { rating } of all) distribution[rating] += 1;
  const averageRating = all.length ? all.reduce((sum, { rating }) => sum + rating, 0) / all.length : 0;
  res.json({ success: true, reviews, stats: { averageRating, totalReviews: all.length, distribution } });
}));

/** Whether this user may review the product, why not, and the order that allows it. */
const reviewRight = async (user, productId) => {
  if (!user) return { canReview: false, reason: "not_logged_in" };
  if (user.role !== "customer") return { canReview: false, reason: "not_customer" };
  if (await Review.exists({ productId, userId: user.id })) return { canReview: false, reason: "already_reviewed" };
  const bought = { userId: user.id, "items.productId": productId };
  const delivered = await Order.findOne({ ...bought, status: "delivered" }).select("_id").lean();
  if (delivered) return { canReview: true, reason: "eligible", orderId: delivered._id };
  const waiting = await Order.findOne({ ...bought, status: { $ne: "cancelled" } }).select("status").lean();
  return waiting
    ? { canReview: false, reason: "order_not_delivered", orderStatus: waiting.status }
    : { canReview: false, reason: "not_ordered" };
};

router.get("/api/products/:productId/can-review", route(async (req, res) => {
  res.json({ success: true, ...(await reviewRight(req.session.user, req.params.productId)) });
}));

router.post("/api/products/:productId/reviews", customer, route(async (req, res) => {
  const { productId } = req.params;
  const { canReview, reason, orderId } = await reviewRight(req.session.user, productId);
  if (reason === "already_reviewed") throw new HttpError(400, "You have already reviewed this product");
  if (!canReview) throw new HttpError(403, "You can review a product after it has been delivered to you");
  const { rating, title, comment } = req.body;
  const review = await Review.create({ productId, userId: req.session.user.id, orderId, rating, title, comment, verified: true });
  res.json({ success: true, review: await review.populate(publicly("userId", "username")) });
}));

router.put("/api/reviews/:reviewId", requireAuth, route(async (req, res) => {
  const { rating, title, comment } = req.body;
  const review = await Review.findOne({ _id: req.params.reviewId, userId: req.session.user.id });
  if (!review) throw new HttpError(404, "Review not found");
  await review.set({ rating, title, comment, updatedAt: new Date() }).save();
  res.json({ success: true, review: await review.populate(publicly("userId", "username")) });
}));

router.delete("/api/reviews/:reviewId", requireAuth, route(async (req, res) => {
  const { id, role } = req.session.user;
  const review = await Review.findOneAndDelete({ _id: req.params.reviewId, ...(role !== "admin" && { userId: id }) });
  if (!review) throw new HttpError(404, "Review not found");
  res.json({ success: true, message: "Review deleted" });
}));

router.post("/api/reviews/:reviewId/helpful", requireAuth, route(async (req, res) => {
  const { id } = req.session.user;
  const { reviewId } = req.params;
  const removed = await Review.findOneAndUpdate({ _id: reviewId, helpful: id }, { $pull: { helpful: id } }, { new: true });
  const review = removed || (await Review.findByIdAndUpdate(reviewId, { $addToSet: { helpful: id } }, { new: true }));
  if (!review) throw new HttpError(404, "Review not found");
  res.json({ success: true, helpfulCount: review.helpful.length });
}));

module.exports = router;
