import { HiOutlineArrowRightOnRectangle, HiOutlineKey } from "react-icons/hi2";
import type { ReactNode } from "react";
import type { MapPoint } from "@/components/maps/types";
import type { TripLodgingTimes, TripRouteMode, TripTravel, TripTravelLeg } from "@/lib/api";
import { TripDayPlaces } from "./trip-day-places";
import type { TripAttachmentScope } from "./trip-stop-attachments";
import { AgendaLayout } from "./agenda-layout";
import type { TripDateRange } from "./trip-calendar";
import type { GetPlaceDetails } from "@/components/maps/use-place-details";
import { TripTravelLegFields } from "./trip-travel-leg";
import type { TripStop } from "./trip-point";

type Props = {
  range?: TripDateRange;
  activeDay?: number;
  places: TripStop[];
  travel: TripTravel;
  lodgingTimes?: TripLodgingTimes;
  onTravelChange?: (kind: keyof TripTravel, value?: TripTravelLeg) => void;
  onDay: (day: number) => void;
  onSelect: (place: MapPoint) => void;
  onRemove?: (place: MapPoint) => void;
  onMove?: (id: string, index: number) => void;
  onStopTimeChange?: (id: string, time?: string) => void;
  getPlaceInfo: GetPlaceDetails;
  attachmentScope?: TripAttachmentScope;
  travelAttachment?: (kind: keyof TripTravel) => ReactNode;
  routeMode?: TripRouteMode;
  onRouteModeChange?: (id: string, mode: TripRouteMode) => void;
};

export function TripAgenda({ range, activeDay, places, travel, lodgingTimes, onTravelChange, onDay, onSelect, onRemove, onMove, onStopTimeChange, getPlaceInfo, attachmentScope, travelAttachment, routeMode, onRouteModeChange }: Props) {
  const dayNumber = range && activeDay !== undefined ? activeDay - range.start + 1 : 0;
  return <AgendaLayout range={range} activeDay={activeDay} onDay={onDay}>
    {range && activeDay !== undefined && <>
      {activeDay === range.start && <TripTravelLegFields kind="arrival" value={travel.arrival}
        onChange={onTravelChange && ((value) => onTravelChange("arrival", value))} attachment={travelAttachment?.("arrival")} />}
      {activeDay === range.start && lodgingTimes?.checkInTime && <LodgingTime time={lodgingTimes.checkInTime} kind="checkInTime" />}
      {activeDay === range.end && lodgingTimes?.checkOutTime && <LodgingTime time={lodgingTimes.checkOutTime} kind="checkOutTime" />}
      {places.length ? <TripDayPlaces key={activeDay} dayNumber={dayNumber} places={places}
        routeMode={routeMode} onRouteModeChange={onRouteModeChange}
        onSelect={onSelect} onRemove={onRemove} onMove={onMove} onStopTimeChange={onStopTimeChange} getPlaceInfo={getPlaceInfo} attachmentScope={attachmentScope} />
        : <p className="text-sm text-muted-foreground">{onMove ? "Válassz egy helyet a térképen vagy a keresőből, majd add hozzá ehhez a naphoz." : "Ehhez a naphoz még nincs mentett program."}</p>}
      {activeDay === range.end && <TripTravelLegFields kind="departure" value={travel.departure}
        onChange={onTravelChange && ((value) => onTravelChange("departure", value))} attachment={travelAttachment?.("departure")} />}
    </>}
  </AgendaLayout>;
}

function LodgingTime({ kind, time }: { kind: keyof TripLodgingTimes; time: string }) {
  const checkIn = kind === "checkInTime";
  const Icon = checkIn ? HiOutlineKey : HiOutlineArrowRightOnRectangle;
  return <p className="flex min-w-0 items-center gap-1.5 rounded-xl border border-border/70 bg-surface p-2 text-xs font-semibold">
    <Icon aria-hidden="true" className="size-4 shrink-0 text-brand" />
    <span className="flex-1">{checkIn ? "Szállás elfoglalása" : "Szállás elhagyása"}</span>
    <span className="shrink-0 text-muted-foreground">{checkIn ? "ettől" : "eddig"} <time dateTime={time}>{time}</time></span>
  </p>;
}
