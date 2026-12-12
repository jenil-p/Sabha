import { Router } from "express";
import { create, list, search } from "../controllers/eventController.js";
import {
  authenticate,
  requireAdmin,
} from "../middleware/authMiddleware.js";

export function createEventRouter(): Router {
  const router = Router();
  router.get("/", authenticate, list);
  router.get("/search", authenticate, search);
  router.post("/", authenticate, requireAdmin, create);
  return router;
}
