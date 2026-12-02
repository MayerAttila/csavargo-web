"use client";

import { PageContent } from "@/components/layout/page-content";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { sameMapPlace } from "@/components/maps/map-poi";
import type { MapCameraCommand, MapPoint } from "@/components/maps/types";
import { getTripPlan, saveTripPlan, type SavedTripPlan, type TripPlan, type TripRouteMode, type TripTravel } from "@/lib/api";
import { notify } from "@/lib/notifications";
import { calendarDay, dateInputValue } from "./trip-calendar";
import { TripAgenda } from "./trip-agenda";
import { TripAttachments } from "./trip-stop-attachments";
import { TripLodging } from "./trip-lodging";
import { TripPlaceWorkspace } from "./trip-place-workspace";
import { restorePoint, restoreStop, sortTripStops, storedPoint, storedStop, type TripStop } from "./trip-point";
import { usePlaceDetails } from "@/components/maps/use-place-details";

const emptyDay: TripStop[] = [];
const DESTINATION_PLACE_ZOOM = 14;
function restoreDays(plan?: TripPlan) {
  return Object.fromEntries((plan?.days ?? []).map(({ date, stops }) => [calendarDay(date), sortTripStops(stops.map(restoreStop))]));
}

function restoreRouteModes(plan?: TripPlan): Partial<Record<number, TripRouteMode>> {
  return Object.fromEntries((plan?.days ?? []).map(({ date, routeMode }) => [calendarDay(date), routeMode]));
}

function initialTripDay(plan: TripPlan, date?: string) {
  const candidate = date ? calendarDay(date) : NaN;
  return date && date >= plan.start && date <= plan.end && Number.isFinite(candidate) && dateInputValue(candidate) === date
    ? candidate : calendarDay(plan.start);
}

type TripSnapshot = Pick<SavedTripPlan, "name" | "plan" | "attachmentStops" | "attachmentTravelLegs"> & { version?: number };
type Props = { slug: string; initialSaved?: SavedTripPlan | null; initialDate?: string; sharedBy?: never }
  | { slug?: never; initialSaved: TripSnapshot; initialDate?: never; sharedBy: string };

export function TripPlanner({ slug, initialSaved = null, initialDate, sharedBy }: Props) {
  const token = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY ?? "";
  const restored = initialSaved?.plan;
  const [saved, setSaved] = useState<TripSnapshot | null>(initialSaved);
  const readOnly = sharedBy !== undefined;
  const destination = saved ? restorePoint(saved.plan.destination) : undefined;
  const range = saved ? { start: calendarDay(saved.plan.start), end: calendarDay(saved.plan.end) } : undefined;
  const [lodging, setLodging] = useState(restored?.lodging);
  const mappedLodging = useMemo(() => lodging && "coordinates" in lodging ? restorePoint(lodging) : undefined, [lodging]);
  const [travel, setTravel] = useState<TripTravel>({ arrival: restored?.arrival, departure: restored?.departure });
  const [pickingLodging, setPickingLodging] = useState(false);
  const placeWorkspace = useRef<HTMLDivElement>(null);
  const [activeDay, setActiveDay] = useState<number | undefined>(() => restored ? initialTripDay(restored, initialDate) : undefined);
  const [days, setDays] = useState<Partial<Record<number, TripStop[]>>>(() => restoreDays(restored));
  const [routeModes, setRouteModes] = useState(() => restoreRouteModes(restored));
  const [candidate, setCandidate] = useState<MapPoint>();
  const { getDetails: getPlaceInfo } = usePlaceDetails(token);
  const [camera, setCamera] = useState<MapCameraCommand | undefined>(() => {
    if (!destination || activeDay === undefined) return undefined;
    const openingPlaces = days[activeDay];
    return openingPlaces?.length
      ? { type: "fit", coordinates: openingPlaces.map(({ coordinates }) => coordinates) }
      : { type: "view", view: { center: destination.coordinates, zoom: DESTINATION_PLACE_ZOOM } };
  });
  const [saving, setSaving] = useState(false);
  const places = activeDay === undefined ? emptyDay : days[activeDay] ?? emptyDay;
  const activeDate = activeDay === undefined ? undefined : dateInputValue(activeDay);
  const attachmentScope = slug && activeDate ? {
    slug, date: activeDate,
    savedStopIds: saved?.plan.days.find(({ date }) => date === activeDate)?.stops.map(({ id }) => id) ?? [],
    attachedStopIds: saved?.attachmentStops?.filter(({ stopDate }) => stopDate === activeDate).map(({ stopId }) => stopId) ?? [],
    onPresenceChange(stopId: string, hasAttachments: boolean) {
      setSaved((current) => {
        if (!current?.plan.days.some(({ date, stops }) => date === activeDate && stops.some(({ id }) => id === stopId))) return current;
        const existing = current.attachmentStops ?? [];
        const matches = (stop: (typeof existing)[number]) => stop.stopDate === activeDate && stop.stopId === stopId;
        if (existing.some(matches) === hasAttachments) return current;
        const attachmentStops = hasAttachments ? [...existing, { stopDate: activeDate, stopId }] : existing.filter((stop) => !matches(stop));
        return { ...current, attachmentStops };
      });
    },
  } : undefined;
  const existing = candidate ? places.find((place) => sameMapPlace(place, candidate)) : undefined;
  const plan: TripPlan | null = saved ? {
    ...saved.plan,
    ...travel,
    lodging,
    days: Object.entries(days).sort(([a], [b]) => Number(a) - Number(b)).flatMap(([day, stops]) => stops?.length
      ? [{ date: dateInputValue(Number(day)), stops: stops.map(storedStop), routeMode: routeModes[Number(day)] }] : []),
  } : null;
  const hasChanges = JSON.stringify(plan?.lodging) !== JSON.stringify(saved?.plan.lodging)
    || JSON.stringify(plan?.arrival) !== JSON.stringify(saved?.plan.arrival)
    || JSON.stringify(plan?.departure) !== JSON.stringify(saved?.plan.departure)
    || JSON.stringify(plan?.days) !== JSON.stringify(saved?.plan.days);

  async function save() {
    if (!slug || readOnly || saving || (saved && !hasChanges)) return;
    setSaving(true);
    try {
      if (saved?.version !== undefined && plan) {
        const updated = await saveTripPlan(slug, plan, saved.version, saved.name);
        setSaved((current) => ({
          ...updated,
          attachmentTravelLegs: current?.attachmentTravelLegs,
          attachmentStops: current?.attachmentStops?.filter(({ stopDate, stopId }) =>
            updated.plan.days.some(({ date, stops }) => date === stopDate && stops.some(({ id }) => id === stopId))),
        }));
        notify.success("A tervet elmentettük a fiókodba.", { id: "trip-save" });
      } else {
        const loaded = await getTripPlan(slug);
        const { lodging: savedLodging } = loaded.plan;
        const startDay = initialTripDay(loaded.plan, initialDate);
        const restoredDays = restoreDays(loaded.plan);
        setLodging(savedLodging);
        setTravel({ arrival: loaded.plan.arrival, departure: loaded.plan.departure });
        setActiveDay(startDay);
        setDays(restoredDays);
        setRouteModes(restoreRouteModes(loaded.plan));
        setCamera(restoredDays[startDay]?.length
          ? { type: "fit", coordinates: restoredDays[startDay].map(({ coordinates }) => coordinates) }
          : { type: "view", view: { center: restorePoint(loaded.plan.destination).coordinates, zoom: DESTINATION_PLACE_ZOOM } });
        setSaved(loaded);
      }
    } catch (error) {
      notify.error(error instanceof Error && error.message === "TRIP_CONFLICT"
        ? "A tervet időközben máshol módosították. A módosításaid ezen az oldalon maradtak."
        : saved ? "A mentés nem sikerült. Próbáld újra." : "A terv betöltése nem sikerült. Próbáld újra.", { id: "trip-save" });
    } finally {
      setSaving(false);
    }
  }

  function choosePlace(point: MapPoint) {
    if (!saved) return;
    const selected = places.find((place) => sameMapPlace(place, point)) ?? point;
    setCandidate(selected);
    setCamera({ type: "view", view: { center: selected.coordinates, zoom: 15 } });
  }

  function travelAttachment(kind: keyof TripTravel) {
    if (!slug) return null;
    return <TripAttachments slug={slug} label={kind === "arrival" ? "Odaút" : "Visszaút"} target={{ travelLeg: kind }}
      hasAttachments={saved?.attachmentTravelLegs?.includes(kind) ?? false}
      onPresenceChange={(present) => setSaved((current) => {
        if (!current) return current;
        const legs = current.attachmentTravelLegs ?? [];
        if (legs.includes(kind) === present) return current;
        return { ...current, attachmentTravelLegs: present ? [...legs, kind] : legs.filter((leg) => leg !== kind) };
      })} />;
  }

  function changeLodging(point?: MapPoint) {
    setLodging((current) => {
      if (!point) return undefined;
      if (current && "coordinates" in current && sameMapPlace(point, restorePoint(current))) {
        return { ...storedPoint(point), checkInTime: current.checkInTime, checkOutTime: current.checkOutTime };
      }
      return storedPoint(point);
    });
    setPickingLodging(false);
  }

  function changeManualLodging(label: string) {
    setLodging((current) => {
      if (!label) return undefined;
      if (current && (!("coordinates" in current) || current.label === label)) {
        return { label, checkInTime: current.checkInTime, checkOutTime: current.checkOutTime };
      }
      return { label };
    });
    setPickingLodging(false);
  }

  function toggleLodgingMapPick() {
    if (readOnly) {
      if (mappedLodging) {
        setCamera({ type: "view", view: { center: mappedLodging.coordinates, zoom: 15 } });
        placeWorkspace.current?.scrollIntoView?.({ block: "nearest" });
      }
      return;
    }
    setPickingLodging(!pickingLodging);
    if (!pickingLodging) {
      if (mappedLodging) setCamera({ type: "view", view: { center: mappedLodging.coordinates, zoom: 15 } });
      placeWorkspace.current?.scrollIntoView?.({ block: "nearest" });
    }
  }

  function chooseDay(day: number) {
    setActiveDay(day);
    setCandidate(undefined);
    const dayPlaces = days[day];
    if (dayPlaces?.length) {
      setCamera({ type: "fit", coordinates: dayPlaces.map((place) => place.coordinates) });
    } else if (destination) {
      setCamera({ type: "view", view: { center: destination.coordinates, zoom: DESTINATION_PLACE_ZOOM } });
    }
  }

  function addPlace() {
    if (!candidate || activeDay === undefined) return;
    setDays((current) => {
      const currentDay = current[activeDay] ?? emptyDay;
      if (currentDay.some((place) => sameMapPlace(place, candidate))) return current;
      return { ...current, [activeDay]: [...currentDay, { ...candidate, arrivalTime: undefined, incomingMode: undefined }] };
    });
  }

  function removePlace(point: MapPoint) {
    if (activeDay === undefined) return;
    setDays((current) => ({ ...current, [activeDay]: (current[activeDay] ?? emptyDay).filter((place) => place.id !== point.id) }));
    if (existing?.id === point.id) setCandidate(undefined);
  }

  function movePlace(id: string, nextIndex: number) {
    if (activeDay === undefined) return;
    setDays((current) => {
      const currentDay = current[activeDay] ?? emptyDay;
      const index = currentDay.findIndex((place) => place.id === id);
      if (index < 0 || nextIndex < 0 || nextIndex >= currentDay.length || index === nextIndex) return current;
      const reordered = [...currentDay];
      const [place] = reordered.splice(index, 1);
      reordered.splice(nextIndex, 0, place);
      return { ...current, [activeDay]: sortTripStops(reordered) };
    });
  }

  function changeStopTime(id: string, arrivalTime?: string) {
    if (activeDay === undefined) return;
    setDays((current) => ({ ...current, [activeDay]: sortTripStops((current[activeDay] ?? emptyDay)
      .map((stop) => stop.id === id ? { ...stop, arrivalTime } : stop)) }));
  }

  function changeStopRouteMode(id: string, incomingMode: TripRouteMode) {
    if (activeDay === undefined) return;
    setDays((current) => ({ ...current, [activeDay]: (current[activeDay] ?? emptyDay)
      .map((stop) => stop.id === id ? { ...stop, incomingMode } : stop) }));
  }

  return <PageContent>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <Link href="/utazasok" prefetch={false} className="text-xs font-medium text-muted-foreground hover:text-brand hover:underline">Vissza az utazásokhoz</Link>
        <h1 className="mt-1 wrap-break-word text-2xl font-bold tracking-tight sm:text-3xl">{saved?.name || "Kirándulástervező"}</h1>
      </div>
      {readOnly ? <p className="rounded-full bg-brand/10 px-3 py-1 text-sm text-muted-foreground">
        Megtekintés · Megosztotta {sharedBy}
      </p> : <div className="flex flex-wrap items-center gap-2">
        {saved && slug && <Link href={`/utazasok/${encodeURIComponent(slug)}/meghivasok`} prefetch={false}
          className="inline-flex min-h-10 items-center rounded-xl border border-border px-3 text-sm font-semibold hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand">Útitárs meghívása</Link>}
        <p role="status" className="text-xs text-muted-foreground">
          {!saved ? "A mentett terv lekérése sikertelen volt. Újra megpróbálhatod ezen az oldalon."
            : hasChanges ? "Mentetlen módosítások"
            : "Mentve a fiókodba"}
        </p>
        <button type="button" disabled={saving || Boolean(saved && !hasChanges)} onClick={() => void save()}
          className="min-h-10 rounded-xl bg-action px-3 text-sm font-semibold text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-45">
          {saving ? "Folyamatban…" : !saved ? "Újrapróbálás" : "Terv mentése"}
        </button>
      </div>}
    </header>

    {saved && <div className="grid items-start gap-4 lg:grid-cols-[minmax(20rem,2fr)_minmax(0,3fr)] 2xl:grid-cols-[minmax(24rem,2fr)_minmax(0,3fr)]">
      <div className="grid min-w-0 gap-4">
        <section aria-label="Szállás" className="min-w-0 rounded-2xl border border-border/80 bg-surface shadow-sm">
          <TripLodging token={token} proximity={destination?.coordinates} lodging={lodging} picking={pickingLodging} onChange={readOnly ? undefined : changeLodging}
            onManualChange={!readOnly && process.env.NODE_ENV === "development" ? changeManualLodging : undefined}
            onTimeChange={readOnly ? undefined : (kind, time) => setLodging((current) => current && { ...current, [kind]: time })}
            onToggleMapPick={toggleLodgingMapPick} />
        </section>
        <TripAgenda range={range} activeDay={activeDay} places={places} onDay={chooseDay} travel={travel} lodgingTimes={lodging} attachmentScope={attachmentScope}
          travelAttachment={travelAttachment}
          routeMode={activeDay === undefined ? undefined : routeModes[activeDay]}
          onRouteModeChange={readOnly ? undefined : changeStopRouteMode}
          onTravelChange={readOnly ? undefined : (kind, value) => setTravel((current) => ({ ...current, [kind]: value }))}
          onStopTimeChange={readOnly ? undefined : changeStopTime}
          onSelect={choosePlace} onRemove={readOnly ? undefined : removePlace} onMove={readOnly ? undefined : movePlace} getPlaceInfo={getPlaceInfo} />
      </div>

      <div ref={placeWorkspace} className="min-w-0">
        <TripPlaceWorkspace token={token} points={places} lodging={mappedLodging}
          candidate={candidate ? getPlaceInfo(candidate) : undefined} selectedId={existing?.id} camera={camera}
          onLodgingPick={pickingLodging ? changeLodging : undefined} onCancelLodgingPick={() => setPickingLodging(false)}
          onSelect={choosePlace} onAdd={readOnly ? undefined : addPlace} />
      </div>
    </div>}
  </PageContent>;
}
