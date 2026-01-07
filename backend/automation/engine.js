import Automation from "../models/Automation.js";
import Device from "../models/Device.js";
import { publishDeviceCommand } from "../mqtt/commandPublisher.js";
import AutomationEvent from "../models/AutomationEvent.js";
import UserNotification from "../models/UserNotification.js";

function toNumberOrNull(v) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function evalOp({ left, op, right }) {
  switch (op) {
    case ">":
      return typeof left === "number" && typeof right === "number" ? left > right : false;
    case ">=":
      return typeof left === "number" && typeof right === "number" ? left >= right : false;
    case "<":
      return typeof left === "number" && typeof right === "number" ? left < right : false;
    case "<=":
      return typeof left === "number" && typeof right === "number" ? left <= right : false;
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    default:
      return false;
  }
}

function inferStopValue(step) {
  // For boolean "turn on" commands, default stop to false.
  if (typeof step?.value === "boolean" && step.value === true) return false;
  return step?.stopValue;
}

function resourceKey(step) {
  return `${String(step.deviceId)}:${String(step.controlKey)}`;
}

function stepKind(step) {
  const k = typeof step?.kind === "string" ? step.kind : "";
  return k === "notify" ? "notify" : "control";
}

export function createAutomationEngine({ locks } = {}) {
  // planId -> run
  const runs = new Map();

  // resourceKey -> { planId, priority } (shared)
  const lockMap = locks || new Map();

  // helpful cache: deviceId -> latest currentStatus map
  const deviceStatusCache = new Map();

  async function fetchDevicesMap(deviceIds) {
    const unique = Array.from(new Set(deviceIds.map(String)));
    const devices = await Device.find({ _id: { $in: unique } }).select({ currentStatus: 1, mqtt: 1 });
    const map = new Map();
    for (const d of devices) map.set(String(d._id), d);
    return map;
  }

  function clearRunTimers(run) {
    for (const t of run.timers) clearTimeout(t);
    for (const t of run.intervals) clearInterval(t);
    run.timers = [];
    run.intervals = [];
  }

  async function publishStep({ step, start }) {
    const device = await Device.findById(step.deviceId).select({ mqtt: 1 });
    const deviceMqttId = device?.mqtt?.clientId;
    if (!deviceMqttId) throw new Error("Missing device mqtt.clientId");

    const command = {
      key: step.controlKey,
      value: start ? step.value : inferStopValue(step),
    };

    await publishDeviceCommand({ deviceMqttId, command });
  }

  async function createNotification({ ownerId, plan, step }) {
    const title = typeof step?.title === "string" ? step.title.trim() : "";
    const body = typeof step?.body === "string" ? step.body.trim() : "";
    if (!title && !body) return;

    try {
      await UserNotification.create({
        ownerId,
        automationId: plan?._id,
        title,
        body,
        readAt: null,
      });
    } catch (e) {
      console.error("[AUTO] createNotification failed:", e?.message || e);
    }
  }

  async function forceStopPlan(planId, reason = "stopped") {
    const run = runs.get(String(planId));
    if (!run) return;

    clearRunTimers(run);

    // Best-effort: send stop for steps that actually started.
    for (const rk of run.startedResourceKeys) {
      const step = run.stepByResourceKey.get(rk);
      if (!step) continue;
      const stopValue = inferStopValue(step);
      if (stopValue === undefined) continue;
      try {
        await publishStep({ step, start: false });
      } catch {
        // ignore
      }
    }

    // Release locks
    for (const rk of run.lockKeys) {
      const lock = lockMap.get(rk);
      if (lock?.planId === String(planId)) lockMap.delete(rk);
    }

    runs.delete(String(planId));

    console.log(`[AUTO] Plan ${String(planId)} ${reason}`);
  }

  async function canStartWithLocks(plan) {
    const desired = new Set(
      (plan.steps || [])
        .filter((s) => stepKind(s) === "control")
        .map(resourceKey)
    );

    for (const rk of desired) {
      const lock = lockMap.get(rk);
      if (!lock) continue;
      if (lock.planId === String(plan._id)) continue;

      if ((plan.priority ?? 0) > (lock.priority ?? 0)) {
        await forceStopPlan(lock.planId, `preempted by ${String(plan._id)}`);
      } else {
        return { ok: false, blockedBy: lock.planId };
      }
    }

    // acquire
    for (const rk of desired) {
      lockMap.set(rk, { planId: String(plan._id), priority: plan.priority ?? 0 });
    }

    return { ok: true, lockKeys: Array.from(desired) };
  }

  async function areConditionsTrue(plan) {
    const conditions = Array.isArray(plan.conditions) ? plan.conditions : [];
    if (conditions.length === 0) return false;

    const deviceIds = conditions.map((c) => String(c.deviceId));

    // Use cache if present; fall back to DB.
    const devicesMap = await fetchDevicesMap(deviceIds);

    for (const c of conditions) {
      const d = devicesMap.get(String(c.deviceId));
      const status = d?.currentStatus;
      const raw = status?.get ? status.get(c.sensorKey) : status?.[c.sensorKey];

      // numeric compare when possible
      const leftNum = toNumberOrNull(raw);
      const rightNum = toNumberOrNull(c.value);
      const left = leftNum != null && rightNum != null ? leftNum : raw;
      const right = leftNum != null && rightNum != null ? rightNum : c.value;

      if (!evalOp({ left, op: c.op, right })) return false;
    }

    return true;
  }

  async function startPlan(plan) {
    const planId = String(plan._id);
    if (runs.has(planId)) return;

    const lockResult = await canStartWithLocks(plan);
    if (!lockResult.ok) {
      console.log(`[AUTO] Plan ${planId} blocked by ${lockResult.blockedBy}`);
      return;
    }

    const steps = Array.isArray(plan.steps) ? plan.steps : [];
    if (steps.length === 0) return;

    const run = {
      planId,
      ownerId: String(plan.ownerId),
      priority: plan.priority ?? 0,
      repeatMode: plan.repeatMode || "while_true",
      lockKeys: lockResult.lockKeys,
      steps,
      timers: [],
      intervals: [],
      stepByResourceKey: new Map(),
      startedResourceKeys: new Set(),
    };

    for (const step of steps) {
      if (stepKind(step) !== "control") continue;
      run.stepByResourceKey.set(resourceKey(step), step);
    }
    runs.set(planId, run);

    try {
      await AutomationEvent.create({
        ownerId: plan.ownerId,
        kind: "automation",
        refId: plan._id,
        name: plan.name,
        ts: new Date(),
      });
    } catch {
      // ignore
    }

    console.log(`[AUTO] Start plan ${planId} priority=${run.priority} repeat=${run.repeatMode}`);

    const runOnce = async () => {
      let cycleEndMs = 0;
      let hasInfinite = false;

      for (const step of steps) {
        const kind = stepKind(step);
        const delayMs = Math.max(0, Number(step.delayMs ?? 0) || 0);
        const durationMs = Math.max(0, Number(step.durationMs ?? 0) || 0);
        const rk = kind === "control" ? resourceKey(step) : null;

        cycleEndMs = Math.max(cycleEndMs, delayMs);

        if (kind === "notify") {
          run.timers.push(
            setTimeout(async () => {
              if (!runs.has(planId)) return;
              await createNotification({ ownerId: plan.ownerId, plan, step });
            }, delayMs)
          );
          continue;
        }

        run.timers.push(
          setTimeout(async () => {
            if (!runs.has(planId)) return;
            try {
              if (rk) run.startedResourceKeys.add(rk);
              await publishStep({ step, start: true });
            } catch (e) {
              console.error(`[AUTO] step start failed plan=${planId}:`, e?.message || e);
            }
          }, delayMs)
        );

        if (durationMs > 0) {
          const stopValue = inferStopValue(step);
          const stopAtMs = delayMs + durationMs;
          cycleEndMs = Math.max(cycleEndMs, stopAtMs);

          if (stopValue !== undefined) {
            run.timers.push(
              setTimeout(async () => {
                if (!runs.has(planId)) return;
                try {
                  await publishStep({ step, start: false });
                } catch (e) {
                  console.error(`[AUTO] step stop failed plan=${planId}:`, e?.message || e);
                } finally {
                  if (rk) run.startedResourceKeys.delete(rk);
                }
              }, stopAtMs)
            );
          }
        } else {
          // durationMs <= 0 means "infinite" (no auto stop)
          hasInfinite = true;
        }
      }

      return { cycleEndMs, hasInfinite };
    };

    const scheduleNextCycle = ({ cycleEndMs, hasInfinite }) => {
      if (!runs.has(planId)) return;

      // If any step is infinite, the plan never completes a cycle.
      if (hasInfinite) return;

      const afterMs = Math.max(250, cycleEndMs + 10);
      run.timers.push(
        setTimeout(async () => {
          if (!runs.has(planId)) return;

          if (run.repeatMode === "once") {
            await forceStopPlan(planId, "completed");
            return;
          }

          // New rule: do NOT stop mid-cycle if conditions become false.
          // Only re-run if conditions are still true *after* completion.
          const stillTrue = await areConditionsTrue(plan);
          if (!stillTrue) {
            await forceStopPlan(planId, "completed (conditions false)");
            return;
          }

          const next = await runOnce();
          scheduleNextCycle(next);
        }, afterMs)
      );
    };

    plan.lastTriggeredAt = new Date();
    try {
      await plan.save();
    } catch {
      // ignore
    }

    const first = await runOnce();
    scheduleNextCycle(first);
  }

  async function evaluatePlansTriggeredByDevice(deviceId) {
    const plans = await Automation.find({ enabled: true, "conditions.deviceId": deviceId }).sort({ priority: -1 });

    for (const plan of plans) {
      const planId = String(plan._id);
      const isTrue = await areConditionsTrue(plan);

      if (isTrue) {
        await startPlan(plan);
      }
    }
  }

  async function onDeviceStatusUpdated({ deviceId, status }) {
    deviceStatusCache.set(String(deviceId), status);
    await evaluatePlansTriggeredByDevice(String(deviceId));
  }

  return {
    onDeviceStatusUpdated,
    forceStopPlan,
  };
}
