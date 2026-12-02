"use client";

import { useState } from "react";
import { PlaceInfoPanel } from "@/components/maps/place-info";
import type { MapPoint } from "@/components/maps/types";
import { SortableTripPlaces } from "./sortable-trip-places";
import { TripPlaceRow } from "./trip-place-row";
import { TripPlaceSummary } from "./trip-place-summary";
import type { GetPlaceDetails } from "@/components/maps/use-place-details";
import { TripStopAttachments, type TripAttachmentScope } from "./trip-stop-attachments";
import type { TripStop } from "./trip-point";
import type { TripRouteMode } from "@/lib/api";
import { TripRouteConnection, useTripDayRoute } from "./trip-day-routing";

type Props = {
  dayNumber: number;
  places: TripStop[];
  onMove?: (id: string, index: number) => void;
  onStopTimeChange?: (id: string, time?: string) => void;
  onSelect: (point: MapPoint) => void;
  onRemove?: (point: MapPoint) => void;
  getPlaceInfo: GetPlaceDetails;
  attachmentScope?: TripAttachmentScope;
  routeMode?: TripRouteMode;
  onRouteModeChange?: (id: string, mode: TripRouteMode) => void;
};

export function TripDayPlaces({ dayNumber, places, onMove, onStopTimeChange, onSelect, onRemove, getPlaceInfo, attachmentScope,
  routeMode = "walk", onRouteModeChange }: Props) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const route = useTripDayRoute(places, routeMode);
  const { legs, error, retry } = route;

  function toggleDetails(point: MapPoint) {
    const expanded = expandedIds.has(point.id);
    setExpandedIds((current) => {
      const next = new Set(current);
      if (expanded) next.delete(point.id);
      else next.add(point.id);
      return next;
    });
    if (!expanded) onSelect(point);
  }

  return <>
    <SortableTripPlaces dayNumber={dayNumber} places={places} onMove={onMove}
    renderConnection={(index) => {
      const to = places[index];
      return <TripRouteConnection leg={legs[index - 1]} mode={to.incomingMode ?? routeMode} from={places[index - 1]} to={to}
        unavailable={Boolean(error)} onModeChange={onRouteModeChange && ((mode) => onRouteModeChange(to.id, mode))} />;
    }}
    renderPlace={(place, dragHandle) => {
      const expanded = expandedIds.has(place.id);
      const info = expanded ? getPlaceInfo(place) : undefined;
      return <TripPlaceRow label={place.label} expanded={expanded} dragHandle={dragHandle}
        arrivalTime={place.arrivalTime} onTimeChange={onStopTimeChange && ((time) => onStopTimeChange(place.id, time))}
        attachments={attachmentScope && <TripStopAttachments scope={attachmentScope} stopId={place.id} label={place.label} />}
        onToggle={() => toggleDetails(place)}
        onRemove={onRemove ? () => { if (expanded) toggleDetails(place); onRemove(place); } : undefined}
        summary={info && <TripPlaceSummary point={info.point} />}
        details={info && <PlaceInfoPanel {...info} layout="grid" autoLoad />} />;
    }} />
    {error && <div className="flex flex-wrap items-center gap-2 text-xs">
      <p role="alert" className="text-muted-foreground">{error}</p>
      <button type="button" className="rounded font-semibold text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand" onClick={retry}>Újrapróbálás</button>
    </div>}
    {legs.some(Boolean) && <p className="text-xs text-muted-foreground"><a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by Geoapify</a>
      {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="hover:underline">© OpenStreetMap contributors</a></p>}
  </>;
}
