import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import {
  listUnreadNotifications,
  markNotificationRead,
} from "../controllers/notificationController.js";

const router = Router();
router.use(requireUserId);

router.get("/unread", listUnreadNotifications);
router.post("/:id/read", markNotificationRead);

export default router;
