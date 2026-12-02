import { loadServerApi, requireServerMe } from "@/lib/server-session";
import { tripApiPath, type SavedTripPlan, type TripSummary } from "@/lib/api";
import { Dashboard } from "@/components/auth/dashboard";
import { currentTripDate } from "@/components/trips/trip-calendar";
import { compareStopArrival } from "@/components/trips/trip-point";

export const dynamic = "force-dynamic";
export default async function Overview() {
  const me = await requireServerMe();
  const today = currentTripDate();
  const trips = await loadServerApi<TripSummary[]>("/api/trips");
  const active = trips?.filter(({ start, end }) => start <= today && today <= end)
    .sort((a, b) => b.start.localeCompare(a.start));
  const future = trips?.filter(({ start }) => start > today).sort((a, b) => a.start.localeCompare(b.start)) ?? [];
  const featured = active?.[0] ?? future[0];
  const inProgress = Boolean(active?.length);
  const current = inProgress && featured ? await loadServerApi<SavedTripPlan>(tripApiPath(featured.slug)) : null;
  const todayStops = current ? (current.plan.days.find(({ date }) => date === today)?.stops ?? [])
    .slice().sort(compareStopArrival)
    .slice(0, 3).map(({ id, label, arrivalTime }) => ({ id, label, arrivalTime })) : undefined;

  return <Dashboard initialMe={me} today={today} featured={featured} todayStops={todayStops} inProgress={inProgress}
    upcoming={future.filter(({ slug }) => slug !== featured?.slug).slice(0, 2)}
    tripsUnavailable={trips === null} hasTrips={Boolean(trips?.length)} />;
}
