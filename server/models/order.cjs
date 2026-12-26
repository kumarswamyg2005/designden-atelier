"use strict";
const mongoose = require("mongoose");

// ============================================
// ENHANCED ORDER SCHEMA (Real-world Tracking)
// ============================================
const orderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  orderNumber: { type: String, unique: true }, // Human-readable order number like "DD-20231201-001"
  items: [
    {
      productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
      designId: { type: mongoose.Schema.Types.ObjectId, ref: "Design" },
      quantity: { type: Number, required: true },
      size: String,
      color: String,
      price: Number,
    },
  ],
  totalAmount: { type: Number, required: true },
  designerFee: { type: Number, default: 0 }, // included in totalAmount, before tax; paid to the designer on delivery

  // Order Type Detection
  orderType: { type: String, enum: ["shop", "custom"], default: "shop" },

  // Status with detailed workflow
  status: {
    type: String,
    enum: [
      // ===== COMMON STATUSES =====
      "pending", // Order placed, payment pending/completed
      "assigned_to_manager", // Auto-assigned to manager
      "confirmed", // Order confirmed, assigned to manager
      "processing", // Manager processing the order

      // ===== CUSTOM ORDER - DESIGN PHASE =====
      "assigned_to_designer", // Manager assigned to designer
      "designer_accepted", // Designer accepted the order
      "design_in_progress", // Designer creating the design
      "design_pending_customer_approval", // Designer submitted, awaiting customer approval
      "design_approved_by_customer", // Customer approved the design
      "design_rejected_by_customer", // Customer rejected, needs revision
      "design_ready", // Designer submitted to manager after customer approval
      "design_approved", // Manager approved design
      "design_rejected", // Manager rejected design, needs revision

      // ===== CUSTOM ORDER - PRODUCTION PHASE =====
      "in_production", // Manager is handling production
      "production_milestone", // Manager sharing production progress
      "production_completed", // Production finished, QC passed

      // ===== DELIVERY FLOW =====
      "ready_for_pickup", // Ready for delivery partner pickup
      "picked_up", // Delivery partner picked up
      "in_transit", // In transit to delivery hub
      "out_for_delivery", // Out for final delivery
      "delivered", // Successfully delivered

      // ===== OTHER STATUSES =====
      "cancelled", // Order cancelled
      "return_requested", // Customer requested return
      "returned", // Order returned
    ],
    default: "pending",
  },

  // Payment Details
  paymentMethod: {
    type: String,
    enum: ["card", "upi", "netbanking", "cod", "wallet"],
    default: "card",
  },
  paymentStatus: {
    type: String,
    enum: ["pending", "completed", "failed", "refunded"],
    default: "pending",
  },
  paymentDetails: {
    transactionId: String,
    paidAt: Date,
    amount: Number,
  },

  // Shipping Address
  shippingAddress: {
    name: String,
    email: String,
    phone: String,
    alternativePhone: String,
    street: String,
    landmark: String,
    city: String,
    state: String,
    zipCode: String,
    country: { type: String, default: "India" },
    addressType: {
      type: String,
      enum: ["home", "work", "other"],
      default: "home",
    },
  },

  // ===== DELIVERY PARTNER INTEGRATION (Like Ekart) =====
  deliveryPartner: {
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: "DeliveryPartner" },
    partnerName: String,
    trackingNumber: String,
    trackingUrl: String,
    awbNumber: String, // Air Waybill Number
  },

  // Delivery Scheduling
  deliverySlot: {
    date: Date,
    timeSlot: String, // e.g., "9AM-12PM", "12PM-3PM", "3PM-6PM", "6PM-9PM"
  },
  estimatedDelivery: {
    from: Date,
    to: Date,
  },
  actualDelivery: Date,

  // Delivery OTP (Like Flipkart)
  deliveryOTP: {
    // 4-digit OTP. Never loaded unless asked for by name, so no staff response can leak it.
    code: { type: String, select: false },
    attempts: { type: Number, default: 0 },
    generatedAt: Date,
    verified: { type: Boolean, default: false },
    verifiedAt: Date,
  },

  // Proof of Delivery
  proofOfDelivery: {
    signature: String, // Base64 signature image
    photo: String, // Delivery photo
    receivedBy: String, // Name of person who received
    relationship: String, // e.g., "Self", "Family", "Security"
    notes: String,
  },

  // Real-time Tracking (Simulated GPS)
  liveTracking: {
    isActive: { type: Boolean, default: false },
    currentLocation: {
      lat: Number,
      lng: Number,
      address: String,
      updatedAt: Date,
    },
    deliveryPersonLocation: {
      lat: Number,
      lng: Number,
      updatedAt: Date,
    },
  },

  // Personnel Assignment
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  designerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  deliveryPersonId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

  // Assignment Timestamps
  managerAssignedAt: Date,
  designerAssignedAt: Date,
  designerAcceptedAt: Date,
  designSubmittedAt: Date,
  designApprovedAt: Date,
  designRejectedAt: Date,
  deliveryAssignedAt: Date,
  productionStartedAt: Date,
  productionCompletedAt: Date,
  pickedUpAt: Date,
  deliveredAt: Date,

  // Design Files (uploaded by designer for customer approval)
  designFiles: [
    {
      url: String, // File URL or path (base64 encoded)
      name: String, // Original filename
      type: { type: String }, // image, pdf, etc. (a bare `type: String` would make this a list of strings)
      uploadedAt: Date,
      uploadedBy: String, // User ID as string
    },
  ],

  // Design Approval System
  designApproval: {
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    approvedAt: Date,
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    rejectedAt: Date,
    rejectionReason: String,
    revisionCount: { type: Number, default: 0 },
  },

  // Customer approval tracking
  customerApprovedAt: Date,
  customerRejectedAt: Date,
  designRejection: {
    reason: String,
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    rejectedAt: Date,
    revisionCount: { type: Number, default: 0 },
  },

  // Custom Order Progress (Design Phase - Designer handles)
  designProgress: { type: Number, default: 0, min: 0, max: 100 },
  designMilestones: [
    {
      name: String,
      status: { type: String, enum: ["pending", "in_progress", "completed"] },
      completedAt: Date,
      notes: String,
    },
  ],

  // Production Progress (Production Phase - Manager handles)
  progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
  currentMilestone: String,
  milestones: [
    {
      name: String,
      status: { type: String, enum: ["pending", "in_progress", "completed"] },
      completedAt: Date,
      notes: String,
    },
  ],

  // Communication
  chatEnabled: { type: Boolean, default: false },
  unreadMessages: { type: Number, default: 0 },

  // Feedback & Rating
  hasFeedback: { type: Boolean, default: false },
  rating: {
    overall: Number,
    delivery: Number,
    product: Number,
    service: Number,
    review: String,
    ratedAt: Date,
  },

  // Timeline (Comprehensive Event Log)
  timeline: [
    {
      status: String,
      note: String,
      location: String,
      by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      byRole: String,
      at: { type: Date, default: Date.now },
    },
  ],

  // Metadata
  source: { type: String, enum: ["web", "mobile", "admin"], default: "web" },
  // For fraud checks only, never sent to a browser
  ipAddress: { type: String, select: false },
  userAgent: { type: String, select: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Helper method to determine order type
orderSchema.methods.isCustomOrder = function () {
  return (
    this.orderType === "custom" ||
    this.items.some((item) => item.designId && !item.productId)
  );
};

orderSchema.methods.isShopOrder = function () {
  return (
    this.orderType === "shop" || this.items.every((item) => item.productId)
  );
};

orderSchema.pre("save", function (next) {
  this.updatedAt = new Date();
  next();
});

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ designerId: 1, status: 1 });
orderSchema.index({ deliveryPersonId: 1, status: 1 });
orderSchema.index({ managerId: 1, status: 1 });

const Order = mongoose.model("Order", orderSchema);

module.exports = { Order };
