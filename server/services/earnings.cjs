"use strict";
const { DesignerEarning, PayoutRequest, User, PLATFORM_CONFIG } = require("../models/index.cjs");
const { HttpError } = require("../lib/http.cjs");
const { notify, notifyRole } = require("./notifications.cjs");
const { DEFAULT_DESIGNER_FEE } = require("./pricing.cjs");

const toPaise = (amount) => Math.round(amount * 100) / 100;

/** The designer keeps the whole design fee the customer paid. It can be withdrawn after the hold period. */
const recordEarning = (order) => {
  const fee = order.designerFee || DEFAULT_DESIGNER_FEE;
  const availableDate = new Date();
  availableDate.setDate(availableDate.getDate() + PLATFORM_CONFIG.payoutHoldDays);
  return DesignerEarning.create({
    designerId: order.designerId,
    orderId: order._id,
    orderAmount: order.totalAmount,
    commissionRate: 100,
    designerEarning: fee,
    platformFee: toPaise(order.totalAmount - fee),
    availableDate,
  });
};

/** Move earnings whose hold period is over to "available". */
const releaseHeld = (designerId) =>
  DesignerEarning.updateMany(
    { ...(designerId && { designerId }), status: "pending", availableDate: { $lte: new Date() } },
    { status: "available" },
  );

const release = (payoutRequestId) =>
  DesignerEarning.updateMany({ payoutRequestId }, { $set: { status: "available" }, $unset: { payoutRequestId: 1 } });

/** Leave `keep` in an earning that is set aside, and make the rest available again. */
const split = async (earning, keep) => {
  const { _id, payoutRequestId: _used, designerEarning: whole, ...rest } = earning.toObject();
  await DesignerEarning.updateOne({ _id }, { designerEarning: keep });
  try {
    await DesignerEarning.create({ ...rest, status: "available", designerEarning: toPaise(whole - keep) });
  } catch (error) {
    await DesignerEarning.updateOne({ _id }, { designerEarning: whole });
    throw error;
  }
};

/**
 * Set aside exactly `amount` of a designer's available earnings for one payout.
 * Each earning is claimed in one step, so two requests cannot use the same money.
 */
const reserve = async (designerId, amount, payoutRequestId) => {
  let missing = amount;
  while (missing > 0) {
    const earning = await DesignerEarning.findOneAndUpdate(
      { designerId, status: "available" },
      { status: "processing", payoutRequestId },
      { sort: { createdAt: 1 }, new: true },
    );
    if (!earning) throw new HttpError(400, `Insufficient balance. ₹${toPaise(amount - missing)} is available.`);
    if (earning.designerEarning > missing) await split(earning, missing);
    missing = toPaise(missing - earning.designerEarning);
  }
};

/** Reserve the money and record the request, or neither. */
const book = async (request) => {
  await request.validate();
  try {
    await reserve(request.designerId, request.amount, request._id);
    await request.save();
  } catch (error) {
    await release(request._id);
    throw error;
  }
};

const checkAmount = (amount, minimum) => {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount !== toPaise(amount) || amount < minimum) {
    throw new HttpError(400, `Minimum payout amount is ₹${minimum}`);
  }
};

/** A designer asks for money. */
const requestPayout = async (designer, { amount, paymentMethod, paymentDetails }) => {
  checkAmount(amount, PLATFORM_CONFIG.minimumPayout);
  await releaseHeld(designer.id);
  const request = new PayoutRequest({ designerId: designer.id, amount, paymentMethod, paymentDetails });
  await book(request);
  await notifyRole("admin", `Designer ${designer.name || designer.username} requested a payout of ₹${amount}`, { type: "payout_request" });
  return request;
};

/** A manager pays a designer directly. */
const payDirectly = async (manager, { designerId, amount, paymentMethod = "bank_transfer", paymentDetails, notes }) => {
  checkAmount(amount, 1);
  const designer = await User.findOne({ _id: designerId, role: "designer" });
  if (!designer) throw new HttpError(404, "Designer not found");
  await releaseHeld(designer._id);
  const request = new PayoutRequest({
    designerId, amount, paymentMethod, paymentDetails, status: "completed",
    adminNotes: notes || "Direct payout by manager", processedBy: manager.id, processedAt: new Date(),
  });
  await book(request);
  await DesignerEarning.updateMany({ payoutRequestId: request._id }, { status: "paid", paidAt: new Date() });
  await notify(designer._id, `You have been paid ₹${amount}. Thank you for your work!`, { type: "payout_update" });
  return request;
};

const ACTIONS = {
  approve: { from: ["pending"], to: "approved", message: (r) => `Your payout of ₹${r.amount} was approved and is being processed.` },
  complete: { from: ["pending", "approved", "processing"], to: "completed", message: (r) => `Your payout of ₹${r.amount} has been sent.` },
  reject: { from: ["pending", "approved"], to: "rejected", message: (r) => `Your payout request of ₹${r.amount} was rejected. ${r.adminNotes || ""}`.trim() },
};

/** Approve, complete or reject a payout request. */
const processPayout = async (user, id, { action, adminNotes }) => {
  if (!Object.hasOwn(ACTIONS, action)) throw new HttpError(400, "Choose approve, complete or reject");
  const { from, to, message } = ACTIONS[action];
  const request = await PayoutRequest.findOneAndUpdate(
    { _id: id, status: { $in: from } },
    { status: to, processedBy: user.id, processedAt: new Date(), ...(adminNotes && { adminNotes: String(adminNotes) }) },
    { new: true },
  );
  if (!request) {
    if (!(await PayoutRequest.exists({ _id: id }))) throw new HttpError(404, "Payout request not found");
    throw new HttpError(400, "This payout has already been processed");
  }
  if (action === "reject") await release(request._id);
  if (action === "complete") await DesignerEarning.updateMany({ payoutRequestId: request._id }, { status: "paid", paidAt: new Date() });
  await notify(request.designerId, message(request), { type: "payout_update" });
  return request;
};

module.exports = { recordEarning, releaseHeld, requestPayout, payDirectly, processPayout };
