import { useEffect, useRef, useState } from "react";
import { isPublicMapToken, mapErrorMessage } from "./map-errors";
import type { PlaceInfoStatus } from "./place-info";
import { findSamplePlace } from "./search-api";
import type { MapPoint } from "./types";
import { notify } from "@/lib/notifications";

export type PlaceDetails = { point: MapPoint; status?: PlaceInfoStatus; onLoad?: () => void; onRetry?: () => void };
export type GetPlaceDetails = (point: MapPoint) => PlaceDetails;

export function usePlaceDetails(token: string) {
  const [cache, setCache] = useState<Record<string, MapPoint>>({});
  const [status, setStatus] = useState<Record<string, PlaceInfoStatus | undefined>>({});
  const requests = useRef(new Map<string, AbortController>());
  function clear() {
    requests.current.forEach((request) => request.abort());
    requests.current.clear();
    setCache({});
    setStatus({});
  }
  useEffect(() => {
    const pending = requests.current;
    return () => { pending.forEach((request) => request.abort()); pending.clear(); };
  }, []);

  async function load(point: MapPoint) {
    if (requests.current.has(point.id) || Object.hasOwn(cache, point.id)) return;
    const controller = new AbortController();
    requests.current.set(point.id, controller);
    setStatus((current) => ({ ...current, [point.id]: "loading" }));
    try {
      const match = await findSamplePlace(point, token, controller.signal);
      if (controller.signal.aborted) return;
      setCache((current) => ({ ...current, [point.id]: {
        ...point, address: match?.address ?? point.address, locality: match?.locality ?? point.locality, info: match?.info ?? point.info,
      } }));
      setStatus((current) => ({ ...current, [point.id]: match ? undefined : "empty" }));
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatus((current) => ({ ...current, [point.id]: "error" }));
      notify.error(mapErrorMessage(error), { id: "place-info" });
    } finally {
      if (requests.current.get(point.id) === controller) requests.current.delete(point.id);
    }
  }

  const getDetails: GetPlaceDetails = (point) => {
    const available = (point.source === "map" || point.source === "sample" || point.id.startsWith("geoapify:")) && !point.info
      && !Object.hasOwn(cache, point.id) && isPublicMapToken(token);
    const current = Object.hasOwn(status, point.id) ? status[point.id] : undefined;
    const action = () => { void load(point); };
    return {
      point: Object.hasOwn(cache, point.id) ? cache[point.id] : point,
      status: current,
      onLoad: available && !current ? action : undefined,
      onRetry: current === "error" ? action : undefined,
    };
  };
  return { getDetails, clear };
}
