import { useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { PiDotsSixVertical } from "react-icons/pi";
import type { TripStop } from "./trip-point";

type Props = {
  dayNumber: number;
  places: TripStop[];
  onMove?: (id: string, index: number) => void;
  renderPlace: (place: TripStop, dragHandle: ReactNode) => ReactNode;
  renderConnection?: (index: number) => ReactNode;
};

type Drag = { id: string; target: number; mode: "pointer" | "keyboard" };

export function SortableTripPlaces({ dayNumber, places, onMove, renderPlace, renderConnection }: Props) {
  const [drag, setDrag] = useState<Drag>();
  const pointer = useRef<{ id: number; startY: number } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const instructions = useId();
  const dragIndex = drag ? places.findIndex((place) => place.id === drag.id) : -1;

  function boundedTarget(place: TripStop, target: number) {
    const sameTime = (other: TripStop) => other.arrivalTime === place.arrivalTime;
    return Math.max(places.findIndex(sameTime), Math.min(places.findLastIndex(sameTime), target));
  }

  function targetAt(y: number, source: number) {
    const rows = Array.from(list.current?.children ?? []).filter((_, index) => index !== source);
    const index = rows.findIndex((row) => {
      const { top, height } = row.getBoundingClientRect();
      return y < top + height / 2;
    });
    return boundedTarget(places[source], index < 0 ? rows.length : index);
  }

  function startPointer(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || drag || pointer.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id: event.pointerId, startY: event.clientY };
  }

  function movePointer(event: PointerEvent<HTMLButtonElement>, place: TripStop, index: number) {
    if (pointer.current?.id !== event.pointerId) return;
    if (!drag && Math.abs(event.clientY - pointer.current.startY) < 5) return;
    setDrag({ id: place.id, target: targetAt(event.clientY, index), mode: "pointer" });
  }

  function cancelPointer(event: PointerEvent<HTMLButtonElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    setDrag(undefined);
  }

  function dropPointer(event: PointerEvent<HTMLButtonElement>, place: TripStop, index: number) {
    if (pointer.current?.id !== event.pointerId) return;
    if (drag || Math.abs(event.clientY - pointer.current.startY) >= 5) {
      const bounds = list.current?.getBoundingClientRect();
      if (bounds && event.clientX >= bounds.left && event.clientX <= bounds.right) {
        onMove?.(place.id, targetAt(event.clientY, index));
      }
    }
    cancelPointer(event);
  }

  function toggleKeyboard(place: TripStop, index: number) {
    if (drag?.mode === "keyboard" && drag.id === place.id) {
      onMove?.(place.id, drag.target);
      setDrag(undefined);
    } else if (!drag && !pointer.current) {
      setDrag({ id: place.id, target: index, mode: "keyboard" });
    }
  }

  return <>
    {onMove && places.length > 1 && <p id={instructions} className="sr-only">Az azonos idejű vagy idő nélküli helyeket a fogantyúval rendezheted át. Billentyűzettel az Enter vagy a szóköz felveszi és leteszi, a nyilak mozgatják, az Escape megszakítja.</p>}
    <p aria-live="polite" className="sr-only">{drag?.mode === "keyboard" ? `Célpozíció: ${drag.target + 1} / ${places.length}` : ""}</p>
    <ol ref={list} aria-label={`${dayNumber}. nap helyszínei`} className="space-y-2">
      {places.map((place, index) => {
        const insertion = drag?.target === index && index !== dragIndex;
        const sameTime = (other?: TripStop) => other && other.arrivalTime === place.arrivalTime;
        const dragHandle = onMove && (sameTime(places[index - 1]) || sameTime(places[index + 1])) ? (
          <button type="button" aria-label={`${place.label} átrendezése`} aria-describedby={instructions} aria-pressed={drag?.id === place.id}
            title="Húzd a fogantyút az átrendezéshez"
            className="group/grip grid h-10 w-6 shrink-0 touch-none cursor-grab select-none place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-brand active:cursor-grabbing"
            onPointerDown={startPointer} onPointerMove={(event) => movePointer(event, place, index)}
            onPointerUp={(event) => dropPointer(event, place, index)} onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer}
            onClick={(event) => { if (event.detail === 0) toggleKeyboard(place, index); }}
            onKeyDown={(event) => {
              if (drag?.mode !== "keyboard" || drag.id !== place.id) return;
              if (event.key === "Escape") { event.preventDefault(); setDrag(undefined); return; }
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              const delta = event.key === "ArrowUp" ? -1 : 1;
              setDrag({ ...drag, target: boundedTarget(place, drag.target + delta) });
            }}
            onBlur={() => { if (drag?.mode === "keyboard") setDrag(undefined); }}>
            <PiDotsSixVertical aria-hidden="true" className="size-3.5 text-muted-foreground group-hover/grip:text-brand" />
          </button>
        ) : null;
        return <li key={place.id}>
          {index > 0 && renderConnection?.(index)}
          <div className={`relative rounded-xl border border-border bg-background ${drag?.id === place.id ? "border-brand bg-brand/10" : ""}`}>
            {insertion && <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 h-0.5 rounded bg-brand ${index < dragIndex ? "-top-1.5" : "-bottom-1.5"}`} />}
            {renderPlace(place, dragHandle)}
          </div>
        </li>;
      })}
    </ol>
  </>;
}
