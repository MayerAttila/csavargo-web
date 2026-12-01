import { requireServerMe } from "@/lib/server-session";
import { MapRenderProvider } from "@/components/maps/map-render-policy";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const me = await requireServerMe();
  return <MapRenderProvider enabled={(process.env.MAP_RENDER_ENABLED ?? process.env.MAPBOX_RENDER_ENABLED) !== "false"}>
    <AppShell initialMe={me}>{children}</AppShell>
  </MapRenderProvider>;
}
