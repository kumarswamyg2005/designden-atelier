"use strict";
// Orders: reading them, moving them through design, production and delivery, chat and milestones.
const { Order, Message, ProductionMilestone, DeliveryPartner, Feedback, Review } = require("../models/index.cjs");
const { HttpError, route, isText, newRouter } = require("../lib/http.cjs");
const { publicly } = require("../lib/names.cjs");
const { requireAuth, requireRole } = require("../middleware/auth.cjs");
const { notify } = require("../services/notifications.cjs");
const orders = require("../services/orders.cjs");
const { trackingFor } = require("../services/tracking.cjs");

const router = newRouter();
const customer = requireRole("customer");
const designer = requireRole("designer");
const manager = requireRole("manager");
const courier = requireRole("delivery");
const admin = requireRole("admin");

const me = (req) => req.session.user;

/** A route that moves an order one step and answers with the updated order. */
const step = (message, action) =>
  route(async (req, res) => {
    const { _id } = await action(me(req), req.params.id, req.body);
    res.json({ success: true, message, order: await orders.show(_id, me(req)) });
  });

/** One order with its designs in full, pictures included. Lists leave the pictures out: they are large. */
const inFull = (query, user) => orders.withPeople(query, user).populate("items.designId", "-userId");

/** A route that shows one order. */
const read = () =>
  route(async (req, res) => {
    const order = await orders.findOwned(me(req), req.params.id, (query, user) => inFull(query, user).lean());
    res.json({ success: true, order });
  });

// ---- Dashboards and lists ----

const countBy = async (user, groups) => {
  const mine = orders.ownedBy(user);
  const counts = await Promise.all(
    Object.values(groups).map((status) => Order.countDocuments({ ...mine, ...(status && { status: { $in: status } }) })),
  );
  return Object.fromEntries(Object.keys(groups).map((key, i) => [key, counts[i]]));
};

router.get("/customer/dashboard", customer, route(async (req, res) => {
  const stats = await countBy(me(req), { totalOrders: null, pendingOrders: orders.NEW, completedOrders: ["delivered"] });
  res.json({ success: true, stats });
}));

router.get("/manager/dashboard", manager, route(async (req, res) => {
  const stats = await countBy(me(req), { totalOrders: null, pendingOrders: orders.NEW, inProductionOrders: orders.IN_PRODUCTION, completedOrders: ["delivered"] });
  res.json({ success: true, stats });
}));

router.get("/designer/dashboard", designer, route(async (req, res) => {
  const stats = await countBy(me(req), {
    assignedOrders: null,
    pendingOrders: ["assigned_to_designer"],
    inProductionOrders: orders.IN_PRODUCTION,
    completedOrders: ["production_completed", ...orders.IN_DELIVERY, "delivered"],
  });
  const recent = await orders.listOwned(me(req)).limit(10);
  res.json({ success: true, stats: { ...stats, activeOrders: stats.inProductionOrders }, orders: recent });
}));

router.get("/delivery/dashboard", courier, route(async (req, res) => {
  const list = await orders.listOwned(me(req), { status: { $in: orders.IN_DELIVERY } });
  const count = (...statuses) => list.filter((order) => statuses.includes(order.status)).length;
  res.json({
    success: true,
    orders: list,
    stats: { pending: count("ready_for_pickup"), pickedUp: count("picked_up"), inTransit: count("in_transit", "out_for_delivery") },
  });
}));

router.get("/delivery/api/statistics", courier, route(async (req, res) => {
  const statistics = await countBy(me(req), {
    total: null, pending: ["ready_for_pickup"], pickedUp: ["picked_up"], inTransit: ["in_transit"], outForDelivery: ["out_for_delivery"], delivered: ["delivered"],
  });
  res.json({ success: true, statistics });
}));

router.get("/admin/dashboard", admin, route(async (req, res) => {
  const counts = await countBy(me(req), { totalOrders: null, pendingOrders: orders.NEW, completedOrders: ["delivered"] });
  const [revenue] = await Order.aggregate([
    { $match: { status: "delivered" } },
    { $group: { _id: null, total: { $sum: "$totalAmount" } } },
  ]);
  const total = revenue?.total || 0;
  const recentOrders = await orders.listOwned(me(req)).limit(10);
  res.json({ success: true, stats: { ...counts, totalRevenue: total, completedRevenue: total }, recentOrders });
}));

const list = (filter) => route(async (req, res) => res.json({ success: true, orders: await orders.listOwned(me(req), filter) }));

router.get("/customer/api/orders", customer, list());
router.get("/designer/api/orders", designer, list());
router.get("/manager/api/orders", manager, list());
router.get("/manager/pending", manager, list({ status: { $in: orders.NEW } }));
router.get("/admin/api/orders", admin, list());
router.get(["/delivery/api/orders", "/delivery/orders"], courier, list());

// ---- One order ----

router.get("/customer/order/:id", customer, route(async (req, res) => {
  const order = await orders.findOwned(me(req), req.params.id, (query) =>
    inFull(query, me(req)).select("+deliveryOTP.code").lean());
  const code = orders.IN_DELIVERY.includes(order.status) ? order.deliveryOTP?.code : null;
  if (order.deliveryOTP) delete order.deliveryOTP.code;
  res.json({ success: true, order: { ...order, deliveryOTPCode: code || null } });
}));
router.get("/designer/order/:id", designer, read());
router.get("/manager/order/:id", manager, read());
router.get("/delivery/order/:id", courier, read());
router.get("/admin/order/:id", admin, read());

const tracked = async (req) => {
  const isBuyer = me(req).role === "customer";
  const order = await orders.findOwned(me(req), req.params.id, (query) =>
    (isBuyer ? orders.withPeople(query, me(req)).select("+deliveryOTP.code") : orders.withPeople(query, me(req))).lean());
  return { order, tracking: await trackingFor(me(req), order) };
};

router.get("/api/order/:id/track", requireAuth, route(async (req, res) => {
  res.json({ success: true, tracking: (await tracked(req)).tracking });
}));
router.get("/customer/api/order/:id/tracking", requireAuth, route(async (req, res) => {
  res.json({ success: true, ...(await tracked(req)) });
}));

// ---- Design ----

router.post(["/manager/api/order/:id/assign-designer", "/manager/order/:id/assign"], manager,
  step("Order assigned to designer successfully", (user, id, body) => orders.assignDesigner(user, id, body.designerId)));

router.post("/designer/api/order/:id/accept", designer, step("Order accepted successfully", orders.accept));

router.put("/designer/api/order/:id/design-progress", designer,
  step("Design progress updated", (user, id, body) => orders.setDesignProgress(user, id, body.designProgress, body.note)));
router.put("/api/orders/:id/design/progress", designer,
  step("Design progress updated successfully", (user, id, body) => orders.setDesignProgress(user, id, body.progress, body.note)));

const submitted = step("Design submitted to customer for approval successfully", orders.submitDesign);
router.post("/designer/api/order/:id/submit-design", designer, submitted);
router.put("/api/orders/:id/design/submit", designer, submitted);

router.put("/api/orders/:id/design/customer-approve", customer, step("Design approved successfully", orders.customerApprove));
router.put("/api/orders/:id/design/customer-reject", customer,
  step("Design rejected, revision requested", (user, id, body) => orders.customerReject(user, id, body.reason)));

router.put("/api/orders/:id/design/submit-to-manager", designer,
  step("Design submitted to manager successfully", (user, id, body) => orders.submitToManager(user, id, body.notes)));

const approved = step("Design approved successfully. You can now start production.", (user, id, body) => orders.approveDesign(user, id, body.notes));
router.post("/manager/api/order/:id/approve-design", manager, approved);
router.put("/api/orders/:id/design/approve", manager, approved);

const rejected = step("Design rejected. Designer will revise and resubmit.", (user, id, body) => orders.rejectDesign(user, id, body.reason));
router.post("/manager/api/order/:id/reject-design", manager, rejected);
router.put("/api/orders/:id/design/reject", manager, rejected);

// ---- Production ----

const started = step("Production started successfully", orders.startProduction);
router.post("/manager/api/order/:id/start-production", manager, started);
router.put("/api/orders/:id/production/start", manager, started);
router.post(["/designer/api/order/:id/start-production", "/designer/order/:id/start-production"], designer, started);

const progressed = (field) =>
  step("Production progress updated", (user, id, body) => orders.setProductionProgress(user, id, body[field], body.note));
router.put("/manager/api/order/:id/production-progress", manager, progressed("progressPercentage"));
router.put("/api/orders/:id/production/progress", manager, progressed("progress"));
router.put("/designer/api/order/:id/progress", designer, progressed("progressPercentage"));

const completed = step("Production completed successfully. Ready to assign for delivery.", (user, id, body) =>
  orders.completeProduction(user, id, body.notes || body.completionNote));
router.post("/manager/api/order/:id/complete-production", manager, completed);
router.put("/api/orders/:id/production/complete", manager, completed);
router.post(["/designer/api/order/:id/complete", "/designer/order/:id/mark-ready"], designer, completed);

// ---- Delivery ----

router.get("/api/delivery-partners", route(async (req, res) => {
  const { pincode } = req.query;
  const partners = await DeliveryPartner.find({ isActive: true, ...(isText(pincode) && { serviceablePincodes: pincode }) }).sort({ rating: -1 });
  res.json({ success: true, partners });
}));

router.post(["/manager/api/order/:id/assign-delivery", "/manager/api/order/:id/ship"], manager, route(async (req, res) => {
  const { _id } = await orders.assignDelivery(me(req), req.params.id, req.body);
  const order = await orders.show(_id, me(req));
  res.json({
    success: true,
    message: "Order assigned to delivery person successfully",
    order,
    tracking: { trackingNumber: order.deliveryPartner.trackingNumber, partnerName: order.deliveryPartner.partnerName, estimatedDelivery: order.estimatedDelivery },
  });
}));

router.post("/delivery/api/order/:id/pickup", courier, step("Order picked up successfully", orders.pickup));
router.post("/delivery/api/order/:id/in-transit", courier, step("Status updated to in transit", (user, id, body) => orders.inTransit(user, id, body.location)));
router.post("/delivery/api/order/:id/out-for-delivery", courier, step("Order is out for delivery", orders.outForDelivery));
router.post("/delivery/api/order/:id/deliver", courier, step("Order delivered successfully!", orders.deliver));
router.post("/manager/order/:id/deliver", manager, step("Order marked as delivered", orders.deliverByHand));

router.put("/delivery/api/order/:id/location", courier, route(async (req, res) => {
  await orders.findOwned(me(req), req.params.id);
  const { lat, lng, address } = req.body;
  if (![lat, lng].every(Number.isFinite)) throw new HttpError(400, "A location needs lat and lng");
  const updatedAt = new Date();
  await Order.updateOne(
    { _id: req.params.id, ...orders.ownedBy(me(req)) },
    { liveTracking: { isActive: true, currentLocation: { lat, lng, address, updatedAt }, deliveryPersonLocation: { lat, lng, updatedAt } } },
  );
  res.json({ success: true, message: "Location updated" });
}));

// ---- Plain status changes, cancelling ----

const statusSet = step("Order status updated", (user, id, body) => orders.setStatus(user, id, body.status));
router.put("/manager/order/:id/status", manager, statusSet);
router.put("/designer/order/:id/status", designer, statusSet);
router.post("/delivery/order/:id/update-status", courier,
  step("Order status updated", (user, id, body) => (body.status === "delivered" ? orders.deliver(user, id, body) : orders.setStatus(user, id, body.status))));
router.put("/admin/order/:id/status", admin, step("Order status updated", (user, id, body) => orders.correctStatus(user, id, body.status)));
router.post("/customer/order/:id/cancel", customer, step("Order cancelled successfully", orders.cancel));

// ---- Chat between customer and designer ----

const chatOrder = async (req) => {
  const order = await orders.findOwned(me(req), req.params.id);
  if (!order.chatEnabled) throw new HttpError(404, "Chat not available");
  return order;
};

router.get("/api/order/:id/messages", requireRole("customer", "designer", "manager"), route(async (req, res) => {
  const order = await chatOrder(req);
  const messages = await Message.find({ orderId: order._id }).populate(publicly("senderId", "name")).sort({ createdAt: 1 });
  await Message.updateMany({ orderId: order._id, receiverId: me(req).id, read: false }, { read: true, readAt: new Date() });
  res.json({ success: true, messages });
}));

router.post("/api/order/:id/messages", requireRole("customer", "designer"), route(async (req, res) => {
  const order = await chatOrder(req);
  const { message, attachments = [] } = req.body;
  if (!isText(message)) throw new HttpError(400, "Write a message first");
  const { id, role } = me(req);
  const [receiverId, receiverRole] = role === "customer" ? [order.designerId, "designer"] : [order.userId, "customer"];
  if (!receiverId) throw new HttpError(400, "No designer assigned yet");
  const sent = await Message.create({ orderId: order._id, senderId: id, senderRole: role, receiverId, receiverRole, message: message.trim().slice(0, 2000), attachments });
  await sent.populate(publicly("senderId", "name"));
  await notify(receiverId, `New message from your ${role}: "${sent.message.slice(0, 50)}"`, { orderId: order._id });
  res.json({ success: true, message: sent });
}));

router.get("/api/order/:id/messages/unread", requireAuth, route(async (req, res) => {
  const unreadCount = await Message.countDocuments({ orderId: req.params.id, receiverId: me(req).id, read: false });
  res.json({ success: true, unreadCount });
}));

// ---- Production milestones ----

const MILESTONES = ProductionMilestone.schema.path("milestone").enumValues;

router.get("/api/order/:id/milestones", requireRole("customer", "designer", "manager", "admin"), route(async (req, res) => {
  const order = await orders.findOwned(me(req), req.params.id);
  const milestones = await ProductionMilestone.find({ orderId: order._id }).populate("designerId", "name").sort({ createdAt: 1 });
  res.json({ success: true, milestones });
}));

router.post("/api/order/:id/milestones", designer, route(async (req, res) => {
  const order = await orders.findOwned(me(req), req.params.id);
  const { milestone, status = "completed", notes, images } = req.body;
  if (!MILESTONES.includes(milestone)) throw new HttpError(400, "Unknown milestone");
  const progress = Math.round(((MILESTONES.indexOf(milestone) + 1) / MILESTONES.length) * 100);
  const name = milestone.replace(/_/g, " ");
  await orders.setProductionProgress(me(req), order._id, progress, `${name}: ${status}${notes ? ` (${notes})` : ""}`);
  const saved = await ProductionMilestone.findOneAndUpdate(
    { orderId: order._id, milestone },
    { designerId: me(req).id, status, notes, ...(images && { images }), completedAt: status === "completed" ? new Date() : null },
    { upsert: true, new: true, runValidators: true },
  );
  await Order.updateOne({ _id: order._id }, { currentMilestone: milestone });
  if (saved.status === "completed") await notify(order.userId, `A stage of your order is finished: ${name}`, { orderId: order._id });
  res.json({ success: true, message: "Milestone updated", milestone: saved, progress });
}));

// ---- Feedback on a delivered order ----

router.post("/feedback/submit", requireAuth, route(async (req, res) => {
  const { rating, comment, orderId } = req.body;
  if (!(Number.isInteger(Number(rating)) && rating >= 1 && rating <= 5) || !isText(comment)) {
    throw new HttpError(400, "A rating from 1 to 5 and a comment are required");
  }
  const userId = me(req).id;
  if (orderId) {
    const order = await Order.findOneAndUpdate({ _id: String(orderId), userId, status: "delivered", hasFeedback: { $ne: true } }, { hasFeedback: true });
    if (!order) {
      const mine = await Order.exists({ _id: String(orderId), userId });
      throw mine ? new HttpError(400, "You can review an order once, after it is delivered") : new HttpError(404, "Order not found");
    }
    const title = comment.length > 30 ? `${comment.slice(0, 30)}...` : comment;
    for (const { productId } of order.items.filter((item) => item.productId)) {
      await Review.updateOne({ productId, userId }, { $setOnInsert: { orderId, rating, title, comment, verified: true } }, { upsert: true });
    }
  }
  const feedback = await Feedback.create({ userId, orderId, rating, comment });
  res.json({ success: true, message: "Feedback submitted successfully", feedback });
}));

const feedbacks = (person, limit) => route(async (_req, res) => {
  const list = await Feedback.find({}).populate(person).sort({ createdAt: -1 }).limit(limit).lean();
  res.json({ success: true, feedbacks: list });
});
router.get("/admin/feedbacks", admin, feedbacks({ path: "userId", select: "name username email" }, 0));
router.get("/feedback/all", feedbacks(publicly("userId", "name"), 50));

module.exports = router;
