import { useEffect, type ReactNode } from "react";
import { HiOutlineBanknotes, HiOutlineChevronRight, HiOutlineClock, HiOutlineGlobeAlt, HiOutlinePhone, HiOutlineStar } from "react-icons/hi2";
import { formatOpeningHours, formatOpeningHoursForDay, formatOpeningHoursText } from "./place-metadata";
import { useSearchPaused } from "./search-cooldown";
import type { MapPoint, OpeningPeriod } from "./types";

export type PlaceInfoStatus = "loading" | "error" | "empty";
type Layout = "stack" | "grid";
const ratingFormat = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 2 });

function OpeningHours({ hours, layout }: { hours: OpeningPeriod[]; layout: Layout }) {
  return <details className={layout === "stack" ? "group/hours mt-3" : "group/hours"}>
    <summary className={`min-h-4 max-w-full cursor-pointer list-none items-center rounded focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden ${layout === "stack" ? "flex justify-between gap-2 text-muted-foreground" : "inline-flex gap-1.5 hover:text-brand"}`}>
      {layout === "stack"
        ? <span className="flex items-center gap-2"><HiOutlineClock aria-hidden="true" className="size-4 shrink-0" />Nyitvatartás</span>
        : <span className="min-w-0 wrap-break-word"><span className="font-medium">Ma:</span> {formatOpeningHoursForDay(hours, new Date().getDay())}</span>}
      <HiOutlineChevronRight aria-hidden="true" className={`size-3.5 shrink-0 transition-transform group-open/hours:rotate-90 motion-reduce:transition-none ${layout === "grid" ? "text-brand" : ""}`} />
    </summary>
    <dl className="mt-2 space-y-1.5">
      {formatOpeningHours(hours).map(({ day, hours }) => <div key={day} className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
        <dt className="text-muted-foreground">{day}</dt>
        <dd className="wrap-break-word">{hours}</dd>
      </div>)}
    </dl>
  </details>;
}

function ProviderOpeningHours({ text }: { text: string }) {
  return <ul className="divide-y divide-border/60">
    {formatOpeningHoursText(text).map((rule, index) => <li key={index} className="py-1.5 first:pt-0 last:pb-0">
      {rule.text ? <span className="wrap-break-word">{rule.text}</span> : <>
        {rule.season && <p className="font-medium first-letter:uppercase">{rule.season}</p>}
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          {rule.days && <span className="text-muted-foreground first-letter:uppercase">{rule.days}</span>}
          <span className="ml-auto font-semibold tabular-nums">{rule.hours}</span>
        </div>
      </>}
    </li>)}
  </ul>;
}

function PlaceInfoSkeleton({ layout }: { layout: Layout }) {
  return <div role="status">
    <span className="sr-only">Helyadatok betöltése…</span>
    <div aria-hidden="true" className={`grid gap-x-6 gap-y-4 motion-safe:animate-pulse ${layout === "grid" ? "@min-[15rem]:grid-cols-2" : ""}`}>
      {["w-[85%]", "w-3/5", "w-2/5", "w-[75%]"].map((width) => <div key={width} className="space-y-2">
        <div className="h-2 w-14 rounded-full bg-border" />
        <div className={`h-3 rounded-full bg-brand/20 ${width}`} />
      </div>)}
    </div>
  </div>;
}

function InfoField({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className="min-w-0">
    <dt className="mb-1 flex items-center gap-1.5 leading-tight text-muted-foreground">{label}</dt>
    <dd className="wrap-break-word leading-relaxed">{children}</dd>
  </div>;
}

export function PlaceInfoPanel({ point, status, onLoad, onRetry, autoLoad, layout = "stack", className }: {
  point: MapPoint; status?: PlaceInfoStatus; onLoad?: () => void; onRetry?: () => void; autoLoad?: boolean; layout?: Layout; className?: string;
}) {
  const paused = useSearchPaused();
  useEffect(() => {
    if (autoLoad && !paused) onLoad?.();
  }, [autoLoad, onLoad, paused]);
  const awaitingLoad = autoLoad && Boolean(onLoad);
  const info = point.info;
  const weeklyHours = info?.openingHours?.length ? info.openingHours : undefined;
  const providerHours = weeklyHours ? undefined : info?.openingHoursText;
  const isGrid = layout === "grid";
  const panelClass = className ?? (isGrid ? "mx-3 border-t border-border/70 py-3" : "mx-3 border-t border-brand/15 pb-4 pt-3");
  const price = info?.priceLevel
    ? <span title="A szolgáltató relatív árszintje; nem konkrét belépő- vagy fogyasztási ár.">{info.priceLevel}</span>
    : "Nincs adat";

  return <section aria-label={`${point.label} adatai`} className={`${panelClass} @container text-xs text-foreground`}>
    {point.address && (!isGrid || status) && <p className="mb-3 wrap-break-word leading-relaxed text-muted-foreground">{point.address}</p>}
    {awaitingLoad && paused ? <p role="status" className="text-muted-foreground">A helyadatok a keresés újraindulásakor töltődnek be.</p>
      : status === "loading" || awaitingLoad ? <PlaceInfoSkeleton layout={layout} />
      : status === "error" ? <button type="button" disabled={paused} onClick={onRetry} className="min-h-10 rounded-lg px-2 text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand">Helyadatok újrapróbálása</button>
      : status === "empty" ? <p role="status" className="text-muted-foreground">Ehhez a helyhez nincs további elérhető adat.</p>
      : isGrid ? <>
        <div className="grid items-start gap-x-6 gap-y-3 @min-[15rem]:grid-cols-2">
          <dl className="min-w-0 space-y-3">
            <InfoField label="Cím">{point.address ?? "Nincs adat"}</InfoField>
            <InfoField label="Árszint">{price}</InfoField>
          </dl>
          <dl className="min-w-0">
            <InfoField label="Nyitvatartás">
              {weeklyHours ? <OpeningHours hours={weeklyHours} layout={layout} />
                : providerHours ? <ProviderOpeningHours text={providerHours} /> : "Nincs adat"}
            </InfoField>
          </dl>
        </div>
        <div className="mt-3 grid items-center gap-x-6 gap-y-2 border-t border-border/60 pt-2 @min-[15rem]:grid-cols-2">
          {info?.website && <a href={info.website} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-1.5 justify-self-start rounded text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand">
            <HiOutlineGlobeAlt aria-hidden="true" className="size-4 shrink-0" />Hivatalos weboldal
          </a>}
          <dl className="min-w-0 @min-[15rem]:col-start-2">
            <dt className="sr-only">Telefon</dt>
            <dd className="flex items-center gap-1.5 leading-relaxed tabular-nums @min-[15rem]:justify-end">
              <HiOutlinePhone aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 wrap-break-word">{info?.phone ?? "Nincs adat"}</span>
            </dd>
          </dl>
        </div>
      </> : <>
        {info?.categories?.length ? <p className="mb-3 text-muted-foreground">{info.categories.join(" · ")}</p> : null}
        <dl className="space-y-3">
          <div className="flex items-center justify-between gap-2"><dt className="flex items-center gap-2 text-muted-foreground"><HiOutlineStar aria-hidden="true" className="size-4" />Értékelés</dt><dd>{info?.rating !== undefined ? `${ratingFormat.format(info.rating)} / 5` : "Nincs adat"}</dd></div>
          <div className="flex items-center justify-between gap-2"><dt className="flex items-center gap-2 text-muted-foreground"><HiOutlineBanknotes aria-hidden="true" className="size-4" />Árszint</dt><dd>{price}</dd></div>
        </dl>
        {weeklyHours ? <OpeningHours hours={weeklyHours} layout={layout} /> : <div className="mt-3 space-y-2">
          <p className="flex justify-between gap-2"><span className="flex items-center gap-2 text-muted-foreground"><HiOutlineClock aria-hidden="true" className="size-4" />Nyitvatartás</span>
            {!providerHours && <span>Nincs adat</span>}
          </p>
          {providerHours && <ProviderOpeningHours text={providerHours} />}
        </div>}
        {(info?.phone || info?.website) && <div className="mt-3 flex items-center justify-between gap-2">
          {info.phone && <p className="flex min-w-0 items-center gap-2">
            <HiOutlinePhone aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="sr-only">Telefon: </span>
            <span className="min-w-0 wrap-break-word">{info.phone}</span>
          </p>}
          {info.website && <a href={info.website} target="_blank" rel="noopener noreferrer" aria-label="Hivatalos weboldal" title="Hivatalos weboldal"
            className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-lg text-brand transition-colors hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand"><HiOutlineGlobeAlt aria-hidden="true" className="size-4" /></a>}
        </div>}
      </>}
    {!autoLoad && onLoad && <button type="button" disabled={paused} onClick={onLoad} className="mt-3 min-h-10 rounded-lg px-2 text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand">Részletek betöltése</button>}
  </section>;
}
