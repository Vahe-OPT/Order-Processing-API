import { createOrder, getUserOrders } from "../services/orderService.js";
/**
 * POST /orders (protected)
 * Validates order items then delegates to orderService.createOrder.
 * req.userId is set by the authenticate middleware.
 * Request - Body: { items: [{ productId, quantity }] }
 * Response - 201 with order, or 400/404/409/500
 */
export const placeOrder = async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ message: "items must be a non-empty array" });
    }
    for (const item of items) {
      if (!item.productId || !item.quantity) {
        return res
          .status(400)
          .json({ message: "Each item must have productId and quantity" });
      }
      if (item.quantity < 1) {
        return res.status(400).json({ message: "Quantity must be at least 1" });
      }
    }
    const order = await createOrder(req.userId, items);
    return res.status(201).json(order);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
};

/**
 * GET /orders (protected)
 * Returns all orders for the authenticated user, newest first.
 * Delegates to orderService.getUserOrders.
 * req.userId is set by the authenticate middleware.
 * Requets - No body
 * Response - 200 with orders array
 */
export const getOrders = async (req, res) => {
  try {
    const orders = await getUserOrders(req.userId);
    return res.status(200).json(orders);
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch orders" });
  }
};
