import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import {
  listMyAutomations,
  createAutomation,
  updateAutomation,
  deleteAutomation,
} from "../controllers/automationController.js";

const router = Router();
router.use(requireUserId);

router.get("/", listMyAutomations);
router.post("/", createAutomation);
router.put("/:id", updateAutomation);
router.delete("/:id", deleteAutomation);

export default router;
