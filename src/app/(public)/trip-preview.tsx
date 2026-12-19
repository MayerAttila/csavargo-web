"use client";

import { useState } from "react";
import { HiOutlineMapPin } from "react-icons/hi2";
import { AgendaLayout } from "@/components/trips/agenda-layout";
import { calendarDay } from "@/components/trips/trip-calendar";

const start = calendarDay("2027-06-12");
const days = [
  [["08:30", "Reggeli Ubudban"],
   ["10:00", "Majomerdő"],
   ["15:00", "Ubudi királyi palota"]],
  [["07:30", "Tegallalang rizsteraszai"],
   ["11:00", "Tirta Empul templom"],
   ["14:00", "Ebéd Tampaksiringben"]],
  [["09:00", "Padang Padang strand"],
   ["16:30", "Uluwatu templom"],
   ["18:00", "Kecak táncelőadás"]],
];

export function TripPreview() {
  const [day, setDay] = useState(start);
  return (
    <section aria-label="Mintaútiterv" className="w-full min-w-0 max-w-lg justify-self-center rounded-3xl bg-background p-3 max-[360px]:p-1.5 shadow-2xl sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1 px-1">
        <h2 className="text-xl font-bold tracking-tight">Bali, Indonézia</h2>
        <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <HiOutlineMapPin className="size-4" aria-hidden /> Mintaútiterv
        </span>
      </div>
      <AgendaLayout range={{ start, end: start + days.length - 1 }} activeDay={day}
        onDay={setDay}>
        <ol className="space-y-2" aria-label="Napi programok">
          {days[day - start].map(([arrivalTime, label]) => (
            <li key={label} className="flex min-h-14 items-center gap-2 rounded-xl border border-border bg-background p-2">
              <time dateTime={arrivalTime} className="shrink-0 text-xs font-semibold text-brand tabular-nums">{arrivalTime}</time>
              <span className="min-w-0 text-sm font-medium wrap-break-word">{label}</span>
            </li>
          ))}
        </ol>
      </AgendaLayout>
    </section>
  );
}

