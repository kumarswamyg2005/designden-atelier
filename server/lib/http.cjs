"use strict";
const express = require("express");
const mongoose = require("mongoose");

/** An expected failure. The error handler turns it into { success: false, message } with this status. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Lets a route be async: anything it throws goes to the error handler. */
const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

const isText = (value) => typeof value === "string" && value.trim() !== "";

/** User input as a literal, case-insensitive search pattern. */
const literal = (text) => new RegExp(String(text).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

/** A router whose :id-style parameters must be database ids. Anything else is simply not found. */
const newRouter = () => {
  const router = express.Router();
  for (const name of ["id", "productId", "reviewId", "itemId"]) {
    router.param(name, (_req, _res, next, value) =>
      next(mongoose.isObjectIdOrHexString(value) ? undefined : new HttpError(404, "Not found")));
  }
  return router;
};

module.exports = { HttpError, newRouter, route, isText, literal };
