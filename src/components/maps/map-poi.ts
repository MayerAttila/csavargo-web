import { z } from "zod";
import type { FilterSpecification, LegacyFilterSpecification, SymbolLayerSpecification } from "maplibre-gl";
import type { MapPoint } from "./types";

export const MAP_PLACE_DETAIL_ZOOM = 14;
export const mapPlaceCategories = {
  tourist_attraction: { label: "Látnivalók", classes: ["attraction", "castle", "monument", "viewpoint", "theme_park", "zoo"] },
  museum: { label: "Múzeumok", classes: ["museum"] },
  restaurant: { label: "Éttermek", classes: ["restaurant", "fast_food", "food_court"] },
  coffee_shop: { label: "Kávézók", classes: ["cafe"] },
  park: { label: "Parkok", classes: ["park", "garden"] },
  lodging: { label: "Szállások", classes: ["lodging"] },
  parking_lot: { label: "Parkolók", classes: ["parking"] },
  supermarket: { label: "Élelmiszerboltok", classes: ["grocery", "supermarket"] },
  pharmacy: { label: "Gyógyszertárak", classes: ["pharmacy"] },
  playground: { label: "Játszóterek", classes: ["playground"] },
} as const;
export type MapPlaceCategory = keyof typeof mapPlaceCategories;

export function placeLayerFilter(layer: SymbolLayerSpecification, category?: MapPlaceCategory): FilterSpecification | undefined {
  if (!category || layer.filter === false) return layer.filter;
  const classes = mapPlaceCategories[category].classes;
  const match: LegacyFilterSpecification = ["any", ["in", "class", ...classes], ["in", "subclass", ...classes]];
  // Geoapify's OSM Bright POI layers use legacy property filters.
  return Array.isArray(layer.filter) ? ["all", layer.filter as LegacyFilterSpecification, match] : match;
}

const featureSchema = z.object({ properties: z.object({ name: z.string().trim().min(1) }),
  geometry: z.object({ type: z.literal("Point"), coordinates: z.array(z.number()).min(2) }) });

export function pointFromMapFeature(feature: unknown): MapPoint | null {
  const result = featureSchema.safeParse(feature);
  if (!result.success) return null;
  const { properties, geometry } = result.data;
  const name = properties.name;
  const [longitude, latitude] = geometry.coordinates;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  const lng = longitude >= -180 && longitude <= 180 ? longitude : ((longitude + 180) % 360 + 360) % 360 - 180;
  return { id: `poi:${encodeURIComponent(name.trim())}:${lng.toFixed(6)}:${latitude.toFixed(6)}`,
    label: name.trim(), coordinates: [lng, latitude], source: "map" };
}

export function sameMapPlace(first: MapPoint, second: MapPoint): boolean {
  if (first.id === second.id) return true;
  if (first.label.localeCompare(second.label, "hu", { sensitivity: "base" }) !== 0) return false;
  const dy = (first.coordinates[1] - second.coordinates[1]) * 111_320;
  const dx = (first.coordinates[0] - second.coordinates[0]) * 111_320 * Math.cos(first.coordinates[1] * Math.PI / 180);
  return Math.hypot(dx, dy) < 100;
}
