"use strict";
const mongoose = require("mongoose");

// Product Schema
const productSchema = new mongoose.Schema({
  name: String,
  description: String,
  category: String,
  gender: String,
  price: Number,
  sizes: [String],
  colors: [String],
  patterns: [String],
  fabrics: [String],
  images: [String],
  inStock: Boolean,
  stockQuantity: Number,
  featured: Boolean,
  customizable: Boolean,
  modelPath: String,
  createdAt: { type: Date, default: Date.now },
});

productSchema.index({ category: 1, gender: 1 });
productSchema.index({ featured: 1 });
productSchema.index({ inStock: 1, price: 1 });
productSchema.index({ name: "text", description: "text" });

const Product = mongoose.model("Product", productSchema);

module.exports = { Product };
