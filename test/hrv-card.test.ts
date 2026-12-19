import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { HrvStatusCard } from "../src/cards/hrv/hrv-status-card";
import { fakeHass, states } from "./fixtures";

beforeAll(async () => {
  await import("../src/index");
});

afterEach(() => {
  document.body.innerHTML = "";
});

async function mount(s = states()) {
  const { hass, calls } = fakeHass(s);
  const card = document.createElement("hrv-status-card") as HrvStatusCard;
  card.setConfig({ type: "custom:hrv-status-card" });
  card.hass = hass;
  document.body.appendChild(card);
  await card.updateComplete;
  const root = card.shadowRoot!;
  const text = () => root.textContent!.replace(/\s+/g, " ");
  const byText = (selector: string, needle: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find((el) => el.textContent!.includes(needle))!;
  return { card, hass, calls, root, text, byText };
}

describe("hrv-status-card", () => {
  it("registers once and lists itself in the card picker", () => {
    expect(customElements.get("hrv-status-card")).toBeDefined();
    expect(window.customCards?.filter((c) => c.type === "hrv-status-card")).toHaveLength(1);
  });

  it("renders the level, status, triggers and unit block", async () => {
    const { text } = await mount();
    for (const s of ["Medium", "54 / 45%", "Steady", "Home", "Hum Δ", ">220", "Link OK", "Filter OK", "supply 62°", "(70%)", "Recovery 82%", "Bypass closed"]) {
      expect(text()).toContain(s);
    }
  });

  it("starts a dashboard boost from the Boost button", async () => {
    const { calls, byText } = await mount();
    byText("button", "Boost 30 min").click();
    expect(calls).toEqual([
      { domain: "script", service: "turn_on", data: { entity_id: "script.hrv_bath_boost", variables: { reason: "dashboard" } } },
    ]);
  });

  it("disables End boost when nothing is boosting", async () => {
    const { byText } = await mount();
    expect((byText("button", "End boost") as HTMLButtonElement).disabled).toBe(true);
  });

  it("opens a trigger's threshold helper when its box is tapped", async () => {
    const { card, byText } = await mount();
    const opened = vi.fn();
    card.addEventListener("hass-more-info", (e) => opened((e as CustomEvent).detail.entityId));
    byText(".box", "CO₂").click();
    expect(opened).toHaveBeenCalledWith("input_number.hrv_boost_co2_start");
  });

  it("shows only the status and boost buttons in compact mode", async () => {
    const { hass } = fakeHass(states());
    const card = document.createElement("hrv-status-card") as HrvStatusCard;
    card.setConfig({ type: "custom:hrv-status-card", compact: true });
    card.hass = hass;
    document.body.appendChild(card);
    await card.updateComplete;
    const text = card.shadowRoot!.textContent!.replace(/\s+/g, " ");
    expect(text).toContain("Steady");
    expect(text).toContain("Boost 30 min");
    expect(text).toContain("End boost");
    for (const gone of ["Away → Low", "Hum Δ", "Link OK"]) expect(text).not.toContain(gone);
  });

  it("ignores state changes for entities it does not show", async () => {
    const { card, hass } = await mount();
    const render = vi.spyOn(card as unknown as { render: () => unknown }, "render");
    card.hass = { ...hass, states: { ...hass.states, "light.kitchen": hass.states["person.jeremy"] } };
    await card.updateComplete;
    expect(render).not.toHaveBeenCalled();

    card.hass = { ...hass, states: states({ "sensor.first_floor_air_quality_co2": "1200" }) };
    await card.updateComplete;
    expect(render).toHaveBeenCalledTimes(1);
  });
});
