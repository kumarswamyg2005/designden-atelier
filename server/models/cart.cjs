"use strict";
const mongoose = require("mongoose");

// Cart Schema
const cartSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  items: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
      designId: { type: mongoose.Schema.Types.ObjectId, ref: "Design" },
      customizationId: { type: mongoose.Schema.Types.ObjectId },
      quantity: Number,
      size: String,
      color: String,
      addedAt: { type: Date, default: Date.now },
    },
  ],
  updatedAt: { type: Date, default: Date.now },
});

cartSchema.index({ userId: 1 }, { unique: true, sparse: true });

const Cart = mongoose.model("Cart", cartSchema);

module.exports = { Cart };
