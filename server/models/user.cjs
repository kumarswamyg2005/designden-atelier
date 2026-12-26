"use strict";
const mongoose = require("mongoose");
const { pictureField } = require("../lib/pictures.cjs");

// User Schema
const userSchema = new mongoose.Schema({
  username: String,
  name: String, // Full name for display
  email: String,
  password: String,
  contactNumber: String,
  role: String,
  approved: { type: Boolean, default: true },
  // 2FA fields (email-based)
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorMethod: { type: String, default: "email" }, // email
  addresses: [
    {
      street: String,
      city: String,
      state: String,
      pincode: String,
      isDefault: { type: Boolean, default: false },
      createdAt: { type: Date, default: Date.now },
    },
  ],
  // Designer Profile Fields
  designerProfile: {
    bio: { type: String, default: "" },
    specializations: [{ type: String }], // e.g., ["T-Shirts", "Ethnic Wear", "Casual", "Formal"]
    experience: { type: Number, default: 0 }, // Years of experience
    portfolio: [
      {
        title: String,
        description: String,
        image: pictureField, // URL to portfolio image
        category: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    rating: { type: Number, default: 0, min: 0, max: 5 },
    totalRatings: { type: Number, default: 0 },
    completedOrders: { type: Number, default: 0 },
    isAvailable: { type: Boolean, default: true },
    availabilityStatus: {
      type: String,
      enum: ["available", "busy", "not_accepting"],
      default: "available",
    },
    priceRange: {
      min: { type: Number, default: 500 },
      max: { type: Number, default: 5000 },
    },
    turnaroundDays: { type: Number, default: 7 }, // Average days to complete
    designFee: { type: Number, default: 500 }, // Fixed design fee charged to customers
    featuredWork: String, // URL to featured design image
    badges: [{ type: String }], // e.g., ["Top Rated", "Fast Delivery", "Premium Designer"]
  },
});

userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ role: 1, approved: 1 });
userSchema.index({ "designerProfile.isAvailable": 1, "designerProfile.rating": -1 });

const User = mongoose.model("User", userSchema);

module.exports = { User };
