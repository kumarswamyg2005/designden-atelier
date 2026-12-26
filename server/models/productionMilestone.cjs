"use strict";
const mongoose = require("mongoose");

// ============================================
// PRODUCTION MILESTONE SCHEMA (Designer Progress Tracking)
// ============================================
const productionMilestoneSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true,
  },
  designerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  milestone: {
    type: String,
    enum: [
      "design_review", // Reviewing customer's design requirements
      "fabric_selection", // Selecting and preparing fabric
      "cutting", // Cutting fabric pieces
      "stitching", // Main stitching work
      "embroidery", // Adding embroidery/prints if any
      "finishing", // Final touches and finishing
      "quality_check", // Quality inspection
      "packaging", // Packing the finished product
      "ready_for_pickup", // Ready to hand over to delivery
    ],
    required: true,
  },
  status: {
    type: String,
    enum: ["pending", "in_progress", "completed"],
    default: "pending",
  },
  notes: String,
  images: [String], // Progress images
  estimatedCompletion: Date,
  completedAt: Date,
  createdAt: { type: Date, default: Date.now },
});

const ProductionMilestone = mongoose.model(
  "ProductionMilestone",
  productionMilestoneSchema,
);

module.exports = { ProductionMilestone };
