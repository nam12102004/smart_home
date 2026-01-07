import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import {
  listMySchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
} from "../controllers/scheduleController.js";

const router = Router();
router.use(requireUserId);

router.get("/", listMySchedules);
router.post("/", createSchedule);
router.put("/:id", updateSchedule);
router.delete("/:id", deleteSchedule);

export default router;
