export type Coordinates = [longitude: number, latitude: number];
export type MapBounds = [west: number, south: number, east: number, north: number];

export type OpeningPeriod = { open: { day: number; time: string }; close?: { day: number; time: string } };
export type PlaceInfo = {
  rating?: number;
  priceLevel?: "$" | "$$" | "$$$" | "$$$$";
  openingHours?: OpeningPeriod[];
  openingHoursText?: string;
  phone?: string;
  website?: string;
  categories?: string[];
};

export type MapPoint = {
  id: string;
  label: string;
  coordinates: Coordinates;
  address?: string;
  locality?: string;
  info?: PlaceInfo;
  source?: "sample" | "search" | "map" | "manual" | "geolocation";
};

export type MapView = { center: Coordinates; zoom: number };
export type MapBasemap = "standard" | "contrast";
// Each new object is a camera request, even when the destination is unchanged.
export type MapCameraCommand =
  | { type: "view"; view: MapView }
  | { type: "fit"; coordinates: Coordinates[] };

export const PLACE_OVERVIEW_ZOOM = 12;
export const BUDAPEST_VIEW: MapView = { center: [19.053, 47.505], zoom: PLACE_OVERVIEW_ZOOM };
