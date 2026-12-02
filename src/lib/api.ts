import type { paths } from "@/generated/api";

export type Me = paths["/api/me"]["get"]["responses"][200]["content"]["application/json"];
type ProfileUpdate = paths["/api/me/profile"]["patch"]["requestBody"]["content"]["application/json"];
export const meKey = ["me"] as const;
export type SavedTripPlan = paths["/api/trips/{slug}"]["get"]["responses"][200]["content"]["application/json"];
export type TripPlan = SavedTripPlan["plan"];
export type SavedLodging = NonNullable<TripPlan["lodging"]>;
export type TripLodgingTimes = Pick<SavedLodging, "checkInTime" | "checkOutTime">;
export type TripTravel = Pick<TripPlan, "arrival" | "departure">;
export type TripTravelLeg = NonNullable<TripTravel["arrival"]>;
export type TripRouteMode = NonNullable<TripPlan["days"][number]["routeMode"]>;
export type TripSummary = paths["/api/trips"]["get"]["responses"][200]["content"]["application/json"][number];
type TripCoverResponse = paths["/api/trips/{slug}/cover"]["get"]["responses"][200]["content"]["application/json"];
export type CreateTrip = paths["/api/trips"]["post"]["requestBody"]["content"]["application/json"];

export function tripApiPath(slug: string) {
  return `/api/trips/${encodeURIComponent(slug)}`;
}

export async function getTripCover(slug: string, signal: AbortSignal): Promise<TripCoverResponse["cover"]> {
  const response = await fetch(`${tripApiPath(slug)}/cover`, { cache: "no-store", signal });
  if (!response.ok) throw new Error("TRIP_COVER_UNAVAILABLE");
  const result: TripCoverResponse = await response.json();
  return result.cover;
}

export async function getTripPlan(slug: string): Promise<SavedTripPlan> {
  const response = await fetch(tripApiPath(slug), { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("TRIP_UNAVAILABLE");
  return response.json();
}

export async function createTrip(trip: CreateTrip): Promise<SavedTripPlan> {
  const response = await fetch("/api/trips", {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "content-type": "application/json" }, body: JSON.stringify(trip),
  });
  if (!response.ok) throw new Error("TRIP_UNAVAILABLE");
  return response.json();
}

export async function saveTripPlan(slug: string, plan: TripPlan, version: number, name: string, auto = false): Promise<SavedTripPlan> {
  const body = JSON.stringify({ plan, version, name });
  const response = await fetch(tripApiPath(slug), {
    method: "PUT", credentials: "same-origin", cache: "no-store",
    headers: { "content-type": "application/json" }, body,
    ...(auto ? { keepalive: new TextEncoder().encode(body).byteLength <= 60_000, signal: AbortSignal.timeout(12_000) } : {}),
  });
  if (response.status === 409) throw new Error("TRIP_CONFLICT");
  if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) throw new Error("TRIP_SAVE_REJECTED");
  if (!response.ok) throw new Error("TRIP_UNAVAILABLE");
  return response.json();
}

export async function getMe(): Promise<Me> {
  const response = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 401 ? "UNAUTHORIZED" : "API_UNAVAILABLE");
  return response.json();
}

export async function saveProfile(changes: ProfileUpdate): Promise<
  { data: Me; error: null } | { data: null; error: { code?: string; status: number } }
> {
  const response = await fetch("/api/me/profile", {
    method: "PATCH", credentials: "same-origin", cache: "no-store",
    headers: { "content-type": "application/json" }, body: JSON.stringify(changes),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    return { data: null, error: { code: typeof body?.code === "string" ? body.code : undefined, status: response.status } };
  }
  return { data: await response.json(), error: null };
}
