import { Router } from "express";
import { checkIn } from "../controllers/checkin-controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { requireRole } from "../middleware/require-role.js";

const checkinRoutes = Router();

checkinRoutes.post("/", requireAuth, requireRole("STAFF", "ADMIN"), checkIn);

export default checkinRoutes;
