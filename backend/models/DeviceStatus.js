import mongoose from "mongoose";

// Represents device status updates (remote control state, relay states, mode, etc.)
// You can use it as a log (many docs per device) OR keep only the latest by upserting in your service layer.
const deviceStatusSchema = new mongoose.Schema(
  {
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },
    ts: { type: Date, required: true, default: Date.now, index: true },

    status: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },

    source: {
      type: String,
      enum: ["device", "server", "app"],
      default: "device",
    },
  },
  { timestamps: false }
);

deviceStatusSchema.index({ deviceId: 1, ts: -1 });

const DeviceStatus =
  mongoose.models.DeviceStatus ||
  mongoose.model("DeviceStatus", deviceStatusSchema);
export default DeviceStatus;
