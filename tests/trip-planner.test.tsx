import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NewTripButton } from "@/components/trips/new-trip-button";
import { TripForm } from "@/components/trips/trip-form";
import { TripPlanner } from "@/components/trips/trip-planner";
import type { MapCanvasProps } from "@/components/maps/map-canvas";
import type { MapPoint } from "@/components/maps/types";
import { createTrip, getTripPlan, saveTripPlan, type SavedTripPlan } from "@/lib/api";
import { notify } from "@/lib/notifications";
import { findSamplePlace } from "@/components/maps/search-api";
import { sendTripInvitation } from "@/lib/trip-invitations-api";
import { getCompanions } from "@/lib/companions-api";

const pecs: MapPoint = { id: "pecs", label: "Pécs", coordinates: [18.23, 46.07] };
const budapest: MapPoint = { id: "budapest", label: "Budapest", coordinates: [19.04, 47.49] };
const square: MapPoint = { id: "mapbox:square", label: "Széchenyi tér", coordinates: [18.228, 46.076], info: { rating: 4.5 } };
const gallery: MapPoint = { id: "mapbox:gallery", label: "Zsolnay Negyed", coordinates: [18.247, 46.077], source: "map" };

vi.mock("@/components/maps/place-search", () => ({
  PlaceSearch: ({ label = "Város, cím vagy látnivaló · legalább 3 karakter", onSelect, selectedValue }: { label?: string; onSelect: (point: MapPoint) => void; selectedValue?: string }) => (
    <div aria-label={label} role="group">
      {label === "Szállás neve" && <input aria-label={label} value={selectedValue ?? ""} readOnly />}
      {(label.startsWith("Település") ? [pecs, budapest] : label === "Szállás neve" ? [] : [square]).map((point) =>
        <button type="button" key={point.id} onClick={() => onSelect(point)}>{point.label}</button>)}
    </div>
  ),
}));

vi.mock("@/components/maps/map-canvas", () => ({
  MapCanvas: ({ cameraCommand, onMapClick, onPlaceSelect, onSelect, points, placeCategory }: MapCanvasProps) => (
    <section aria-label="Teszt térkép">
      <output aria-label="Térképnézet">{JSON.stringify(cameraCommand)}</output>
      <output aria-label="Térképszűrő">{placeCategory ?? "all"}</output>
      <button type="button" disabled={!onPlaceSelect} onClick={() => onPlaceSelect?.(gallery)}>Zsolnay jelölő</button>
      {onMapClick && <button type="button" onClick={() => onMapClick([380, 46.075])}>Üres térképpont</button>}
      <button type="button" disabled={!onPlaceSelect} onClick={() => onPlaceSelect?.({ ...square, id: "poi:square" })}>Széchenyi jelölő</button>
      {points.map((point) => <button type="button" key={point.id} onClick={() => onSelect(point.id)}>Tervezett: {point.label}</button>)}
    </section>
  ),
}));

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api", () => ({ createTrip: vi.fn(), getTripPlan: vi.fn(), saveTripPlan: vi.fn() }));
vi.mock("@/lib/trip-invitations-api", () => ({ sendTripInvitation: vi.fn() }));
vi.mock("@/lib/companions-api", () => ({ getCompanions: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ notify: { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }));
vi.mock("@/components/maps/search-api", () => ({ findSamplePlace: vi.fn() }));

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllEnvs(); });
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function(this: HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function(this: HTMLDialogElement) { this.open = false; } });
});
beforeEach(() => {
  vi.mocked(saveTripPlan).mockReset().mockImplementation(async (slug, plan, version, name) => ({ slug, plan, version: version + 1, name }));
});

const button = (name: string) => screen.getByRole("button", { name, exact: true });
const dayButton = (day: number) => within(screen.getByRole("group", { name: "Napválasztó" }))
  .getByRole("button", { name: new RegExp(`^${day}\\. nap`) });
const dayList = (day: number) => screen.getByRole("list", { name: `${day}. nap helyszínei` });

const date = "2026-11-18";
function savedTrip(start = date, end = start): SavedTripPlan {
  return { slug: "pecs-2026-11", name: "Pécs", version: 1, plan: { destination: pecs, start, end, days: [] } };
}

describe("V25: kirándulástervező", () => {
  it("V31: development can save manual lodging and times without a map token", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_GEOAPIFY_MAP_KEY", "");
    const trip = savedTrip();
    const lodging = { label: "Belvárosi apartman", checkInTime: "15:00", checkOutTime: "10:00" };
    const updatedPlan = { ...trip.plan, lodging };
    vi.mocked(saveTripPlan).mockResolvedValue({ ...trip, version: 2, plan: updatedPlan });
    render(<TripPlanner slug={trip.slug} initialSaved={trip} />);

    fireEvent.change(screen.getByLabelText("Szállás neve"), { target: { value: lodging.label } });
    fireEvent.change(screen.getByLabelText("Elfoglalható ettől"), { target: { value: lodging.checkInTime } });
    fireEvent.change(screen.getByLabelText("Elhagyandó eddig"), { target: { value: lodging.checkOutTime } });
    expect(screen.queryByRole("button", { name: "Terv mentése" })).not.toBeInTheDocument();
    expect(screen.queryByText("Mentetlen módosítások")).not.toBeInTheDocument();
    await waitFor(() => expect(saveTripPlan).toHaveBeenCalledWith(trip.slug, updatedPlan, trip.version, trip.name, true));
    expect(saveTripPlan).toHaveBeenCalledTimes(1);
  });

  it("V31: chooses a mapped place or coordinate as lodging without adding a daily stop", async () => {
    vi.stubEnv("NEXT_PUBLIC_GEOAPIFY_MAP_KEY", "test-key");
    const user = userEvent.setup();
    const date = "2026-11-18";
    render(<TripPlanner slug="pecs-2026-11" initialSaved={{
      slug: "pecs-2026-11", name: "Pécs", version: 1,
      plan: { destination: pecs, start: date, end: date, days: [] },
    }} />);
    const pick = button("Szállás kiválasztása a térképen");
    expect(pick).toHaveAccessibleDescription("Jelöld meg a szállás helyét a térképen.");
    expect(screen.queryByRole("button", { name: "Kézi megadás" })).not.toBeInTheDocument();
    await user.click(button("Múzeumok"));
    await user.click(pick);
    expect(button("Szállások")).toHaveAttribute("aria-pressed", "true");
    expect(button("Múzeumok")).toBeDisabled();
    expect(screen.getByLabelText("Térképszűrő")).toHaveTextContent("lodging");
    await user.click(button("Zsolnay jelölő"));
    expect(screen.getByRole("textbox", { name: "Szállás neve" })).toHaveValue(gallery.label);
    expect(pick).toHaveAttribute("aria-pressed", "false");
    expect(button("Múzeumok")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("region", { name: "Kiválasztott hely" })).not.toBeInTheDocument();
    await user.click(pick);
    await user.click(button("Mégse"));
    expect(button("Múzeumok")).toHaveAttribute("aria-pressed", "true");
    await user.click(pick);
    await user.click(button("Üres térképpont"));
    expect(screen.getByRole("textbox", { name: "Szállás neve" })).toHaveValue("Térképen megjelölt szállás");
    await user.click(pick);
    expect(screen.getByLabelText("Térképnézet")).toHaveTextContent(JSON.stringify({
      type: "view", view: { center: [20, 46.075], zoom: 15 },
    }));
  });

  it("V31: opens the map centered on the saved lodging independently of daily stops", async () => {
    vi.stubEnv("NEXT_PUBLIC_GEOAPIFY_MAP_KEY", "test-key");
    const user = userEvent.setup();
    const date = "2026-11-18";
    const lodging = { id: "hotel", label: "Pécsi Hotel", coordinates: [18.225, 46.074] } satisfies MapPoint;
    render(<TripPlanner slug="pecs-2026-11" initialSaved={{
      slug: "pecs-2026-11", name: "Pécs", version: 1,
      plan: { destination: pecs, lodging, start: date, end: date, days: [] },
    }} />);
    await user.click(button("Szállás kiválasztása a térképen"));
    const workspace = screen.getByRole("region", { name: "Helyek kiválasztása" });
    expect(within(workspace).queryByRole("button", { name: /^(Térkép|Lista nézet)$/ })).not.toBeInTheDocument();
    expect(within(workspace).getByRole("region", { name: "Teszt térkép" })).toBeVisible();
    expect(screen.getByLabelText("Térképnézet")).toHaveTextContent(
      JSON.stringify({ type: "view", view: { center: lodging.coordinates, zoom: 15 } }),
    );
    expect(saveTripPlan).not.toHaveBeenCalled();
  });

  it("retries an unavailable plan and restores the saved itinerary", async () => {
    const trip = savedTrip();
    trip.plan.days = [{ date, stops: [{ id: square.id, label: square.label, coordinates: square.coordinates }] }];
    vi.mocked(getTripPlan).mockRejectedValueOnce(new Error("TRIP_UNAVAILABLE")).mockResolvedValueOnce(trip);
    const user = userEvent.setup();
    render(<TripPlanner slug={trip.slug} />);
    await user.click(button("Újrapróbálás"));
    await waitFor(() => expect(notify.error).toHaveBeenCalled());
    expect(screen.queryByRole("group", { name: "Napválasztó" })).not.toBeInTheDocument();
    await user.click(button("Újrapróbálás"));
    expect(await screen.findByRole("heading", { name: "Pécs" })).toBeVisible();
    expect(dayList(1)).toHaveTextContent("Széchenyi tér");
    expect(saveTripPlan).not.toHaveBeenCalled();
  });

  it("keeps unsaved daily stops after a version conflict", async () => {
    const trip = savedTrip();
    vi.mocked(saveTripPlan).mockRejectedValueOnce(new Error("TRIP_CONFLICT"));
    const user = userEvent.setup();
    render(<TripPlanner slug={trip.slug} initialSaved={trip} />);
    await user.click(button("Széchenyi tér"));
    await user.click(button("Hozzáadás ehhez a naphoz"));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(expect.stringContaining("máshol módosították"), expect.anything()));
    expect(dayList(1)).toHaveTextContent("Széchenyi tér");
    expect(saveTripPlan).toHaveBeenCalledTimes(1);
  });

  it("saves edits made during an in-flight write using the new revision", async () => {
    const user = userEvent.setup();
    const trip = savedTrip();
    let finish!: () => void;
    vi.mocked(saveTripPlan).mockImplementationOnce((slug, plan, version, name) => new Promise((resolve) => {
      finish = () => resolve({ slug, plan, version: version + 1, name });
    }));
    render(<TripPlanner slug={trip.slug} initialSaved={trip} />);
    await user.click(button("Széchenyi tér"));
    await user.click(button("Hozzáadás ehhez a naphoz"));
    await waitFor(() => expect(saveTripPlan).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Érkezés Ideje"), { target: { value: "08:30" } });
    expect(saveTripPlan).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(saveTripPlan).toHaveBeenLastCalledWith(trip.slug,
      expect.objectContaining({ arrival: { time: "08:30" }, days: [expect.objectContaining({ date, stops: [expect.objectContaining({ id: square.id })] })] }),
      trip.version + 1, trip.name, true));
  });

  it("retries the same write after a temporary failure before saving newer edits", async () => {
    const trip = savedTrip();
    const save = vi.mocked(saveTripPlan);
    save.mockRejectedValueOnce(new Error("TRIP_UNAVAILABLE"));
    render(<TripPlanner slug={trip.slug} initialSaved={trip} />);
    const arrival = screen.getByLabelText("Érkezés Ideje");
    fireEvent.change(arrival, { target: { value: "08:30" } });
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(expect.stringContaining("újrapróbáljuk"), expect.anything()));
    fireEvent.change(arrival, { target: { value: "09:30" } });

    await waitFor(() => expect(save).toHaveBeenCalledTimes(3), { timeout: 3500 });
    expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
    expect(save).toHaveBeenLastCalledWith(trip.slug, expect.objectContaining({ arrival: { time: "09:30" } }), trip.version + 1, trip.name, true);
  });

  it("flushes a pending change when leaving the planner", () => {
    const trip = savedTrip();
    const { unmount } = render(<TripPlanner slug={trip.slug} initialSaved={trip} />);
    fireEvent.change(screen.getByLabelText("Érkezés Ideje"), { target: { value: "08:30" } });
    expect(saveTripPlan).not.toHaveBeenCalled();
    unmount();
    expect(saveTripPlan).toHaveBeenCalledWith(trip.slug, expect.objectContaining({ arrival: { time: "08:30" } }), trip.version, trip.name, true);
  });

  it("keeps multiple place cards open and closes only the selected card", async () => {
    const trip = savedTrip();
    trip.plan.days = [{ date, stops: [square, gallery] }];
    const user = userEvent.setup();
    render(<TripPlanner slug={trip.slug} initialSaved={trip} />);
    const list = within(dayList(1));
    const first = list.getByRole("button", { name: square.label, exact: true });
    const second = list.getByRole("button", { name: gallery.label, exact: true });
    await user.click(first);
    await user.click(second);
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(second).toHaveAttribute("aria-expanded", "true");
    await user.click(first);
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(second).toHaveAttribute("aria-expanded", "true");
  });

  it("V27: applies map filters directly and keeps the itinerary", async () => {
    vi.stubEnv("NEXT_PUBLIC_GEOAPIFY_MAP_KEY", "test-key");
    const user = userEvent.setup();
    render(<TripPlanner slug="pecs-2026-11" initialSaved={savedTrip(date, "2026-11-19")} />);
    await user.click(button("Széchenyi tér"));
    await user.click(button("Hozzáadás ehhez a naphoz"));

    await user.click(button("Múzeumok"));
    expect(screen.getByLabelText("Térképszűrő")).toHaveTextContent("museum");
    await user.click(button("Továbbiak"));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Kategória" }), "parking_lot");
    expect(screen.getByLabelText("Térképszűrő")).toHaveTextContent("parking_lot");
    expect(button("Tervezett: Széchenyi tér")).toBeVisible();
    await user.click(button("Múzeumok"));
    await user.click(button("Zsolnay jelölő"));
    await user.click(button("Hozzáadás ehhez a naphoz"));
    expect(dayList(1)).toHaveTextContent("Zsolnay Negyed");
    await user.click(dayButton(2));
    expect(screen.getByLabelText("Térképszűrő")).toHaveTextContent("museum");
    await user.click(dayButton(1));
    await user.click(button("Összes"));
    expect(screen.getByLabelText("Térképszűrő")).toHaveTextContent("all");
    expect(button("Tervezett: Zsolnay Negyed")).toBeVisible();
    expect(screen.queryByRole("button", { name: "A nap összes helye" })).not.toBeInTheDocument();
  });
  it("adds search and map picks explicitly, prevents same-day duplicates, and keeps each day ordered independently", async () => {
    const user = userEvent.setup();
    render(<TripPlanner slug="pecs-2026-11" initialSaved={savedTrip(date, "2026-11-19")} />);
    expect(screen.getByLabelText("Térképnézet")).toHaveTextContent("[18.23,46.07]");
    expect(screen.getByLabelText("Térképnézet")).toHaveTextContent('"zoom":14');
    expect(screen.getByRole("group", { name: "Napválasztó" })).toHaveTextContent("1. nap / 2");

    await user.click(button("Széchenyi tér"));
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    await user.click(button("Hozzáadás ehhez a naphoz"));
    expect(within(dayList(1)).queryByRole("button", { name: /átrendezése$/ })).not.toBeInTheDocument();
    await user.click(button("Széchenyi jelölő"));
    expect(button("A napi programban szerepel")).toBeDisabled();
    await user.click(button("Zsolnay jelölő"));
    await user.click(button("Hozzáadás ehhez a naphoz"));
    button("Zsolnay Negyed átrendezése").focus();
    await user.keyboard("{Enter}{ArrowUp}{Enter}");
    expect(within(dayList(1)).getAllByRole("listitem")[0]).toHaveTextContent("Zsolnay Negyed");

    await user.click(dayButton(2));
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tervezett: Zsolnay Negyed" })).not.toBeInTheDocument();
    await user.click(button("Széchenyi jelölő"));
    await user.click(button("Hozzáadás ehhez a naphoz"));
    expect(dayList(2)).toHaveTextContent("Széchenyi tér");

    await user.click(dayButton(1));
    expect(button("Tervezett: Zsolnay Negyed")).toBeInTheDocument();
    expect(screen.getByLabelText("Térképnézet")).toHaveTextContent('"type":"fit"');
    await user.click(button("Széchenyi tér törlése"));
    expect(dayList(1)).toHaveTextContent("Széchenyi tér");
    await user.click(button("Törlés megszakítása: Széchenyi tér törlése"));
    expect(button("Széchenyi tér törlése")).toHaveFocus();
    await user.click(button("Széchenyi tér törlése"));
    await user.click(button("Törlés megerősítése: Széchenyi tér törlése"));
    expect(dayList(1)).not.toHaveTextContent("Széchenyi tér");
    await user.click(dayButton(2));
    expect(dayList(2)).toHaveTextContent("Széchenyi tér");
  });

  it("counts calendar days inclusively across a daylight-saving transition", async () => {
    const user = userEvent.setup();
    render(<TripPlanner slug="pecs-2026-11" initialSaved={savedTrip("2026-03-28", "2026-03-30")} />);
    expect(screen.getByRole("group", { name: "Napválasztó" })).toHaveTextContent("1. nap / 3");
    await user.click(dayButton(3));
    expect(screen.getByRole("group", { name: "Napválasztó" })).toHaveTextContent("2026. március 30.");
    expect(dayButton(3)).toHaveAttribute("aria-pressed", "true");
  });

  it("opens the linked day with that day's programs on the map", () => {
    const target = "2026-11-19";
    const trip = savedTrip(date, target);
    trip.plan.days = [{ date, stops: [square] }, { date: target, stops: [gallery] }];
    render(<TripPlanner slug={trip.slug} initialSaved={trip} initialDate={target} />);

    expect(dayButton(2)).toHaveAttribute("aria-pressed", "true");
    expect(dayList(2)).toHaveTextContent(gallery.label);
    expect(button(`Tervezett: ${gallery.label}`)).toBeVisible();
    expect(screen.getByLabelText("Térképnézet")).toHaveTextContent(JSON.stringify({ type: "fit", coordinates: [gallery.coordinates] }));
  });

  it("automatically calculates segments and only reloads the one whose transport mode changes", async () => {
    const user = userEvent.setup();
    const trip = savedTrip();
    const park = { id: "park", label: "Park", coordinates: [18.232, 46.08], arrivalTime: "10:00" };
    const plan = { ...trip.plan, days: [{ date, stops: [{ ...square, arrivalTime: "09:00" }, { ...gallery, arrivalTime: "09:10" }, park] }] };
    const fetchRoute = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ legs: [
      { distanceMeters: 1200, durationSeconds: 1040 }, { distanceMeters: 650, durationSeconds: 540 },
    ] }) }).mockResolvedValueOnce({ ok: true, json: async () => ({ legs: [{ distanceMeters: 1400, durationSeconds: 300 }] }) });
    vi.stubGlobal("fetch", fetchRoute);
    vi.mocked(saveTripPlan).mockImplementation(async (_slug, plan) => ({ ...trip, version: 2, plan }));
    render(<TripPlanner slug={trip.slug} initialSaved={{ ...trip, plan }} />);

    expect(fetchRoute).not.toHaveBeenCalled();
    expect(await screen.findByText("Kb. 18 perc gyalog")).toBeVisible();
    expect(screen.getByText("Kb. 9 perc gyalog")).toBeVisible();
    expect(screen.getByText("Az útra kb. 18 perc kell, a tervben 10 perc van.")).toBeVisible();
    expect(fetchRoute).toHaveBeenCalledWith("/api/maps/routing", expect.objectContaining({ body: JSON.stringify({ mode: "walk", points: [square.coordinates, gallery.coordinates, park.coordinates] }) }));
    await user.click(button(`Érkezési idő beállítása: ${gallery.label}, 09:10`));
    fireEvent.change(screen.getByLabelText(`Tervezett érkezés: ${gallery.label}`), { target: { value: "09:30" } });
    await user.click(button("Beállítás"));
    expect(screen.queryByText(/a tervben/)).not.toBeInTheDocument();
    expect(screen.getByText("Kb. 18 perc gyalog")).toBeVisible();
    expect(fetchRoute).toHaveBeenCalledTimes(1);

    const controls = within(screen.getByRole("group", { name: `Közlekedés ide: ${gallery.label}` }));
    await user.click(controls.getByRole("button", { name: "Autó" }));
    expect(controls.getByRole("button", { name: "Autó" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Kb. 9 perc gyalog")).toBeVisible();
    expect(await screen.findByText("Kb. 5 perc autóval")).toBeVisible();
    expect(fetchRoute).toHaveBeenCalledTimes(2);
    expect(fetchRoute).toHaveBeenLastCalledWith("/api/maps/routing", expect.objectContaining({ body: JSON.stringify({ mode: "drive", points: [square.coordinates, gallery.coordinates] }) }));
    await waitFor(() => expect(saveTripPlan).toHaveBeenLastCalledWith(trip.slug, expect.objectContaining({ days: [expect.objectContaining({ stops: [
      expect.objectContaining({ id: square.id }), expect.objectContaining({ id: gallery.id, incomingMode: "drive" }), expect.objectContaining({ id: park.id }),
    ] })] }), expect.any(Number), trip.name, true));
  });

  it("shows each travel ticket on its day and highlights only the leg with attachments", async () => {
    const user = userEvent.setup();
    const trip = savedTrip(date, "2026-11-19");
    render(<TripPlanner slug={trip.slug} initialSaved={{ ...trip, attachmentTravelLegs: ["arrival"] }} />);

    expect(button("Csatolmányok: Odaút")).toHaveAttribute("title", "Van feltöltött fájl");
    expect(screen.queryByRole("button", { name: "Csatolmányok: Visszaút" })).not.toBeInTheDocument();
    await user.click(dayButton(2));
    expect(button("Csatolmányok: Visszaút")).toHaveAttribute("title", "Csatolmányok");
    expect(screen.queryByRole("button", { name: "Csatolmányok: Odaút" })).not.toBeInTheDocument();
  });

  it("V43: orders the day's stops and map markers by arrival time and saves those times", async () => {
    const user = userEvent.setup();
    const trip = savedTrip();
    const fullPlan = { ...trip.plan, days: [{ date, stops: [square, gallery] }] };
    render(<TripPlanner slug={trip.slug} initialSaved={{ ...trip, plan: fullPlan }} />);

    await user.click(button(`Érkezési idő beállítása: ${gallery.label}`));
    fireEvent.change(screen.getByLabelText(`Tervezett érkezés: ${gallery.label}`), { target: { value: "10:30" } });
    await user.click(button("Beállítás"));
    expect(within(dayList(1)).getAllByRole("listitem")[0]).toHaveTextContent(gallery.label);
    const map = within(screen.getByRole("region", { name: "Teszt térkép" }));
    expect(map.getAllByRole("button", { name: /^Tervezett:/ })[0]).toHaveTextContent(gallery.label);

    await user.click(button(`Érkezési idő beállítása: ${square.label}`));
    fireEvent.change(screen.getByLabelText(`Tervezett érkezés: ${square.label}`), { target: { value: "09:15" } });
    await user.click(button("Beállítás"));
    expect(map.getAllByRole("button", { name: /^Tervezett:/ })[0]).toHaveTextContent(square.label);
    expect(within(dayList(1)).getAllByRole("listitem")[0]).toHaveTextContent("09:15");

    vi.mocked(saveTripPlan).mockImplementation(async (_slug, plan) => ({ ...trip, version: 2, plan }));
    await waitFor(() => expect(saveTripPlan).toHaveBeenLastCalledWith(trip.slug, expect.objectContaining({ days: [{ date, stops: [
      expect.objectContaining({ id: square.id, arrivalTime: "09:15" }),
      expect.objectContaining({ id: gallery.id, arrivalTime: "10:30" }),
    ] }] }), expect.any(Number), trip.name, true));

    await user.click(button(`Érkezési idő beállítása: ${square.label}, 09:15`));
    await user.click(button("Idő törlése"));
    expect(map.getAllByRole("button", { name: /^Tervezett:/ })[0]).toHaveTextContent(gallery.label);
  });

  it("lets every day in a longer trip be selected directly by date", async () => {
    render(<TripPlanner slug="pecs-2026-11" initialSaved={savedTrip(date, "2027-01-10")} />);
    const picker = screen.getByLabelText("Nap kiválasztása");
    expect(picker).toHaveAttribute("max", "2027-01-10");
    fireEvent.change(picker, { target: { value: "2027-01-10" } });
    expect(picker).toHaveValue("2027-01-10");
    expect(screen.getByRole("group", { name: "Napválasztó" })).toHaveTextContent("54. nap / 54");
  });

  it.each(["mouse", "touch"])("reorders by the drag handle with %s input and lets the user toggle place details", async (pointerType) => {
    vi.stubEnv("NEXT_PUBLIC_GEOAPIFY_MAP_KEY", "test-key");
    vi.mocked(findSamplePlace).mockResolvedValue({ ...gallery, address: "Pécs, Zsolnay Vilmos utca", info: { rating: 4.8 } });
    const user = userEvent.setup();
    render(<TripPlanner slug="pecs-2026-11" initialSaved={savedTrip()} />);
    await user.click(button("Széchenyi tér"));
    await user.click(button("Hozzáadás ehhez a naphoz"));
    await user.click(button("Zsolnay jelölő"));
    await user.click(button("Hozzáadás ehhez a naphoz"));

    const list = dayList(1);
    const [first, second] = within(list).getAllByRole("listitem");
    vi.spyOn(list, "getBoundingClientRect").mockReturnValue({ left: 0, right: 300 } as DOMRect);
    vi.spyOn(first, "getBoundingClientRect").mockReturnValue({ top: 0, height: 50 } as DOMRect);
    vi.spyOn(second, "getBoundingClientRect").mockReturnValue({ top: 60, height: 50 } as DOMRect);
    const handle = button("Zsolnay Negyed átrendezése");
    expect(handle).toHaveTextContent(/^$/);
    handle.setPointerCapture = vi.fn();
    const pointer = { button: 0, pointerId: 1, isPrimary: true, pointerType, clientX: 100 };
    fireEvent.pointerDown(handle, { ...pointer, clientY: 85 });
    fireEvent.pointerMove(handle, { ...pointer, clientY: 15 });
    fireEvent.pointerCancel(handle, pointer);
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("Széchenyi tér");
    fireEvent.pointerDown(handle, { ...pointer, clientY: 85 });
    fireEvent.pointerMove(handle, { ...pointer, clientY: 15 });
    fireEvent.pointerUp(handle, { ...pointer, clientY: 15 });
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("Zsolnay Negyed");
    expect(within(screen.getByRole("region", { name: "Teszt térkép" })).getAllByRole("button", { name: /^Tervezett/ })[0]).toHaveTextContent("Zsolnay Negyed");
    const preview = screen.getByRole("region", { name: "Kiválasztott hely" });
    expect(await within(preview).findByText("4,8", { exact: true })).toBeVisible();
    expect(within(preview).queryByRole("button", { name: "Részletek betöltése" })).not.toBeInTheDocument();
    expect(preview).toHaveTextContent("Pécs, Zsolnay Vilmos utca");
    expect(findSamplePlace).toHaveBeenCalledTimes(1);

    await user.click(button("Zsolnay Negyed"));
    const details = within(list).getByRole("region", { name: "Zsolnay Negyed adatai" });
    expect(button("Zsolnay Negyed")).toHaveAccessibleDescription(/4,8/);
    expect(details).toHaveTextContent("Pécs, Zsolnay Vilmos utca");
    await user.click(button("Zsolnay Negyed"));
    expect(details).not.toBeInTheDocument();
    await user.click(button("Zsolnay Negyed"));
    expect(findSamplePlace).toHaveBeenCalledTimes(1);
    await user.click(within(list).getByRole("button", { name: "Széchenyi tér", exact: true }));
    expect(within(list).getByRole("button", { name: "Széchenyi tér", exact: true })).toHaveAccessibleDescription(/4,5/);
  });

  it("V26: distinguishes a place with no provider match and reuses the result", async () => {
    vi.stubEnv("NEXT_PUBLIC_GEOAPIFY_MAP_KEY", "test-key");
    vi.mocked(findSamplePlace).mockResolvedValue(null);
    const trip = savedTrip();
    trip.plan.days = [{ date, stops: [{ id: gallery.id, label: gallery.label, coordinates: gallery.coordinates }] }];
    render(<TripPlanner slug={trip.slug} initialSaved={trip} />);
    const user = userEvent.setup();
    const place = within(dayList(1)).getByRole("button", { name: gallery.label });
    expect(findSamplePlace).not.toHaveBeenCalled();
    await user.click(place);
    const details = within(dayList(1)).getByRole("region", { name: `${gallery.label} adatai` });
    expect(await within(details).findByRole("status")).toHaveTextContent("nincs további elérhető adat");
    await user.click(place);
    await user.click(place);
    expect(findSamplePlace).toHaveBeenCalledTimes(1);
  });
});

describe("Új utazás", () => {
  it("opens the form in a modal and navigates to the planner only after creation", async () => {
    const user = userEvent.setup();
    const trip = savedTrip();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(getCompanions).mockResolvedValue({ accepted: [], incoming: [], outgoing: [] });
    vi.mocked(createTrip).mockResolvedValueOnce(trip);
    render(<QueryClientProvider client={client}><NewTripButton userId="owner" label="Új utazás" className="" /></QueryClientProvider>);

    expect(getCompanions).not.toHaveBeenCalled();
    await user.click(button("Új utazás"));
    let dialog = within(screen.getByRole("dialog", { name: "Új utazás" }));
    expect(await dialog.findByText(/Még nincs elfogadott útitársad/)).toBeVisible();
    expect(router.push).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Bezárás" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(createTrip).not.toHaveBeenCalled();

    await user.click(button("Új utazás"));
    dialog = within(screen.getByRole("dialog", { name: "Új utazás" }));
    await user.click(dialog.getByRole("button", { name: "Pécs" }));
    fireEvent.change(dialog.getByLabelText("Kezdő dátum"), { target: { value: date } });
    fireEvent.change(dialog.getByLabelText("Záró dátum"), { target: { value: date } });
    await user.click(dialog.getByRole("button", { name: "Utazás létrehozása" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/utazasok/${trip.slug}`));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("invites selected companions after creation and retries only failed invitations", async () => {
    const user = userEvent.setup();
    const trip = savedTrip();
    vi.mocked(createTrip).mockResolvedValueOnce(trip);
    vi.mocked(sendTripInvitation).mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Próbáld újra később.")).mockResolvedValueOnce(undefined);
    render(<TripForm companions={[{ id: "anna", name: "Anna" }, { id: "bence", name: "Bence" }, { id: "csilla", name: "Csilla" }]} />);

    await user.click(button("Pécs"));
    fireEvent.change(screen.getByLabelText("Kezdő dátum"), { target: { value: date } });
    fireEvent.change(screen.getByLabelText("Záró dátum"), { target: { value: date } });
    await user.click(screen.getByRole("checkbox", { name: "Anna" }));
    await user.click(screen.getByRole("checkbox", { name: "Bence" }));
    expect(sendTripInvitation).not.toHaveBeenCalled();
    await user.click(button("Létrehozás és meghívás"));

    expect(await screen.findByRole("heading", { name: "Az utazás létrejött" })).toBeVisible();
    expect(screen.getByRole("list", { name: "Elküldésre váró meghívók" })).toHaveTextContent("Bence");
    expect(vi.mocked(sendTripInvitation).mock.calls).toEqual([[trip.slug, "anna"], [trip.slug, "bence"]]);
    await user.click(button("Meghívók újrapróbálása"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/utazasok/${trip.slug}`));
    expect(createTrip).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendTripInvitation).mock.calls).toEqual([[trip.slug, "anna"], [trip.slug, "bence"], [trip.slug, "bence"]]);
  });
});

describe("Utazás szerkesztése", () => {
  it("retains lodging and in-range stops, and confirms removing out-of-range days", async () => {
    const user = userEvent.setup();
    const trip = savedTrip(date, "2026-11-20");
    trip.plan.lodging = { id: "hotel", label: "Hotel", coordinates: [18.225, 46.074] };
    trip.plan.days = [{ date, stops: [gallery] }, { date: "2026-11-20", stops: [square] }];
    vi.mocked(saveTripPlan).mockResolvedValue(trip);
    render(<TripForm trip={trip} />);
    await user.click(button("Úti cél cseréje"));
    await user.click(button("Budapest"));
    fireEvent.change(screen.getByLabelText("Záró dátum"), { target: { value: "2026-11-17" } });
    await user.click(button("Módosítások mentése"));
    expect(notify.error).toHaveBeenCalled();
    const confirmation = () => screen.queryByRole("dialog", { name: "Utazási időszak módosítása" });
    expect(confirmation()).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Záró dátum"), { target: { value: "2026-11-19" } });
    await user.click(button("Módosítások mentése"));
    const dialog = within(screen.getByRole("dialog", { name: "Utazási időszak módosítása" }));
    await user.click(dialog.getByRole("button", { name: "Bezárás" }));
    expect(confirmation()).not.toBeInTheDocument();
    expect(saveTripPlan).not.toHaveBeenCalled();
    await user.click(button("Módosítások mentése"));
    await user.click(dialog.getByRole("button", { name: "Mentés és törlés" }));
    expect(saveTripPlan).toHaveBeenCalledWith(trip.slug, {
      ...trip.plan, destination: budapest, end: "2026-11-19", days: [trip.plan.days[0]],
    }, trip.version, trip.name);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/utazasok"));
  });
});
