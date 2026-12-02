import { z } from "zod";
import type { PlaceInfo, OpeningPeriod } from "./types";

const timeSchema = z.object({ day: z.number().int().min(0).max(6), time: z.string().regex(/^(?:[01]\d|2[0-3])[0-5]\d$/) });
const metadataSchema = z.object({
  rating: z.number().min(0).max(5).optional().catch(undefined),
  price_level: z.enum(["$", "$$", "$$$", "$$$$"]).optional().catch(undefined),
  open_hours: z.object({ periods: z.array(z.object({ open: timeSchema, close: timeSchema.optional() })).min(1) }).optional().catch(undefined),
  opening_hours_text: z.string().trim().min(1).max(500).optional().catch(undefined),
  phone: z.string().trim().min(1).max(100).optional().catch(undefined),
  website: z.url().refine((url) => ["http:", "https:"].includes(new URL(url).protocol)).optional().catch(undefined),
});

export function parsePlaceInfo(metadata: unknown, categories?: string[]): PlaceInfo {
  const result = metadataSchema.safeParse(metadata);
  const data = result.success ? result.data : {};
  return { rating: data.rating, priceLevel: data.price_level, openingHours: data.open_hours?.periods, openingHoursText: data.opening_hours_text, phone: data.phone, website: data.website, categories };
}

const days = ["Vasárnap", "Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat"];
const time = (value: string) => `${value.slice(0, 2)}:${value.slice(2)}`;
const isAlwaysOpen = (periods: OpeningPeriod[]) =>
  periods.length === 1 && periods[0].open.day === 0 && periods[0].open.time === "0000" && !periods[0].close;

export function formatOpeningHoursForDay(periods: OpeningPeriod[], day: number) {
  if (isAlwaysOpen(periods)) return "0–24";
  return periods.flatMap(({ open, close }) => {
    if (!close) return open.day === day ? [`${time(open.time)}–nincs zárási adat`] : [];
    const dayOffset = (day - open.day + 7) % 7;
    const endOffset = (close.day - open.day + 7) % 7;
    if (dayOffset > endOffset || (dayOffset > 0 && dayOffset === endOffset && close.time === "0000")) return [];

    const start = dayOffset === 0 ? time(open.time) : "00:00";
    const end = dayOffset === endOffset ? time(close.time) : "24:00";
    return [`${start}–${end}`];
  }).sort().join(", ") || "Zárva";
}

export function formatOpeningHours(periods: OpeningPeriod[]) {
  const alwaysOpen = isAlwaysOpen(periods);
  return [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day: days[day], hours: alwaysOpen ? "0–24" : periods.filter((period) => period.open.day === day).map((period) =>
    period.close ? `${time(period.open.time)}–${time(period.close.time)}` : `${time(period.open.time)}–nincs zárási adat`).join(", ") || "Zárva" }));
}

const monthLabels: Record<string, string> = {
  Jan: "jan.", Feb: "febr.", Mar: "márc.", Apr: "ápr.", May: "máj.", Jun: "jún.",
  Jul: "júl.", Aug: "aug.", Sep: "szept.", Oct: "okt.", Nov: "nov.", Dec: "dec.",
};
const dayLabels: Record<string, string> = {
  Mo: "hétfő", Tu: "kedd", We: "szerda", Th: "csütörtök", Fr: "péntek", Sa: "szombat", Su: "vasárnap",
  PH: "munkaszüneti napokon",
};
const monthToken = Object.keys(monthLabels).join("|");
const dayToken = Object.keys(dayLabels).join("|");
const dayRange = "(?:" + dayToken + ")(?:-(?:" + dayToken + "))?";
const timeRange = "\\d{2}:\\d{2}-\\d{2}:\\d{2}";
const openingRule = new RegExp(
  "^(?:(" + monthToken + ") (\\d{1,2})\\s*-\\s*(" + monthToken + ") (\\d{1,2})\\s+)?"
  + "(?:(" + dayRange + "(?:\\s*,\\s*" + dayRange + ")*)\\s+)?"
  + "(off|closed|" + timeRange + "(?:\\s*,\\s*" + timeRange + ")*)$",
);

export function formatOpeningHoursText(text: string) {
  // Semicolons inside quoted provider notes are part of the rule.
  return text.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((part) => part.trim()).filter(Boolean).map((rule) => {
    if (rule === "24/7") return { days: "mindennap", hours: "0–24" };
    const match = openingRule.exec(rule);
    if (!match) return { text: rule };
    const [, fromMonth, fromDay, toMonth, toDay, weekday, hours] = match;
    return {
      season: fromMonth ? [monthLabels[fromMonth] + " " + Number(fromDay) + ".", monthLabels[toMonth] + " " + Number(toDay) + "."].join(" – ") : undefined,
      days: weekday?.split(/\s*,\s*/).map((day) => day.split("-").map((code) => dayLabels[code]).join("–")).join(", "),
      hours: hours === "off" || hours === "closed" ? "Zárva" : hours.split(/\s*,\s*/).map((range) => range.replace("-", "–")).join(", "),
    };
  });
}
