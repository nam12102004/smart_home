import mongoose from "mongoose";

const VideoSchema = new mongoose.Schema(
  {
    cameraId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Camera",
      required: true,
      index: true,
    },
    clipStartedAt: { type: Date, required: true },
    clipEndedAt: { type: Date, default: null },
    mimeType: { type: String, default: "multipart/x-mixed-replace" },
    filePath: { type: String, required: true },
    sizeBytes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Video", VideoSchema);
