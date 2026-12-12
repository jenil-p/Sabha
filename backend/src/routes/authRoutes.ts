import { Router } from "express";
import { register } from "../controllers/authController.js";

export function createAuthRouter(): Router {
  const router = Router();
  router.post("/register", register);
  return router;
}
