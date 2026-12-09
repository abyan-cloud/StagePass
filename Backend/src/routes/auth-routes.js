import { Router } from "express";
import { currentUser, login, logout, register } from "../controllers/auth-controller.js";
import { authRateLimit } from "../middleware/auth-rate-limit.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireTrustedOrigin } from "../middleware/require-trusted-origin.js";

const authRoutes = Router();

authRoutes.post("/register", requireTrustedOrigin, authRateLimit, register);
authRoutes.post("/login", requireTrustedOrigin, authRateLimit, login);
authRoutes.post("/logout", requireTrustedOrigin, logout);
authRoutes.get("/me", requireAuth, currentUser);

export default authRoutes;
