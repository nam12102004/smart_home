import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import {
  addDeviceToRoom,
  createRoom,
  deleteRoom,
  listMyRooms,
  removeDeviceFromRoom,
} from "../controllers/roomController.js";

const router = Router();
router.use(requireUserId);

router.get("/", listMyRooms);
router.post("/", createRoom);
router.delete("/:id", deleteRoom);

router.post("/:id/devices", addDeviceToRoom);
router.delete("/:id/devices/:deviceId", removeDeviceFromRoom);

export default router;
