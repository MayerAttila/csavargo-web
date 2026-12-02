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

type Props = {
  dayNumber: number;
  places: TripStop[];
  onMove?: (id: string, index: number) => void;
  onStopTimeChange?: (id: string, time?: string) => void;
  onSelect: (point: MapPoint) => void;
  onRemove?: (point: MapPoint) => void;
  getPlaceInfo: GetPlaceDetails;
  attachmentScope?: TripAttachmentScope;
};

export function TripDayPlaces({ dayNumber, places, onMove, onStopTimeChange, onSelect, onRemove, getPlaceInfo, attachmentScope }: Props) {
  const [expandedId, setExpandedId] = useState<string>();

  function toggleDetails(point: MapPoint) {
    if (expandedId === point.id) { setExpandedId(undefined); return; }
    setExpandedId(point.id);
    onSelect(point);
  }

  return <SortableTripPlaces dayNumber={dayNumber} places={places} onMove={onMove}
    renderPlace={(place, dragHandle) => {
      const expanded = expandedId === place.id;
      const info = expanded ? getPlaceInfo(place) : undefined;
      return <TripPlaceRow label={place.label} expanded={expanded} dragHandle={dragHandle}
        arrivalTime={place.arrivalTime} onTimeChange={onStopTimeChange && ((time) => onStopTimeChange(place.id, time))}
        attachments={attachmentScope && <TripStopAttachments scope={attachmentScope} stopId={place.id} label={place.label} />}
        onToggle={() => toggleDetails(place)}
        onRemove={onRemove ? () => { if (expanded) setExpandedId(undefined); onRemove(place); } : undefined}
        summary={info && <TripPlaceSummary point={info.point} />}
        details={info && <PlaceInfoPanel {...info} layout="grid" autoLoad />} />;
    }} />;
}
