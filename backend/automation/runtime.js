import mongoose from "mongoose";
import { createAutomationEngine } from "./engine.js";
import { createScheduleRunner } from "../scheduler/scheduleRunner.js";

const locks = new Map();

// Create engines with shared locks so priority/conflict works across plan types.
const automationEngine = createAutomationEngine({ locks });

let scheduleRunner;

async function forceStopByPlanId(planId) {
  await automationEngine.forceStopPlan(planId, "forced");
  if (scheduleRunner) {
    await scheduleRunner.stopSchedule(planId, "forced");
  }
}

scheduleRunner = createScheduleRunner({ locks, forceStopByPlanId });

export function startAutomationRuntime() {
  scheduleRunner.start();
}

export function startAutomationRuntimeWhenDbReady() {
  if (mongoose.connection?.readyState === 1) {
    startAutomationRuntime();
    return;
  }

  mongoose.connection.once("connected", () => {
    startAutomationRuntime();
  });
}

export { automationEngine, locks };
