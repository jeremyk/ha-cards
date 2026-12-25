// Entry point: importing a card or view module registers its element.
import "./cards/hrv/hrv-status-card";
import "./cards/zone/radiant-zone-card";
import "./cards/zones/climate-zones-card";
import "./cards/dial/thermostat-dial-card";
import "./cards/hot-water/hot-water-card";
import "./cards/presence/presence-card";
import "./cards/house/house-controls-card";
import "./cards/space/space-card";
import "./cards/attention/attention-card";
import "./cards/weather/home-weather-card";
import "./cards/alarm/alarm-card";
import "./cards/keypad/alarm-keypad-card";
import "./views/columns/columns-view";

console.info(
  `%c ha-cards %c ${__VERSION__} `,
  "color:#fff;background:#03a9f4;padding:2px 4px;border-radius:3px 0 0 3px",
  "color:#03a9f4;background:#e1f5fe;padding:2px 4px;border-radius:0 3px 3px 0",
);
