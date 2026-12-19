"use client";

import { useState } from "react";
import { HiOutlineMapPin, HiOutlineSun, HiOutlineCamera, HiOutlineSparkles } from "react-icons/hi2";

const days = [
  [["08:30", "Reggeli Ubudban"], ["10:00", "Séta a Majomerdőben"], ["15:00", "Az ubudi királyi palota"]],
  [["07:30", "Tegallalang rizsteraszai"], ["11:00", "A Tirta Empul templom"], ["14:00", "Ebéd Tampaksiringben"]],
  [["09:00", "Strandolás Padang Padangon"], ["16:30", "Az Uluwatu templom"], ["18:00", "Kecak tánc naplementében"]],
];
const icons = [HiOutlineSun, HiOutlineCamera, HiOutlineSparkles];

export function TripPreview() {
  const [day, setDay] = useState(0);
  return (
    <section aria-label="Mintaútiterv" className="w-full max-w-96 justify-self-center rounded-3xl bg-surface p-5 shadow-2xl sm:p-7">
      <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-emerald-700 uppercase dark:text-emerald-400">
        <HiOutlineMapPin aria-hidden className="size-4" /> Mintaútiterv
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight">Bali, Indonézia</h2>
      <div role="group" aria-label="Válassz napot" className="my-5 flex rounded-xl bg-background p-1">
        {days.map((_, index) => (
          <button key={index} type="button" aria-pressed={day === index} onClick={() => setDay(index)}
            className="min-h-10 flex-1 cursor-pointer rounded-lg text-sm font-semibold transition-colors hover:text-brand aria-pressed:bg-action aria-pressed:text-white">
            {index + 1}. nap
          </button>
        ))}
      </div>
      <ol aria-live="polite" aria-atomic="true" className="relative space-y-5 before:absolute before:inset-y-5 before:left-[19px] before:border-l before:border-dashed before:border-border">
        {days[day].map(([time, place], i) => {
          const Icon = icons[i];
          return <li key={time} className="relative flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-50 text-action dark:bg-blue-950 dark:text-blue-300">
              <Icon aria-hidden className="size-5" />
            </span>
            <div>
              <time className="text-xs font-medium text-slate-600 dark:text-slate-300">{time}</time>
              <p className="text-sm font-semibold">{place}</p>
            </div>
          </li>;
        })}
      </ol>
    </section>
  );
}

