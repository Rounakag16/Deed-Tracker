// Allowed land-area units. Every area value (parcel total purchase area, plot
// area) must carry one of these. Keep in sync with
// server/src/utils/units.js - the server enforces the same rule.
export const AREA_UNITS = ["ACRE", "KATHA", "CHATTAK", "SQ FEET", "DECIMAL"];

// The unit new areas start in, and the one other units are compared in.
export const DEFAULT_AREA_UNIT = "DECIMAL";

// How many of the inner unit make up 1 of the outer unit, from the user's
// "Measurements & Conversion" chart. Each pair uses the chart's own line for
// it, so ACRE is 100 decimal but also 60 katha (99 decimal): that small
// mismatch is the chart's, and the user asked to keep it. The chart has no
// acre-chattak line; 960 is its 60 katha x 16 chattak.
// Keep the DECIMAL column in sync with server/src/utils/units.js.
const RATES = {
  ACRE: { DECIMAL: 100, KATHA: 60, CHATTAK: 960, "SQ FEET": 43200 },
  KATHA: { DECIMAL: 1.65, ACRE: 1 / 60, CHATTAK: 16, "SQ FEET": 720 },
  CHATTAK: { DECIMAL: 0.1031, ACRE: 1 / 960, KATHA: 0.0625, "SQ FEET": 45 },
  "SQ FEET": { DECIMAL: 1 / 436.36, ACRE: 1 / 43200, KATHA: 1 / 720, CHATTAK: 1 / 45 },
  DECIMAL: { ACRE: 1 / 100, KATHA: 0.606, CHATTAK: 9.7, "SQ FEET": 436.36 },
};

const hasText = (v) => v != null && String(v).trim().length > 0;

// "2.5" + "ACRE" -> "2.5 ACRE". Older data saved before units existed has
// no unit, so it's shown as-is rather than hidden.
export function formatArea(value, unit) {
  if (!hasText(value)) return "";
  const v = String(value).trim();
  return unit ? `${v} ${unit}` : v;
}

// Plain non-negative number, thousands commas allowed ("1,200"). Anything
// else (blank, text, negative) counts as 0.
function areaNumber(value) {
  let s = String(value ?? "").trim();
  if (/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : 0;
}

// 4 decimal places, like the chart. Below 1, 4 significant digits instead, so
// a small area in a big unit (1 SQ FEET in ACRE) doesn't round away to 0.
function roundArea(n) {
  if (n >= 1) return String(Number(n.toFixed(4)));
  return Number(n.toPrecision(4)).toFixed(10).replace(/\.?0+$/, "");
}

// An area converted to another unit, as text: ("10", "DECIMAL", "KATHA") ->
// "6.06". "" when it can't be converted (blank, zero, text, unknown unit).
export function convertArea(value, from, to) {
  const n = areaNumber(value);
  if (!(n > 0)) return "";
  if (from === to) return String(n);
  const rate = RATES[from]?.[to];
  return rate ? roundArea(n * rate) : "";
}

const toDecimal = (value, unit) => convertArea(value, unit, DEFAULT_AREA_UNIT);

// "(3.3 DECIMAL)" for an area saved in another unit. "" when it's already in
// decimal, has no unit, or isn't a plain number.
export function decimalNote(value, unit) {
  if (!unit || unit === DEFAULT_AREA_UNIT) return "";
  const decimal = toDecimal(value, unit);
  return decimal ? `(${decimal} ${DEFAULT_AREA_UNIT})` : "";
}

// How a saved area is shown: the unit it was saved in, then its decimal
// equivalent, e.g. "2 KATHA (3.3 DECIMAL)".
export function displayArea(value, unit) {
  return [formatArea(value, unit), decimalNote(value, unit)].filter(Boolean).join(" ");
}

// Sum of a parcel's plot areas, always in DECIMAL: "5 DECIMAL" and "2 KATHA"
// give "8.3 DECIMAL". Old plots saved without a unit can't be converted, so
// they're totalled separately ("8.3 DECIMAL + 4"). "" when no plot has an area.
export function plotAreaTotal(plots) {
  const entered = (plots || []).filter((p) => hasText(p?.area));
  if (entered.length === 0) return "";
  let decimals = 0;
  let noUnit = 0;
  entered.forEach((p) => {
    if (p.areaUnit) decimals += Number(toDecimal(p.area, p.areaUnit)) || 0;
    else noUnit += areaNumber(p.area);
  });
  // Rounded so 0.1 + 0.2 reads 0.3.
  const parts = [];
  if (decimals > 0) parts.push(formatArea(Number(decimals.toFixed(6)), DEFAULT_AREA_UNIT));
  if (noUnit > 0) parts.push(String(Number(noUnit.toFixed(6))));
  return parts.join(" + ") || "0";
}

// True when an area value has been typed but no unit picked yet.
export function needsUnit(value, unit) {
  return hasText(value) && !unit;
}

// Client-side mirror of the server's deedAreaErrors(), so a missing unit is
// caught before the request goes out, with a message that says where.
export function deedAreaErrors(deed) {
  const errors = [];
  const num = deed?.deedInfo?.deedNumber ? `Deed ${deed.deedInfo.deedNumber}` : "Unsaved deed";
  (deed?.landParcels || []).forEach((lp, i) => {
    if (needsUnit(lp.area, lp.areaUnit)) errors.push(`${num}: select a unit for parcel ${i + 1}'s total purchase area`);
    (lp.plots || []).forEach((pl, j) => {
      if (needsUnit(pl.area, pl.areaUnit)) errors.push(`${num}: select a unit for parcel ${i + 1}, plot ${j + 1}'s area`);
    });
  });
  return errors;
}
