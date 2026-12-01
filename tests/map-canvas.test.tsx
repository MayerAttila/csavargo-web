import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FilterSpecification, StyleSpecification, TransformStyleFunction } from "maplibre-gl";
import { MapCanvas } from "@/components/maps/map-canvas";
import type { MapPoint } from "@/components/maps/types";

const mock = vi.hoisted(() => ({ theme: "light", supported: true, instances: [] as FakeMap[], markers: [] as FakeMarker[], observers: [] as { disconnect: ReturnType<typeof vi.fn>; callback: () => void }[], error: vi.fn() }));
const poiFilter: FilterSpecification = [">=", "rank", 25];
const fixtureStyle: StyleSpecification = {
  version: 8,
  sources: { default: { type: "vector", tiles: [] } },
  layers: [
    { id: "poi-label", type: "symbol", source: "default", "source-layer": "poi_label", minzoom: 16, filter: poiFilter },
    { id: "road-label", type: "symbol", source: "default", "source-layer": "road" },
  ],
};
class FakeMap {
  events = new Map<string, Set<(event?: unknown) => void>>();
  canvas = document.createElement("canvas");
  touchZoomRotate = { disableRotation: vi.fn() };
  resize = vi.fn(); remove = vi.fn(); addControl = vi.fn(); flyTo = vi.fn(); fitBounds = vi.fn(); setStyle = vi.fn();
  getZoom = () => 11;
  zoomTo = vi.fn();
  isStyleLoaded = () => true;
  style: StyleSpecification;
  setFilter = vi.fn((id: string, filter: FilterSpecification | null) => {
    const layer = this.style.layers.find((item) => item.id === id);
    if (layer && layer.type === "symbol") layer.filter = filter ?? undefined;
  });
  getFilter = (id: string) => {
    const layer = this.style.layers.find((item) => item.id === id);
    return layer?.type === "symbol" ? layer.filter : undefined;
  };
  setLayerZoomRange = vi.fn((id: string, minzoom: number) => {
    const layer = this.style.layers.find((item) => item.id === id);
    if (layer) layer.minzoom = minzoom;
  });
  constructor(public options: Record<string, unknown>) {
    if (!mock.supported) throw Error("No WebGL");
    const transform = options.transformStyle as TransformStyleFunction;
    this.style = transform(undefined, structuredClone(fixtureStyle));
    mock.instances.push(this);
  }
  on(name: string, handler: (event?: unknown) => void) { if (!this.events.has(name)) this.events.set(name, new Set()); this.events.get(name)!.add(handler); }
  off(name: string, handler: (event?: unknown) => void) { this.events.get(name)?.delete(handler); }
  emit(name: string, event?: unknown) { this.events.get(name)?.forEach((handler) => handler(event)); }
  getCanvas() { return this.canvas; }
  queryRenderedFeatures = vi.fn().mockReturnValue([]);
  getStyle = () => this.style;
}
class FakeMarker {
  remove = vi.fn(() => this.element.remove());
  coordinates?: number[];
  constructor(public options: { element: HTMLElement }) { mock.markers.push(this); }
  get element() { return this.options.element; }
  setLngLat(coordinates: number[]) { this.coordinates = coordinates; return this; }
  addTo(map: FakeMap) { (map.options.container as HTMLElement).append(this.element); return this; }
}
vi.mock("maplibre-gl", () => ({ Map: FakeMap, Marker: FakeMarker, NavigationControl: class {}, setWorkerUrl: vi.fn() }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: mock.theme }) }));
vi.mock("@/lib/notifications", () => ({ notify: { error: mock.error } }));
const points: MapPoint[] = [{ id: "p1", label: "Országház", coordinates: [19.045, 47.507] }, { id: "p2", label: "Másik pont", coordinates: [19.077, 47.514] }];
beforeEach(() => {
  mock.instances = []; mock.markers = []; mock.observers = []; mock.theme = "light"; mock.supported = true; mock.error.mockClear();
  vi.stubGlobal("ResizeObserver", class {
    disconnect = vi.fn(); observe = vi.fn();
    constructor(callback: () => void) { mock.observers.push({ callback, disconnect: this.disconnect }); }
  });
});
async function loaded(expectedInstances = 1) {
  await waitFor(() => expect(mock.instances).toHaveLength(expectedInstances));
  await act(async () => { mock.instances.at(-1)!.emit("load"); });
  await waitFor(() => expect(screen.getByRole("button", { name: "Hely kiválasztása: Országház" })).toBeInTheDocument());
  return mock.instances.at(-1)!;
}
describe("V19/V21: reusable MapCanvas", () => {
  it("initializes only when visible and retains the instance when hidden again", async () => {
    let onIntersection!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      observe = vi.fn();
      disconnect = disconnect;
      constructor(callback: IntersectionObserverCallback) { onIntersection = callback; }
    });
    const props = { token: "test-key", points, onSelect: vi.fn() };
    const { rerender } = render(<div hidden><MapCanvas {...props} /></div>);
    act(() => onIntersection([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(mock.instances).toHaveLength(0);
    rerender(<div><MapCanvas {...props} /></div>);
    act(() => onIntersection([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    await loaded();
    rerender(<div hidden><MapCanvas {...props} /></div>);
    rerender(<div><MapCanvas {...props} /></div>);
    expect(mock.instances).toHaveLength(1);
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("renders lodging separately from numbered stops and removes the marker with the lodging", async () => {
    const lodging = { id: "hotel", label: "Hotel", coordinates: [19.05, 47.5] } satisfies MapPoint;
    const props = { token: "test-key", points, onSelect: vi.fn() };
    const { rerender } = render(<MapCanvas {...props} lodging={lodging} />);
    await loaded();
    const marker = screen.getByRole("img", { name: "Szállás: Hotel" });
    expect(mock.markers.find(({ element }) => element === marker)?.coordinates).toEqual(lodging.coordinates);
    expect(screen.getByRole("button", { name: "Hely kiválasztása: Országház" })).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "Hely kiválasztása: Másik pont" })).toHaveTextContent("2");
    rerender(<MapCanvas {...props} />);
    expect(marker).not.toBeInTheDocument();
  });

  it("V27: filters native POI icons in place and restores the original rules", async () => {
    const props = { token: "test-key", points, onSelect: vi.fn(), onPlaceSelect: vi.fn() };
    const { rerender } = render(<MapCanvas {...props} />);
    const map = await loaded();
    const marker = screen.getByRole("button", { name: "Hely kiválasztása: Országház" });
    rerender(<MapCanvas {...props} placeCategory="museum" />);
    expect(map.setFilter).toHaveBeenLastCalledWith("poi-label",
      ["all", poiFilter, ["any", ["in", "class", "museum"], ["in", "subclass", "museum"]]]);
    expect(map.setLayerZoomRange).toHaveBeenLastCalledWith("poi-label", 14, 24);
    expect(map.zoomTo).toHaveBeenCalledWith(14, { duration: 0 });
    expect(screen.getByRole("button", { name: "Hely kiválasztása: Országház" })).toBe(marker);
    expect(mock.markers).toHaveLength(points.length);
    rerender(<MapCanvas {...props} placeCategory="coffee_shop" />);
    expect(map.setFilter).toHaveBeenLastCalledWith("poi-label",
      ["all", poiFilter, ["any", ["in", "class", "cafe"], ["in", "subclass", "cafe"]]]);
    rerender(<MapCanvas {...props} />);
    expect(map.setFilter).toHaveBeenLastCalledWith("poi-label", poiFilter);
    expect(map.setLayerZoomRange).toHaveBeenLastCalledWith("poi-label", 16, 24);
    expect(map.setStyle).not.toHaveBeenCalled();
    expect(mock.instances).toHaveLength(1);
  });

  it("shows missing-token state without loading the engine, and rejects secret tokens", async () => {
    const { rerender } = render(<MapCanvas token="" points={points} onSelect={vi.fn()} onMapClick={vi.fn()} />);
    expect(screen.getByText("A térkép beállításra vár")).toBeInTheDocument(); expect(mock.instances).toHaveLength(0);
    rerender(<MapCanvas token="sk.secret" points={points} onSelect={vi.fn()} onMapClick={vi.fn()} />);
    expect(mock.instances).toHaveLength(0); expect(mock.error).toHaveBeenCalledWith(expect.stringContaining("hozzáférése"), { id: "map-canvas" });
  });
  it("synchronizes accessible markers, click events, resize, and frees resources on remount", async () => {
    const onSelect = vi.fn(); const onMapClick = vi.fn();
    const { unmount, rerender } = render(<MapCanvas token="test-key" points={points} selectedId="p1" onSelect={onSelect} onMapClick={onMapClick} />);
    const instance = await loaded(); expect(instance.options).toMatchObject({ center: [19.053, 47.505], zoom: 12, maxPitch: 0 });
    const marker = screen.getByRole("button", { name: "Hely kiválasztása: Országház" });
    expect(marker).toHaveAttribute("aria-pressed", "true"); expect(marker.tabIndex).toBe(0);
    fireEvent.click(marker); expect(onSelect).toHaveBeenCalledWith("p1"); expect(onMapClick).not.toHaveBeenCalled();
    act(() => instance.emit("click", { lngLat: { lng: 19, lat: 47 } })); expect(onMapClick).toHaveBeenCalledWith([19, 47]);
    mock.observers[0].callback(); expect(instance.resize).toHaveBeenCalled();
    rerender(<MapCanvas token="test-key" points={points.slice(0, 1)} selectedId="p1" onSelect={onSelect} onMapClick={onMapClick} />);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Hely kiválasztása: Másik pont" })).not.toBeInTheDocument());
    unmount(); expect(instance.remove).toHaveBeenCalledOnce(); expect(mock.observers[0].disconnect).toHaveBeenCalledOnce();
    expect([...instance.events.values()].every((listeners) => listeners.size === 0)).toBe(true);
    expect(mock.markers.every((entry) => entry.remove.mock.calls.length > 0)).toBe(true);
    render(<MapCanvas token="test-key" points={points} onSelect={onSelect} onMapClick={onMapClick} />); await loaded(2); expect(mock.instances).toHaveLength(2);
  });
  it("changes styles/theme without replacing the map, camera or markers; accepts camera requests", async () => {
    const props = { token: "test-key", points, onSelect: vi.fn(), onMapClick: vi.fn() };
    const { rerender } = render(<MapCanvas {...props} />); const instance = await loaded(); const markerCount = mock.markers.length;
    rerender(<MapCanvas {...props} basemap="contrast" />); expect(instance.setStyle).toHaveBeenCalledWith("https://maps.geoapify.com/v1/styles/positron/style.json?apiKey=test-key");
    expect(instance.flyTo).not.toHaveBeenCalled(); expect(mock.markers).toHaveLength(markerCount);
    mock.theme = "dark"; rerender(<MapCanvas {...props} basemap="standard" />);
    expect(instance.setStyle).toHaveBeenLastCalledWith("https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=test-key");
    mock.theme = "light"; rerender(<MapCanvas {...props} />);
    expect(instance.setStyle).toHaveBeenCalledTimes(2);
    expect(mock.instances).toHaveLength(1);
    rerender(<MapCanvas {...props} cameraCommand={{ type: "fit", coordinates: points.map((point) => point.coordinates) }} />);
    expect(instance.fitBounds).toHaveBeenCalledWith([[19.045, 47.507], [19.077, 47.514]], expect.objectContaining({ padding: 65 }));
    rerender(<MapCanvas {...props} cameraCommand={{ type: "view", view: { center: [20, 48], zoom: 14 } }} />);
    expect(instance.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [20, 48], zoom: 14 }));
  });

  it("V24: enables priority POI labels at the default city zoom", async () => {
    mock.theme = "dark";
    render(<MapCanvas token="test-key" points={points} onSelect={vi.fn()} />);
    const instance = await loaded();
    expect(instance.options.style).toBe("https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=test-key");
    const style: StyleSpecification = {
      version: 8,
      sources: { default: { type: "vector", tiles: [] } },
      layers: [
        { id: "poi-level-1", type: "symbol", source: "default", "source-layer": "poi", minzoom: 14 },
        { id: "poi-level-2", type: "symbol", source: "default", "source-layer": "poi", minzoom: 15 },
      ],
    };
    const transform = instance.options.transformStyle as TransformStyleFunction;
    expect(transform(undefined, style).layers.map(({ minzoom }) => minzoom)).toEqual([12, 15]);
  });
  it("selects named POIs before the custom-point handler in standard and contrast styles", async () => {
    const onPlaceSelect = vi.fn(); const onMapClick = vi.fn();
    const props = { token: "test-key", points, onSelect: vi.fn(), onPlaceSelect, onMapClick };
    const { rerender } = render(<MapCanvas {...props} />); const instance = await loaded();
    instance.queryRenderedFeatures.mockReturnValue([{ properties: { name: "Kávézó" }, geometry: { type: "Point", coordinates: [19.05, 47.5] } }]);
    const event = { point: { x: 50, y: 50 }, lngLat: { lng: 19.06, lat: 47.51 } };
    act(() => instance.emit("click", event));
    expect(onPlaceSelect).toHaveBeenCalledWith(expect.objectContaining({ label: "Kávézó", coordinates: [19.05, 47.5], source: "map" }));
    expect(onMapClick).not.toHaveBeenCalled();
    expect(instance.queryRenderedFeatures).toHaveBeenCalledWith(event.point, { layers: ["poi-label"] });
    act(() => instance.emit("mousemove", event)); expect(instance.canvas.style.cursor).toBe("pointer");
    rerender(<MapCanvas {...props} basemap="contrast" />);
    act(() => instance.emit("click", event)); expect(instance.queryRenderedFeatures).toHaveBeenLastCalledWith(event.point, { layers: ["poi-label"] });
    instance.queryRenderedFeatures.mockReturnValue([]); act(() => instance.emit("click", event));
    expect(onMapClick).toHaveBeenCalledOnce(); expect(onMapClick).toHaveBeenCalledWith([19.06, 47.51]);
    act(() => instance.emit("mousemove", event)); expect(instance.canvas.style.cursor).toBe("");
  });
  it("reports WebGL failure and retries with a fresh instance", async () => {
    mock.supported = false;
    render(<MapCanvas token="test-key" points={points} onSelect={vi.fn()} onMapClick={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("A térkép nem tölthető be")).toBeInTheDocument()); expect(mock.error).toHaveBeenCalledWith(expect.stringContaining("WebGL"), { id: "map-canvas" });
    mock.supported = true; fireEvent.click(screen.getByRole("button", { name: "Újrapróbálás" })); await loaded();
    act(() => mock.instances[0].emit("error", { error: { status: 429 } }));
    expect(mock.error).toHaveBeenLastCalledWith(expect.stringContaining("korlát"), { id: "map-canvas" });
  });
});
