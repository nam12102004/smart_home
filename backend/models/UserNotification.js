import mongoose from "mongoose";

const userNotificationSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Optional references for debugging/auditing
    automationId: { type: mongoose.Schema.Types.ObjectId, ref: "Automation", index: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: "AutomationEvent" },

    title: { type: String, trim: true, default: "" },
    body: { type: String, trim: true, default: "" },

    readAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

userNotificationSchema.index({ ownerId: 1, readAt: 1, createdAt: -1 });

const UserNotification =
  mongoose.models.UserNotification ||
  mongoose.model("UserNotification", userNotificationSchema);

export default UserNotification;
