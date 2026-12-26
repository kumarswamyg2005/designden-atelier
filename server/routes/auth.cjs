"use strict";
// Sign up, log in and out, and two-factor authentication.
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { validateEmail, validatePassword } = require("../../src/utils/authHelpers.cjs");
const { isProd } = require("../config/env.cjs");
const { isText, newRouter } = require("../lib/http.cjs");
const { requireAuth } = require("../middleware/auth.cjs");
const { codeLimiter, loginLimiter } = require("../middleware/rateLimits.cjs");
const { Notification, User } = require("../models/index.cjs");
const { CODE_PROBLEMS, issueCode, redeemCode } = require("../services/codes.cjs");
const { isDesignFee } = require("../services/pricing.cjs");

const router = newRouter();

// The part of a user that is kept in the session and sent to the browser.
const toSessionUser = (user) => ({
  id: user._id,
  username: user.username,
  name: user.name,
  email: user.email,
  role: user.role,
  contactNumber: user.contactNumber,
  twoFactorEnabled: user.twoFactorEnabled,
  approved: user.approved,
});

// Log a user in under a new session id, so an id planted before login is useless.
const startSession = (req, user) =>
  new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.user = toSessionUser(user);
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });

const refuseCode = (res, problem) =>
  res.status(CODE_PROBLEMS[problem][0]).json({ success: false, message: CODE_PROBLEMS[problem][1] });

router.post(["/api/auth/login", "/api/login"], loginLimiter, async (req, res) => {
  try {
    const { email, password, twoFactorCode } = req.body;
    if (!isText(email) || !isText(password)) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }

    // An email match always wins over a username match
    const user = (await User.findOne({ email })) || (await User.findOne({ username: email }));
    if (!user?.password || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    // Everyone except customers needs an admin's approval first
    if (user.role !== "customer" && !user.approved) {
      return res.status(403).json({
        success: false,
        message: `Your ${user.role} account is pending approval. Please wait for admin approval.`,
        pendingApproval: true,
      });
    }

    if (user.twoFactorEnabled) {
      if (!twoFactorCode) {
        const problem = await issueCode(user, "2fa_login");
        if (problem) return refuseCode(res, problem);
        req.session.passwordCheckedFor = user.email; // allows resending the code
        return res.json({
          success: false,
          requires2FA: true,
          message: "Verification code sent to your email",
        });
      }
      const problem = await redeemCode(user, "2fa_login", twoFactorCode);
      if (problem) return res.status(401).json({ success: false, requires2FA: true, message: problem });
    }

    await startSession(req, user);
    // Safari blocks cross-site cookies, so on the deployed site it sends the session id in a header instead
    if (isProd) res.setHeader("X-Auth-Token", req.sessionID);
    res.json({ success: true, message: "Login successful", user: req.session.user });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

const SIGNUP_ROLES = ["customer", "designer", "manager", "delivery"];

router.post(["/api/auth/signup", "/api/signup"], async (req, res) => {
  try {
    const { email, password, contactNumber, address, designerProfile: profile, role = "customer" } = req.body;
    // Other people see these two, so they are never taken from the email address
    const username = req.body.username ?? `user_${crypto.randomBytes(8).toString("hex")}`;
    const name = req.body.name || username;

    const problem =
      (!isText(email) || !validateEmail(email)) ? "Enter a valid email address"
      : !validatePassword(password) ? "Password must be at least 6 characters long"
      : !isText(username) || !isText(name) ? "Enter a valid name and username"
      : username.includes("@") || name.includes("@") ? "A name or username cannot contain @"
      : !SIGNUP_ROLES.includes(role) ? "Choose a valid account type"
      : role === "designer" && profile?.designFee !== undefined && !isDesignFee(profile.designFee) ? "The design fee must be between ₹100 and ₹10,000"
      : null;
    if (problem) return res.status(400).json({ success: false, message: problem });

    if (await User.exists({ $or: [{ email }, { username: { $in: [username, email] } }] })) {
      return res.status(400).json({ success: false, message: "User already exists" });
    }

    const requiresApproval = role !== "customer";
    const user = await User.create({
      username,
      name,
      email,
      password: await bcrypt.hash(password, 10),
      contactNumber,
      role,
      approved: !requiresApproval,
      addresses: address
        ? [{ street: address.street, city: address.city, state: address.state, pincode: address.pincode, isDefault: true }]
        : [],
      // Only these fields: ratings, order counts and badges are earned, not claimed
      ...(role === "designer" && {
        designerProfile: {
          bio: profile?.bio,
          specializations: profile?.specializations,
          experience: profile?.experience,
          portfolio: profile?.portfolio,
          priceRange: profile?.priceRange,
          turnaroundDays: profile?.turnaroundDays || undefined,
          designFee: profile?.designFee || undefined,
          badges: ["New Designer"],
        },
      }),
    });

    if (requiresApproval) {
      const admins = await User.find({ role: "admin" }).select("_id");
      await Notification.insertMany(
        admins.map((admin) => ({
          userId: admin._id,
          type: "approval_required",
          message: `${name} (${email}) signed up as a ${role} and is waiting for approval.`,
        })),
      );
      // No session until an admin approves the account
      return res.json({
        success: true,
        message: "Account created. You can log in once an admin approves it.",
        user: toSessionUser(user),
        requiresApproval,
      });
    }

    await startSession(req, user);
    if (isProd) res.setHeader("X-Auth-Token", req.sessionID);
    res.json({
      success: true,
      message: "Account created successfully",
      user: req.session.user,
      requiresApproval,
    });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ success: false, message: "User already exists" });
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ success: false, message: "Some details are not valid. Please check the form." });
    }
    console.error("Signup error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

router.get(["/api/auth/session", "/api/check-session"], (req, res) => {
  const user = req.session.user || null;
  res.json({ success: Boolean(user), user });
});

router.post(["/api/auth/logout", "/api/logout"], (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: "Logout failed" });
    }
    res.clearCookie("connect.sid");
    res.json({ success: true, message: "Logged out successfully" });
  });
});

// ============================================
// TWO-FACTOR AUTHENTICATION (2FA) ROUTES - EMAIL BASED
// ============================================

// Send verification code to email for 2FA setup
router.post("/api/auth/2fa/setup", requireAuth, codeLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    const problem = await issueCode(user, "2fa_setup");
    if (problem) return refuseCode(res, problem);
    res.json({
      success: true,
      message: "Verification code sent to your email",
      email: user.email.replace(/(.{2})(.*)(@.*)/, "$1***$3"), // Mask email
    });
  } catch (error) {
    console.error("2FA setup error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Verify code and enable 2FA
router.post("/api/auth/2fa/verify", requireAuth, async (req, res) => {
  try {
    if (!req.body.token) {
      return res.status(400).json({ success: false, message: "Verification code required" });
    }
    const user = await User.findById(req.session.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const problem = await redeemCode(user, "2fa_setup", req.body.token);
    if (problem) return res.status(400).json({ success: false, message: problem });

    user.twoFactorEnabled = true;
    user.twoFactorMethod = "email";
    await user.save();
    req.session.user.twoFactorEnabled = true;

    res.json({ success: true, message: "Two-factor authentication enabled successfully" });
  } catch (error) {
    console.error("2FA verify error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Resend a login code. Only for a browser that already gave the right password; anyone else gets the same answer.
router.post("/api/auth/2fa/send-login-code", codeLimiter, async (req, res) => {
  try {
    if (!isText(req.body.email)) {
      return res.status(400).json({ success: false, message: "Email required" });
    }
    if (req.session.passwordCheckedFor === req.body.email) {
      const problem = await issueCode({ email: req.body.email }, "2fa_login");
      if (problem) return refuseCode(res, problem);
    }
    res.json({
      success: true,
      message: "If this account uses two-factor authentication, a code is on its way",
    });
  } catch (error) {
    console.error("Send login code error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Disable 2FA
router.post("/api/auth/2fa/disable", requireAuth, loginLimiter, async (req, res) => {
  try {
    if (!isText(req.body.password)) {
      return res.status(400).json({ success: false, message: "Password required" });
    }
    const user = await User.findById(req.session.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (!(await bcrypt.compare(req.body.password, user.password))) {
      return res.status(401).json({ success: false, message: "Invalid password" });
    }

    user.twoFactorEnabled = false;
    await user.save();
    req.session.user.twoFactorEnabled = false;

    res.json({ success: true, message: "Two-factor authentication disabled successfully" });
  } catch (error) {
    console.error("2FA disable error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Get 2FA status
router.get("/api/auth/2fa/status", requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, enabled: user.twoFactorEnabled || false, method: "email" });
  } catch (error) {
    console.error("2FA status error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

module.exports = router;
