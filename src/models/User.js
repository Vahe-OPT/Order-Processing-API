import mongoose from "mongoose";

/**
 * User schema for authentication.
 * Password is excluded from query results by default (select: false)
 * to prevent accidental exposure in API responses.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    /** Stored as bcrypt hash. Never returned in queries by default. */
    password: {
      type: String,
      required: true,
      select: false,
    },
  },
  { timestamps: true },
);

export default mongoose.model("User", userSchema);
