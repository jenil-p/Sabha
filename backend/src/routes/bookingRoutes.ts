import { Router } from "express";
import { listMine } from "../controllers/bookingController.js";
import { authenticate } from "../middleware/authMiddleware.js";

export function createBookingRouter(): Router {
  const router = Router();
  router.get("/me", authenticate, listMine);
  return router;
}
