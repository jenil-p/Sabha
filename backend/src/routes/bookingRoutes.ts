import { Router } from "express";
import { listMine } from "../controllers/bookingController.js";

export function createBookingRouter(): Router {
  const router = Router();
  router.get("/me", listMine);
  return router;
}
