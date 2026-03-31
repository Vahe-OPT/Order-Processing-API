import mongoose from "mongoose";
/**
 * Embedded sub-schema for individual items within an order.
 * Stored inside the Order document (not a separate collection) for
 * efficient single-read access to the full order with all its items.
 * Price is captured at order creation time — if the product price
 * changes later, existing orders remain accurate.
 */
const orderItemSchema = new mongoose.Schema(
  {
    /** Reference to the Product being ordered */
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    /** Price snapshot at the time the order was placed */
    price: {
      type: Number,
      required: true,
    },
  },
  { _id: false },
);

/**
 * Order schema representing a confirmed purchase by a user.
 * Design decisions:
 * - Items are embedded (not referenced) for fast reads — no joins needed
 * - totalPrice is pre-calculated and stored to avoid recalculation on reads
 * - Index on (user, createdAt) optimizes GET /orders queries (fetch by user, sorted by date)
 * - Status defaults to 'confirmed' since stock is decremented atomically at order creation —
 *   the order is immediately valid with no pending payment step in this system
 */
const orderSchema = new mongoose.Schema(
  {
    /** The user who placed the order */
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    /** Array of ordered items, each with product ref, quantity, and price snapshot */
    items: [orderItemSchema],
    /** Sum of (price × quantity) for all items, calculated at order creation */
    totalPrice: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "confirmed",
    },
  },
  { timestamps: true },
);

/** Optimizes GET /orders — fetches a user's orders sorted by newest first */
orderSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model("Order", orderSchema);
