import { getAllProducts, createProduct } from "../services/productService.js";

/**
 * GET /products
 * Returns all products. Served from Redis cache when available.
 * Request - No body
 * Response - 200 with products array
 */
export const getProducts = async (_req, res) => {
  try {
    const products = await getAllProducts();
    return res.status(200).json(products);
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch products" });
  }
};
/**
 * POST /products (protected)
 * Validates input then creates a new product.
 * Invalidates the products cache on success.
 * Request - Body: { name, price, stock, description? }
 * Response - 201 with created product, or 400/500
 */
export const addProduct = async (req, res) => {
  try {
    const { name, price, stock, description } = req.body;
    if (!name || price === undefined || stock === undefined) {
      return res
        .status(400)
        .json({ message: "name, price and stock are required" });
    }
    if (price <= 0) {
      return res.status(400).json({ message: "price must be greater than 0" });
    }
    if (stock < 0) {
      return res.status(400).json({ message: "stock must be 0 or greater" });
    }
    const product = await createProduct({ name, price, stock, description });
    return res.status(201).json(product);
  } catch (err) {
    return res.status(500).json({ message: "Failed to create product" });
  }
};
