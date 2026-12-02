"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HiOutlineUserPlus } from "react-icons/hi2";
import { UserAvatar } from "@/components/auth/user-avatar";
import type { MapPoint } from "@/components/maps/types";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { createTrip, saveTripPlan, type SavedTripPlan } from "@/lib/api";
import { notify } from "@/lib/notifications";
import { sendTripInvitation } from "@/lib/trip-invitations-api";
import { calendarDay, type TripDateInputs } from "./trip-calendar";
import { TripDateFields } from "./trip-date-fields";
import { TripDestination } from "./trip-destination";
import { restorePoint, storedPoint } from "./trip-point";

type Companion = { id: string; name: string; image?: string };
const actionClass = "min-h-11 w-full rounded-xl bg-action px-4 text-sm font-semibold text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 sm:w-auto";

type Props = {
  trip?: SavedTripPlan;
  companions?: Companion[] | null;
  companionsLoading?: boolean;
  onCreated?: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function TripForm({ trip, companions = [], companionsLoading, onCreated, onBusyChange }: Props) {
  const router = useRouter();
  const token = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY ?? "";
  const requestId = useRef<string | null>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  const confirmationTitle = useId();
  const confirmationDescription = useId();
  const [name, setName] = useState(trip?.name ?? "");
  const [destination, setDestination] = useState<MapPoint | undefined>(() => trip ? restorePoint(trip.plan.destination) : undefined);
  const [dates, setDates] = useState<TripDateInputs>({ start: trip?.plan.start ?? "", end: trip?.plan.end ?? "" });
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [createdSlug, setCreatedSlug] = useState<string>();
  const [inviteFailure, setInviteFailure] = useState<string>();

  function setPending(value: boolean) {
    setSaving(value);
    onBusyChange?.(value);
  }

  async function sendInvitations(slug: string) {
    const remaining: string[] = [];
    let message: string | undefined;
    for (const id of selected) {
      try {
        await sendTripInvitation(slug, id);
      } catch (error) {
        remaining.push(id);
        message ??= error instanceof Error ? error.message : "A meghívót nem sikerült elküldeni. Próbáld újra.";
      }
    }
    if (remaining.length) {
      setSelected(remaining);
      setInviteFailure(message);
      setPending(false);
    } else {
      const path = `/utazasok/${encodeURIComponent(slug)}`;
      if (onCreated) {
        onCreated();
        router.push(path);
        router.refresh();
      } else router.replace(path);
    }
  }

  async function submit(confirmed = false) {
    if (saving) return;
    if (!destination) {
      notify.error("Válassz települést a keresőben.");
      return;
    }
    const start = calendarDay(dates.start);
    const end = calendarDay(dates.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) {
      notify.error("Adj meg érvényes kezdő és záró dátumot. A záró dátum nem lehet korábbi.");
      return;
    }
    const destinationToSave = storedPoint(destination);
    const nameToSave = name.trim();
    if (trip && !nameToSave) {
      notify.error("Add meg az utazás nevét.");
      return;
    }
    const days = trip?.plan.days.filter(({ date }) => dates.start <= date && date <= dates.end) ?? [];
    if (trip && days.length < trip.plan.days.length && !confirmed) {
      confirmation.current?.showModal();
      return;
    }
    setPending(true);
    try {
      if (trip) {
        await saveTripPlan(trip.slug, { ...trip.plan, destination: destinationToSave, ...dates, days }, trip.version, nameToSave);
        router.replace("/utazasok");
        router.refresh();
      } else {
        requestId.current ??= crypto.randomUUID();
        const created = await createTrip({ id: requestId.current, name: nameToSave || undefined, destination: destinationToSave, ...dates });
        if (selected.length) setCreatedSlug(created.slug);
        await sendInvitations(created.slug);
      }
    } catch (error) {
      setPending(false);
      notify.error(error instanceof Error && error.message === "TRIP_CONFLICT"
        ? "Az utazást időközben máshol módosították. A szerkesztett adatok ezen az oldalon maradtak."
        : trip ? "Az utazás mentése nem sikerült. Próbáld újra." : "Az utazás létrehozása nem sikerült. Próbáld újra.");
    }
  }

  const sectionClass = onCreated ? undefined : "rounded-2xl border border-border/80 bg-surface p-5 shadow-sm sm:p-7";
  if (createdSlug && inviteFailure) return <section aria-labelledby="trip-created" className={`space-y-4 ${sectionClass ?? ""}`}>
    <h2 id="trip-created" className="text-lg font-semibold">Az utazás létrejött</h2>
    <p role="alert" className="text-sm text-muted-foreground">{inviteFailure}</p>
    <ul className="space-y-1 text-sm" aria-label="Elküldésre váró meghívók">
      {companions?.filter(({ id }) => selected.includes(id)).map(({ id, name }) => <li key={id} className="wrap-break-word">{name}</li>)}
    </ul>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={saving} className={actionClass} onClick={() => { setPending(true); void sendInvitations(createdSlug); }}>
        {saving ? "Küldés…" : "Meghívók újrapróbálása"}
      </button>
      <Link href={`/utazasok/${encodeURIComponent(createdSlug)}`} className="rounded font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">Utazás megnyitása</Link>
    </div>
  </section>;

  return <>
    <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate className={sectionClass}>
      <fieldset disabled={saving} className="grid min-w-0 gap-5">
        <TripDestination token={token} destination={destination}
          onChange={(point) => { requestId.current = null; setDestination(point); }} />
        <div className="grid min-w-0 gap-3 min-[380px]:grid-cols-2">
          <TripDateFields dates={dates} onDates={(value) => { requestId.current = null; setDates(value); }} />
        </div>
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground">
          {trip ? "Utazás neve" : "Utazás neve (opcionális)"}
          <input value={name} maxLength={200} onChange={(event) => { requestId.current = null; setName(event.target.value); }}
            className="h-11 rounded-xl border border-border/80 bg-background/70 px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-brand" />
        </label>
        {!trip && <fieldset className="min-w-0 space-y-2">
          <legend className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
            <HiOutlineUserPlus aria-hidden="true" className="size-4 text-brand" /> Útitársak <span className="text-xs font-normal text-muted-foreground">(opcionális)</span>
          </legend>
          {companionsLoading ? <p role="status" className="text-sm text-muted-foreground">Útitársak betöltése…</p>
            : companions?.length ? <div className="max-h-44 divide-y divide-border/70 overflow-y-auto rounded-xl border border-border bg-background/70">
            {companions.map(({ id, name, image }) => <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm font-medium hover:bg-surface-alt">
              <UserAvatar name={name} image={image} className="size-7 shrink-0 rounded-full text-xs" />
              <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
              <input type="checkbox" checked={selected.includes(id)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                setSelected((current) => checked ? [...current, id] : current.filter((value) => value !== id));
              }} className="size-4 shrink-0 accent-brand focus-visible:outline-2 focus-visible:outline-brand" />
            </label>)}
          </div> : <p className="text-sm text-muted-foreground">
            {companions === null ? "Az útitársak betöltése nem sikerült." : "Még nincs elfogadott útitársad."}{" "}
            <Link href="/utitarsak" prefetch={false} className="rounded font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">Útitársak megnyitása</Link>
          </p>}
        </fieldset>}
        <div className="border-t border-border/70 pt-4 sm:flex sm:justify-end">
          <button type="submit" className={actionClass}>
            {saving ? "Folyamatban…" : trip ? "Módosítások mentése" : selected.length ? "Létrehozás és meghívás" : "Utazás létrehozása"}
          </button>
        </div>
      </fieldset>
    </form>
    {trip && <dialog ref={confirmation} aria-labelledby={confirmationTitle} aria-describedby={confirmationDescription}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-2xl border border-border bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/50 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <h2 id={confirmationTitle} className="text-xl font-bold">Utazási időszak módosítása</h2>
        <ModalCloseButton onClose={() => confirmation.current?.close()} />
      </header>
      <p id={confirmationDescription} className="mt-3 text-sm text-muted-foreground">Az új időszakon kívül eső napok programjai törlődnek.</p>
      <div className="mt-5 flex justify-end border-t border-border pt-4">
        <button type="button" onClick={() => { confirmation.current?.close(); void submit(true); }}
          className="min-h-11 rounded-xl bg-action px-4 text-sm font-semibold text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
          Mentés és törlés
        </button>
      </div>
    </dialog>}
  </>;
}
