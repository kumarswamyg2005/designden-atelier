"use strict";
// Designers: the public marketplace, their own profile and portfolio, and how managers and admins see them.
const { DesignerEarning, DesignerPortfolio, Order, PayoutRequest, Review, User } = require("../models/index.cjs");
const { HttpError, newRouter, route, isText, literal } = require("../lib/http.cjs");
const { publicly, shownName } = require("../lib/names.cjs");
const { cached, clearDesigners } = require("../lib/cache.cjs");
const { requireRole } = require("../middleware/auth.cjs");
const { notify } = require("../services/notifications.cjs");
const { DEFAULT_DESIGNER_FEE, isDesignFee } = require("../services/pricing.cjs");

const router = newRouter();
const designer = requireRole("designer");
const manager = requireRole("manager");
const admin = requireRole("admin");

// ---- Public ----

const PUBLIC_FIELDS = "name username designerProfile createdAt";

/** What anyone may see of a designer. No email or phone number. */
const publicDesigner = ({ _id, name, username, createdAt, designerProfile: profile = {} }) => ({
  _id,
  name: shownName(name) || shownName(username) || "Designer",
  username: shownName(username),
  bio: profile.bio || "",
  specializations: profile.specializations || [],
  experience: profile.experience || 0,
  portfolio: profile.portfolio || [],
  rating: profile.rating || 0,
  totalRatings: profile.totalRatings || 0,
  completedOrders: profile.completedOrders || 0,
  isAvailable: profile.isAvailable !== false,
  availabilityStatus: profile.availabilityStatus || "available",
  priceRange: profile.priceRange || { min: 500, max: 5000 },
  turnaroundDays: profile.turnaroundDays || 7,
  designFee: profile.designFee ?? DEFAULT_DESIGNER_FEE,
  featuredWork: profile.featuredWork || null,
  badges: profile.badges || [],
  joinedAt: createdAt || _id.getTimestamp(),
});

const SORTS = {
  rating: { "designerProfile.rating": -1 },
  experience: { "designerProfile.experience": -1 },
  orders: { "designerProfile.completedOrders": -1 },
  "price-low": { "designerProfile.priceRange.min": 1 },
  price_low: { "designerProfile.priceRange.min": 1 },
  "price-high": { "designerProfile.priceRange.max": -1 },
  price_high: { "designerProfile.priceRange.min": -1 },
  turnaround: { "designerProfile.turnaroundDays": 1 },
  newest: { _id: -1 },
};
const sortBy = (name) => ({ ...(SORTS[name] || SORTS.rating), _id: 1 });

const isPublic = { role: "designer", approved: true };

// Designers a customer can choose for an order
router.get("/api/designers", route(async (req, res) => {
  const { specialization, minRating, sortBy: sort } = req.query;
  const found = await User.find({
    ...isPublic,
    "designerProfile.isAvailable": { $ne: false },
    ...(specialization && { "designerProfile.specializations": literal(specialization) }),
    ...(minRating && { "designerProfile.rating": { $gte: Number(minRating) } }),
  }).select(PUBLIC_FIELDS).sort(sortBy(sort)).lean();
  res.json({ success: true, designers: found.map(publicDesigner), count: found.length });
}));

router.get("/api/designers/:id", route(async (req, res) => {
  const found = await User.findOne({ _id: req.params.id, ...isPublic }).select(PUBLIC_FIELDS).lean();
  if (!found) throw new HttpError(404, "Designer not found");
  res.json({ success: true, designer: publicDesigner(found) });
}));

router.get("/api/marketplace/designers", route(async (req, res) => {
  const { specialization, minRating, maxPrice, available, sortBy: sort, search } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 100);
  const text = search && literal(search);
  const filter = {
    ...isPublic,
    ...(specialization && { "designerProfile.specializations": String(specialization) }),
    ...(minRating && { "designerProfile.rating": { $gte: Number(minRating) } }),
    ...(maxPrice && { "designerProfile.priceRange.min": { $lte: Number(maxPrice) } }),
    ...(available === "true" && { "designerProfile.isAvailable": true }),
    ...(text && { $or: [
      ...["name", "username"].map((field) => ({ [field]: { $regex: text, $not: /@/ } })),
      ...["designerProfile.bio", "designerProfile.specializations"].map((field) => ({ [field]: text })),
    ] }),
  };
  const load = async () => {
    const [total, found] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter).select(PUBLIC_FIELDS).sort(sortBy(sort)).skip((page - 1) * limit).limit(limit).lean(),
    ]);
    return {
      success: true,
      designers: found.map(publicDesigner),
      pagination: { currentPage: page, totalPages: Math.ceil(total / limit), totalDesigners: total },
    };
  };
  if (search) return res.set("X-Cache", "BYPASS").json(await load());
  const key = JSON.stringify({ page, limit, specialization, minRating, maxPrice, available, sort });
  await cached(res, `marketplace:designers:${key}`, 60, load);
}));

router.get("/api/marketplace/designers/:id", route(async (req, res) => {
  const found = await User.findOne({ _id: req.params.id, ...isPublic }).select(PUBLIC_FIELDS).lean();
  if (!found) throw new HttpError(404, "Designer not found");
  const portfolioItems = await DesignerPortfolio.find({ designerId: found._id, isActive: true }).lean();
  const reviews = await Review.find({ productId: { $in: portfolioItems.map((item) => item._id) } })
    .populate(publicly("userId", "name username")).sort({ createdAt: -1 }).limit(10).lean();
  res.json({ success: true, designer: { ...publicDesigner(found), portfolioItems, reviews } });
}));

router.get("/api/marketplace/designs", route(async (req, res) => {
  const { category, designer: designerId, minPrice, maxPrice, sort } = req.query;
  const price = { ...(minPrice && { $gte: Number(minPrice) }), ...(maxPrice && { $lte: Number(maxPrice) }) };
  const order = { price_low: { basePrice: 1 }, price_high: { basePrice: -1 }, popular: { orderCount: -1 } }[sort];
  const designs = await DesignerPortfolio.find({
    isActive: true,
    inStock: true,
    ...(category && { category: String(category) }),
    ...(designerId && { designerId: String(designerId) }),
    ...(Object.keys(price).length && { basePrice: price }),
  }).populate(publicly("designerId", "username name")).sort(order || { createdAt: -1 }).lean();
  res.json({ success: true, designs });
}));

// ---- Studio graphics ----

const GRAPHICS = [
  ...Array.from({ length: 10 }, (_, i) => ({ name: `Dragon Graphic ${i + 1}`, filename: `dragon_${i + 1}.jpg` })),
  { name: "Model Graphic", filename: "model.png" },
].map((graphic, i) => ({ _id: `graphic_${i + 1}`, ...graphic, graphic: `/images/graphics/${graphic.filename}`, inStock: true }));
// ponytail: switches live in memory and reset on restart, as before; store them if designers rely on them

router.get("/api/graphics/all", (_req, res) => res.json({ success: true, graphics: GRAPHICS }));

router.get("/api/designer/products", designer, (_req, res) => {
  const createdAt = new Date("2025-11-26");
  res.json({ success: true, products: GRAPHICS.map((graphic) => ({ ...graphic, category: "T-Shirt", basePrice: 500, createdAt })) });
});

router.put("/api/designer/products/:graphicId/stock", designer, route(async (req, res) => {
  const graphic = GRAPHICS.find(({ _id }) => _id === req.params.graphicId);
  if (!graphic) throw new HttpError(404, "Graphic not found");
  graphic.inStock = Boolean(req.body.inStock);
  res.json({ success: true, message: `Graphic marked as ${graphic.inStock ? "in stock" : "out of stock"}` });
}));

// ---- A designer's own profile and portfolio ----

/** Copy the named fields that were sent, under an optional prefix, ready for $set. */
const pick = (body = {}, fields, prefix = "") =>
  Object.fromEntries(fields.filter((field) => body[field] !== undefined).map((field) => [prefix + field, body[field]]));

const PROFILE_FIELDS = ["bio", "specializations", "experience", "priceRange", "turnaroundDays", "designFee"];

const updateDesigner = async (id, changes) => {
  const fee = changes["designerProfile.designFee"];
  if (fee !== undefined && !isDesignFee(fee)) {
    throw new HttpError(400, "The design fee must be between ₹100 and ₹10,000");
  }
  const updated = await User.findOneAndUpdate({ _id: id, role: "designer" }, { $set: changes }, { new: true, runValidators: true })
    .select("-password").lean();
  if (!updated) throw new HttpError(404, "Designer not found");
  await clearDesigners();
  return updated;
};

router.get("/api/designer/profile", designer, route(async (req, res) => {
  res.json({ success: true, designer: await User.findById(req.session.user.id).select("-password").lean() });
}));

router.put("/api/designer/profile", designer, route(async (req, res) => {
  const updated = await updateDesigner(req.session.user.id, pick(req.body, PROFILE_FIELDS, "designerProfile."));
  res.json({ success: true, message: "Profile updated successfully", designer: updated });
}));

router.put("/api/designer/availability", designer, route(async (req, res) => {
  const { isAvailable, status = isAvailable ? "available" : "busy" } = req.body;
  const { designerProfile } = await updateDesigner(req.session.user.id, {
    "designerProfile.isAvailable": isAvailable !== false && status !== "not_accepting",
    "designerProfile.availabilityStatus": status,
  });
  res.json({
    success: true,
    message: "Availability updated successfully",
    designer: { isAvailable: designerProfile.isAvailable, availabilityStatus: designerProfile.availabilityStatus },
  });
}));

const PORTFOLIO_FIELDS = ["name", "description", "category", "style", "basePrice", "graphic", "tags"];
const ownItem = (req) => ({ _id: req.params.id, designerId: req.session.user.id });

router.get("/api/designer/portfolio", designer, route(async (req, res) => {
  res.json({ success: true, portfolio: await DesignerPortfolio.find({ designerId: req.session.user.id }).sort({ createdAt: -1 }) });
}));

router.post("/designer/products", designer, route(async (req, res) => {
  if (!isText(req.body.name)) throw new HttpError(400, "Name is required");
  const portfolio = await DesignerPortfolio.create({ ...pick(req.body, PORTFOLIO_FIELDS), designerId: req.session.user.id });
  res.json({ success: true, message: "Design created successfully", portfolio });
}));

router.put("/api/designer/portfolio/:id", designer, route(async (req, res) => {
  const changes = { ...pick(req.body, [...PORTFOLIO_FIELDS, "isActive", "inStock"]), updatedAt: new Date() };
  const portfolio = await DesignerPortfolio.findOneAndUpdate(ownItem(req), { $set: changes }, { new: true, runValidators: true });
  if (!portfolio) throw new HttpError(404, "Portfolio item not found");
  res.json({ success: true, message: "Design updated successfully", portfolio });
}));

router.delete("/api/designer/portfolio/:id", designer, route(async (req, res) => {
  if (!(await DesignerPortfolio.findOneAndDelete(ownItem(req)))) throw new HttpError(404, "Portfolio item not found");
  res.json({ success: true, message: "Design deleted successfully" });
}));

// ---- For managers and admins ----

/** Add each designer's earnings by state and their number of orders. */
const withWork = async (designers) => {
  const [earned, orders] = await Promise.all([
    DesignerEarning.aggregate([{ $group: { _id: { designer: "$designerId", status: "$status" }, total: { $sum: "$designerEarning" } } }]),
    Order.aggregate([{ $match: { designerId: { $ne: null } } }, { $group: { _id: "$designerId", count: { $sum: 1 } } }]),
  ]);
  return designers.map((person) => {
    const id = String(person._id);
    const earnings = { pending: 0, available: 0, processing: 0, paid: 0, total: 0 };
    for (const row of earned.filter((r) => String(r._id.designer) === id)) {
      earnings[row._id.status] = row.total;
      earnings.total += row.total;
    }
    return { ...person, earnings, orderCount: orders.find((row) => String(row._id) === id)?.count || 0 };
  });
};

const detail = async (id) => {
  const found = await User.findOne({ _id: id, role: "designer" }).select("-password").lean();
  if (!found) throw new HttpError(404, "Designer not found");
  const [earnings, payoutRequests, items, orders] = await Promise.all([
    DesignerEarning.find({ designerId: id }).populate("orderId", "orderNumber totalAmount status").sort({ createdAt: -1 }).lean(),
    PayoutRequest.find({ designerId: id }).sort({ createdAt: -1 }).lean(),
    DesignerPortfolio.find({ designerId: id }).lean(),
    Order.find({ designerId: id }).select("orderNumber totalAmount status createdAt").sort({ createdAt: -1 }).lean(),
  ]);
  return { designer: found, earnings, payoutRequests, portfolio: [...(found.designerProfile?.portfolio || []), ...items], orders };
};

router.get("/api/admin/designers", admin, route(async (_req, res) => {
  res.json({ success: true, designers: await withWork(await User.find({ role: "designer" }).select("-password").lean()) });
}));

router.get("/manager/api/designers", manager, route(async (_req, res) => {
  const found = await User.find({ role: "designer" }).select("name username email approved designerProfile createdAt contactNumber").lean();
  const designers = (await withWork(found)).map((person) => ({
    ...person,
    rating: person.designerProfile?.rating || 0,
    completedOrders: person.designerProfile?.completedOrders || 0,
    isAvailable: person.designerProfile?.isAvailable !== false,
  }));
  res.json({ success: true, designers });
}));

router.get("/manager/designers", manager, route(async (_req, res) => {
  res.json({ success: true, designers: await User.find(isPublic).select("name username email").lean() });
}));

router.get("/api/admin/designers/:id", admin, route(async (req, res) => res.json({ success: true, ...(await detail(req.params.id)) })));
router.get("/manager/api/designers/:id", manager, route(async (req, res) => {
  const { designer: found, earnings, payoutRequests, orders } = await detail(req.params.id);
  res.json({ success: true, designer: found, earnings: earnings.slice(0, 20), payoutRequests, orders: orders.slice(0, 20) });
}));

router.put("/api/admin/designers/:id/approve", admin, route(async (req, res) => {
  const approved = Boolean(req.body.approved);
  const updated = await updateDesigner(req.params.id, { approved });
  await notify(updated._id, approved
    ? "Your designer account has been approved. You can now receive orders."
    : "Your designer account has been put on hold. Please contact support for more information.", { type: "account_update" });
  res.json({ success: true, message: `Designer ${approved ? "approved" : "unapproved"} successfully`, designer: updated });
}));

router.put("/api/admin/designers/:id", admin, route(async (req, res) => {
  const updated = await updateDesigner(req.params.id, {
    ...pick(req.body, ["name", "contactNumber"]),
    ...(typeof req.body.approved === "boolean" && { approved: req.body.approved }),
    ...pick(req.body.designerProfile, [...PROFILE_FIELDS, "badges", "featuredWork"], "designerProfile."),
  });
  res.json({ success: true, message: "Designer updated successfully", designer: updated });
}));

module.exports = router;
