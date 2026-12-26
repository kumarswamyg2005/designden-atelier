"use strict";
const mongoose = require("mongoose");

// OTP / Verification Code Schema — persistent across server restarts
const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  code: { type: String, required: true },
  purpose: { type: String, required: true },
  codeExpiresAt: Date,
  // Limits per account. They last until expiresAt, however many new codes are requested.
  attempts: { type: Number, default: 0 },
  issued: { type: Number, default: 1 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
const OtpCode = mongoose.model("OtpCode", otpSchema);

module.exports = { OtpCode };
