import Product from "../models/Product.js";
import redis from "../config/redis.js";
import logger from "../config/logger.js";

const CACHE_KEY = "products:all";
const CACHE_TTL = 60; // seconds

/**
 * Retrieves all products, served from Redis cache when available.
 * Cache TTL is 60 seconds. If Redis is unavailable, falls back to MongoDB
 * silently — the app continues to work without caching.
 * @returns {Promise<Array>} Array of all product documents (excludes __v field)
 */
export const getAllProducts = async () => {
  try {
    const cached = await redis.get(CACHE_KEY);
    if (cached) return JSON.parse(cached);
  } catch {
    logger.warn("Redis unavailable — fetching products from DB");
  }

  const products = await Product.find({}, { __v: 0 }).sort({ createdAt: -1 });

  try {
    await redis.setex(CACHE_KEY, CACHE_TTL, JSON.stringify(products));
  } catch {
    logger.warn("Redis unavailable — skipping cache set");
  }

  return products;
};

/**
 * Creates a new product and invalidates the products cache.
 * Cache invalidation ensures the next GET /products fetches fresh data from DB.
 * If Redis is unavailable, product is still created — cache miss on next read.
 * @param {Object} params
 * @param {string} params.name - Product name
 * @param {number} params.price - Price (must be > 0, validated by controller)
 * @param {number} params.stock - Initial stock quantity (>= 0)
 * @param {string} [params.description] - Optional product description
 * @returns {Promise<Object>} Created product document
 * @throws {Error} If MongoDB validation or write fails
 */
export const createProduct = async ({ name, price, stock, description }) => {
  const product = await Product.create({ name, price, stock, description });
  try {
    await redis.del(CACHE_KEY);
  } catch {
    logger.warn("Redis unavailable — skipping cache invalidation");
  }
  return product;
};
