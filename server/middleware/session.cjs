"use strict";
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const mongoose = require("mongoose");
const { isProd } = require("../config/env.cjs");
const { User } = require("../models/index.cjs");

// Session configuration

// MongoDB-backed session store — sessions survive server restarts and spin-downs on Render
const sessionStore = MongoStore.create({
  // Reuse the Mongoose connection, so sessions live in the same database as everything else.
  clientPromise: new Promise((resolve) =>
    mongoose.connection.once("connected", () => resolve(mongoose.connection.getClient())),
  ),
  collectionName: "sessions",
  ttl: 24 * 60 * 60, // 24 hours (seconds)
  autoRemove: "native", // Use MongoDB TTL index to auto-expire
  touchAfter: 3 * 3600, // Lazy session update: only save if data changed OR 3h passed
});

sessionStore.on("error", (err) => {
  console.error("[Session Store] MongoDB session store error:", err);
});

const loadSession = session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  proxy: true,
  store: sessionStore,
  cookie: {
    secure: isProd,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: isProd ? "none" : "lax",
  },
});

// Safari ITP fallback: if the session cookie was blocked, continue the session named in X-Auth-Token
const loadSessionFromHeader = (req, res, next) => {
  const token = req.get("x-auth-token");
  if (req.session.user || !token) return next();
  sessionStore.get(token, (err, saved) => {
    if (!err && saved?.user) {
      req.sessionID = token;
      const { save } = sessionStore.createSession(req, saved);
      // Saving creates a session that is not there. If it was ended meanwhile (a logout in another tab), leave it so.
      Object.defineProperty(req.session, "save", {
        value(done = () => {}) {
          sessionStore.get(token, (error, still) => (still ? save.call(this, done) : done(error)));
          return this;
        },
      });
    }
    next();
  });
};

// A deleted account, or one an admin put on hold, is logged out at its next request
const dropClosedAccounts = async (req, res, next) => {
  try {
    const { user } = req.session;
    if (user && !(await User.exists({ _id: user.id, approved: { $ne: false } }))) delete req.session.user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { loadSession, loadSessionFromHeader, dropClosedAccounts };
