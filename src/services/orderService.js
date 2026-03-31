import mongoose from "mongoose";
import Product from "../models/Product.js";
import Order from "../models/Order.js";

/**
 * Validates order items before any DB operation.
 * Checks for empty array, valid ObjectId format, and positive quantity.
 * @param {Array} items
 * @throws {Error} 400 if any item is invalid
 */
const validateItems = (items) => {
  if (!items || !Array.isArray(items) || items.length === 0) {
    const error = new Error("items must be a non-empty array");
    error.status = 400;
    throw error;
  }

  for (const item of items) {
    if (!mongoose.Types.ObjectId.isValid(item.productId)) {
      const error = new Error(`Invalid product ID: ${item.productId}`);
      error.status = 400;
      throw error;
    }

    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      const error = new Error("Quantity must be a positive integer");
      error.status = 400;
      throw error;
    }
  }
};

/**
 * Restores stock for all successfully decremented products after a failure.
 * Uses Promise.allSettled so all rollbacks are attempted even if one fails.
 * @param {Array<{productId: string, quantity: number}>} decremented
 * @returns {Promise<void>}
 */
const rollbackStock = async (decremented) => {
  // the allSettled method ensures that it restore all products even if one fails(instead of Promise.all)
  await Promise.allSettled(
    decremented.map(({ productId, quantity }) =>
      Product.findByIdAndUpdate(productId, { $inc: { stock: quantity } }),
    ),
  );
};
/**
 * Merges duplicate productIds in the same order by combining their quantities.
 * Prevents multiple atomic operations on the same document in one request.
 * @param {Array<{productId: string, quantity: number}>} items
 * @returns {Array<{productId: string, quantity: number}>}
 */
const mergeItems = (items) => {
  const map = {};
  for (const item of items) {
    if (map[item.productId]) {
      map[item.productId].quantity += item.quantity;
    } else {
      map[item.productId] = { ...item };
    }
  }
  return Object.values(map);
};

/**
 * Creates an order with atomic stock decrement per product.
 * Concurrency strategy:
 * - Each product's stock is checked AND decremented in a single atomic
 *   findOneAndUpdate operation. MongoDB locks the document during this
 *   operation — no two concurrent requests can interleave on the same product.
 * - If any product has insufficient stock, all previously decremented
 *   products are restored via compensating rollback (Promise.allSettled).
 * - If Order.create() fails after all decrements, stock is also rolled back.
 *  ID of the user placing the order
 * @param {Array<{productId: string, quantity: number}>} items - Order items
 * Created order document
 * 404 if a product does not exist
 * 409 if a product has insufficient stock
 */
export const createOrder = async (userId, items) => {
  validateItems(items);
  // Step 1 — Merge duplicate productIds into one entry
  // e.g. [{ id: A, qty: 2 }, { id: A, qty: 3 }] → [{ id: A, qty: 5 }]
  // Prevents hitting the same document twice atomically
  const mergedItems = mergeItems(items);
  const decremented = [];

  for (const item of mergedItems) {
    // Step 2 — Atomic stock check + decrement in ONE operation
    // The condition { stock: { $gte: quantity } } and the $inc happen together
    // MongoDB locks the document during this — no two concurrent requests can interleave
    // Returns the updated product if stock was sufficient, null if not
    const product = await Product.findOneAndUpdate(
      { _id: item.productId, stock: { $gte: item.quantity } },
      { $inc: { stock: -item.quantity } },
      { returnDocument: "after", select: "name price" },
    );

    if (!product) {
      // Step 3— Stock check failed: rollback all previously decremented products
      // before throwing, so no stock is left permanently decremented
      await rollbackStock(decremented);

      // Distinguish between "product doesn't exist" (404) vs "not enough stock" (409)
      const exists = await Product.exists({ _id: item.productId });
      const error = new Error(
        exists
          ? `Insufficient stock for product ${item.productId}`
          : `Product ${item.productId} not found`,
      );
      error.status = exists ? 409 : 404;
      throw error;
    }

    // Step 4 — Stock decremented successfully, track it for potential rollback
    // Price is captured here (at order time) — not recalculated later
    decremented.push({
      productId: item.productId,
      quantity: item.quantity,
      price: product.price,
    });
  }

  try {
    // Step 5 — All stock decremented successfully, calculate total and create the order
    const totalPrice = decremented.reduce(
      (sum, { price, quantity }) => sum + price * quantity,
      0,
    );

    const order = await Order.create({
      user: userId,
      items: decremented.map(({ productId, quantity, price }) => ({
        product: productId,
        quantity,
        price,
      })),
      totalPrice,
    });

    return order;
  } catch (err) {
    // Step 6 — Order document write failed after stock was already decremented
    // Rollback everything so stock is not permanently lost
    await rollbackStock(decremented);
    throw err;
  }
};

/**
 * Retrieves all orders for a user, sorted by newest first.
 * Uses .lean() for performance (returns plain JS objects, not Mongoose documents).
 * Product name and price are populated from the Product collection.
 * @param {string} userId
 * @returns {Promise<Array>} Array of order documents with product details
 */
export const getUserOrders = async (userId) => {
  return await Order.find({ user: userId })
    .populate("items.product", "name price")
    .sort({ createdAt: -1 })
    .lean();
};
