import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import {
  connectDeviceByCode,
  listMyDevices,
  setDeviceControl,
  setLedControl,
  unlinkMyDevice,
} from "../controllers/deviceController.js";

const router = Router();

router.use(requireUserId);

router.get("/", listMyDevices);
router.post("/connect", connectDeviceByCode);
router.post("/:id/controls/led", setLedControl);
router.post("/:id/controls/:controlKey", setDeviceControl);
router.delete("/:id", unlinkMyDevice);

export default router;
