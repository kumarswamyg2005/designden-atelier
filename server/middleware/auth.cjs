"use strict";

const requireAuth = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ success: false, message: "Please login first" });
  }
  next();
};

const requireRole = (...roles) => (req, res, next) =>
  requireAuth(req, res, () => {
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ success: false, message: "Unauthorized access" });
    }
    next();
  });

module.exports = { requireAuth, requireRole };
