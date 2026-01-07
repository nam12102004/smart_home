import express from "express";
import {
  createCamera,
  listCameras,
  registerCamera,
  getCameraByConnectCode,
  listCameraVideos,
  uploadCameraClip,
  getVideo,
  streamVideoFile,
  downloadVideoFile,
  getVideoFrames,
  streamVideoFrame,
  liveCameraStream,
} from "../controllers/cameraController.js";

const router = express.Router();

router.get("/", listCameras);

router.get("/videos/:videoId", getVideo);
router.get("/videos/:videoId/frames", getVideoFrames);
router.get("/videos/:videoId/frame", streamVideoFrame);
router.get("/videos/:videoId/file", streamVideoFile);
router.get("/videos/:videoId/download", downloadVideoFile);

router.post("/", createCamera);
router.post("/register", registerCamera);
router.get("/:connectCode", getCameraByConnectCode);
router.get("/:connectCode/videos", listCameraVideos);
router.get("/:connectCode/live", liveCameraStream);
router.post("/:connectCode/clips", uploadCameraClip);

export default router;
