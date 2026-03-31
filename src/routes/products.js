import { Router } from "express";
import { getProducts, addProduct } from "../controllers/productController.js";
import authenticate from "../middleware/auth.js";

const router = Router();

router.get("/", getProducts);
router.post("/", authenticate, addProduct);

export default router;
