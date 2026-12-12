import { Router } from "express";
import { create } from "../controllers/eventController.js";
import {
  authenticate,
  requireAdmin,
} from "../middleware/authMiddleware.js";

export function createEventRouter(): Router {
  const router = Router();
  router.post("/", authenticate, requireAdmin, create);
  return router;
}
