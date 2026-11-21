import { Router } from "express";
import { getEvent, getEvents } from "../controllers/event-controller.js";

const eventRoutes = Router();

eventRoutes.get("/", getEvents);
eventRoutes.get("/:slug", getEvent);

export default eventRoutes;
