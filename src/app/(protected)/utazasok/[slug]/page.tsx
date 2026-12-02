import type { Metadata } from "next";
import { TripPlanner } from "@/components/trips/trip-planner";
import { loadServerTrip } from "@/lib/server-trip";

export const metadata: Metadata = { title: "Kirándulástervező" };

export default async function TripPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ nap?: string | string[] }>;
}) {
  const [{ slug }, { nap }] = await Promise.all([params, searchParams]);
  const saved = await loadServerTrip(slug);
  const initialDate = typeof nap === "string" && /^\d{4}-\d{2}-\d{2}$/.test(nap) ? nap : undefined;
  return <TripPlanner key={`${slug}:${initialDate ?? ""}`} slug={slug} initialSaved={saved} initialDate={initialDate} />;
}
