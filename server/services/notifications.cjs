"use strict";
const { Notification, User } = require("../models/index.cjs");

/** Tell one user something. A failed notification never undoes the action it describes. */
const notify = async (userId, message, { orderId, type = "info" } = {}) => {
  if (!userId) return;
  try {
    await Notification.create({ userId, orderId, message, type });
  } catch (error) {
    console.error("Notification failed:", error.message);
  }
};

const notifyRole = async (role, message, options) => {
  const users = await User.find({ role }).select("_id").lean();
  await Promise.all(users.map((user) => notify(user._id, message, options)));
};

module.exports = { notify, notifyRole };
