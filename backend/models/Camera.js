import mongoose from "mongoose";

const CameraSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    connectCode: { type: String, required: true, unique: true, index: true },
    lastSeenAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Camera", CameraSchema);
