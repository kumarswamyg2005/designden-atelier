"use strict";
const mongoose = require("mongoose");

// ============================================
// DELIVERY PARTNER SCHEMA (Like Ekart/Delhivery)
// ============================================
const deliveryPartnerSchema = new mongoose.Schema({
  name: { type: String, required: true }, // e.g., "DesignDen Express", "Swift Delivery"
  code: { type: String, required: true, unique: true }, // e.g., "DDE", "SWD"
  logo: String,
  contactNumber: String,
  email: String,
  trackingUrlTemplate: String, // e.g., "https://track.dde.com/{trackingNumber}"
  avgDeliveryDays: { type: Number, default: 3 },
  rating: { type: Number, default: 4.5 },
  isActive: { type: Boolean, default: true },
  serviceablePincodes: [String],
  createdAt: { type: Date, default: Date.now },
});

const DeliveryPartner = mongoose.model(
  "DeliveryPartner",
  deliveryPartnerSchema,
);

module.exports = { DeliveryPartner };
