import mongoose from "mongoose";

const controlStepSchema = new mongoose.Schema(
  {
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },
    controlKey: { type: String, required: true, trim: true },

    value: { type: mongoose.Schema.Types.Mixed, required: true },
    stopValue: { type: mongoose.Schema.Types.Mixed },

    delayMs: { type: Number, default: 0, min: 0 },
    durationMs: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const scheduleSchema = new mongoose.Schema(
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

    // time trigger
    // - oneShot: run once at runAt
    // - daily: run every day at timeOfDay (HH:mm)
    // - weekly: run on selected daysOfWeek at timeOfDay
    type: { type: String, enum: ["oneShot", "daily", "weekly"], default: "daily" },
    timezone: { type: String, default: "Asia/Ho_Chi_Minh" },
    runAt: { type: Date },
    timeOfDay: { type: String, trim: true },
    // 0..6 where 0=Sunday (JS Date.getDay)
    daysOfWeek: { type: [Number], default: [] },

    steps: { type: [controlStepSchema], default: [] },

    // For server scheduler
    nextRunAt: { type: Date, index: true },
    lastRunAt: { type: Date },
    lastResult: {
      type: String,
      enum: ["ok", "failed"],
    },
  },
  { timestamps: true }
);

scheduleSchema.index({ ownerId: 1, enabled: 1, priority: -1, nextRunAt: 1 });

const Schedule =
  mongoose.models.Schedule || mongoose.model("Schedule", scheduleSchema);
export default Schedule;
