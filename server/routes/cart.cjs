"use strict";
const { Cart, Design, Product } = require("../models/index.cjs");
const { HttpError, route, newRouter } = require("../lib/http.cjs");
const { publicly } = require("../lib/names.cjs");
const { requireRole } = require("../middleware/auth.cjs");
const { placeOrder, quoteCart } = require("../services/checkout.cjs");
const { show } = require("../services/orders.cjs");

const router = newRouter();
const customer = requireRole("customer");
const MAX_QUANTITY = 100;

const checkQuantity = (quantity) => {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new HttpError(400, `Quantity must be a whole number from 1 to ${MAX_QUANTITY}`);
  }
};

const cartOf = async (req) =>
  (await Cart.findOne({ userId: req.session.user.id })) || new Cart({ userId: req.session.user.id, items: [] });

const save = async (cart, res, message) => {
  cart.updatedAt = new Date();
  await cart.save();
  res.json({ success: true, message, cart });
};

const itemIn = (cart, id) => {
  const item = cart.items.id(id);
  if (!item) throw new HttpError(404, "Item not found in cart");
  return item;
};

router.get(["/api/customer/cart", "/customer/api/cart"], customer, route(async (req, res) => {
  const cart = await cartOf(req);
  await cart.populate([
    { path: "items.productId" },
    { path: "items.designId", populate: publicly("designerId", "username name") },
  ]);
  res.json({ success: true, cart });
}));

router.post(["/api/customer/cart", "/customer/api/cart/add"], customer, route(async (req, res) => {
  const { productId, designId, quantity = 1, size, color } = req.body;
  if (!productId === !designId) throw new HttpError(400, "Product ID or Design ID is required");
  checkQuantity(quantity);

  const cart = await cartOf(req);
  const existing = cart.items.find((item) =>
    productId ? String(item.productId) === String(productId) && item.size === size && item.color === color : String(item.designId) === String(designId));
  const wanted = (existing?.quantity || 0) + quantity;
  checkQuantity(wanted);

  if (productId) {
    const product = await Product.findById(String(productId));
    if (!product) throw new HttpError(404, "Product not found");
    if (!product.inStock || !(product.stockQuantity >= wanted)) throw new HttpError(400, "Insufficient stock available");
  } else if (!(await Design.exists({ _id: String(designId), userId: req.session.user.id }))) {
    throw new HttpError(404, "Design not found");
  }

  if (existing) existing.quantity = wanted;
  else cart.items.push({ productId, designId, quantity, size, color });
  await save(cart, res, "Item added to cart");
}));

router.put(["/api/customer/cart/:itemId", "/customer/api/cart/update/:itemId"], customer, route(async (req, res) => {
  const { quantity } = req.body;
  checkQuantity(quantity);
  const cart = await cartOf(req);
  const item = itemIn(cart, req.params.itemId);
  // Going down is always fine: it is how a customer adapts to what is left
  if (item.productId && quantity > item.quantity && !(await Product.exists({ _id: item.productId, stockQuantity: { $gte: quantity } }))) {
    throw new HttpError(400, "Insufficient stock available");
  }
  item.quantity = quantity;
  await save(cart, res, "Cart updated");
}));

router.delete("/customer/api/cart/clear", customer, route(async (req, res) => {
  const cart = await cartOf(req);
  cart.items = [];
  await save(cart, res, "Cart cleared");
}));

router.delete(["/api/customer/cart/:itemId", "/customer/api/cart/remove/:itemId"], customer, route(async (req, res) => {
  const cart = await cartOf(req);
  itemIn(cart, req.params.itemId).deleteOne();
  await save(cart, res, "Item removed from cart");
}));

router.get("/customer/api/quote", customer, route(async (req, res) => {
  res.json({ success: true, quote: await quoteCart(req.session.user.id, req.query.designerId) });
}));

router.post("/customer/api/process-checkout", customer, route(async (req, res) => {
  const order = await placeOrder(req.session.user.id, req.body, { ipAddress: req.ip, userAgent: req.get("user-agent") });
  res.json({ success: true, message: "Order placed successfully", orderId: order._id, order: await show(order._id, req.session.user) });
}));

module.exports = router;
