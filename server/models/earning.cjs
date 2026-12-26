"use strict";
const mongoose = require("mongoose");

// ============================================
// DESIGNER EARNINGS & PAYOUT SYSTEM
// ============================================

// Platform Commission Configuration
const PLATFORM_CONFIG = {
  defaultDesignerRate: 50, // Designer gets 50% (no production work)
  defaultPlatformRate: 50, // Platform gets 50% (covers production, delivery, operations)
  minimumPayout: 500, // Minimum payout amount in INR
  payoutHoldDays: 7, // Days to hold earnings before eligible for payout
  tiers: [
    { minEarnings: 0, designerRate: 50 },
    { minEarnings: 10000, designerRate: 52 },
    { minEarnings: 50000, designerRate: 55 },
    { minEarnings: 100000, designerRate: 58 },
  ],
};

// Designer Earnings Schema
const designerEarningsSchema = new mongoose.Schema({
  designerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true,
  },
  orderAmount: { type: Number, required: true },
  commissionRate: { type: Number, required: true },
  designerEarning: { type: Number, required: true },
  platformFee: { type: Number, required: true },
  status: {
    type: String,
    enum: ["pending", "available", "processing", "paid"],
    default: "pending",
  },
  availableDate: Date, // Date when earnings become available for payout
  paidAt: Date,
  payoutRequestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PayoutRequest",
  },
  createdAt: { type: Date, default: Date.now },
});

designerEarningsSchema.index({ designerId: 1, status: 1 });
designerEarningsSchema.index({ orderId: 1 });

const DesignerEarning = mongoose.model(
  "DesignerEarning",
  designerEarningsSchema,
);

// Payout Request Schema
const payoutRequestSchema = new mongoose.Schema({
  designerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  amount: { type: Number, required: true },
  paymentMethod: {
    type: String,
    enum: ["bank_transfer", "upi", "paypal"],
    required: true,
  },
  paymentDetails: {
    accountNumber: String,
    ifscCode: String,
    accountHolderName: String,
    bankName: String,
    upiId: String,
    paypalEmail: String,
  },
  status: {
    type: String,
    enum: ["pending", "approved", "processing", "completed", "rejected"],
    default: "pending",
  },
  adminNotes: String,
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // Admin who processed
  processedAt: Date,
  createdAt: { type: Date, default: Date.now },
});

payoutRequestSchema.index({ designerId: 1, status: 1 });

const PayoutRequest = mongoose.model("PayoutRequest", payoutRequestSchema);

module.exports = { DesignerEarning, PayoutRequest, PLATFORM_CONFIG };
