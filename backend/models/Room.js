import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

roomSchema.index({ ownerId: 1, name: 1 }, { unique: true });

const Room = mongoose.models.Room || mongoose.model("Room", roomSchema);
export default Room;
