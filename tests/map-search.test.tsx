import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlaceSearch } from "@/components/maps/place-search";
import { mapErrorMessage } from "@/components/maps/map-errors";
import { listPlaceCategories, retrievePlace, searchPlaceCategory } from "@/components/maps/search-api";

const { error } = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ notify: { error } }));
const suggestion = { place_id: "budapest", name: "Budapest", place_formatted: "Magyarország" };
const feature = { geometry: { type: "Point", coordinates: [19.04, 47.49] }, properties: { place_id: "budapest", name: "Budapest", full_address: "Budapest, Magyarország" } };
let fetchMock: ReturnType<typeof vi.fn>;
function response(data: unknown, status = 200) { return { ok: status === 200, status, json: async () => data }; }
async function advance(ms = 500) { await act(async () => { vi.advanceTimersByTime(ms); }); }
function search(value: string) { fireEvent.change(screen.getByRole("combobox"), { target: { value } }); }
beforeEach(() => {
  vi.useFakeTimers(); error.mockClear(); fetchMock = vi.fn().mockResolvedValue(response({ suggestions: [suggestion] })); vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("V20: Mapbox search", () => {
  it("requests settlement suggestions without the general address and landmark hint", async () => {
    render(<PlaceSearch token="test-key" label="Település keresése" category="settlement" onSelect={vi.fn()} />);
    expect(screen.queryByText(/Város, cím vagy látnivaló/)).not.toBeInTheDocument();
    search("Bud");
    await advance();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ query: "Bud", category: "settlement" });
    expect(screen.getByRole("listbox", { name: "Talált települések" })).toBeVisible();
  });

  it("requests accommodation suggestions near the destination from the lodging field", async () => {
    render(<PlaceSearch token="test-key" label="Szállás neve" category="lodging" proximity={[19.04, 47.49]} onSelect={vi.fn()} />);
    search("Hil");
    await advance();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      query: "Hil", category: "lodging", proximity: [19.04, 47.49],
    });
  });
  it("uses the search hint as the field label without repeating it below", () => {
    const hint = "Város, cím vagy látnivaló · legalább 3 karakter";
    render(<PlaceSearch token="test-key" onSelect={vi.fn()} hintAsLabel />);
    expect(screen.getByRole("combobox", { name: hint })).toBeVisible();
    expect(screen.getAllByText(hint)).toHaveLength(1);
  });
  it("uses canonical category IDs and bounds, and parses only valid place results", async () => {
    fetchMock.mockResolvedValueOnce(response({ listItems: [{ canonical_id: "museum", name: "Múzeum" }] }));
    fetchMock.mockResolvedValueOnce(response({ features: [feature, null] }));
    const signal = new AbortController().signal;
    expect(await listPlaceCategories("test-key", signal)).toEqual([{ id: "museum", label: "Múzeum" }]);
    expect(await searchPlaceCategory("museum", [18, 46, 20, 48], "test-key", signal)).toEqual([
      expect.objectContaining({ id: "geoapify:budapest", label: "Budapest" }),
    ]);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/maps/category");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ id: "museum", bounds: [18, 46, 20, 48], limit: 25 });
  });

  it("splits searches at the antimeridian and deduplicates returned places", async () => {
    fetchMock.mockResolvedValue(response({ features: [feature] }));
    expect(await searchPlaceCategory("park", [170, -20, 190, 20], "test-key", new AbortController().signal)).toHaveLength(1);
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).bounds.join(",")))
      .toEqual(["170,-20,180,20", "-180,-20,-170,20"]);
  });
  it("debounces 500ms, requires 3 characters, and uses a shared suggest/retrieve session", async () => {
    const onSelect = vi.fn();
    render(<PlaceSearch token="test-key" onSelect={onSelect} />);
    search("Bu"); await advance(); expect(fetchMock).not.toHaveBeenCalled();
    search("Bud"); await advance(499); expect(fetchMock).not.toHaveBeenCalled(); await advance(1);
    const first = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/maps/suggest");
    expect(first.query).toBe("Bud");
    expect(first.session).toMatch(/^[\da-f-]{36}$/);
    fetchMock.mockResolvedValueOnce(response({ features: [feature] }));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-activedescendant");
    await act(async () => { fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" }); });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/maps/retrieve");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ id: "budapest", session: first.session });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "geoapify:budapest", label: "Budapest", coordinates: [19.04, 47.49], address: "Budapest, Magyarország", source: "search" }));
    search("Buda"); await advance();
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).session).not.toBe(first.session);
  });
  it("uses Geoapify coordinates without a second request on selection", async () => {
    const onSelect = vi.fn();
    fetchMock.mockResolvedValueOnce(response({ suggestions: [{ ...suggestion, coordinates: [19.04, 47.49], locality: "Budapest" }] }));
    render(<PlaceSearch token="test-key" onSelect={onSelect} />);
    search("Bud"); await advance();
    fireEvent.click(screen.getByRole("button", { name: /Budapest/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "geoapify:budapest", coordinates: [19.04, 47.49] }));
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it("clears a selected value even when no search text is present", async () => {
    const onClearSelection = vi.fn();
    render(<PlaceSearch token="test-key" inputVariant="lodging" selectedValue="Pécsi Hotel" onSelect={vi.fn()} onClearSelection={onClearSelection} />);
    fireEvent.click(screen.getByRole("button", { name: "Mező törlése" }));
    expect(onClearSelection).toHaveBeenCalledOnce();
    expect(screen.getByRole("combobox")).toHaveFocus();
    await advance();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("reuses a prior query in the active session", async () => {
    render(<PlaceSearch token="test-key" onSelect={vi.fn()} />);
    search("Bud"); await advance();
    search("Buda"); await advance();
    search("Bud"); await advance();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("option")).toHaveTextContent("Budapest");
  });
  it("aborts old work and ignores late responses even when the transport ignores abort", async () => {
    let resolveOld!: (value: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
    render(<PlaceSearch token="test-key" onSelect={vi.fn()} />);
    search("Bud"); await advance(); const signal = fetchMock.mock.calls[0][1].signal;
    search("Paris"); expect(signal.aborted).toBe(true); await advance();
    await act(async () => { resolveOld(response({ suggestions: [{ ...suggestion, name: "Régi találat" }] })); });
    expect(screen.queryByText("Régi találat")).not.toBeInTheDocument(); expect(screen.getByRole("option")).toHaveTextContent("Budapest");
  });
  it("cancels an in-flight retrieve when the query changes and on unmount", async () => {
    const onSelect = vi.fn(); let resolveRetrieve!: (value: unknown) => void;
    const { unmount } = render(<PlaceSearch token="test-key" onSelect={onSelect} />);
    search("Bud"); await advance(); fetchMock.mockImplementationOnce(() => new Promise((resolve) => { resolveRetrieve = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: /Budapest/ }));
    const signal = fetchMock.mock.calls[1][1].signal;
    search("Paris"); expect(signal.aborted).toBe(true);
    await act(async () => { resolveRetrieve(response({ features: [feature] })); });
    expect(onSelect).not.toHaveBeenCalled(); await advance();
    const latestSignal = fetchMock.mock.calls[2][1].signal; unmount(); expect(latestSignal.aborted).toBe(true);
  });
  it("closes on Escape and rotates expired sessions", async () => {
    render(<PlaceSearch token="test-key" onSelect={vi.fn()} />);
    search("Bud"); await advance(); const oldSession = JSON.parse(fetchMock.mock.calls[0][1].body).session;
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" }); expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await advance(180_000); search("Buda"); await advance();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).session).not.toBe(oldSession);
  });
  it("disables unconfigured search, reports safe errors and supports retry", async () => {
    const { rerender } = render(<PlaceSearch token="" onSelect={vi.fn()} />);
    expect(screen.getByRole("combobox")).toBeDisabled(); rerender(<PlaceSearch token="test-key" onSelect={vi.fn()} />);
    fetchMock.mockResolvedValueOnce(response({}, 429)); search("Bud"); await advance();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("korlát"), { id: "map-search" });
    fireEvent.click(screen.getByRole("button", { name: "Újra" })); await advance(); expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(60_000); expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Újra" })); await advance(); expect(screen.getByRole("option")).toBeInTheDocument();
    expect(mapErrorMessage({ status: 401 })).toContain("hozzáférése"); expect(mapErrorMessage(new Error("secret"))).toContain("internetkapcsolatot");
  });
  it("rejects malformed coordinates from the provider", async () => {
    fetchMock.mockResolvedValueOnce(response({ features: [{ ...feature, geometry: { type: "Point", coordinates: [19, 999] } }] }));
    await expect(retrievePlace("test", "test-key", "session", new AbortController().signal)).rejects.toThrow();
  });
  it("refreshes expired suggestions instead of retrieving with an expired session", async () => {
    render(<PlaceSearch token="test-key" onSelect={vi.fn()} />);
    search("Bud"); await advance(); await advance(180_000);
    fireEvent.click(screen.getByRole("button", { name: /Budapest/ }));
    expect(error).toHaveBeenCalledWith(expect.stringContaining("elévültek"), { id: "map-search" });
    await advance(); expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([url]) => url === "/api/maps/suggest")).toBe(true);
  });
});
