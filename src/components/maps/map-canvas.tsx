"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { MapRenderPolicy } from "./map-render-policy";
import { useTheme } from "next-themes";
import type { Map as LibreMap, Marker, MapMouseEvent, ErrorEvent, LayerSpecification, SymbolLayerSpecification, TransformStyleFunction } from "maplibre-gl";
import { HiOutlineMap } from "react-icons/hi2";
import { notify } from "@/lib/notifications";
import { isPublicMapToken, mapErrorMessage, WEBGL_ERROR } from "./map-errors";
import { MAP_PLACE_DETAIL_ZOOM, placeLayerFilter, pointFromMapFeature, sameMapPlace, type MapPlaceCategory } from "./map-poi";
import { BUDAPEST_VIEW, PLACE_OVERVIEW_ZOOM, type Coordinates, type MapBasemap, type MapCameraCommand, type MapPoint, type MapView } from "./types";

export type MapCanvasProps = {
  points: MapPoint[];
  lodging?: MapPoint;
  selectedId?: string;
  onSelect: (id: string) => void;
  onMapClick?: (coordinates: Coordinates) => void;
  onPlaceSelect?: (point: MapPoint) => void;
  placeCategory?: MapPlaceCategory;
  initialView?: MapView;
  basemap?: MapBasemap;
  cameraCommand?: MapCameraCommand;
  className?: string;
  token?: string;
  missingTokenHint?: string;
};
function mapStyle(basemap: MapBasemap, dark: boolean, key: string) {
  const style = basemap === "contrast" ? (dark ? "dark-matter-purple-roads" : "positron") : "osm-bright";
  return `https://maps.geoapify.com/v1/styles/${style}/style.json?apiKey=${encodeURIComponent(key)}`;
}

function isPlaceLayer(layer: LayerSpecification): layer is SymbolLayerSpecification {
  return layer.type === "symbol" && (layer["source-layer"] === "poi" || layer["source-layer"] === "poi_label");
}

const geoapifyAttribution = '<a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Powered by Geoapify</a>';

function bedIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "size-4");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 15h18M5 10V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3m-7-5v5");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

export function MapCanvas({ points, lodging, selectedId, onSelect, onMapClick, onPlaceSelect, placeCategory, initialView = BUDAPEST_VIEW, basemap = "standard", cameraCommand,
  className = "", token = process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY ?? "", missingTokenHint }: MapCanvasProps) {
  const allowRender = useContext(MapRenderPolicy);
  const [visible, setVisible] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LibreMap | null>(null);
  const engine = useRef<typeof import("maplibre-gl") | null>(null);
  const appliedStyle = useRef<string | null>(null);
  const placeLayers = useRef<SymbolLayerSpecification[]>([]);
  const markerEntries = useRef<{ marker: Marker; dispose: () => void }[]>([]);
  const { resolvedTheme } = useTheme();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ onSelect, onMapClick, onPlaceSelect, placeCategory, initialView, basemap, dark: resolvedTheme === "dark" });
  useEffect(() => { latest.current = { onSelect, onMapClick, onPlaceSelect, placeCategory, initialView, basemap, dark: resolvedTheme === "dark" }; });

  useEffect(() => {
    const host = container.current;
    if (visible || !allowRender || !host || !isPublicMapToken(token)) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(timer);
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) setVisible(true);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [visible, token, allowRender]);

  useEffect(() => {
    if (!visible || !allowRender || !isPublicMapToken(token)) return;
    let cancelled = false;
    let instance: LibreMap | undefined;
    let observer: ResizeObserver | undefined;
    const disposers: (() => void)[] = [];
    void (async () => {
      setStatus("loading");
      try {
        const maplibre = await import("maplibre-gl");
        if (cancelled || !container.current) return;
        maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
        const props = latest.current;
        const style = mapStyle(props.basemap, props.dark, token);
        const transformStyle: TransformStyleFunction = (_previous, next) => {
          placeLayers.current = [];
          const category = latest.current.placeCategory;
          return { ...next, layers: next.layers.map((layer) => {
            if (!isPlaceLayer(layer)) return layer;
            const original = layer.id === "poi-level-1" ? { ...layer, minzoom: PLACE_OVERVIEW_ZOOM } : layer;
            placeLayers.current.push({ ...original });
            return category ? { ...original, filter: placeLayerFilter(original, category),
              minzoom: Math.min(original.minzoom ?? 0, MAP_PLACE_DETAIL_ZOOM) } : original;
          }) };
        };
        instance = new maplibre.Map({ container: container.current, style, transformStyle,
          center: props.initialView.center, zoom: props.initialView.zoom, pitch: 0, maxPitch: 0, bearing: 0,
          dragRotate: false, pitchWithRotate: false, touchPitch: false,
          attributionControl: { customAttribution: geoapifyAttribution },
          locale: { "NavigationControl.ZoomIn": "Nagyítás", "NavigationControl.ZoomOut": "Kicsinyítés", "AttributionControl.ToggleAttribution": "Források megjelenítése" } });
        map.current = instance;
        engine.current = maplibre;
        appliedStyle.current = style;
        instance.touchZoomRotate.disableRotation();
        instance.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        const poiAt = (event: MapMouseEvent): MapPoint | null => {
          if (!instance?.isStyleLoaded()) return null;
          const layers = (instance.getStyle()?.layers ?? []).filter(isPlaceLayer).map(({ id }) => id);
          if (!layers.length) return null;
          const features = instance.queryRenderedFeatures(event.point, { layers });
          for (const feature of features) { const point = pointFromMapFeature(feature); if (point) return point; }
          return null;
        };
        const click = (event: MapMouseEvent) => {
          if (!instance?.isStyleLoaded()) return;
          const place = poiAt(event);
          if (place) { latest.current.onPlaceSelect?.(place); return; }
          latest.current.onMapClick?.([event.lngLat.lng, event.lngLat.lat]);
        };
        const hover = (event: MapMouseEvent) => { if (instance) instance.getCanvas().style.cursor = poiAt(event) ? "pointer" : ""; };
        const leave = () => { if (instance) instance.getCanvas().style.cursor = ""; };
        const ready = () => { if (!cancelled) setStatus("ready"); };
        const error = (event: ErrorEvent) => {
          if (cancelled) return;
          notify.error(mapErrorMessage(event.error), { id: "map-canvas" });
          setStatus("error");
        };
        instance.on("click", click); instance.on("load", ready); instance.on("error", error);
        instance.on("mousemove", hover); instance.on("mouseout", leave);
        disposers.push(() => { instance?.off("mousemove", hover); instance?.off("mouseout", leave); });
        disposers.push(() => { instance?.off("click", click); instance?.off("load", ready); instance?.off("error", error); });
        observer = new ResizeObserver(() => instance?.resize()); observer.observe(container.current);
        const canvas = instance.getCanvas();
        const lost = (event: Event) => {
          event.preventDefault();
          notify.error(WEBGL_ERROR, { id: "map-canvas" });
          setStatus("error");
        };
        canvas.addEventListener("webglcontextlost", lost);
        disposers.push(() => canvas.removeEventListener("webglcontextlost", lost));
      } catch {
        if (!cancelled) { notify.error(WEBGL_ERROR, { id: "map-canvas" }); setStatus("error"); }
      }
    })();
    return () => {
      cancelled = true; observer?.disconnect(); disposers.forEach((dispose) => dispose());
      markerEntries.current.forEach(({ marker, dispose }) => { dispose(); marker.remove(); }); markerEntries.current = [];
      instance?.remove(); map.current = null; engine.current = null; placeLayers.current = [];
    };
  }, [token, attempt, visible, allowRender]);

  useEffect(() => {
    const instance = map.current;
    const maplibre = engine.current;
    if (!instance || !maplibre || status !== "ready") return;
    markerEntries.current.forEach(({ marker, dispose }) => { dispose(); marker.remove(); });
    markerEntries.current = points.map((point, index) => {
      const button = document.createElement("button");
      button.type = "button"; button.setAttribute("aria-label", `Hely kiválasztása: ${point.label}`);
      button.setAttribute("aria-pressed", String(point.id === selectedId)); button.title = point.label;
      button.textContent = String(index + 1);
      button.className = `z-20 flex size-9 items-center justify-center rounded-full border-2 border-white text-sm font-bold shadow-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand motion-safe:transition-colors ${point.id === selectedId ? "bg-brand text-white ring-4 ring-brand/30" : "bg-surface text-foreground"}`;
      const click = (event: MouseEvent) => { event.stopPropagation(); latest.current.onSelect(point.id); };
      button.addEventListener("click", click);
      const marker = new maplibre.Marker({ element: button }).setLngLat(point.coordinates).addTo(instance);
      return { marker, dispose: () => button.removeEventListener("click", click) };
    });
  }, [points, selectedId, status, attempt]);

  useEffect(() => {
    const instance = map.current;
    const maplibre = engine.current;
    if (!instance || !maplibre || status !== "ready" || !lodging) return;
    const element = document.createElement("div");
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", `Szállás: ${lodging.label}`);
    element.className = "grid size-8 place-items-center rounded-full border-2 border-white bg-violet-700 text-white shadow-lg";
    element.style.pointerEvents = "none";
    element.append(bedIcon());
    const offset: [number, number] = points.some((point) => sameMapPlace(point, lodging)) ? [0, -18] : [0, 0];
    const marker = new maplibre.Marker({ element, anchor: "bottom", offset }).setLngLat(lodging.coordinates).addTo(instance);
    return () => { marker.remove(); };
  }, [lodging, points, status, attempt]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || status !== "ready") return;
    const style = mapStyle(basemap, resolvedTheme === "dark", token);
    if (appliedStyle.current !== style) {
      appliedStyle.current = style;
      instance.setStyle(style);
    }
  }, [basemap, resolvedTheme, status, token]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || status !== "ready") return;
    const activeLayers = instance.getStyle()?.layers ?? [];
    for (const layer of placeLayers.current) {
      const current = activeLayers.find(({ id }) => id === layer.id);
      if (!current) continue;
      const nextFilter = placeLayerFilter(layer, placeCategory);
      const minzoom = placeCategory ? Math.min(layer.minzoom ?? 0, MAP_PLACE_DETAIL_ZOOM) : layer.minzoom ?? 0;
      if (JSON.stringify(instance.getFilter(layer.id)) !== JSON.stringify(nextFilter)) {
        instance.setFilter(layer.id, nextFilter ?? null);
      }
      if ((current.minzoom ?? 0) !== minzoom) {
        instance.setLayerZoomRange(layer.id, minzoom, layer.maxzoom ?? 24);
      }
    }
    if (placeCategory && instance.getZoom() < MAP_PLACE_DETAIL_ZOOM) {
      instance.zoomTo(MAP_PLACE_DETAIL_ZOOM, { duration: 0 });
    }
  }, [status, placeCategory]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || status !== "ready" || !cameraCommand) return;
    const duration = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : 700;
    if (cameraCommand.type === "view") instance.flyTo({ center: cameraCommand.view.center, zoom: cameraCommand.view.zoom, duration });
    else if (cameraCommand.coordinates.length === 1) instance.flyTo({ center: cameraCommand.coordinates[0], zoom: 14, duration });
    else if (cameraCommand.coordinates.length > 1) {
      const coordinates = cameraCommand.coordinates;
      instance.fitBounds([[Math.min(...coordinates.map(([lng]) => lng)), Math.min(...coordinates.map(([, lat]) => lat))],
        [Math.max(...coordinates.map(([lng]) => lng)), Math.max(...coordinates.map(([, lat]) => lat))]], { padding: 65, maxZoom: 15, duration });
    }
  }, [cameraCommand, status]);

  const missing = !token;
  const invalid = Boolean(token) && !isPublicMapToken(token);
  useEffect(() => { if (invalid) notify.error(mapErrorMessage({ status: 401 }), { id: "map-canvas" }); }, [invalid]);
  return <section aria-label="Interaktív térkép" className={`relative isolate overflow-hidden rounded-2xl border border-border bg-surface-alt ${className}`}>
    <div ref={container} className="h-full w-full" />
    {(!allowRender || missing || invalid || status !== "ready") && <div className="absolute inset-0 z-10 flex items-center justify-center bg-surface/95 p-6 text-center">
      <div className="max-w-sm"><HiOutlineMap aria-hidden="true" className="mx-auto mb-4 size-10 text-brand" />
        <p role="status" className="font-semibold">{!allowRender ? "A térkép átmenetileg szünetel" : missing ? "A térkép beállításra vár" : invalid || status === "error" ? "A térkép nem tölthető be" : "Térkép betöltése…"}</p>
        <p className="mt-2 text-sm text-muted-foreground">{!allowRender ? "A mentett helyeket listanézetben továbbra is megnyithatod." : missing ? missingTokenHint ?? "A térkép és a helykeresés a szolgáltatás beállítása után lesz elérhető. A mintapontokat addig is megnézheted." : invalid || status === "error" ? "Ellenőrizd a kapcsolatot és a térképszolgáltatás beállításait." : "Egy pillanat, és indulhat a felfedezés."}</p>
        {allowRender && !missing && !invalid && status === "error" && <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Újrapróbálás</button>}
      </div>
    </div>}
  </section>;
}
