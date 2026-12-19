import type { Tone } from "../../lib/components";
import { displayValue } from "../../lib/extras";
import { degrees, reading, setting } from "../../lib/format";
import type { StateReader } from "../../lib/hass";
import type { HotWaterConfig } from "./config";

export type HotWaterState = "offline" | "off" | "recirculating" | "ready" | "holding" | "waiting";

export interface HotWaterView {
  state: HotWaterState;
  returnTemp: string;
  outletTemp: string;
  headline: string;
  detail: string;
  tone: Tone;
  enabled: boolean;
  scheduleOn: boolean;
  readings: Array<{ key: string; label: string; value: string; active: boolean; entity: string }>;
  setpoints: Array<{ label: string; value: string; entity: string }>;
}

/**
 * The Shelly script decides when the pump runs; this explains what it's doing
 * from the same readings: pump on, return above the start point, or holding
 * because a tap is open (Navien flow with the pump off).
 */
export function hotWaterView(r: StateReader, c: HotWaterConfig): HotWaterView {
  const enableState = r.state(c.enable);
  const pumpOn = r.isOn(c.pump);
  const ret = r.num(c.return_temp);
  const flow = r.num(c.flow);
  const start = r.num(c.start_below);
  const stop = r.num(c.stop_above);
  const startText = start === null ? "–" : `${setting(start)}°`;
  const stopText = stop === null ? "–" : `${setting(stop)}°`;

  let state: HotWaterState;
  let headline: string;
  let detail = "";
  let tone: Tone;
  if (enableState === undefined) {
    [state, headline, tone] = ["offline", "Recirc offline", "danger"];
  } else if (enableState === "off") {
    [state, headline, tone] = ["off", "Off", "neutral"];
    if (!r.isOn(c.schedule)) detail = "schedule paused";
  } else if (pumpOn) {
    [state, headline, tone] = ["recirculating", "Recirculating", "warning"];
    detail = `stops above ${stopText}`;
  } else if (ret !== null && start !== null && ret >= start) {
    [state, headline, tone] = ["ready", "Ready", "success"];
    detail = `pump starts below ${startText}`;
  } else if (flow !== null && flow > c.idle_draw_gpm) {
    [state, headline, tone] = ["holding", "Holding", "info"];
    detail = `water in use · ${reading(flow, 1)} gpm`;
  } else {
    [state, headline, tone] = ["waiting", "Starting", "info"];
    detail = `return below ${startText}`;
  }

  return {
    state,
    returnTemp: degrees(ret),
    outletTemp: degrees(r.num(c.outlet_temp)),
    headline,
    detail,
    tone,
    enabled: enableState === "on",
    scheduleOn: r.isOn(c.schedule),
    readings: [
      { key: "return", label: "Return", value: degrees(ret), active: false, entity: c.return_temp },
      { key: "outlet", label: "Outlet", value: degrees(r.num(c.outlet_temp)), active: false, entity: c.outlet_temp },
      {
        key: "flow",
        label: "Flow",
        value: flow === null ? "–" : `${reading(flow, 1)} gpm`,
        // Lit only for a tap draw, not the pump's own loop flow
        active: flow !== null && flow > (pumpOn ? c.run_draw_gpm : c.idle_draw_gpm),
        entity: c.flow,
      },
      { key: "pump", label: "Pump", value: displayValue(r, c.pump), active: pumpOn, entity: c.pump },
    ],
    setpoints: [
      { label: "Start below", value: startText, entity: c.start_below },
      { label: "Stop above", value: stopText, entity: c.stop_above },
    ],
  };
}
