import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { startAuthTcpServer } from "./tcp/authTcpServer.js";
import authRoutes from "./routes/authRoutes.js";
import deviceRoutes from "./routes/deviceRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import automationRoutes from "./routes/automationRoutes.js";
import scheduleRoutes from "./routes/scheduleRoutes.js";
import historyRoutes from "./routes/historyRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import cameraRoutes from "./routes/cameraRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import { startTelemetrySubscriberWhenDbReady } from "./mqtt/telemetrySubscriber.js";
import { startAutomationRuntimeWhenDbReady } from "./automation/runtime.js";
import { ensureAdminUser } from "./admin/ensureAdmin.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

app.use(cors());
app.use(express.json());

const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/projectIII";
mongoose.set("strictQuery", false);
mongoose
  .connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  })
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connect failed:", err?.message || err));

mongoose.connection.once("connected", async () => {
  try {
    await ensureAdminUser();
  } catch (e) {
    console.error("[ADMIN] ensureAdminUser failed:", e?.message || e);
  }
});

startTelemetrySubscriberWhenDbReady();
startAutomationRuntimeWhenDbReady();

app.get("/", (req, res) => {
  res.type("text").send("projectIII backend backbone running");
});

app.get("/health", (req, res) => {
  const readyState = mongoose.connection?.readyState;
  const dbStates = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };

  res.status(200).json({
    ok: true,
    db: dbStates[readyState] || "unknown",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/rooms", roomRoutes);
app.use("/api/automations", automationRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/cameras", cameraRoutes);

const PRIMARY_PORT = Number(process.env.PORT) || 5000;
const FALLBACK_PORT = 5000;

function startHttp(port) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port);
    server.on("listening", () => {
      console.log(`HTTP server listening on port ${port}`);
      resolve(server);
    });
    server.on("error", (err) => {
      reject(err);
    });
  });
}

(async () => {
  try {
    await startHttp(PRIMARY_PORT);
  } catch (err) {
    const code = err?.code;
    console.error(`HTTP listen failed on port ${PRIMARY_PORT}:`, code || err);

    if (PRIMARY_PORT !== FALLBACK_PORT) {
      console.log(`Falling back to port ${FALLBACK_PORT}...`);
      await startHttp(FALLBACK_PORT);
      console.log(
        `Tip: run ngrok with 'ngrok http ${FALLBACK_PORT}' (or run Node as Admin to bind low ports like 80).`
      );
    } else {
      process.exit(1);
    }
  }
})();

const TCP_PORT = Number(process.env.TCP_PORT) || 7000;
startAuthTcpServer({ port: TCP_PORT });
