"use strict";
// The life of an order: who may see it, and which step may follow which.
const crypto = require("crypto");
const { Order, User, DeliveryPartner } = require("../models/index.cjs");
const { HttpError } = require("../lib/http.cjs");
const { publicly } = require("../lib/names.cjs");
const { embeddedType, isOwnFile } = require("../lib/pictures.cjs");
const { notify, notifyRole } = require("./notifications.cjs");
const { recordEarning } = require("./earnings.cjs");
const { returnStock } = require("./stock.cjs");

const NEW = ["pending", "assigned_to_manager", "confirmed", "processing"];
const IN_PRODUCTION = ["in_production", "production_milestone"];
const IN_DELIVERY = ["ready_for_pickup", "picked_up", "in_transit", "out_for_delivery"];
const CLOSED = ["delivered", "cancelled", "returned"];
const MAX_OTP_ATTEMPTS = 5;

const STEPS = {
  assignDesigner: { from: [...NEW, "assigned_to_designer"], to: "assigned_to_designer", refuse: "This order can no longer be given to a designer" },
  accept: { from: ["assigned_to_designer"], to: "designer_accepted", refuse: "Order cannot be accepted at this stage" },
  design: { from: ["designer_accepted", "design_in_progress", "design_rejected_by_customer", "design_rejected"], to: "design_in_progress", refuse: "Accept the order before working on the design" },
  submitDesign: { from: ["design_in_progress"], to: "design_pending_customer_approval", refuse: "Design must be 100% complete before submission" },
  customerApprove: { from: ["design_pending_customer_approval"], to: "design_approved_by_customer", refuse: "Design is not pending customer approval" },
  customerReject: { from: ["design_pending_customer_approval"], to: "design_rejected_by_customer", refuse: "Design is not pending customer approval" },
  submitToManager: { from: ["design_approved_by_customer"], to: "design_ready", refuse: "Customer must approve design first" },
  approveDesign: { from: ["design_ready"], to: "design_approved", refuse: "The design is not waiting for your approval" },
  rejectDesign: { from: ["design_ready"], to: "design_rejected", refuse: "The design is not waiting for your approval" },
  startProduction: { from: ["design_approved"], to: "in_production", refuse: "Design must be approved before starting production" },
  produce: { from: IN_PRODUCTION, to: "in_production", refuse: "This order is not in production" },
  completeProduction: { from: IN_PRODUCTION, to: "production_completed", refuse: "This order is not in production" },
  dispatchCustom: { from: ["production_completed", "ready_for_pickup"], to: "ready_for_pickup", refuse: "Custom orders can only be assigned to delivery after production is completed" },
  dispatchShop: { from: [...NEW, "ready_for_pickup"], to: "ready_for_pickup", refuse: "This order has already left the warehouse" },
  pickup: { from: ["ready_for_pickup"], to: "picked_up", refuse: "Order is not ready for pickup" },
  inTransit: { from: ["picked_up"], to: "in_transit", refuse: "Pick the order up first" },
  outForDelivery: { from: ["picked_up", "in_transit"], to: "out_for_delivery", refuse: "Pick the order up first" },
  deliver: { from: ["out_for_delivery"], to: "delivered", refuse: "Mark the order as out for delivery first" },
  deliverByHand: { from: IN_DELIVERY, to: "delivered", refuse: "Only an order that is with a courier can be marked delivered" },
  cancel: { from: [...NEW, "assigned_to_designer"], to: "cancelled", refuse: "Work on this order has started, so it can no longer be cancelled" },
};

/** Query for the orders a user may see and act on. */
const ownedBy = ({ role, id }) => {
  if (role === "admin") return {};
  if (role === "manager") return { managerId: { $in: [null, id] } }; // theirs, or nobody's yet
  if (role === "designer") return { designerId: id };
  if (role === "delivery") return { deliveryPersonId: id };
  return { userId: id };
};

/** What a role does not need for its work. Designers talk to the customer through the order's chat. */
const HIDDEN = {
  designer: ["name", "email", "phone", "alternativePhone", "street", "zipCode"].map((field) => `-shippingAddress.${field}`).concat("-paymentDetails", "-proofOfDelivery", "-liveTracking").join(" "),
  delivery: "-paymentDetails",
};

const withPeople = (query, { role }) =>
  query
    .select(HIDDEN[role] || "")
    .populate(role === "designer" ? publicly("userId", "username name") : { path: "userId", select: "username name email contactNumber" })
    .populate("managerId", "username name email")
    .populate("designerId", "username name email")
    .populate("deliveryPersonId", "username name email contactNumber")
    .populate("items.productId", "name images price description")
    .populate("items.designId", "name graphic placement basePrice estimatedPrice category fabric color size pattern customText");

/** One order the user may see. Customers get 404 for other people's orders, staff get 403. */
const findOwned = async (user, id, shape = (query) => query) => {
  const order = await shape(Order.findOne({ _id: id, ...ownedBy(user) }), user);
  if (order) return order;
  if (user.role === "customer" || !(await Order.exists({ _id: id }))) throw new HttpError(404, "Order not found");
  throw new HttpError(403, "You are not assigned to this order");
};

const listOwned = (user, filter = {}) => withPeople(Order.find({ ...ownedBy(user), ...filter }), user).sort({ createdAt: -1 }).lean();

/** The order as the API returns it after a change. */
const show = (id, user) => withPeople(Order.findById(id), user).lean();

/**
 * Move an order one step on. Owner, current status and new status are checked and set in one database
 * step, so a double click or two people acting at once cannot run the same step twice.
 */
const advance = async (user, id, step, { set = {}, note, location, only = {} } = {}) => {
  const { from, to, refuse } = STEPS[step];
  const order = await Order.findOneAndUpdate(
    { _id: id, ...ownedBy(user), ...only, status: { $in: from } },
    {
      $set: { status: to, updatedAt: new Date(), ...(user.role === "manager" && { managerId: user.id }), ...set },
      ...(note && { $push: { timeline: { status: to, note, location, by: user.id, byRole: user.role, at: new Date() } } }),
    },
    { new: true, runValidators: true },
  );
  if (order) return order;
  await findOwned(user, id); // says so when it is missing or not theirs
  throw new HttpError(400, refuse);
};

const checkPercent = (value) => {
  if (typeof value !== "number" || !(value >= 0 && value <= 100)) throw new HttpError(400, "Progress must be a number from 0 to 100");
  return value;
};

const checkReason = (reason) => {
  if (typeof reason !== "string" || !reason.trim()) throw new HttpError(400, "Please provide a reason");
  return reason.trim().slice(0, 1000);
};

const text = (value, fallback) => (typeof value === "string" && value.trim() ? value.trim().slice(0, 1000) : fallback);

const label = (order) => `order ${order.orderNumber}`;
const tell = (order, party, message, type) => notify(order[party], message, { orderId: order._id, type });

// ---- Design ----

const assignDesigner = async (user, id, designerId) => {
  const current = await findOwned(user, id);
  if (!current.isCustomOrder()) throw new HttpError(400, "Cannot assign designer to shop orders. Use assign-delivery instead.");
  const designer = await User.findOne({ _id: designerId, role: "designer", approved: true });
  if (!designer) throw new HttpError(404, "Designer not found");
  const order = await advance(user, id, "assignDesigner", {
    set: { designerId: designer._id, designerAssignedAt: new Date(), orderType: "custom", chatEnabled: true },
    note: `Assigned to designer ${designer.name || designer.username}`,
  });
  await tell(order, "designerId", `New custom design ${label(order)} assigned to you`);
  await tell(order, "userId", "Your custom order has been assigned to a designer");
  return order;
};

const accept = async (user, id) => {
  const order = await advance(user, id, "accept", { set: { designerAcceptedAt: new Date() }, note: "Designer accepted the order" });
  await tell(order, "managerId", `Designer accepted ${label(order)}`, "success");
  await tell(order, "userId", "Designer has accepted your custom order and will start working on it", "success");
  return order;
};

const setDesignProgress = (user, id, progress, note) =>
  advance(user, id, "design", { set: { designProgress: checkPercent(progress) }, note: text(note, `Design ${progress}% complete`) });

const MAX_DESIGN_BYTES = 10 * 1024 * 1024; // one MongoDB document holds 16 MB

const checkDesignFiles = (files, userId) => {
  if (!Array.isArray(files) || !files.length) throw new HttpError(400, "Please upload at least one design file for customer review");
  if (files.length > 5) throw new HttpError(400, "Upload at most 5 files");
  const checked = files.map((file) => {
    if (!file?.url || !file.name || !file.type) throw new HttpError(400, "Each file must have url, name, and type properties");
    const url = String(file.url);
    const type = embeddedType(url) || (isOwnFile(url) && String(file.type).slice(0, 100));
    if (!type) throw new HttpError(400, "Only PNG, JPEG, WebP and PDF files can be uploaded");
    return { url, name: String(file.name).slice(0, 200), type, uploadedBy: String(userId), uploadedAt: new Date() };
  });
  if (checked.reduce((sum, file) => sum + file.url.length, 0) > MAX_DESIGN_BYTES) throw new HttpError(400, "The files are too large. Keep them under 7 MB in total.");
  return checked;
};

const submitDesign = async (user, id, { designFiles, notes }) => {
  await findOwned(user, id);
  const order = await advance(user, id, "submitDesign", {
    only: { designProgress: 100 },
    set: { designFiles: checkDesignFiles(designFiles, user.id), designSubmittedAt: new Date() },
    note: text(notes, "Design submitted for customer approval"),
  });
  await tell(order, "userId", "Your custom design is ready! Please review and approve it.");
  return order;
};

const customerApprove = async (user, id) => {
  const order = await advance(user, id, "customerApprove", { set: { customerApprovedAt: new Date() }, note: "Design approved by customer" });
  await tell(order, "designerId", `Customer approved the design for ${label(order)}. You can now submit it to the manager.`, "success");
  return order;
};

const customerReject = async (user, id, given) => {
  await findOwned(user, id);
  const reason = checkReason(given);
  const now = new Date();
  const order = await advance(user, id, "customerReject", {
    set: { designProgress: 0, customerRejectedAt: now, "designRejection.reason": reason, "designRejection.rejectedBy": user.id, "designRejection.rejectedAt": now },
    note: `Customer requested revision: ${reason}`,
  });
  await Order.updateOne({ _id: id }, { $inc: { "designRejection.revisionCount": 1 } });
  await tell(order, "designerId", `Customer requested a revision for ${label(order)}: ${reason}`, "warning");
  return order;
};

const submitToManager = async (user, id, notes) => {
  const order = await advance(user, id, "submitToManager", {
    set: { "designApproval.status": "pending" },
    note: text(notes, "Design submitted to manager for final approval"),
  });
  const message = `The design for ${label(order)} is ready for your review (customer approved)`;
  if (order.managerId) await tell(order, "managerId", message);
  else await notifyRole("manager", message, { orderId: order._id });
  return order;
};

const approveDesign = async (user, id, notes) => {
  const now = new Date();
  const order = await advance(user, id, "approveDesign", {
    set: { designApprovedAt: now, "designApproval.status": "approved", "designApproval.approvedBy": user.id, "designApproval.approvedAt": now },
    note: text(notes, "Design approved by manager, moving to production"),
  });
  await tell(order, "designerId", `Your design for ${label(order)} has been approved!`, "success");
  await tell(order, "userId", "Your design has been approved! Production will begin shortly", "success");
  return order;
};

const rejectDesign = async (user, id, given) => {
  await findOwned(user, id);
  const reason = checkReason(given);
  const now = new Date();
  const order = await advance(user, id, "rejectDesign", {
    set: {
      designProgress: 0, designRejectedAt: now, "designApproval.status": "rejected", "designApproval.rejectedBy": user.id,
      "designApproval.rejectedAt": now, "designApproval.rejectionReason": reason,
    },
    note: `Design rejected: ${reason}`,
  });
  await Order.updateOne({ _id: id }, { $inc: { "designApproval.revisionCount": 1 } });
  await tell(order, "designerId", `Design rejected for ${label(order)}. Reason: ${reason}`, "warning");
  await tell(order, "userId", "Your design needs revision. Our designer is working on improvements.");
  return order;
};

// ---- Production ----

const startProduction = async (user, id) => {
  const order = await advance(user, id, "startProduction", { set: { progressPercentage: 10, productionStartedAt: new Date() }, note: "Production started" });
  await tell(order, "userId", "Production has started on your order!");
  return order;
};

const setProductionProgress = async (user, id, progress, note) => {
  await findOwned(user, id);
  const order = await advance(user, id, "produce", { set: { progressPercentage: checkPercent(progress) }, note: text(note, `Production ${progress}% complete`) });
  if (progress > 0 && progress % 25 === 0) await tell(order, "userId", `Production is ${progress}% complete`);
  return order;
};

const completeProduction = async (user, id, notes) => {
  const order = await advance(user, id, "completeProduction", {
    set: { progressPercentage: 100, productionCompletedAt: new Date() },
    note: text(notes, "Production completed, ready for delivery"),
  });
  await tell(order, "userId", "Your order is ready! Waiting for delivery assignment", "success");
  if (user.role === "designer") await tell(order, "managerId", `Production of ${label(order)} is complete. Please assign a courier.`, "success");
  return order;
};

// ---- Delivery ----

const days = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);

const assignDelivery = async (user, id, { deliveryPersonId, deliveryPartnerId, deliverySlot }) => {
  const current = await findOwned(user, id);
  const courier = await User.findOne({ _id: deliveryPersonId, role: "delivery", approved: true });
  if (!courier) throw new HttpError(404, "Delivery person not found");
  const active = { isActive: true };
  const best = (filter) => DeliveryPartner.findOne({ ...active, ...filter }).sort({ rating: -1 });
  const partner =
    (deliveryPartnerId && (await best({ _id: deliveryPartnerId }))) ||
    (await best({ serviceablePincodes: current.shippingAddress?.zipCode || "none" })) ||
    (await best({}));
  const trackingNumber = `${partner?.code || "DD"}${Date.now()}${crypto.randomInt(1000, 10000)}`;
  const within = partner?.avgDeliveryDays || 3;

  const order = await advance(user, id, current.isCustomOrder() ? "dispatchCustom" : "dispatchShop", {
    set: {
      deliveryPersonId: courier._id,
      deliveryAssignedAt: new Date(),
      deliveryPartner: { partnerId: partner?._id, partnerName: partner?.name || "DesignDen Express", trackingNumber, awbNumber: `AWB${trackingNumber}` },
      estimatedDelivery: { from: days(within - 1), to: days(within + 1) },
      ...(deliverySlot && { deliverySlot }),
    },
    note: `Assigned to ${courier.name || courier.username} for delivery. Tracking: ${trackingNumber}`,
  });
  await tell(order, "deliveryPersonId", `New pickup: ${label(order)}. Tracking: ${trackingNumber}`);
  await tell(order, "userId", `Your order is ready for delivery. Tracking: ${trackingNumber}`, "success");
  return order;
};

const pickup = async (user, id) => {
  const order = await advance(user, id, "pickup", {
    set: { pickedUpAt: new Date(), liveTracking: { isActive: true, currentLocation: { address: "DesignDen Warehouse, Bangalore", updatedAt: new Date() } } },
    note: "Package picked up from warehouse",
    location: "DesignDen Warehouse",
  });
  await tell(order, "userId", "Your order has been picked up and is on the way!");
  return order;
};

const inTransit = (user, id, location) => advance(user, id, "inTransit", { note: "Package in transit", location: text(location, "In Transit Hub") });

// Only the customer sees this code. The courier proves the handover by entering it.
const newDeliveryCode = () => ({ code: String(crypto.randomInt(1000, 10000)), generatedAt: new Date(), verified: false, attempts: 0 });
const tellCode = (order, { code }) =>
  tell(order, "userId", `Your order is out for delivery! Give the courier this code to confirm the handover: ${code}`);

const outForDelivery = async (user, id) => {
  const deliveryOTP = newDeliveryCode();
  const order = await advance(user, id, "outForDelivery", { set: { deliveryOTP }, note: "Package is out for delivery" });
  await tellCode(order, deliveryOTP);
  return order;
};

const finish = async (order) => {
  if (order.designerId) {
    try {
      await recordEarning(order);
      await User.updateOne({ _id: order.designerId }, { $inc: { "designerProfile.completedOrders": 1 } });
      await tell(order, "designerId", `Order ${order.orderNumber} was delivered. Your fee is in your earnings.`, "earning");
    } catch (error) {
      console.error(`Order ${order._id} was delivered but its designer earning was not recorded:`, error);
    }
  }
  await tell(order, "userId", "Your order has been delivered successfully! Thank you for shopping with DesignDen.", "success");
  await tell(order, "managerId", `Order ${order.orderNumber} delivered successfully`, "success");
  return order;
};

const deliveredNow = () => {
  const now = new Date();
  return { deliveredAt: now, actualDelivery: now, paymentStatus: "completed", "liveTracking.isActive": false };
};

/** A courier hands the order over, proved by the customer's code. */
const deliver = async (user, id, { otp, receivedBy, relationship, signature, photo, notes }) => {
  const current = await findOwned(user, id, (query) => query.select("+deliveryOTP.code"));
  if (current.status !== "out_for_delivery") throw new HttpError(400, STEPS.deliver.refuse);
  if (!otp) throw new HttpError(400, "OTP is required for delivery confirmation.");
  // Four digits are quick to guess, so attempts are counted before the code is compared
  const { matchedCount } = await Order.updateOne(
    { _id: id, "deliveryOTP.attempts": { $not: { $gte: MAX_OTP_ATTEMPTS } } },
    { $inc: { "deliveryOTP.attempts": 1 } },
  );
  if (!matchedCount) throw new HttpError(429, "Too many wrong codes. Ask the manager to confirm this delivery.");
  if (String(otp).trim() !== current.deliveryOTP?.code) throw new HttpError(400, "Invalid OTP. Please ask customer for correct OTP.");

  const receiver = text(receivedBy, current.shippingAddress?.name || "Customer");
  const relation = text(relationship, "Self");
  const order = await advance(user, id, "deliver", {
    set: {
      ...deliveredNow(),
      "deliveryOTP.verified": true,
      "deliveryOTP.verifiedAt": new Date(),
      proofOfDelivery: { receivedBy: receiver, relationship: relation, signature, photo, notes },
    },
    note: "Delivered, confirmed with the customer's code",
  });
  return finish(order);
};

/** A manager confirms a delivery without the code. The timeline records who did. */
const deliverByHand = async (user, id) => {
  const order = await advance(user, id, "deliverByHand", { set: deliveredNow(), note: "Marked as delivered by manager, without the customer's code" });
  return finish(order);
};

// ---- Closing and corrections ----

const undoSale = async (order) => {
  await returnStock(order.items);
  if (order.paymentStatus === "completed") {
    order.paymentStatus = "refunded";
    await Order.updateOne({ _id: order._id }, { paymentStatus: "refunded" });
  }
};

const cancel = async (user, id) => {
  const order = await advance(user, id, "cancel", { note: "Order cancelled by customer" });
  await undoSale(order);
  await tell(order, "designerId", `Order ${order.orderNumber} was cancelled by the customer`, "warning");
  await tell(order, "managerId", `Order ${order.orderNumber} was cancelled by the customer`, "warning");
  return order;
};

/** An admin can put an open order in any state, to correct mistakes. */
const correctStatus = async (user, id, status) => {
  if (!Order.schema.path("status").enumValues.includes(status)) throw new HttpError(400, "Unknown order status");
  const deliveryOTP = status === "out_for_delivery" && newDeliveryCode();
  const order = await Order.findOneAndUpdate(
    { _id: id, status: { $nin: CLOSED } },
    {
      $set: { status, updatedAt: new Date(), ...(status === "delivered" && deliveredNow()), ...(deliveryOTP && { deliveryOTP }) },
      $push: { timeline: { status, note: "Status set by admin", by: user.id, byRole: "admin", at: new Date() } },
    },
    { new: true },
  );
  if (!order) {
    await findOwned(user, id);
    throw new HttpError(400, "This order is closed and can no longer change");
  }
  if (status === "delivered") await finish(order);
  if (deliveryOTP) await tellCode(order, deliveryOTP);
  if (["cancelled", "returned"].includes(status)) await undoSale(order);
  return order;
};

/** The plain "set status" calls: allowed only when they match a real next step for that role. */
const BY_STATUS = {
  designer: { designer_accepted: accept, design_ready: submitToManager, in_production: startProduction, production_completed: completeProduction },
  manager: { design_approved: approveDesign, in_production: startProduction, production_completed: completeProduction, delivered: deliverByHand },
  delivery: { picked_up: pickup, in_transit: inTransit, out_for_delivery: outForDelivery },
};

const setStatus = async (user, id, status) => {
  await findOwned(user, id);
  const step = Object.hasOwn(BY_STATUS[user.role], String(status)) && BY_STATUS[user.role][status];
  if (!step) throw new HttpError(400, "The order cannot be moved to that status from here");
  return step(user, id);
};

module.exports = {
  NEW, IN_PRODUCTION, IN_DELIVERY,
  ownedBy, withPeople, findOwned, listOwned, show,
  assignDesigner, accept, setDesignProgress, submitDesign, customerApprove, customerReject, submitToManager, approveDesign, rejectDesign,
  startProduction, setProductionProgress, completeProduction,
  assignDelivery, pickup, inTransit, outForDelivery, deliver, deliverByHand,
  cancel, correctStatus, setStatus,
};
