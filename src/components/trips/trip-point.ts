import type { MapPoint } from "@/components/maps/types";
import type { TripPlan, TripRouteMode } from "@/lib/api";

export type TripStop = MapPoint & { arrivalTime?: string; incomingMode?: TripRouteMode };
type SavedStop = TripPlan["days"][number]["stops"][number];

export function storedStop(point: TripStop): SavedStop {
  return { ...storedPoint(point), arrivalTime: point.arrivalTime, incomingMode: point.incomingMode };
}

export function restoreStop(point: SavedStop): TripStop {
  return { ...restorePoint(point), arrivalTime: point.arrivalTime, incomingMode: point.incomingMode };
}

export function compareStopArrival(a: Pick<TripStop, "arrivalTime">, b: Pick<TripStop, "arrivalTime">) {
  return (a.arrivalTime ?? "24:00").localeCompare(b.arrivalTime ?? "24:00");
}

// Times are zero-padded local HH:mm. The sort is stable for ties and unscheduled stops.
export function sortTripStops(stops: TripStop[]): TripStop[] {
  return stops.sort(compareStopArrival);
}

export function storedPoint({ id, label, coordinates, address, locality }: MapPoint): TripPlan["destination"] {
  return { id, label: label.trim(), coordinates, address, locality };
}

export function restorePoint(point: TripPlan["destination"]): MapPoint {
  const [longitude, latitude] = point.coordinates;
  return { ...point, coordinates: [longitude, latitude], source: "map" };
}
