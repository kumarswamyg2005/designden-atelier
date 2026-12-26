"use strict";
const mongoose = require("mongoose");
const { colorField, pictureField } = require("../lib/pictures.cjs");

// Design Schema (Custom Designs)
const designSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  designerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  name: String,
  category: String,
  fabric: String,
  color: colorField,
  pattern: String,
  size: String,
  gender: String,
  graphic: String,
  placement: { type: String, enum: ["Front", "Back", "All over", "Fade", "Repeat"], default: "Front" }, // where the artwork goes
  customImage: pictureField, // the customer's own picture
  customText: String,
  estimatedPrice: Number,
  basePrice: { type: Number, default: 500 },
  sustainabilityScore: Number,
  inStock: { type: Boolean, default: true },
  previewImage: pictureField, // Base64 encoded 3D preview image
  createdAt: { type: Date, default: Date.now },
});

designSchema.index({ userId: 1, createdAt: -1 });

const Design = mongoose.model("Design", designSchema);

module.exports = { Design };
