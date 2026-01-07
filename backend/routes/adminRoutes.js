import { Router } from "express";
import requireUserId from "../middleware/requireUserId.js";
import requireAdmin from "../middleware/requireAdmin.js";
import {
  deleteUser,
  deleteUserAutomation,
  deleteUserSchedule,
  getDeviceSensorsSeries,
  getDeviceDetail,
  getUserDetail,
  listDevices,
  listUserAutomations,
  listUserSchedules,
  listUsers,
  setDeviceBanned,
  unlinkUserDevice,
} from "../controllers/adminController.js";

const router = Router();
router.use(requireUserId);
router.use(requireAdmin);

router.get("/users", listUsers);
router.get("/users/:id", getUserDetail);
router.delete("/users/:id", deleteUser);
router.delete("/users/:id/devices/:deviceId", unlinkUserDevice);
router.get("/users/:id/automations", listUserAutomations);
router.delete("/users/:id/automations/:automationId", deleteUserAutomation);
router.get("/users/:id/schedules", listUserSchedules);
router.delete("/users/:id/schedules/:scheduleId", deleteUserSchedule);

router.get("/devices", listDevices);
router.get("/devices/:id", getDeviceDetail);
router.get("/devices/:id/sensors", getDeviceSensorsSeries);
router.post("/devices/:id/ban", setDeviceBanned);

export default router;
