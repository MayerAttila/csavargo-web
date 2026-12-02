"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { HiOutlineArrowRight, HiOutlineCalendarDays, HiOutlineMapPin, HiOutlinePlus } from "react-icons/hi2";
import { PageContent } from "@/components/layout/page-content";
import { calendarDay, tripDateLabel } from "@/components/trips/trip-calendar";
import { TripCardCover } from "@/components/trips/trip-card-cover";
import { getMe, meKey, type Me, type TripSummary } from "@/lib/api";

type Props = {
  initialMe: Me;
  today: string;
  featured?: TripSummary;
  todayStops?: { id: string; label: string; arrivalTime?: string }[];
  inProgress: boolean;
  upcoming: TripSummary[];
  tripsUnavailable: boolean;
  hasTrips: boolean;
};

const actionClass = "inline-flex min-h-11 w-fit items-center justify-center gap-2 rounded-xl bg-action px-4 text-sm font-semibold text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const tripsLinkClass = "inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand";
const formatDate = (date: string) => tripDateLabel(calendarDay(date), true);
const tripHref = (slug: string) => `/utazasok/${encodeURIComponent(slug)}`;

export function Dashboard({ initialMe, today, featured, todayStops, inProgress, upcoming, tripsUnavailable, hasTrips }: Props) {
  const { data } = useQuery({ queryKey: meKey, queryFn: getMe, initialData: initialMe, retry: false });
  return <PageContent>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="min-w-0 wrap-anywhere text-2xl font-bold tracking-tight sm:text-3xl">Szia, {data.user.name}!</h1>
      {(featured || tripsUnavailable) && <Link href="/utazasok/uj"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
        <HiOutlinePlus aria-hidden="true" className="size-5" /> Új utazás
      </Link>}
    </header>

    {featured ? <section aria-labelledby="featured-trip" className="grid overflow-hidden rounded-3xl border border-border bg-surface shadow-sm md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <TripCardCover key={featured.slug} slug={featured.slug} className="aspect-[16/7] md:col-start-2 md:row-start-1 md:aspect-auto" />
      <div className="min-w-0 space-y-4 p-5 sm:p-8 md:col-start-1 md:row-start-1 md:min-h-72">
        <p className="flex items-center gap-2 text-sm font-semibold text-brand">
          <HiOutlineMapPin aria-hidden="true" className="size-4" /> {inProgress ? "Folyamatban" : "Következő utazás"}
        </p>
        <div>
          <h2 id="featured-trip" className="wrap-break-word text-3xl font-bold tracking-tight sm:text-4xl">{featured.name}</h2>
          {featured.destination !== featured.name && <p className="mt-1 wrap-break-word text-sm text-muted-foreground">{featured.destination}</p>}
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <HiOutlineCalendarDays aria-hidden="true" className="size-4 shrink-0" />
            <span><time dateTime={featured.start}>{formatDate(featured.start)}</time>
              {featured.start !== featured.end && <> – <time dateTime={featured.end}>{formatDate(featured.end)}</time></>}
            </span>
          </p>
        </div>
        {inProgress && todayStops !== undefined && <div className="border-t border-border pt-3">
          <h3 className="mb-1 text-sm font-semibold">Mai program</h3>
          {todayStops.length ? <ul className="divide-y divide-border/70">
            {todayStops.map(({ id, label, arrivalTime }) => <li key={id} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
              <span className="min-w-0 wrap-break-word">{label}</span>
              {arrivalTime && <time dateTime={arrivalTime} className="shrink-0 font-medium text-brand tabular-nums">{arrivalTime}</time>}
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">Mára még nincs mentett program.</p>}
        </div>}
        <Link href={inProgress ? `${tripHref(featured.slug)}?nap=${today}` : tripHref(featured.slug)} prefetch={false} className={actionClass}>
          {inProgress ? "Mai program megnyitása" : "Tervezés folytatása"} <HiOutlineArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section> : tripsUnavailable ? <section className="rounded-2xl border border-border bg-surface p-5 sm:p-8">
      <h2 className="text-xl font-semibold">Az utazások betöltése nem sikerült</h2>
      <Link href="/utazasok" className={tripsLinkClass}>Utazások megnyitása <HiOutlineArrowRight aria-hidden="true" className="size-4" /></Link>
    </section> : <section aria-labelledby="start-trip" className="grid items-center gap-4 rounded-3xl border border-brand/20 bg-linear-to-br from-brand/15 via-surface to-surface p-6 sm:min-h-64 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-10">
      <div className="space-y-3">
        <h2 id="start-trip" className="text-3xl font-bold tracking-tight sm:text-4xl">Merre indulnál?</h2>
        {!hasTrips && <p className="text-sm text-muted-foreground">Válassz úti célt és időpontot az első utazásodhoz.</p>}
        <Link href="/utazasok/uj" className={actionClass}><HiOutlinePlus aria-hidden="true" className="size-5" />
          {hasTrips ? "Új utazás" : "Első utazás létrehozása"}
        </Link>
      </div>
      <div aria-hidden="true" className="hidden size-32 place-items-center rounded-full border border-brand/20 bg-brand/10 text-brand sm:grid sm:mr-8">
        <HiOutlineMapPin className="size-14" />
      </div>
    </section>}

    {(upcoming.length > 0 || hasTrips) && <section aria-label="További utazások" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        {upcoming.length > 0 && <h2 className="text-lg font-bold tracking-tight">További közelgő utazások</h2>}
        <Link href="/utazasok" className={`${tripsLinkClass} ml-auto`}>Összes utazás <HiOutlineArrowRight aria-hidden="true" className="size-4" /></Link>
      </div>
      {upcoming.length > 0 && <ul className="grid gap-3 sm:grid-cols-2">
        {upcoming.map((trip) => <li key={trip.slug}>
          <Link href={tripHref(trip.slug)} prefetch={false} className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 hover:border-brand/60 focus-visible:outline-2 focus-visible:outline-brand">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><HiOutlineCalendarDays aria-hidden="true" className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="wrap-break-word text-sm font-semibold">{trip.name}</h3>
              <time dateTime={trip.start} className="text-xs text-muted-foreground">{formatDate(trip.start)}</time>
            </div>
            <HiOutlineArrowRight aria-hidden="true" className="size-4 shrink-0 text-brand" />
          </Link>
        </li>)}
      </ul>}
    </section>}

  </PageContent>;
}
