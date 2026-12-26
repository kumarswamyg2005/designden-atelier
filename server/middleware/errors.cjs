"use strict";

// Anything that reaches here failed before or inside a route
// Express recognises error handlers by their four arguments
module.exports = (err, req, res, next) => {
  // Mongoose rejects values that do not fit a model: that is bad input, not a server fault
  const status = err.status || (["ValidationError", "CastError"].includes(err.name) ? 400 : 500);
  if (status >= 500) console.error("Unhandled error:", err);
  res.status(status).json({ success: false, message: status >= 500 ? "Server error" : err.status ? err.message : "Some details are not valid" });
};
