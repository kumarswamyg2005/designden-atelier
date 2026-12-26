"use strict";
// A customer's own designs, wishlist, addresses and contact number.
const { Design, Product, User, Wishlist } = require("../models/index.cjs");
const { HttpError, newRouter, route, isText } = require("../lib/http.cjs");
const { requireRole } = require("../middleware/auth.cjs");
const { DESIGN_BASE_PRICE, FABRIC_MULTIPLIERS, designPrice } = require("../services/pricing.cjs");

const router = newRouter();
const customer = requireRole("customer");
const mine = (req) => ({ userId: req.session.user.id });

// ---- Designs ----

const MAX_PICTURE = 5 * 1024 * 1024;

router.post("/customer/save-design", customer, route(async (req, res) => {
  const { name, category, gender, fabric, color, pattern, size, graphic, placement, customImage, customText, sustainabilityScore, designerId, previewImage } = req.body;
  if (!isText(name)) throw new HttpError(400, "Give your design a name");
  if (!Object.hasOwn(FABRIC_MULTIPLIERS, String(fabric))) {
    throw new HttpError(400, `Choose one of these fabrics: ${Object.keys(FABRIC_MULTIPLIERS).join(", ")}`);
  }
  if ([graphic, customImage, previewImage].some((picture) => picture?.length > MAX_PICTURE)) {
    throw new HttpError(400, "That picture is too large. Use one under 3 MB.");
  }
  const design = await Design.create({
    ...mine(req), name, category, gender, fabric, color, pattern, size, graphic, placement, customImage, customText, sustainabilityScore,
    basePrice: DESIGN_BASE_PRICE,
    estimatedPrice: designPrice(fabric),
    designerId: designerId || null,
    previewImage: previewImage || null,
  });
  res.json({ success: true, message: "Design saved successfully", design });
}));

router.get("/customer/designs", customer, route(async (req, res) => {
  res.json({ success: true, designs: await Design.find(mine(req)).sort({ createdAt: -1 }).lean() });
}));

router.get("/customer/designs/:id", customer, route(async (req, res) => {
  const design = await Design.findOne({ _id: req.params.id, ...mine(req) }).lean();
  if (!design) throw new HttpError(404, "Design not found");
  res.json({ success: true, design });
}));

// ---- Wishlist ----

router.post("/customer/wishlist/add", customer, route(async (req, res) => {
  const { productId, designId } = req.body;
  if (!productId === !designId) throw new HttpError(400, "Choose a product or a design to save");
  const exists = productId ? Product.exists({ _id: String(productId) }) : Design.exists({ _id: String(designId), ...mine(req) });
  if (!(await exists)) throw new HttpError(404, productId ? "Product not found" : "Design not found");
  const entry = { ...mine(req), ...(productId ? { productId } : { designId }) };
  const { upsertedCount } = await Wishlist.updateOne(entry, { $setOnInsert: { addedAt: new Date() } }, { upsert: true });
  res.json({ success: true, message: upsertedCount ? "Added to wishlist" : "Already in wishlist" });
}));

router.get("/customer/wishlist/list", customer, route(async (req, res) => {
  const wishlist = await Wishlist.find(mine(req)).populate("productId").populate("designId").sort({ addedAt: -1 }).lean();
  res.json({ success: true, wishlist });
}));

router.delete("/customer/wishlist/remove/:id", customer, route(async (req, res) => {
  await Wishlist.deleteOne({ _id: req.params.id, ...mine(req) });
  res.json({ success: true, message: "Removed from wishlist" });
}));

// ---- Addresses and contact number ----

const me = (req) => User.findById(req.session.user.id);

const addressFrom = ({ street, city, state, pincode, isDefault }) => {
  if (![street, city, state].every(isText) || !/^[1-9]\d{5}$/.test(pincode)) {
    throw new HttpError(400, "An address needs a street, city, state and a 6-digit pincode");
  }
  return { street, city, state, pincode, isDefault: Boolean(isDefault) };
};

/** Change the address list and save it. Only one address can be the default. */
const changeAddresses = (message, change) => route(async (req, res) => {
  const user = await me(req);
  const address = req.params.id && user.addresses.id(req.params.id);
  if (req.params.id && !address) throw new HttpError(404, "Address not found");
  change(user.addresses, address, req.body);
  await user.save();
  res.json({ success: true, message, addresses: user.addresses });
});

const onlyDefault = (addresses, details) => {
  if (details.isDefault) for (const address of addresses) address.isDefault = false;
};

router.get("/api/customer/addresses", customer, route(async (req, res) => {
  res.json({ success: true, addresses: (await me(req)).addresses });
}));

router.post("/api/customer/addresses", customer, changeAddresses("Address added successfully", (addresses, _address, body) => {
  const details = addressFrom(body);
  onlyDefault(addresses, details);
  addresses.push(details);
}));

router.put("/api/customer/addresses/:id", customer, changeAddresses("Address updated successfully", (addresses, address, body) => {
  const details = addressFrom(body);
  onlyDefault(addresses, details);
  address.set(details);
}));

router.delete("/api/customer/addresses/:id", customer, changeAddresses("Address deleted successfully", (_addresses, address) => address.deleteOne()));

router.put("/api/customer/profile", customer, route(async (req, res) => {
  const user = await me(req);
  if (isText(req.body.contactNumber)) user.contactNumber = req.body.contactNumber.trim().slice(0, 20);
  await user.save();
  req.session.user.contactNumber = user.contactNumber;
  const { _id: id, username, email, contactNumber, role } = user;
  res.json({ success: true, message: "Profile updated successfully", user: { id, username, email, contactNumber, role } });
}));

module.exports = router;
