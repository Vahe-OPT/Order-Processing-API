import Redis from "ioredis";
import logger from "./logger.js";

/**
 * Redis client instance for caching.
 * Uses lazyConnect so the app starts even if Redis is temporarily unavailable.
 * maxRetriesPerRequest: 1 ensures fast failure — Redis is an optimization,
 * not a hard dependency. The app falls back to MongoDB if Redis is down.
 */
const redis = new Redis(process.env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
});

redis.on("connect", () => logger.info("Redis connected"));
redis.on("error", (err) => logger.error(`Redis error: ${err.message}`));

export default redis;
