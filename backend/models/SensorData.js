import mongoose from "mongoose";

const sensorDataSchema = new mongoose.Schema(
  {
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },
    ts: { type: Date, required: true, default: Date.now, index: true },

    // Flexible payload: { temperature: 27.1, humidity: 60, ... }
    values: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },

    // Optional metadata (RSSI, battery, firmwareVersion, etc.)
    meta: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: false }
);

sensorDataSchema.index({ deviceId: 1, ts: -1 });

const SensorData =
  mongoose.models.SensorData || mongoose.model("SensorData", sensorDataSchema);
export default SensorData;
