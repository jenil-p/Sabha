import { Router } from "express";
import { create } from "../controllers/eventController.js";

export function createEventRouter(): Router {
  const router = Router();
  router.post("/", create);
  return router;
}
