import { Router } from "express";
import { currentUser, login, logout, register } from "../controllers/auth-controller.js";
import { authRateLimit } from "../middleware/auth-rate-limit.js";
import { requireAuth } from "../middleware/require-auth.js";

const authRoutes = Router();

authRoutes.post("/register", authRateLimit, register);
authRoutes.post("/login", authRateLimit, login);
authRoutes.post("/logout", logout);
authRoutes.get("/me", requireAuth, currentUser);

export default authRoutes;
