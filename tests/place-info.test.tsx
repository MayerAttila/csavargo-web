import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { parsePlaceInfo, formatOpeningHours, formatOpeningHoursForDay } from "@/components/maps/place-metadata";
import { PlaceInfoPanel } from "@/components/maps/place-info";
import { findSamplePlace } from "@/components/maps/search-api";

describe("place information", () => {
  it("shows today's intervals and keeps the weekly schedule collapsed", () => {
    vi.setSystemTime(new Date(2026, 10, 17, 12));
    try {
      const openingHours = [
        { open: { day: 1, time: "1800" }, close: { day: 2, time: "0200" } },
        { open: { day: 2, time: "0900" }, close: { day: 2, time: "1700" } },
      ];
      render(<PlaceInfoPanel layout="grid" point={{ id: "p", label: "Hely", coordinates: [19, 47], info: { openingHours } }} onRetry={vi.fn()} />);
      const today = screen.getByText("Ma:").closest("summary")!;
      expect(today).toHaveTextContent("Ma: 00:00–02:00, 09:00–17:00");
      expect(today.parentElement).not.toHaveAttribute("open");
      fireEvent.click(today);
      expect(today.parentElement).toHaveAttribute("open");
      expect(formatOpeningHoursForDay(openingHours, 3)).toBe("Zárva");
      expect(formatOpeningHoursForDay([{ open: { day: 0, time: "0000" } }], 3)).toBe("0–24");
    } finally { vi.useRealTimers(); }
  });
  it("maps supplied metadata and formats split/overnight opening hours in Hungarian", () => {
    const info = parsePlaceInfo({ rating: 4.61, price_level: "$$", website: "https://example.com", phone: "+3611234567", open_hours: { periods: [
      { open: { day: 1, time: "0800" }, close: { day: 1, time: "1200" } },
      { open: { day: 1, time: "1400" }, close: { day: 2, time: "0200" } },
    ] } });
    render(<PlaceInfoPanel point={{ id: "p", label: "Étterem", coordinates: [19, 47], info }} onRetry={vi.fn()} />);
    expect(screen.getByText("4,61 / 5")).toBeInTheDocument(); expect(screen.getByText("$$")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Nyitvatartás"));
    expect(screen.getByText("08:00–12:00, 14:00–02:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Hivatalos weboldal" })).toHaveAttribute("href", "https://example.com");
  });
  it("does not invent missing/invalid data or expose unsafe website links", () => {
    const info = parsePlaceInfo({ rating: 99, price_level: "free", website: "javascript:alert(1)", open_hours: { periods: [{ open: { day: 10, time: "2500" } }] } });
    render(<PlaceInfoPanel point={{ id: "p", label: "Hely", coordinates: [19, 47], info }} onRetry={vi.fn()} />);
    expect(screen.getAllByText("Nincs adat")).toHaveLength(3); expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(formatOpeningHours([{ open: { day: 0, time: "0000" } }]).every((day) => day.hours === "0–24")).toBe(true);
  });

  it("shows seasonal provider hours and holiday exceptions as separate Hungarian rows", () => {
    const openingHoursText = 'Jan 01-Feb 29 Mo-Fr 08:00-16:00; Mar 01-Oct 23 Mo-Fr 08:00-18:00; PH off; Mo 08:00-14:00 "by appointment; call"';
    render(<PlaceInfoPanel layout="grid" point={{ id: "p", label: "Arborétum", coordinates: [19, 47], info: { openingHoursText } }} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("jan. 1. – febr. 29.");
    expect(rows[0]).toHaveTextContent("hétfő–péntek");
    expect(rows[0]).toHaveTextContent("08:00–16:00");
    expect(rows[1]).toHaveTextContent("márc. 1. – okt. 23.");
    expect(rows[2]).toHaveTextContent("munkaszüneti napokon");
    expect(rows[2]).toHaveTextContent("Zárva");
    expect(rows[3]).toHaveTextContent('Mo 08:00-14:00 "by appointment; call"');
  });
  it("shows pending state and supports retry after a delivery error", () => {
    const onRetry = vi.fn(); const point = { id: "p", label: "Hely", coordinates: [19, 47] as [number, number] };
    const { rerender } = render(<PlaceInfoPanel point={point} status="loading" onRetry={onRetry} />);
    expect(screen.getByRole("status")).toHaveTextContent("Helyadatok betöltése");
    rerender(<PlaceInfoPanel point={point} status="error" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Helyadatok újrapróbálása" })); expect(onRetry).toHaveBeenCalledOnce();
  });
  it("rejects nearby name mismatches and identically named places far from a sample", async () => {
    const point = { id: "sample", label: "Országház", address: "Budapest, Kossuth Lajos tér 1–3.", coordinates: [19.0452, 47.507] as [number, number] };
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ suggestions: [{ name: "Más hely", place_id: "other" }] }) });
    vi.stubGlobal("fetch", fetchMock);
    try {
      expect(await findSamplePlace(point, "test-key", new AbortController().signal)).toBeNull(); expect(fetchMock).toHaveBeenCalledOnce();
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toBe("Országház Budapest");
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ suggestions: [{ name: "Országház", place_id: "wrong-location" }] }) });
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ features: [{ geometry: { type: "Point", coordinates: [20, 48] }, properties: { place_id: "wrong-location", name: "Országház" } }] }) });
      expect(await findSamplePlace(point, "test-key", new AbortController().signal)).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });
});
