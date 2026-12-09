import { Router } from "express";
import { checkIn } from "../controllers/checkin-controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";
import { requireTrustedOrigin } from "../middleware/require-trusted-origin.js";

const checkinRoutes = Router();

checkinRoutes.post("/", requireTrustedOrigin, requireAuth, requireRole("STAFF", "ADMIN"), checkIn);

export default checkinRoutes;
