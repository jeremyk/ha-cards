import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { HomeWeatherCard } from "../src/cards/weather/home-weather-card";
import { chartGeometry, dominantCondition, outlook, radarGeometry, radarTimes, smoothPath, weatherView, type Forecast } from "../src/cards/weather/model";
import { StateReader } from "../src/lib/hass";
import { NOW, entity, fakeHass } from "./fixtures";

type Spec = Parameters<typeof entity>[1];
const statesOf = (specs: Record<string, Spec>) => Object.fromEntries(Object.entries(specs).map(([id, s]) => [id, entity(id, s)]));

/** Hours from 7 pm on 2026-12-19 (local), as met.no sends them. */
const hours = (rows: Array<[string, number, number?]>): Forecast[] =>
  rows.map(([condition, precipitation, wind], i) => ({
    datetime: new Date(Date.parse("2026-12-20T03:00:00Z") + i * 3600_000).toISOString(),
    condition,
    precipitation,
    temperature: 42 - i / 4,
    wind_speed: wind ?? 8,
  }));

// Tonight's forecast: dry overnight, rain from 8 am with a snow mix at 6–8 am, windy
const TONIGHT = hours([
  ...Array.from({ length: 11 }, (): [string, number] => ["cloudy", 0]),
  ["snowy-rainy", 0],
  ["snowy-rainy", 0],
  ["rainy", 0.01],
  ["rainy", 0.02],
  ["rainy", 0.05],
  ["rainy", 0.07, 24],
  ["rainy", 0.07],
  ["rainy", 0.08],
]);
const opts = { unit: "in", windWarn: 20, windUnit: "mph" };

describe("weather outlook", () => {
  it("says when rain starts, how much, snow mix and wind", () => {
    expect(outlook(TONIGHT, opts)).toEqual({ text: "Dry until about 6 am, then rain · .30″ · snow mix possible 6–8 am · wind to 24 mph", tone: "warning" });
  });

  it("says when rain stops when it's raining now", () => {
    const now = hours([["rainy", 0.05], ["rainy", 0.1], ["cloudy", 0], ["cloudy", 0], ["rainy", 0.01]]);
    expect(outlook(now, opts)).toEqual({ text: "Rain until about 9 pm · .15″", tone: "info" });
  });

  it("is plain when the next day is dry", () => {
    expect(outlook(hours([["cloudy", 0], ["clear-night", 0]]), opts)).toEqual({ text: "Dry for the next 24 hours", tone: "info" });
    expect(outlook([], opts)).toBeNull();
  });

  it("lets precipitation win the icon for the next few hours", () => {
    expect(dominantCondition(hours([["cloudy", 0], ["cloudy", 0], ["rainy", 0.02]]))).toBe("rainy");
    expect(dominantCondition(hours([["cloudy", 0], ["partlycloudy", 0], ["cloudy", 0]]))).toBe("cloudy");
  });
});

const STATES = statesOf({
  "weather.home": { state: "cloudy", attributes: { temperature: 42, humidity: 89, wind_speed: 8.95, wind_bearing: 166, precipitation_unit: "in", wind_speed_unit: "mph" } },
  "sensor.outside": { state: "43.4", attributes: { unit_of_measurement: "°F" } },
  "zone.home": { state: "0", attributes: { latitude: 47.5614, longitude: -122.2792 } },
  "sun.sun": { state: "below_horizon", attributes: { next_rising: "2026-12-20T15:56:00Z", next_setting: "2026-12-21T00:20:00Z" } },
  "sensor.nws_alerts": { state: "1", attributes: { Alerts: [{ Event: "Wind Advisory", Ends: "2026-12-20T16:00:00-08:00", URL: "https://alerts.weather.gov/x" }] } },
});
const DAILY: Forecast[] = [
  { datetime: "2026-12-19T20:00:00Z", condition: "cloudy", temperature: 42, templow: 41, precipitation: 0 },
  { datetime: "2026-12-20T20:00:00Z", condition: "rainy", temperature: 41, templow: 36, precipitation: 0.96 },
  { datetime: "2026-12-21T20:00:00Z", condition: "partlycloudy", temperature: 40, templow: 34, precipitation: 0.06 },
];

describe("weather view", () => {
  it("lays out now, your reading, alerts, days and the next hours", () => {
    const v = weatherView(new StateReader(STATES, NOW), { type: "custom:home-weather-card", entity: "weather.home", local: { entity: "sensor.outside", label: "4606" }, alerts: "sensor.nws_alerts" }, TONIGHT, DAILY, new Date("2026-12-19T19:00:00-08:00"));
    expect(v).toMatchObject({ temp: "42°", condition: "Cloudy", humidity: "Humidity 89%", wind: "Wind 9 mph S", sun: "7:56a · 4:20p", local: { value: "43°", label: "4606" } });
    expect(v.alerts).toEqual([{ text: "Wind Advisory · until 4:00p", url: "https://alerts.weather.gov/x" }]);
    expect(v.days.map((d) => [d.label, d.high, d.low, d.rainText])).toEqual([
      ["Today", 42, 41, ".00″"],
      ["Sun", 41, 36, ".96″"],
      ["Mon", 40, 34, ".06″"],
    ]);
    expect(v.hours.map((h) => h.label)).toEqual(["7p", "8p", "9p", "10p", "11p", "12a", "1a", "2a"]);
    expect(v.hours.map((h) => [h.rainText, h.dry])[0]).toEqual([".00″", true]);
  });
});

describe("home-weather-card", () => {
  beforeAll(async () => {
    await import("../src/index");
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("subscribes to forecasts and switches panels", async () => {
    const { hass } = fakeHass(STATES);
    const subs: Array<Record<string, unknown>> = [];
    hass.connection = {
      subscribeMessage: async <T,>(cb: (m: T) => void, msg: Record<string, unknown>) => {
        subs.push(msg);
        cb({ forecast: msg.forecast_type === "hourly" ? TONIGHT : DAILY } as T);
        return async () => undefined;
      },
    };
    const card = document.createElement("home-weather-card") as unknown as HomeWeatherCard;
    card.setConfig({ type: "custom:home-weather-card", entity: "weather.home", alerts: "sensor.nws_alerts" });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    await card.updateComplete;
    expect(subs.map((s) => s.forecast_type).sort()).toEqual(["daily", "hourly"]);
    const root = card.shadowRoot!;
    expect(root.querySelectorAll(".fc-head > div")).toHaveLength(3);
    expect(root.querySelectorAll(".pt.hi")).toHaveLength(3);
    expect(root.querySelectorAll(".dot.hi")).toHaveLength(3);
    expect(root.querySelectorAll(".dot.lo")).toHaveLength(3);
    const notices = [...root.querySelectorAll(".notices > div")];
    expect(notices.map((el) => el.className)).toEqual(["alerts", "outlook"]);
    expect(root.querySelectorAll(".alerts .alert")).toHaveLength(1);
    expect(root.querySelector(".outlook")!.textContent).toContain("then rain");
    [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => b.textContent!.includes("Radar"))!.click();
    await card.updateComplete;
    expect(root.querySelector(".fc")).toBeNull();
    const frames = root.querySelectorAll<HTMLImageElement>("img.frame");
    expect(frames).toHaveLength(13);
    expect(frames[0].src).toContain("mapservices.weather.noaa.gov");
    expect(frames[0].src).toContain("size=960%2C960");
    expect(root.querySelector(".badge")!.textContent).toContain("45 mi");
    expect(root.querySelector<HTMLButtonElement>(".play")!.getAttribute("aria-label")).toBe("Pause");
    const scrub = root.querySelector<HTMLInputElement>(".scrub")!;
    expect(scrub.max).toBe("12");
    scrub.value = "12";
    scrub.dispatchEvent(new Event("input"));
    await card.updateComplete;
    expect(root.querySelector<HTMLButtonElement>(".play")!.getAttribute("aria-label")).toBe("Replay");
    expect(root.querySelector(".time")!.textContent).toContain("live");
    root.querySelector<HTMLButtonElement>(".play")!.click();
    await card.updateComplete;
    expect(root.querySelector<HTMLButtonElement>(".play")!.getAttribute("aria-label")).toBe("Pause");
    expect(root.querySelector<HTMLInputElement>(".scrub")!.value).toBe("0");
    const beforeLayers = root.querySelector(".layers");
    root.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click();
    await card.updateComplete;
    expect(root.querySelector(".badge")!.textContent).toContain("30 mi");
    expect(root.querySelector(".layers")).not.toBe(beforeLayers);
  });
});

describe("forecast chart geometry", () => {
  it("puts highs above lows on one scale and scales rain bars", () => {
    const g = chartGeometry(
      [
        { label: "Today", icon: "", high: 42, low: 41, rain: 0, rainText: ".00″", dry: true },
        { label: "Sun", icon: "", high: 41, low: 36, rain: 0.96, rainText: ".96″", dry: false },
      ],
      "in",
    );
    expect(g.high[0]![1]).toBeLessThan(g.low[0]![1]);
    expect(g.high.map((p) => p![0])).toEqual([50, 150]);
    expect(g.bars).toEqual([0, 1]);
    expect(smoothPath(g.high)).toMatch(/^M50,[\d.]+ C83\.3,/);
    expect(smoothPath([[50, 80], [150, 50], [250, 20]])).toBe("M50,80.0 C83.3,70.0 116.7,60.0 150,50.0 C183.3,40.0 216.7,30.0 250,20.0");
    expect(smoothPath([null, [50, 10], null])).toBe("");
  });
});

describe("radar map geometry", () => {
  it("covers the box with tiles and centres the house", () => {
    const g = radarGeometry(47.5614, -122.2792, 30);
    const [x0, y0, x1, y1] = g.bbox;
    expect(x1 - x0).toBeCloseTo(y1 - y0);
    // 30 miles each way at this latitude is about 143 km of Mercator metres
    expect((x1 - x0) / 2 / 1000).toBeCloseTo(71.6, 0);
    expect(g.zoom).toBe(10);
    const lefts = g.tiles.map((t) => t.left);
    const rights = g.tiles.map((t) => t.left + t.size);
    expect(Math.min(...lefts)).toBeLessThanOrEqual(0);
    expect(Math.max(...rights)).toBeGreaterThanOrEqual(100);
    expect(radarTimes(Date.parse("2026-12-20T05:44:00Z")).map((t) => new Date(t).toISOString().slice(11, 16))).toEqual([
      "04:30", "04:36", "04:42", "04:48", "04:54", "05:00", "05:06", "05:12", "05:18", "05:24", "05:30", "05:36", "05:42",
    ]);
  });
});
