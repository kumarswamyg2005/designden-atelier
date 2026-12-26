"use strict";
const mongoose = require("mongoose");
const { connectRedis, disconnectRedis } = require("../lib/cache.cjs");

// MongoDB Connection
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/designden";

async function connect() {
  await Promise.all([
    mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 8000 }),
    connectRedis(),
  ]);
  console.log("MongoDB Connected");
}

async function close() {
  disconnectRedis();
  await mongoose.disconnect();
}

module.exports = { connect, close };
