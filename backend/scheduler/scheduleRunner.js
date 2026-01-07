import Schedule from "../models/Schedule.js";
import Device from "../models/Device.js";
import { publishDeviceCommand } from "../mqtt/commandPublisher.js";
import AutomationEvent from "../models/AutomationEvent.js";

function inferStopValue(step) {
  if (typeof step?.value === "boolean" && step.value === true) return false;
  return step?.stopValue;
}

function resourceKey(step) {
  return `${String(step.deviceId)}:${String(step.controlKey)}`;
}

export function createScheduleRunner({ locks, forceStopByPlanId }) {
  // scheduleId -> run
  const runs = new Map();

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

  function clearTimers(run) {
    for (const t of run.timers) clearTimeout(t);
    run.timers = [];
  }

  async function stopSchedule(scheduleId, reason = "stopped") {
    const run = runs.get(String(scheduleId));
    if (!run) return;

    clearTimers(run);

    // Best-effort: send stop for steps that already started.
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

    for (const rk of run.lockKeys) {
      const lock = locks.get(rk);
      if (lock?.planId === String(scheduleId)) locks.delete(rk);
    }

    runs.delete(String(scheduleId));
    console.log(`[SCHED] ${String(scheduleId)} ${reason}`);
  }

  async function acquireLocks(schedule) {
    const desired = new Set((schedule.steps || []).map(resourceKey));

    for (const rk of desired) {
      const lock = locks.get(rk);
      if (!lock) continue;
      if (lock.planId === String(schedule._id)) continue;

      // lock could be held by automation or schedule
      if ((schedule.priority ?? 0) > (lock.priority ?? 0)) {
        await forceStopByPlanId(lock.planId);
      } else {
        return { ok: false };
      }
    }

    for (const rk of desired) {
      locks.set(rk, { planId: String(schedule._id), priority: schedule.priority ?? 0 });
    }

    return { ok: true, lockKeys: Array.from(desired) };
  }

  async function runSchedule(schedule) {
    const scheduleId = String(schedule._id);
    if (runs.has(scheduleId)) return;

    const lockRes = await acquireLocks(schedule);
    if (!lockRes.ok) {
      console.log(`[SCHED] ${scheduleId} blocked by existing lock`);
      return;
    }

    const steps = Array.isArray(schedule.steps) ? schedule.steps : [];
    const run = {
      scheduleId,
      timers: [],
      lockKeys: lockRes.lockKeys,
      steps,
      stepByResourceKey: new Map(),
      startedResourceKeys: new Set(),
    };

    for (const step of steps) {
      run.stepByResourceKey.set(resourceKey(step), step);
    }
    runs.set(scheduleId, run);

    try {
      await AutomationEvent.create({
        ownerId: schedule.ownerId,
        kind: "schedule",
        refId: schedule._id,
        name: schedule.name,
        ts: new Date(),
      });
    } catch {
      // ignore
    }

    let cycleEndMs = 0;
    let hasInfinite = false;

    for (const step of steps) {
      const delayMs = Math.max(0, Number(step.delayMs ?? 0) || 0);
      const durationMs = Math.max(0, Number(step.durationMs ?? 0) || 0);
      const rk = resourceKey(step);

      cycleEndMs = Math.max(cycleEndMs, delayMs);

      run.timers.push(
        setTimeout(async () => {
          if (!runs.has(scheduleId)) return;
          try {
            run.startedResourceKeys.add(rk);
            await publishStep({ step, start: true });
          } catch (e) {
            console.error(`[SCHED] step start failed schedule=${scheduleId}:`, e?.message || e);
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
              if (!runs.has(scheduleId)) return;
              try {
                await publishStep({ step, start: false });
              } catch (e) {
                console.error(`[SCHED] step stop failed schedule=${scheduleId}:`, e?.message || e);
              } finally {
                run.startedResourceKeys.delete(rk);
              }
            }, stopAtMs)
          );
        }
      } else {
        hasInfinite = true;
      }
    }

    // Release locks after completion. If any step is infinite, keep running until preempted/disabled.
    if (!hasInfinite) {
      run.timers.push(
        setTimeout(async () => {
          await stopSchedule(scheduleId, "completed");
        }, Math.max(1000, cycleEndMs + 250))
      );
    }
  }

  async function tickOnce() {
    const now = new Date();

    const due = await Schedule.find({ enabled: true, nextRunAt: { $lte: now } })
      .sort({ priority: -1, nextRunAt: 1 })
      .limit(25);

    for (const s of due) {
      try {
        await runSchedule(s);
        s.lastRunAt = new Date();
        s.lastResult = "ok";

        if (s.type === "oneShot") {
          s.enabled = false;
          s.nextRunAt = null;
        } else {
          const timeOfDay = typeof s.timeOfDay === "string" ? s.timeOfDay : "00:00";
          const parts = timeOfDay.split(":").map((x) => Number(x));
          const hh = Number.isFinite(parts?.[0]) ? parts[0] : 0;
          const mm = Number.isFinite(parts?.[1]) ? parts[1] : 0;

          if (s.type === "weekly") {
            const days = Array.isArray(s.daysOfWeek)
              ? Array.from(
                  new Set(
                    s.daysOfWeek
                      .map((d) => Number(d))
                      .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6)
                  )
                )
              : [];

            let next = null;
            for (let add = 0; add <= 7; add++) {
              const candidate = new Date(now);
              candidate.setDate(candidate.getDate() + add);
              candidate.setSeconds(0, 0);
              candidate.setHours(hh, mm, 0, 0);

              const dow = candidate.getDay();
              if (days.length > 0 && !days.includes(dow)) continue;
              if (candidate <= now) continue;
              next = candidate;
              break;
            }

            if (!next) {
              next = new Date(now);
              next.setDate(next.getDate() + 7);
              next.setSeconds(0, 0);
              next.setHours(hh, mm, 0, 0);
            }
            s.nextRunAt = next;
          } else {
            // daily
            const next = new Date(now);
            next.setSeconds(0, 0);
            next.setHours(hh, mm, 0, 0);
            if (next <= now) next.setDate(next.getDate() + 1);
            s.nextRunAt = next;
          }
        }

        await s.save();
      } catch (e) {
        console.error(`[SCHED] run error schedule=${String(s._id)}:`, e?.message || e);
        try {
          s.lastRunAt = new Date();
          s.lastResult = "failed";
          // avoid tight loop if failing
          s.nextRunAt = new Date(Date.now() + 60_000);
          await s.save();
        } catch {
          // ignore
        }
      }
    }
  }

  function start() {
    setInterval(() => {
      tickOnce().catch(() => {});
    }, 1000);
  }

  return { start, stopSchedule };
}
