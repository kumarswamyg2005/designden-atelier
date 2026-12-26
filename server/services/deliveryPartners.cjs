"use strict";
const { DeliveryPartner } = require("../models/index.cjs");

// Initialize default delivery partners (like Ekart, Delhivery)
const initializeDeliveryPartners = async () => {
  const partners = [
    {
      name: "DesignDen Express",
      code: "DDE",
      logo: "/images/delivery/dde-logo.png",
      contactNumber: "+91-1800-123-4567",
      email: "support@designdenexpress.com",
      avgDeliveryDays: 3,
      rating: 4.7,
      serviceablePincodes: ["560001", "560002", "560003", "560004", "560005"],
    },
    {
      name: "Swift Logistics",
      code: "SWL",
      logo: "/images/delivery/swift-logo.png",
      contactNumber: "+91-1800-765-4321",
      email: "care@swiftlogistics.in",
      avgDeliveryDays: 4,
      rating: 4.5,
      serviceablePincodes: ["560001", "560002", "560006", "560007", "560008"],
    },
    {
      name: "FastTrack Delivery",
      code: "FTD",
      logo: "/images/delivery/fasttrack-logo.png",
      contactNumber: "+91-1800-999-8888",
      email: "hello@fasttrackdelivery.com",
      avgDeliveryDays: 2,
      rating: 4.8,
      serviceablePincodes: [
        "560001",
        "560002",
        "560003",
        "560004",
        "560005",
        "560006",
        "560007",
        "560008",
        "560009",
        "560010",
      ],
    },
  ];

  for (const partner of partners) {
    await DeliveryPartner.findOneAndUpdate({ code: partner.code }, partner, {
      upsert: true,
      new: true,
    });
  }
  console.log("Delivery partners initialized");
};

module.exports = { initializeDeliveryPartners };
