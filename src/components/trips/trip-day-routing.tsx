import { useEffect, useRef, useState } from "react";
import { HiOutlineArrowDown } from "react-icons/hi2";
import { PiBicycle, PiCar, PiPersonSimpleWalk } from "react-icons/pi";
import type { operations } from "@/generated/api";
import type { TripRouteMode } from "@/lib/api";
import type { TripStop } from "./trip-point";

type RouteResponse = operations["mapRouteDurations"]["responses"][200]["content"]["application/json"];
type Leg = RouteResponse["legs"][number];
const modes = {
  walk: { label: "Gyalog", caption: "gyalog", Icon: PiPersonSimpleWalk },
  drive: { label: "Autó", caption: "autóval", Icon: PiCar },
  bicycle: { label: "Bicikli", caption: "biciklivel", Icon: PiBicycle },
};
const choices = Object.keys(modes) as TripRouteMode[];
const distanceFormat = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 1 });
const unavailable = "Az útvonaltervezés jelenleg nem érhető el.";
type Segment = { mode: TripRouteMode; from: TripStop["coordinates"]; to: TripStop["coordinates"] };
const segmentKey = ({ mode, from, to }: Segment) => JSON.stringify([mode, from, to]);

export function useTripDayRoute(places: TripStop[], defaultMode: TripRouteMode) {
  const segments = places.slice(1).map((place, index): Segment => ({ mode: place.incomingMode ?? defaultMode,
    from: places[index].coordinates, to: place.coordinates }));
  const signature = JSON.stringify(segments);
  const latest = useRef(new Map<string, Leg>());
  const [results, setResults] = useState<ReadonlyMap<string, Leg>>(() => new Map());
  const [failure, setFailure] = useState<{ signature: string; message: string }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const pending = JSON.parse(signature) as Segment[];
    const keys = pending.map(segmentKey);
    if (keys.every((key) => latest.current.has(key))) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function calculate() {
      try {
        let noRoute: string | undefined;
        let index = 0;
        while (index < pending.length && !signal.aborted) {
          if (latest.current.has(keys[index])) { index++; continue; }
          const start = index;
          const { from, mode } = pending[index];
          const points = [from];
          while (index < pending.length && points.length < 50 && pending[index].mode === mode && !latest.current.has(keys[index])) {
            points.push(pending[index].to);
            index++;
          }
          const response = await fetch("/api/maps/routing", {
            method: "POST", cache: "no-store", signal,
            headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, points }),
          });
          if (!response.ok) {
            const error = await response.json().catch(() => undefined);
            if (response.status === 422) { noRoute = error?.message ?? unavailable; continue; }
            throw new Error(error?.message ?? unavailable);
          }
          const result = await response.json() as RouteResponse;
          if (!Array.isArray(result.legs) || result.legs.length !== points.length - 1) throw new Error(unavailable);
          if (signal.aborted) return;
          result.legs.forEach((value, offset) => latest.current.set(keys[start + offset], value));
          setResults(new Map(latest.current));
        }
        if (!signal.aborted) setFailure(noRoute ? { signature, message: noRoute } : undefined);
      } catch (error) {
        if (!signal.aborted) setFailure({ signature, message: error instanceof Error && error.message !== "Failed to fetch" ? error.message : unavailable });
      }
    }
    const timer = setTimeout(() => void calculate(), 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [signature, attempt]);

  return { legs: segments.map((segment) => results.get(segmentKey(segment))),
    error: failure?.signature === signature ? failure.message : undefined,
    retry() { setFailure(undefined); setAttempt((value) => value + 1); } };
}

function minutesSinceMidnight(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function TripRouteConnection({ leg, mode, from, to, unavailable, onModeChange }: {
  leg?: Leg; mode: TripRouteMode; from: TripStop; to: TripStop; unavailable: boolean;
  onModeChange?: (mode: TripRouteMode) => void;
}) {
  const minutes = Math.ceil((leg?.durationSeconds ?? 0) / 60);
  const time = minutes < 60 ? `${minutes} perc` : `${Math.floor(minutes / 60)} óra${minutes % 60 ? ` ${minutes % 60} perc` : ""}`;
  const availableMinutes = from.arrivalTime && to.arrivalTime ? minutesSinceMidnight(to.arrivalTime) - minutesSinceMidnight(from.arrivalTime) : undefined;
  const conflicts = leg && availableMinutes !== undefined && leg.durationSeconds > availableMinutes * 60;
  const distance = leg && (leg.distanceMeters >= 1_000 ? `${distanceFormat.format(leg.distanceMeters / 1_000)} km` : `${Math.round(leg.distanceMeters)} m`);

  return <div role="group" className="mb-2 ml-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-l border-border py-0.5 pl-2.5 text-xs text-muted-foreground"
    aria-label={`Útszakasz: ${from.label} → ${to.label}`}>
    <div className="flex items-start gap-2">
      <HiOutlineArrowDown aria-hidden="true" className="size-4 shrink-0 text-brand" />
      <div>
        {leg ? <p><span className="font-semibold text-foreground">Kb. {time} {modes[mode].caption}</span> · {distance}</p>
          : <p>{unavailable ? "Menetidő nem érhető el" : "Menetidő számítása…"}</p>}
        {conflicts && <p className="mt-0.5 font-medium text-amber-800 dark:text-amber-300">Az útra kb. {time} kell, a tervben {availableMinutes} perc van.</p>}
      </div>
    </div>
    {onModeChange && <div role="group" aria-label={`Közlekedés ide: ${to.label}`} className="ml-auto flex shrink-0 gap-0.5 rounded-lg border border-border bg-background p-0.5">
      {choices.map((choice) => {
        const { label, Icon } = modes[choice];
        return <button key={choice} type="button" aria-label={label} title={label} aria-pressed={mode === choice}
          onClick={() => { if (mode !== choice) onModeChange(choice); }}
          className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-alt hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand aria-pressed:bg-brand/15 aria-pressed:text-brand">
          <Icon aria-hidden="true" className="size-[1.125rem]" />
        </button>;
      })}
    </div>}
  </div>;
}
