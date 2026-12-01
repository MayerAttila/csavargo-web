"use client";
import { createContext, type ReactNode } from "react";

export const MapRenderPolicy = createContext(true);

export function MapRenderProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <MapRenderPolicy.Provider value={enabled}>{children}</MapRenderPolicy.Provider>;
}
