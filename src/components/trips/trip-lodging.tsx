import { useId, useState } from "react";
import { HiOutlineMapPin } from "react-icons/hi2";
import { isPublicMapToken } from "@/components/maps/map-errors";
import { PlaceSearch } from "@/components/maps/place-search";
import type { MapPoint } from "@/components/maps/types";
import { Input } from "@/components/ui/input";
import type { SavedLodging, TripLodgingTimes } from "@/lib/api";

const timeFields = [
  { key: "checkInTime", label: "Elfoglalható ettől" },
  { key: "checkOutTime", label: "Elhagyandó eddig" },
] as const;

type Props = {
  token: string;
  proximity?: MapPoint["coordinates"];
  lodging?: SavedLodging;
  picking: boolean;
  onChange?: (point?: MapPoint) => void;
  onManualChange?: (label: string) => void;
  onTimeChange?: (kind: keyof TripLodgingTimes, time?: string) => void;
  onToggleMapPick: () => void;
};

export function TripLodging({ token, proximity, lodging, picking, onChange, onManualChange, onTimeChange, onToggleMapPick }: Props) {
  const canUseMap = isPublicMapToken(token);
  const mapped = lodging && "coordinates" in lodging ? lodging : undefined;
  const manual = !canUseMap && Boolean(onManualChange);
  const [manualName, setManualName] = useState(lodging?.label ?? "");
  const tooltipId = useId();
  const mapLabel = onChange ? "Szállás kiválasztása a térképen" : "Szállás megjelenítése a térképen";

  return <div className="px-4 py-2 sm:px-5">
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {onChange && !manual ? <PlaceSearch token={token} label="Szállás neve" inputVariant="lodging" compact
          category="lodging" proximity={proximity}
          selectedValue={lodging?.label} onSelect={onChange} onClearSelection={() => onChange(undefined)} />
          : onManualChange ? <Input variant="lodging" label="Szállás neve" value={manualName} maxLength={200}
            onChange={(event) => {
              setManualName(event.currentTarget.value);
              onManualChange(event.currentTarget.value.trim());
            }} /> : <Input variant="lodging" value={lodging?.label ?? ""} readOnly />}
      </div>
      {canUseMap && (onChange || mapped) && <div className="group/pin relative shrink-0">
        <button type="button" onClick={onToggleMapPick} aria-label={mapLabel} aria-describedby={tooltipId}
          aria-pressed={onChange ? picking : undefined}
          className={`peer/pin grid size-13 place-items-center rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${picking ? "bg-brand/15 text-brand" : "bg-background text-muted-foreground hover:bg-surface-alt hover:text-foreground"}`}>
          <HiOutlineMapPin aria-hidden="true" className="size-5" />
        </button>
        <span id={tooltipId} role="tooltip"
          className="pointer-events-none invisible absolute top-full right-0 z-30 mt-1.5 w-max max-w-52 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground shadow-lg group-hover/pin:visible peer-focus-visible/pin:visible">
          {onChange ? "Jelöld meg a szállás helyét a térképen." : "Mutasd a szállás helyét a térképen."}
        </span>
      </div>}
    </div>
    {mapped?.address && mapped.address !== mapped.label &&
      <p className="mt-1 wrap-break-word px-1 text-xs text-muted-foreground">{mapped.address}</p>}
    {lodging && (onTimeChange || lodging.checkInTime || lodging.checkOutTime) &&
      <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-2">
        {timeFields.map(({ key, label }) => onTimeChange ? <label key={key} className="grid min-w-0 gap-1 text-xs text-muted-foreground">
          {label}
          <input type="time" value={lodging[key] ?? ""} onChange={(event) => onTimeChange(key, event.currentTarget.value || undefined)}
            className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-brand" />
        </label> : lodging[key] && <p key={key} className="text-xs text-muted-foreground">
          {label} <time className="block text-sm text-foreground tabular-nums" dateTime={lodging[key]}>{lodging[key]}</time>
        </p>)}
      </div>}
  </div>;
}
