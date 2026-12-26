"use strict";
const mongoose = require("mongoose");

// Wishlist Schema
const wishlistSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
  designId: { type: mongoose.Schema.Types.ObjectId, ref: "Design" },
  addedAt: { type: Date, default: Date.now },
});

wishlistSchema.index({ userId: 1, designId: 1 });

const Wishlist = mongoose.model("Wishlist", wishlistSchema);

module.exports = { Wishlist };
