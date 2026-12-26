"use strict";
const mongoose = require("mongoose");

// ============================================
// CHAT/MESSAGE SCHEMA (Customer-Designer Communication)
// ============================================
const messageSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true,
  },
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  senderRole: {
    type: String,
    enum: ["customer", "designer", "manager"],
    required: true,
  },
  receiverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  receiverRole: {
    type: String,
    enum: ["customer", "designer", "manager"],
    required: true,
  },
  message: { type: String, required: true },
  attachments: [
    {
      type: { type: String, enum: ["image", "file"] },
      url: String,
      name: String,
    },
  ],
  read: { type: Boolean, default: false },
  readAt: Date,
  createdAt: { type: Date, default: Date.now },
});

messageSchema.index({ orderId: 1, createdAt: -1 });
const Message = mongoose.model("Message", messageSchema);

module.exports = { Message };
