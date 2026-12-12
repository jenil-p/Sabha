import { Router } from "express";
import { create, list } from "../controllers/eventController.js";
import {
  authenticate,
  requireAdmin,
} from "../middleware/authMiddleware.js";

export function createEventRouter(): Router {
  const router = Router();
  router.get("/", authenticate, list);
  router.post("/", authenticate, requireAdmin, create);
  return router;
}
