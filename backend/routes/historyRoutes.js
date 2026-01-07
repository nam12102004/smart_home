import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import {
  automationHistoryEvents,
  automationHistorySummary,
  deviceSeries,
} from "../controllers/historyController.js";

const router = Router();
router.use(requireUserId);

router.get("/devices/:id/sensors", deviceSeries);
router.get("/automations", automationHistorySummary);
router.get("/automations/:id/events", automationHistoryEvents);

export default router;
