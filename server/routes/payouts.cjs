"use strict";
const { DesignerEarning, PayoutRequest, PLATFORM_CONFIG } = require("../models/index.cjs");
const { route, newRouter } = require("../lib/http.cjs");
const { requireRole } = require("../middleware/auth.cjs");
const { releaseHeld, requestPayout, payDirectly, processPayout } = require("../services/earnings.cjs");

const router = newRouter();
const designer = requireRole("designer");
const manager = requireRole("manager");
const admin = requireRole("admin");

router.get("/api/platform/commission-info", (_req, res) => {
  res.json({
    success: true,
    commission: {
      designerRate: 100, // of the design fee
      platformRate: 0,
      minimumPayout: PLATFORM_CONFIG.minimumPayout,
      payoutHoldDays: PLATFORM_CONFIG.payoutHoldDays,
      payoutApprovedBy: "Admin",
    },
  });
});

router.get("/api/designer/earnings", designer, route(async (req, res) => {
  const designerId = req.session.user.id;
  await releaseHeld(designerId);
  const earnings = await DesignerEarning.find({ designerId }).populate("orderId", "orderNumber totalAmount status").sort({ createdAt: -1 }).lean();
  const sum = (status) => earnings.filter((e) => !status || e.status === status).reduce((total, e) => total + e.designerEarning, 0);
  res.json({
    success: true,
    earnings,
    summary: { totalEarned: sum(), pending: sum("pending"), availableBalance: sum("available"), processing: sum("processing"), paid: sum("paid") },
  });
}));

router.get("/api/designer/payout/requests", designer, route(async (req, res) => {
  res.json({ success: true, requests: await PayoutRequest.find({ designerId: req.session.user.id }).sort({ createdAt: -1 }).lean() });
}));

router.post("/api/designer/payout/request", designer, route(async (req, res) => {
  const request = await requestPayout(req.session.user, req.body);
  res.json({ success: true, message: "Payout request submitted successfully", request });
}));

const allRequests = route(async (_req, res) => {
  const requests = await PayoutRequest.find().populate("designerId", "username name email").populate("processedBy", "username name").sort({ createdAt: -1 }).lean();
  res.json({ success: true, requests });
});
router.get("/api/admin/payout/requests", admin, allRequests);
router.get("/manager/api/payout/requests", manager, allRequests);

const process = route(async (req, res) => {
  const request = await processPayout(req.session.user, req.params.id, req.body);
  res.json({ success: true, message: `Payout ${request.status} successfully`, request });
});
router.put("/api/admin/payout/:id/process", admin, process);
router.put("/manager/api/payout/:id/process", manager, process);

router.post("/manager/api/payout/create", manager, route(async (req, res) => {
  const request = await payDirectly(req.session.user, req.body);
  res.json({ success: true, message: "Payout completed successfully", request });
}));

module.exports = router;
