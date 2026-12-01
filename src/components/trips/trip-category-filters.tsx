import { useState } from "react";
import { HiOutlineBuildingLibrary, HiOutlineBuildingOffice2, HiOutlineEllipsisHorizontal, HiOutlineMapPin, HiOutlineSquares2X2 } from "react-icons/hi2";
import { PiCoffee, PiForkKnife, PiTree } from "react-icons/pi";
import { mapPlaceCategories, type MapPlaceCategory } from "@/components/maps/map-poi";

const quickFilters = [
  { id: "", Icon: HiOutlineSquares2X2 },
  { id: "tourist_attraction", Icon: HiOutlineMapPin },
  { id: "museum", Icon: HiOutlineBuildingLibrary },
  { id: "restaurant", Icon: PiForkKnife },
  { id: "coffee_shop", Icon: PiCoffee },
  { id: "park", Icon: PiTree },
  { id: "lodging", Icon: HiOutlineBuildingOffice2 },
] as const;

function filterClass(selected: boolean) {
  return `flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-brand ${selected
    ? "border-transparent bg-action text-white" : "border-border/80 bg-surface-alt/55 text-foreground hover:bg-surface-alt"}`;
}

export function TripCategoryFilters({ selected, onSelect }: {
  selected?: MapPlaceCategory; onSelect: (value: MapPlaceCategory | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const customSelected = selected && !quickFilters.some(({ id }) => id === selected) ? selected : undefined;

  return <div className="space-y-2">
    <div role="group" aria-label="Térképes kategóriák" className="flex flex-wrap gap-1.5">
      {quickFilters.map(({ id, Icon }) => {
        const active = (selected ?? "") === id;
        return <button key={id} type="button" aria-pressed={active} className={filterClass(active)}
          onClick={() => { onSelect(id || undefined); setOpen(false); }}>
          <Icon aria-hidden="true" className="size-4 shrink-0" />{id ? mapPlaceCategories[id].label : "Összes"}
        </button>;
      })}
      <button type="button" aria-expanded={open} className={filterClass(Boolean(customSelected))}
        onClick={() => setOpen((value) => !value)}>
        <HiOutlineEllipsisHorizontal aria-hidden="true" className="size-4 shrink-0" />
        {customSelected ? mapPlaceCategories[customSelected].label : "Továbbiak"}
      </button>
    </div>
    {open && <div className="rounded-xl border border-border/80 bg-background/60 p-2.5">
      <label className="flex flex-wrap items-center gap-2 text-xs font-medium">
        Kategória
        <select value={selected ?? ""} className="h-10 min-w-0 flex-1 basis-40 rounded-lg border border-border bg-surface px-2 text-sm"
          onChange={(event) => {
            const id = event.target.value;
            onSelect(Object.hasOwn(mapPlaceCategories, id) ? id as MapPlaceCategory : undefined);
            setOpen(false);
          }}>
          <option value="">Összes</option>
          {Object.entries(mapPlaceCategories).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    </div>}
  </div>;
}
