"use strict";
const { publicly } = require("../lib/names.cjs");
const { Message, ProductionMilestone } = require("../models/index.cjs");
const { IN_DELIVERY } = require("./orders.cjs");

const person = (user, extra = {}) => (user ? { name: user.name || user.username, ...extra } : null);

/** Everything a tracking page shows. `order` is a plain object with its people and items populated. */
const trackingFor = async (user, order) => {
  const isCustom = order.orderType === "custom";
  const readsChat = ["customer", "designer", "manager"].includes(user.role);
  const [milestones, recentMessages, unreadMessages] = await Promise.all([
    isCustom ? ProductionMilestone.find({ orderId: order._id }).sort({ createdAt: 1 }).lean() : [],
    !readsChat ? [] : Message.find({ orderId: order._id }).sort({ createdAt: -1 }).limit(5).populate(publicly("senderId", "name")).lean(),
    Message.countDocuments({ orderId: order._id, receiverId: user.id, read: false }),
  ]);
  const { managerId: manager, designerId: designer, deliveryPersonId: courier } = order;

  return {
    orderId: order._id,
    orderNumber: order.orderNumber || String(order._id).slice(0, 8),
    orderType: isCustom ? "Custom Design" : "Shop Order",
    currentStatus: order.status,
    designProgress: order.designProgress || 0,
    progressPercentage: order.progressPercentage || 0,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
    items: order.items,
    shippingAddress: order.shippingAddress,
    deliverySlot: order.deliverySlot,
    estimatedDelivery: order.estimatedDelivery,
    actualDelivery: order.actualDelivery,
    deliveryPartner: order.deliveryPartner?.trackingNumber
      ? { name: order.deliveryPartner.partnerName, trackingNumber: order.deliveryPartner.trackingNumber, awbNumber: order.deliveryPartner.awbNumber }
      : null,
    assignedPersonnel: {
      manager: person(manager),
      designer: person(designer),
      delivery: person(courier, { phone: courier?.contactNumber }),
    },
    timestamps: {
      orderPlaced: order.createdAt,
      managerAssigned: order.managerAssignedAt,
      designerAssigned: order.designerAssignedAt,
      designerAccepted: order.designerAcceptedAt,
      productionCompleted: order.productionCompletedAt,
      deliveryAssigned: order.deliveryAssignedAt,
    },
    otp: user.role === "customer" && IN_DELIVERY.includes(order.status) ? order.deliveryOTP?.code || null : null,
    liveTracking: order.liveTracking?.isActive ? order.liveTracking : null,
    production: isCustom
      ? {
          designer: person(designer),
          progress: order.progressPercentage,
          currentMilestone: order.currentMilestone,
          milestones: milestones.map((m) => ({ name: m.milestone, status: m.status, notes: m.notes, images: m.images, completedAt: m.completedAt })),
        }
      : null,
    timeline: (order.timeline || []).map(({ status, note, location, at, byRole }) => ({ status, note, location, at, byRole })),
    chat: {
      enabled: Boolean(order.chatEnabled && designer),
      unreadMessages,
      recentMessages: recentMessages.map((m) => ({ from: m.senderId?.name, message: m.message.slice(0, 100), at: m.createdAt })),
    },
    proofOfDelivery: order.status === "delivered" ? order.proofOfDelivery : null,
    designFiles: order.designFiles || [],
  };
};

module.exports = { trackingFor };
