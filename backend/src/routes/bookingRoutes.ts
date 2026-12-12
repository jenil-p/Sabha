import { Router } from "express";
import { cancel, listMine } from "../controllers/bookingController.js";
import { authenticate } from "../middleware/authMiddleware.js";

export function createBookingRouter(): Router {
  const router = Router();
  router.get("/me", authenticate, listMine);
  router.post("/:id/cancel", authenticate, cancel);
  return router;
}
