import { Router } from "express";
import { placeOrder, getOrders } from "../controllers/orderController.js";
import authenticate from "../middleware/auth.js";

const router = Router();

router.post("/", authenticate, placeOrder);
router.get("/", authenticate, getOrders);

export default router;
