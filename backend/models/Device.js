import mongoose from "mongoose";

const sensorDefinitionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, trim: true },
    unit: { type: String, trim: true },
    dataType: {
      type: String,
      enum: ["number", "boolean", "string"],
      default: "number",
    },
    isEnabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const controlDefinitionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, trim: true },
    dataType: {
      type: String,
      enum: ["boolean", "number", "string"],
      default: "boolean",
    },
    isEnabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const deviceSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },

    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      index: true,
    },

    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },

    // Used for pairing/connecting a physical device to an account/app
    connectCode: { type: String, trim: true, index: true },

   
    mqtt: {
      clientId: { type: String, trim: true },
      telemetryTopic: { type: String, trim: true },
      statusTopic: { type: String, trim: true },
      commandTopic: { type: String, trim: true },
    },

    sensors: { type: [sensorDefinitionSchema], default: [] },

  // Defines which control actions the device supports (e.g., LED)
  controls: { type: [controlDefinitionSchema], default: [] },

    currentStatus: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {},
    },

    isOnline: { type: Boolean, default: false },
    lastSeenAt: { type: Date },

    isBanned: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

deviceSchema.index({ ownerId: 1, name: 1 });

const Device = mongoose.models.Device || mongoose.model("Device", deviceSchema);
export default Device;
