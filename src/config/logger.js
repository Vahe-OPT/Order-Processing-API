import winston from "winston";

/**
 * Application-wide logger built on Winston.
 *
 * Log levels (by environment):
 *  - development: logs everything from 'info' and above
 *  - production:  logs only 'warn' and 'error' to reduce noise
 * Transports:
 *  - Console       → all environments, real-time output
 *  - logs/error.log → errors only, persisted to file
 *  - logs/app.log   → all levels, full application log
 *
 * Log format: [YYYY-MM-DD HH:mm:ss] LEVEL: message
 * Usage:
 *  logger.info('Server started')
 *  logger.warn('Redis unavailable')
 *  logger.error('Unhandled exception')
 */
const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "warn" : "info",
  format: winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    }),
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: "logs/error.log", level: "error" }),
    new winston.transports.File({ filename: "logs/app.log" }),
  ],
});

export default logger;
