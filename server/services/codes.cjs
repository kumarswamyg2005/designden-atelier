"use strict";
const crypto = require("crypto");
const { OtpCode } = require("../models/index.cjs");
const { sendVerificationEmail } = require("./mail.cjs");

// Generate 6-digit code
const generateVerificationCode = () => {
  return String(crypto.randomInt(100000, 1000000));
};

const CODE_TTL_MS = 5 * 60 * 1000;
const CODE_WINDOW_MS = 60 * 60 * 1000;
const MAX_CODES = 5;
const MAX_CODE_ATTEMPTS = 5;

const CODE_PROBLEMS = {
  limited: [429, "Too many attempts. Please wait an hour and try again."],
  undelivered: [503, "We could not send a verification code. Please try again later."],
};

// Create and send a one-time code. Resolves to null when sent, or to a key of CODE_PROBLEMS.
const issueCode = async ({ email }, purpose) => {
  const now = Date.now();
  const code = generateVerificationCode();
  const fresh = { code, purpose, codeExpiresAt: new Date(now + CODE_TTL_MS) };

  await OtpCode.deleteOne({ email, expiresAt: { $lte: new Date(now) } });
  const renewed = await OtpCode.findOneAndUpdate(
    { email, attempts: { $lt: MAX_CODE_ATTEMPTS }, issued: { $lt: MAX_CODES } },
    { $set: fresh, $inc: { issued: 1 } },
  );
  if (!renewed) {
    try {
      await OtpCode.create({ email, ...fresh, expiresAt: new Date(now + CODE_WINDOW_MS) });
    } catch (error) {
      if (error.code === 11000) return "limited"; // a record exists and is used up
      throw error;
    }
  }
  return (await sendVerificationEmail(email, code, purpose)) ? null : "undelivered";
};

// Check a one-time code. Resolves to an error message, or null when it is correct (and now used up).
const redeemCode = async ({ email }, purpose, given) => {
  // Counting the attempt in the same step as reading it means parallel guesses cannot dodge the limit
  const stored = await OtpCode.findOneAndUpdate(
    { email, purpose, codeExpiresAt: { $gt: new Date() }, attempts: { $lt: MAX_CODE_ATTEMPTS } },
    { $inc: { attempts: 1 } },
  );
  if (!stored) return "Verification code expired. Please request a new one.";
  if (stored.code !== String(given).trim()) return "Invalid verification code";
  const { deletedCount } = await OtpCode.deleteOne({ _id: stored._id, code: stored.code });
  return deletedCount ? null : "Verification code already used. Please request a new one.";
};

module.exports = { CODE_PROBLEMS, issueCode, redeemCode };
