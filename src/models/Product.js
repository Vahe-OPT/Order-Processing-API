import mongoose from "mongoose";
/**
 * Product schema with stock tracking.
 * Stock is indexed for fast atomic lookups during concurrent order creation.
 */
const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0.01,
    },
    /** Available units. Decremented atomically on order creation. */
    stock: {
      type: Number,
      required: true,
      min: 0,
    },
    description: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

/**
 * B-tree index on the stock field (ascending).
 * _id is already indexed by MongoDB by default, so we only index stock.
 * This allows MongoDB to instantly locate documents matching
 * { _id, stock: { $gte: quantity } } during atomic order creation,
 * instead of scanning the entire products collection.
 * Critical for performance under concurrent order requests.
 */
productSchema.index({ stock: 1 });

export default mongoose.model("Product", productSchema);
