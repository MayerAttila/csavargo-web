import { useState } from "react";
import { HiOutlineCheck, HiOutlineMapPin, HiOutlinePlus } from "react-icons/hi2";
import { MapCanvas } from "@/components/maps/map-canvas";
import { isPublicMapToken } from "@/components/maps/map-errors";
import type { MapPlaceCategory } from "@/components/maps/map-poi";
import { PlaceInfoPanel } from "@/components/maps/place-info";
import { PlaceSearch } from "@/components/maps/place-search";
import type { MapCameraCommand, MapPoint } from "@/components/maps/types";
import { TripCategoryFilters } from "./trip-category-filters";
import { TripPlaceSummary } from "./trip-place-summary";
import type { PlaceDetails } from "@/components/maps/use-place-details";

type Props = {
  token: string;
  points: MapPoint[];
  lodging?: MapPoint;
  candidate?: PlaceDetails;
  selectedId?: string;
  camera?: MapCameraCommand;
  onLodgingPick?: (point: MapPoint) => void;
  onCancelLodgingPick: () => void;
  onSelect: (point: MapPoint) => void;
  onAdd?: () => void;
};

const emptyPoints: MapPoint[] = [];

export function TripPlaceWorkspace({ token, points, lodging, candidate, selectedId, camera,
  onLodgingPick, onCancelLodgingPick, onSelect, onAdd }: Props) {
  const [category, setCategory] = useState<MapPlaceCategory>();
  const showFilters = isPublicMapToken(token);
  const mapCategory = onLodgingPick ? "lodging" : category;
  const mapPoints = onLodgingPick ? emptyPoints : points;
  const selectOnMap = onLodgingPick ?? onSelect;

  return <section aria-label="Helyek kiválasztása" className="min-w-0 space-y-3 rounded-2xl border border-border/80 bg-surface p-3 shadow-sm sm:p-4">
    <PlaceSearch token={token} onSelect={onSelect} hintAsLabel />
    {showFilters && <fieldset disabled={Boolean(onLodgingPick)} className="min-w-0">
      <TripCategoryFilters selected={mapCategory} onSelect={setCategory} />
    </fieldset>}
    {onLodgingPick && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand/10 px-3 py-2 text-sm">
      <p role="status">Kattints a szállásra vagy a helyére a térképen.</p>
      <button type="button" onClick={onCancelLodgingPick}
        className="rounded-lg px-2 py-1 font-medium hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand">Mégse</button>
    </div>}
    <MapCanvas token={token} points={mapPoints} lodging={lodging} selectedId={selectedId} cameraCommand={camera}
      onSelect={(id) => { const point = points.find((item) => item.id === id); if (point) selectOnMap(point); }}
      onPlaceSelect={selectOnMap}
      onMapClick={onLodgingPick ? ([longitude, latitude]) => {
        const lng = longitude >= -180 && longitude <= 180 ? longitude : ((longitude + 180) % 360 + 360) % 360 - 180;
        onLodgingPick({
          id: `lodging:${lng},${latitude}`, label: "Térképen megjelölt szállás", coordinates: [lng, latitude],
        });
      } : undefined}
      placeCategory={mapCategory}
      missingTokenHint="Az úti cél és a látnivalók kereséséhez be kell állítani a térképszolgáltatást."
      className="h-[46svh] min-h-72 lg:h-[clamp(24rem,55svh,44rem)]" />
    {(points.some(({ id }) => id.startsWith("geoapify:")) || candidate?.point.id.startsWith("geoapify:")) &&
      <p className="text-xs text-muted-foreground"><a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Powered by Geoapify</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></p>}
    {candidate && <section aria-label="Kiválasztott hely" className="space-y-3 rounded-xl border border-border/80 bg-surface-alt/50 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl border border-brand/20 bg-brand/12 text-brand">
          <HiOutlineMapPin className="size-6" />
        </span>
        <div className="min-w-0 flex-[1_1_10rem]">
          <h2 className="wrap-break-word text-base font-semibold tracking-tight">{candidate.point.label}</h2>
          <TripPlaceSummary point={candidate.point} />
        </div>
        {onAdd && <button type="button" onClick={onAdd} disabled={Boolean(selectedId)}
          className="flex min-h-10 items-center gap-1.5 rounded-xl bg-action px-3 text-xs font-semibold text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:bg-surface-alt disabled:text-muted-foreground">
          {selectedId ? <><HiOutlineCheck aria-hidden="true" className="size-4" /> A napi programban szerepel</>
            : <><HiOutlinePlus aria-hidden="true" className="size-4" /> Hozzáadás ehhez a naphoz</>}
        </button>}
      </div>
      <PlaceInfoPanel {...candidate} layout="grid" className="border-t border-border/70 pt-3" autoLoad />
    </section>}
  </section>;
}
