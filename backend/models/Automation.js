import mongoose from "mongoose";

const conditionSchema = new mongoose.Schema(
  {
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },
    sensorKey: { type: String, required: true, trim: true },
    op: {
      type: String,
      enum: [">", ">=", "<", "<=", "==", "!="],
      required: true,
    },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { _id: false }
);

// A single control step in a sequential action chain.
const stepSchema = new mongoose.Schema(
  {
    // Backward-compatible: missing kind => treated as control.
    kind: {
      type: String,
      enum: ["control", "notify"],
      default: "control",
      trim: true,
    },

    // control step fields
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      index: true,
    },
    controlKey: { type: String, trim: true },
    value: { type: mongoose.Schema.Types.Mixed },
    stopValue: { type: mongoose.Schema.Types.Mixed },

    // notify step fields
    title: { type: String, trim: true },
    body: { type: String, trim: true },

    // Time controls (ms)
    delayMs: { type: Number, default: 0, min: 0 },
    durationMs: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const automationSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    name: { type: String, required: true, trim: true },
    enabled: { type: Boolean, default: true },
    priority: { type: Number, default: 1, min: 1, max: 3 },

    // Conditions are AND-ed together (simplest interpretation).
    conditions: { type: [conditionSchema], default: [] },

    // Sequential control chain
    steps: { type: [stepSchema], default: [] },

    // once: run a single time when conditions become true
    // while_true: keep running/looping until conditions become false
    // infinite: loop forever (until disabled manually)
    repeatMode: {
      type: String,
      enum: ["once", "while_true", "infinite"],
      default: "while_true",
    },

    lastTriggeredAt: { type: Date },
  },
  { timestamps: true }
);

automationSchema.index({ ownerId: 1, enabled: 1, priority: -1 });
automationSchema.index({ "conditions.deviceId": 1, enabled: 1 });

const Automation =
  mongoose.models.Automation || mongoose.model("Automation", automationSchema);
export default Automation;
