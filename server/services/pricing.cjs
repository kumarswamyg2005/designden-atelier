"use strict";
// Every price a customer pays comes from here. Nothing sent by the browser is used.

const DESIGN_BASE_PRICE = 1200;
const FABRIC_MULTIPLIERS = { Cotton: 1, Linen: 1.3, Silk: 2, Polyester: 0.8, Wool: 1.5, Denim: 1.2 };
const DEFAULT_DESIGNER_FEE = 500;
/** What a designer may charge for a design, in rupees. */
const isDesignFee = (fee) => Number.isFinite(fee) && fee >= 100 && fee <= 10000;
const TAX_RATE = 0.18;
const SHIPPING = 100;

const toPaise = (amount) => Math.round(amount * 100) / 100;

/** Designs saved before fabrics were checked may name an unknown one; they cost the base price. */
const designPrice = (fabric) => toPaise(DESIGN_BASE_PRICE * (Object.hasOwn(FABRIC_MULTIPLIERS, String(fabric)) ? FABRIC_MULTIPLIERS[fabric] : 1));

const unitPrice = (item) => (item.productId ? item.productId.price : designPrice(item.designId.fabric));

const feeOf = (designer) => {
  const fee = designer?.designerProfile?.designFee;
  return Number.isFinite(fee) && fee >= 0 ? fee : DEFAULT_DESIGNER_FEE;
};

/**
 * Price cart items (with productId and designId populated).
 * The designer's fee is charged once per order, and only when it holds a custom design.
 */
const quote = (items, designer) => {
  const lines = items.map((item) => ({ price: unitPrice(item), quantity: item.quantity }));
  const subtotal = toPaise(lines.reduce((sum, line) => sum + line.price * line.quantity, 0));
  const isCustom = items.some((item) => item.designId && !item.productId);
  const designerFee = isCustom ? feeOf(designer) : 0;
  const tax = toPaise((subtotal + designerFee) * TAX_RATE);
  const shipping = items.length ? SHIPPING : 0;
  return { lines, isCustom, subtotal, designerFee, tax, shipping, total: toPaise(subtotal + designerFee + tax + shipping) };
};

module.exports = { FABRIC_MULTIPLIERS, DESIGN_BASE_PRICE, DEFAULT_DESIGNER_FEE, isDesignFee, designPrice, quote };
