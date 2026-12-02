"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { notify } from "@/lib/notifications";
import { isPublicMapToken, mapErrorMessage } from "./map-errors";
import { retrievePlace, suggestPlaces, type PlaceSuggestion } from "./search-api";
import { useSearchPaused } from "./search-cooldown";
import type { MapPoint } from "./types";

type SearchSession = { id: string; startedAt: number; calls: number; results: Map<string, Results> };
type Results = { query: string; items: PlaceSuggestion[]; session: string };
const searchHint = "Város, cím vagy látnivaló · legalább 3 karakter";

type PlaceSearchProps = {
  token: string;
  onSelect: (point: MapPoint) => void;
  label?: string;
  hintAsLabel?: boolean;
  category?: Parameters<typeof suggestPlaces>[5];
  proximity?: MapPoint["coordinates"];
  autoFocus?: boolean;
  compact?: boolean;
  inputVariant?: InputProps["variant"];
  selectedValue?: string;
  onClearSelection?: () => void;
};

export function PlaceSearch({ token, onSelect, label, hintAsLabel, category, proximity, autoFocus, compact, inputVariant, selectedValue, onClearSelection }: PlaceSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const session = useRef<SearchSession | null>(null);
  const pending = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const listId = useId();
  const enabled = isPublicMapToken(token);
  const paused = useSearchPaused();
  const items = open && results?.query === query.trim() ? results.items : [];
  const settlement = category === "settlement";
  const searchStatus = paused ? "A helykeresés átmenetileg szünetel." : busy ? (settlement ? "Települések keresése…" : "Helyek keresése…")
    : results?.query === query.trim() && !items.length && open ? (settlement ? "Nincs ilyen település." : "Nincs találat.") : undefined;
  const hint = searchStatus ?? (hintAsLabel || settlement ? undefined : searchHint);
  const canRetry = enabled && query.trim().length >= 3;

  function cancel() { version.current++; pending.current?.abort(); }
  function change(value: string) {
    const clearsSelection = value === "" && Boolean(selectedValue);
    if (!clearsSelection && value.trim() === query.trim()) { setQuery(value); return; }
    cancel();
    setQuery(value);
    setResults(null);
    setActive(-1);
    setOpen(true);
    setBusy(false);
    if (!value && selectedValue) onClearSelection?.();
  }

  function close() {
    cancel();
    setOpen(false);
    setBusy(false);
    if (onClearSelection) setQuery("");
  }

  const normalizedQuery = query.trim();
  const [longitude, latitude] = proximity ?? [];
  useEffect(() => {
    if (!enabled || !open || normalizedQuery.length < 3) return;
    const controller = new AbortController();
    const requestVersion = ++version.current;
    pending.current = controller;
    const timer = setTimeout(async () => {
      if (!session.current || Date.now() - session.current.startedAt >= 175_000 || session.current.calls >= 49) {
        session.current = { id: crypto.randomUUID(), startedAt: Date.now(), calls: 0, results: new Map() };
      }
      const current = session.current;
      const cached = current.results.get(normalizedQuery);
      if (cached) { setResults(cached); return; }
      current.calls++;
      setBusy(true);
      try {
        const bias = longitude !== undefined && latitude !== undefined ? [longitude, latitude] as MapPoint["coordinates"] : undefined;
        const suggestions = await suggestPlaces(normalizedQuery, token, current.id, controller.signal, bias, category);
        if (!controller.signal.aborted && requestVersion === version.current) {
          const next = { query: normalizedQuery, items: suggestions, session: current.id };
          current.results.set(normalizedQuery, next);
          setResults(next);
        }
      } catch (error) {
        if (!controller.signal.aborted && requestVersion === version.current) notify.error(mapErrorMessage(error), { id: "map-search" });
      } finally {
        if (!controller.signal.aborted && requestVersion === version.current) setBusy(false);
      }
    }, 500);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [normalizedQuery, token, enabled, open, retry, longitude, latitude, category]);
  useEffect(() => () => { pending.current?.abort(); version.current++; }, []);

  async function select(suggestion: PlaceSuggestion) {
    if (!results) return;
    if (session.current?.id !== results.session || Date.now() - session.current.startedAt >= 175_000) {
      cancel(); setResults(null); setActive(-1); setOpen(true); setRetry((value) => value + 1);
      notify.error("A találatok elévültek. Frissítjük a keresést, majd válaszd ki újra a helyet.", { id: "map-search" });
      return;
    }
    cancel();
    const controller = new AbortController();
    const requestVersion = version.current;
    pending.current = controller;
    setBusy(true);
    session.current = null;
    try {
      // Use the exact session that produced this suggestion.
      const point = suggestion.coordinates ? {
        id: `geoapify:${suggestion.place_id}`, label: suggestion.name, coordinates: suggestion.coordinates,
        address: suggestion.full_address ?? suggestion.place_formatted, locality: suggestion.locality, source: "search" as const,
      } : await retrievePlace(suggestion.place_id, token, results.session, controller.signal);
      if (controller.signal.aborted || requestVersion !== version.current) return;
      setQuery(""); setResults(null); setOpen(false); setActive(-1);
      onSelect(point);
    } catch (error) {
      if (!controller.signal.aborted && requestVersion === version.current) notify.error(mapErrorMessage(error), { id: "map-search" });
    } finally {
      if (!controller.signal.aborted && requestVersion === version.current) setBusy(false);
    }
  }

  return <div className="relative" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <Input ref={inputRef} autoFocus={autoFocus} type="search" variant={inputVariant} label={hintAsLabel ? searchHint : label} value={query || selectedValue || ""} maxLength={256} disabled={(!enabled && !selectedValue) || paused} role="combobox" aria-autocomplete="list"
      onClear={inputVariant === "lodging" ? () => { inputRef.current?.focus(); change(""); } : undefined}
      aria-expanded={items.length > 0} aria-controls={listId} aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
      aria-describedby={hint ? `${listId}-hint` : undefined} onChange={(event) => change(event.target.value)}
      onFocus={() => setOpen(true)} onKeyDown={(event) => {
        if (event.key === "Escape" && open) { event.preventDefault(); close(); }
        if (event.key === "ArrowDown" && items.length) { event.preventDefault(); setActive((index) => (index + 1) % items.length); }
        if (event.key === "ArrowUp" && items.length) { event.preventDefault(); setActive((index) => (index <= 0 ? items.length - 1 : index - 1)); }
        if (event.key === "Enter") { event.preventDefault(); if (items[active] && !busy) void select(items[active]); }
      }} />
    <div className={(compact && !query) || (!hint && !canRetry) ? "sr-only" : "mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground"}>
      <p id={`${listId}-hint`} role="status">{hint}</p>
      {canRetry && <button type="button" disabled={paused || busy} className="shrink-0 rounded px-1 py-2 text-brand focus-visible:outline-2" onClick={() => { cancel(); session.current?.results.delete(normalizedQuery); setOpen(true); setRetry((value) => value + 1); }}>Újra</button>}
    </div>
    {items.length > 0 && <div className="absolute inset-x-0 top-14 z-20 overflow-hidden rounded-2xl border border-border bg-surface p-1 shadow-xl">
      <ul id={listId} role="listbox" aria-label={settlement ? "Talált települések" : "Talált helyek"}>
      {items.map((item, index) => <li id={`${listId}-${index}`} role="option" aria-selected={active === index} key={item.place_id}
        className={`rounded-xl ${active === index ? "bg-brand/10" : ""}`}>
        <button type="button" tabIndex={-1} disabled={busy} onMouseDown={(event) => event.preventDefault()} onClick={() => void select(item)}
          className="w-full rounded-xl p-3 text-left hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50">
          <span className="block text-sm font-medium">{item.name}</span><span className="block text-xs text-muted-foreground">{item.full_address ?? item.place_formatted}</span>
        </button>
      </li>)}
      </ul>
      <p className="px-3 py-2 text-xs text-muted-foreground"><a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Powered by Geoapify</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></p>
    </div>}
  </div>;
}
