import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

/**
 * Generates a signed JWT token for a user.
 * Signed JWT token valid for 7 days
 */
const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
};

/**
 * Registers a new user.
 * Hashes the password with bcrypt before saving.
 * 409 if email already registered
 */
export const register = async ({ name, email, password }) => {
  const existing = await User.findOne({ email });
  if (existing) {
    const error = new Error("Email already in use");
    error.status = 409;
    throw error;
  }

  const hashed = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, password: hashed });
  const token = generateToken(user._id);

  return { token, user: { id: user._id, name: user.name, email: user.email } };
};

/**
 * Authenticates a user by email and password.
 * Returns the same error for both "user not found" and "wrong password"
 * to prevent email enumeration attacks.
 * 401 if credentials are invalid
 */
export const login = async ({ email, password }) => {
  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    const error = new Error("Invalid credentials");
    error.status = 401;
    throw error;
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    const error = new Error("Invalid credentials");
    error.status = 401;
    throw error;
  }

  const token = generateToken(user._id);
  return { token, user: { id: user._id, name: user.name, email: user.email } };
};
