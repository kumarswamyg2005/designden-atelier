"use strict";
const mongoose = require("mongoose");
const { pictureField } = require("../lib/pictures.cjs");

// Designer Portfolio Schema - For designers to showcase their work
const designerPortfolioSchema = new mongoose.Schema({
  designerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  name: { type: String, required: true },
  description: String,
  category: { type: String, default: "T-Shirt" },
  style: { type: String, default: "Casual" },
  basePrice: { type: Number, default: 500 },
  images: [pictureField], // Array of image URLs
  graphic: pictureField, // Main graphic image path
  tags: [String],
  isActive: { type: Boolean, default: true },
  inStock: { type: Boolean, default: true },
  viewCount: { type: Number, default: 0 },
  orderCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

designerPortfolioSchema.index({ designerId: 1, isActive: 1 });
designerPortfolioSchema.index({ category: 1 });
designerPortfolioSchema.index({ tags: 1 });

const DesignerPortfolio = mongoose.model(
  "DesignerPortfolio",
  designerPortfolioSchema,
);

module.exports = { DesignerPortfolio };
