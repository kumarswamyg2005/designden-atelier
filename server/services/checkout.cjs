"use strict";
const crypto = require("crypto");
const mongoose = require("mongoose");
const { Cart, Order, User } = require("../models/index.cjs");
const { HttpError, isText } = require("../lib/http.cjs");
const { notify } = require("./notifications.cjs");
const { quote } = require("./pricing.cjs");
const { takeStock, returnStock } = require("./stock.cjs");

const PAYMENT_METHODS = Order.schema.path("paymentMethod").enumValues;

/** Ten digits, however it was typed: "+91 98765 43210" becomes "9876543210". */
const cleanPhone = (value) => String(value ?? "").replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");

const checkDetails = (body) => {
  const phone = cleanPhone(body.phone);
  const { name, deliveryAddress, city, state, pincode, email, alternativePhone, paymentMethod = "card" } = body;
  if (![name, deliveryAddress, city, state].every(isText)) throw new HttpError(400, "Please fill in your name, phone and full delivery address");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new HttpError(400, "Please enter a valid 10-digit phone number");
  if (!/^[1-9]\d{5}$/.test(String(pincode))) throw new HttpError(400, "Please enter a valid 6-digit Indian pincode");
  if (!PAYMENT_METHODS.includes(paymentMethod)) throw new HttpError(400, "Choose a valid payment method");
  return {
    paymentMethod,
    contact: phone,
    saved: { street: deliveryAddress, city, state, pincode: String(pincode) },
    shippingAddress: {
      name, phone, city, state, street: deliveryAddress, zipCode: String(pincode), country: "India",
      email: isText(email) ? email : undefined, alternativePhone: isText(alternativePhone) ? alternativePhone : undefined,
    },
  };
};

const loadItems = async (items) => {
  const cart = new Cart({ items });
  await cart.populate(["items.productId", "items.designId"]);
  // A product or design deleted since it was added has nothing to sell
  return cart.items.filter((item) => item.productId || item.designId);
};

/**
 * The designer who gets the order: the customer's choice, or an empty one for "match me with someone".
 * Without a choice it is the one named on a design. Null means a manager decides.
 */
const chooseDesigner = async (selectedId, items) => {
  const id = selectedId ?? items.find((item) => item.designId?.designerId)?.designId.designerId;
  if (!id) return null;
  const designer = mongoose.isObjectIdOrHexString(id) &&
    (await User.findOne({ _id: id, role: "designer", approved: true, "designerProfile.isAvailable": { $ne: false } }));
  if (!designer && selectedId) throw new HttpError(409, "This designer is not taking orders now. Choose someone else, or let us match you.");
  return designer || null;
};

/** What the current cart costs, exactly as checkout will charge it. */
const quoteCart = async (userId, designerId) => {
  const cart = await Cart.findOne({ userId });
  const items = await loadItems(cart?.items || []);
  const { lines: _lines, ...totals } = quote(items, await chooseDesigner(designerId, items));
  return totals;
};

/**
 * Simulated payment: no money moves. Cash on delivery stays pending until handover; anything else is
 * treated as paid at once. A real gateway would replace this function.
 */
const simulatePayment = (method, amount) =>
  method === "cod"
    ? { paymentStatus: "pending" }
    : { paymentStatus: "completed", paymentDetails: { transactionId: `SIMULATED-${crypto.randomUUID()}`, paidAt: new Date(), amount } };

const newOrderNumber = () =>
  `DD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

const placeOrder = async (userId, body, { ipAddress, userAgent } = {}) => {
  const details = checkDetails(body);

  // Emptying the cart is the claim: a second click finds nothing left to buy
  const cart = await Cart.findOneAndUpdate({ userId, "items.0": { $exists: true } }, { items: [], updatedAt: new Date() });
  if (!cart) throw new HttpError(400, "Cart is empty");

  let taken = [];
  let order;
  try {
    const items = await loadItems(cart.items);
    if (!items.length) throw new HttpError(400, "The items in your cart are no longer available");
    const designer = await chooseDesigner(body.selectedDesignerId, items);
    const { lines, isCustom, designerFee, total } = quote(items, designer);
    const orderItems = items.map((item, i) => ({
      productId: item.productId?._id, designId: item.designId?._id, quantity: item.quantity, size: item.size, color: item.color, price: lines[i].price,
    }));

    await takeStock(orderItems);
    taken = orderItems;

    const now = new Date();
    const toDesigner = isCustom && designer;
    const manager = toDesigner ? null : await User.findOne({ role: "manager", approved: true });
    const status = toDesigner ? "assigned_to_designer" : manager ? "assigned_to_manager" : "pending";
    const timeline = [{ status: "pending", note: "Order placed by customer", at: now, by: userId, byRole: "customer" }];
    if (toDesigner) timeline.push({ status, note: `Sent to designer ${designer.name || designer.username}, chosen by the customer`, at: now });
    if (manager) timeline.push({ status, note: `Sent to manager ${manager.name || manager.username}`, at: now });

    order = await Order.create({
      userId, orderNumber: newOrderNumber(), items: orderItems, totalAmount: total, designerFee,
      orderType: isCustom ? "custom" : "shop", chatEnabled: isCustom, status, timeline,
      paymentMethod: details.paymentMethod, ...simulatePayment(details.paymentMethod, total),
      shippingAddress: details.shippingAddress,
      ...(toDesigner && { designerId: designer._id, designerAssignedAt: now }),
      ...(manager && { managerId: manager._id, managerAssignedAt: now }),
      ipAddress, userAgent,
    });
  } catch (error) {
    await returnStock(taken);
    await Cart.updateOne({ userId }, { $push: { items: { $each: cart.items } } });
    throw error;
  }

  // The order stands from here on; the rest is convenience
  const { orderNumber, _id: orderId } = order;
  await notify(order.designerId, `New custom order ${orderNumber}: the customer chose you as their designer.`, { orderId, type: "success" });
  await notify(order.managerId, `New order ${orderNumber} assigned to you`, { orderId });
  await notify(userId, `Order ${orderNumber} placed successfully`, { orderId, type: "success" });
  await remember(userId, details, body.saveAddress).catch((error) => console.error("Could not save the address:", error.message));
  return order;
};

const remember = async (userId, { contact, saved }, saveAddress) => {
  const user = await User.findById(userId);
  user.contactNumber = contact;
  const known = user.addresses.some((a) => Object.entries(saved).every(([key, value]) => a[key] === value));
  if (String(saveAddress) === "true" && !known) user.addresses.push({ ...saved, isDefault: !user.addresses.length });
  await user.save();
};

module.exports = { placeOrder, quoteCart };
