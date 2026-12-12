import { Router } from "express";
import { book } from "../controllers/bookingController.js";
import {
  addSeats,
  create,
  list,
  remove,
  search,
  update,
} from "../controllers/eventController.js";
import {
  authenticate,
  requireAdmin,
} from "../middleware/authMiddleware.js";

export function createEventRouter(): Router {
  const router = Router();
  router.get("/", authenticate, list);
  router.get("/search", authenticate, search);
  router.post("/", authenticate, requireAdmin, create);
  router.put("/:id", authenticate, requireAdmin, update);
  router.post("/:id/add-seats", authenticate, requireAdmin, addSeats);
  router.post("/:id/book", authenticate, book);
  router.delete("/:id", authenticate, requireAdmin, remove);
  return router;
}
