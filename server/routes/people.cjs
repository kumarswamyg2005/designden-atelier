"use strict";
// User lists, approvals, and each user's own notifications.
const { Notification, User } = require("../models/index.cjs");
const { HttpError, newRouter, route } = require("../lib/http.cjs");
const { requireAuth, requireRole } = require("../middleware/auth.cjs");
const { notify } = require("../services/notifications.cjs");

const router = newRouter();
const manager = requireRole("manager");
const admin = requireRole("admin");

router.get("/manager/api/delivery-persons", manager, route(async (_req, res) => {
  const deliveryPersons = await User.find({ role: "delivery", approved: true }).select("name username email contactNumber");
  res.json({ success: true, deliveryPersons });
}));

router.get("/admin/api/users", admin, route(async (req, res) => {
  const { role } = req.query;
  const users = await User.find(role && role !== "all" ? { role: String(role) } : {})
    .select("name username email role contactNumber approved createdAt").sort({ _id: -1 }).lean();
  res.json({ success: true, users: users.map((user) => ({ ...user, createdAt: user.createdAt || user._id.getTimestamp() })) });
}));

router.get("/admin/api/user-stats", admin, route(async (_req, res) => {
  const count = (role) => User.countDocuments({ role });
  const [customers, managers, designers, delivery] = await Promise.all(["customer", "manager", "designer", "delivery"].map(count));
  res.json({ success: true, stats: { customers, managers, designers, delivery, total: customers + managers + designers + delivery } });
}));

// ---- Managers and couriers waiting for approval (designers have their own page) ----

const waiting = { role: { $in: ["manager", "delivery"] }, approved: false };

router.get("/admin/pending-managers", admin, route(async (_req, res) => {
  const found = await User.find(waiting).select("name username email role contactNumber").sort({ _id: -1 }).lean();
  res.json({ success: true, managers: found.map((user) => ({ ...user, createdAt: user._id.getTimestamp() })) });
}));

router.post("/admin/approve-manager/:id", admin, route(async (req, res) => {
  const user = await User.findOneAndUpdate({ _id: req.params.id, ...waiting }, { approved: true });
  if (!user) throw new HttpError(404, "Nobody with that id is waiting for approval");
  await notify(user._id, "Your account has been approved.", { type: "account_update" });
  res.json({ success: true, message: "Account approved" });
}));

router.post("/admin/reject-manager/:id", admin, route(async (req, res) => {
  const user = await User.findOneAndDelete({ _id: req.params.id, ...waiting });
  if (!user) throw new HttpError(404, "Nobody with that id is waiting for approval");
  res.json({ success: true, message: "Application turned down" });
}));

// ---- Notifications ----

const mine = (req) => ({ userId: req.session.user.id });

router.get("/api/notifications", requireAuth, route(async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find(mine(req)).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ ...mine(req), read: false }),
  ]);
  res.json({ success: true, notifications, unreadCount });
}));

router.patch("/api/notifications/read-all", requireAuth, route(async (req, res) => {
  await Notification.updateMany({ ...mine(req), read: false }, { read: true });
  res.json({ success: true });
}));

router.patch("/api/notifications/:id/read", requireAuth, route(async (req, res) => {
  const { matchedCount } = await Notification.updateOne({ _id: req.params.id, ...mine(req) }, { read: true });
  if (!matchedCount) throw new HttpError(404, "Notification not found");
  res.json({ success: true });
}));

router.delete("/api/notifications/:id", requireAuth, route(async (req, res) => {
  await Notification.deleteOne({ _id: req.params.id, ...mine(req) });
  res.json({ success: true });
}));

module.exports = router;
