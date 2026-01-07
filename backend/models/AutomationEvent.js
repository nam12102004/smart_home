import mongoose from "mongoose";

const automationEventSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ["automation", "schedule"],
      required: true,
      index: true,
    },
    refId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    ts: { type: Date, required: true, default: Date.now, index: true },
  },
  { timestamps: false }
);

automationEventSchema.index({ ownerId: 1, kind: 1, refId: 1, ts: -1 });

const AutomationEvent =
  mongoose.models.AutomationEvent ||
  mongoose.model("AutomationEvent", automationEventSchema);

export default AutomationEvent;
