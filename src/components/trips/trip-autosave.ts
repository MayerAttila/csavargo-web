import { useEffect, useRef } from "react";
import { saveTripPlan, type SavedTripPlan, type TripPlan } from "@/lib/api";
import { notify } from "@/lib/notifications";

type Baseline = Pick<SavedTripPlan, "name"> & { version?: number };
type Draft = { plan: TripPlan; key: string };
type Save = Draft & { version: number; name: string };
const debounceMs = 350;
const retryDelays = [2_000, 5_000, 15_000, 30_000];
const planKey = (plan: TripPlan) => JSON.stringify([plan.lodging, plan.arrival, plan.departure, plan.days]);

function saveQueue(slug: string, onSaved: (saved: SavedTripPlan) => void) {
  let latest: Draft | undefined;
  let confirmed: Pick<Save, "key" | "version" | "name"> | undefined;
  let retry: Save | undefined;
  let retryCount = 0;
  let writing = false;
  let blocked = false;
  let rejectedKey: string | undefined;
  let closed = false;
  let guarded = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function beforeUnload(event: BeforeUnloadEvent) {
    void flush();
    event.preventDefault();
    event.returnValue = "";
  }

  function updateGuard() {
    const needed = !closed && (writing || Boolean(retry) || latest?.key !== confirmed?.key);
    if (needed === guarded) return;
    guarded = needed;
    if (needed) window.addEventListener("beforeunload", beforeUnload);
    else window.removeEventListener("beforeunload", beforeUnload);
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    updateGuard();
    if (writing || blocked || (rejectedKey !== undefined && latest?.key === rejectedKey) || (!retry && latest?.key === confirmed?.key)) return;
    timer = setTimeout(() => void flush(), delay);
  }

  async function flush() {
    clearTimeout(timer);
    if (writing || blocked || !confirmed || !latest || latest.key === rejectedKey || (!retry && latest.key === confirmed.key)) return;
    // Retry the same version and body first. The server may have committed it before the response was lost.
    const job = retry ?? { ...latest, version: confirmed.version, name: confirmed.name };
    writing = true;
    updateGuard();
    try {
      const saved = await saveTripPlan(slug, job.plan, job.version, job.name, true);
      confirmed = { key: job.key, version: saved.version, name: saved.name };
      retry = undefined;
      rejectedKey = undefined;
      if (!closed && retryCount > 0) notify.dismiss("trip-autosave");
      retryCount = 0;
      if (!closed) onSaved(saved);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      blocked = code === "TRIP_CONFLICT";
      const rejected = code === "TRIP_SAVE_REJECTED";
      if (!closed && (blocked || rejected || retryCount === 0)) {
        notify.error(blocked ? "A tervet időközben máshol módosították. A módosításaid ezen az oldalon maradtak."
          : rejected ? "A terv mentését a szerver elutasította. A módosításaid ezen az oldalon maradtak."
            : "A mentés átmenetileg nem sikerült. Automatikusan újrapróbáljuk.", { id: "trip-autosave" });
      }
      if (rejected) rejectedKey = job.key;
      if (!blocked && !closed && !rejected) { retry = job; retryCount++; }
      else retry = undefined;
      if (closed) blocked = true;
    } finally {
      writing = false;
      updateGuard();
      if (closed) { if (!blocked && latest?.key !== confirmed?.key) void flush(); }
      else schedule(retry ? retryDelays[Math.min(retryCount - 1, retryDelays.length - 1)] : 0);
    }
  }

  return {
    stage(plan: TripPlan, saved: Baseline) {
      if (saved.version === undefined) return;
      const key = planKey(plan);
      confirmed ??= { name: saved.name, version: saved.version, key };
      if (latest?.key === key) return;
      latest = { plan, key };
      if (!retry) schedule(debounceMs);
      else updateGuard();
    },
    close() {
      closed = true;
      updateGuard();
      void flush();
    },
  };
}

export function useTripAutosave(slug: string | undefined, plan: TripPlan | null, saved: Baseline | null, onSaved: (saved: SavedTripPlan) => void) {
  const queue = useRef<ReturnType<typeof saveQueue> | null>(null);
  useEffect(() => {
    if (!slug) return;
    const current = saveQueue(slug, onSaved);
    queue.current = current;
    return () => { current.close(); queue.current = null; };
  }, [slug, onSaved]);
  useEffect(() => {
    if (plan && saved) queue.current?.stage(plan, saved);
  }, [slug, onSaved, plan, saved]);
}
