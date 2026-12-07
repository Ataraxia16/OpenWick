// The sector names in the stock lists (lib/universe), translated where they're shown. The names
// stay English in the data, in links and in filters; sectorName() is only for display.
import { loc, locx } from "./i18n.js";

locx("Financial Services"); locx("Capital Goods"); locx("Construction Materials"); locx("Power");
locx("Fast Moving Consumer Goods"); locx("Chemicals"); locx("Healthcare"); locx("Metals & Mining"); locx("Services");
locx("Oil Gas & Consumable Fuels"); locx("Realty"); locx("Construction"); locx("Information Technology");
locx("Automobile and Auto Components"); locx("Consumer Durables"); locx("Consumer Services"); locx("Telecommunication");
locx("Diversified"); locx("Textiles"); locx("Media Entertainment & Publication"); locx("Consumer Cyclical");
locx("Basic Materials"); locx("Consumer Defensive"); locx("Industrials"); locx("Communication Services");
locx("Utilities"); locx("Technology"); locx("Real Estate"); locx("Energy"); locx("Other"); locx("Crypto");

export const sectorName = (s) => (s ? loc(s) : s);

// Size classes from the stock lists (lib/universe.js), shown the same way.
locx("Large cap"); locx("Mid cap"); locx("Small cap");
export const capName = sectorName;
