"use strict";
const { Product } = require("../models/index.cjs");
const { HttpError } = require("../lib/http.cjs");
const { clearProducts } = require("../lib/cache.cjs");

const returnOne = ({ productId, quantity }) =>
  Product.updateOne({ _id: productId }, [
    {
      $set: {
        // Only a product that ran out comes back on sale; one a manager switched off stays off
        inStock: { $cond: [{ $lte: ["$stockQuantity", 0] }, true, "$inStock"] },
        stockQuantity: { $add: ["$stockQuantity", quantity] },
      },
    },
  ]);

const returnStock = async (items) => {
  await Promise.all(items.filter((item) => item.productId).map(returnOne));
  await clearProducts();
};

/**
 * Take stock for all items or none. Each product is checked and reduced in a single database step, so
 * two buyers cannot both get the last one. The local database has no transactions, so a failure part
 * way returns what was already taken.
 */
const takeStock = async (items) => {
  const taken = [];
  try {
    for (const item of items.filter((i) => i.productId)) {
      const { matchedCount } = await Product.updateOne(
        { _id: item.productId, inStock: true, stockQuantity: { $gte: item.quantity } },
        [
          { $set: { stockQuantity: { $subtract: ["$stockQuantity", item.quantity] } } },
          { $set: { inStock: { $gt: ["$stockQuantity", 0] } } },
        ],
      );
      if (!matchedCount) {
        const product = await Product.findById(item.productId).lean();
        const left = product?.inStock ? Math.max(product.stockQuantity || 0, 0) : 0;
        throw new HttpError(409, `${product?.name || "An item"} ${left ? `has only ${left} left` : "has sold out"}. Please update your cart.`);
      }
      taken.push(item);
    }
    await clearProducts();
  } catch (error) {
    await returnStock(taken);
    throw error;
  }
};

module.exports = { takeStock, returnStock };
