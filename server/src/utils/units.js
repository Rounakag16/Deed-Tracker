// Allowed land-area units. Every area value in the app (parcel total purchase
// area, plot area) must carry exactly one of these. Keep in sync with client/src/utils/units.js.
const AREA_UNITS = ["ACRE", "KATHA", "CHATTAK", "SQ FEET", "DECIMAL"];

const DEFAULT_AREA_UNIT = "DECIMAL";

// Decimals in 1 of each unit, from the user's "Measurements & Conversion"
// chart. Keep in sync with RATES in client/src/utils/units.js.
const DECIMALS_PER = { ACRE: 100, KATHA: 1.65, CHATTAK: 0.1031, "SQ FEET": 1 / 436.36, DECIMAL: 1 };

const hasText = (v) => typeof v === "string" ? v.trim().length > 0 : v != null && String(v).trim().length > 0;

const formatArea = (value, unit) => {
  const v = String(value ?? "").trim();
  if (!v) return "";
  return unit ? `${v} ${unit}` : v;
};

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

// An area in decimal, as text. "" when it can't be converted (blank, zero,
// text, unknown unit).
function toDecimal(value, unit) {
  const n = areaNumber(value);
  if (!(n > 0) || !DECIMALS_PER[unit]) return "";
  return unit === DEFAULT_AREA_UNIT ? String(n) : roundArea(n * DECIMALS_PER[unit]);
}

// "(3.3 DECIMAL)" for an area saved in another unit. "" when it's already in
// decimal, has no unit, or isn't a plain number.
function decimalNote(value, unit) {
  if (!unit || unit === DEFAULT_AREA_UNIT) return "";
  const decimal = toDecimal(value, unit);
  return decimal ? `(${decimal} ${DEFAULT_AREA_UNIT})` : "";
}

// How a saved area is shown: the unit it was saved in, then its decimal
// equivalent, e.g. "2 KATHA (3.3 DECIMAL)".
function displayArea(value, unit) {
  return [formatArea(value, unit), decimalNote(value, unit)].filter(Boolean).join(" ");
}

// Sum of a parcel's plot areas, always in DECIMAL: "5 DECIMAL" and "2 KATHA"
// give "8.3 DECIMAL". Old plots saved without a unit can't be converted, so
// they're totalled separately ("8.3 DECIMAL + 4"). "" when no plot has an area.
function plotAreaTotal(plots) {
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

// An area unit is valid if it's one of AREA_UNITS, or blank when there is
// no area value at all. A non-blank area value with no/unknown unit is an
// error - "select from only these units" is enforced, not suggested.
function areaUnitError(value, unit, label) {
  if (unit && !AREA_UNITS.includes(unit)) {
    return `${label}: unit must be one of ${AREA_UNITS.join(", ")}`;
  }
  if (hasText(value) && !unit) {
    return `${label}: select a unit (${AREA_UNITS.join(", ")})`;
  }
  return null;
}

// Returns a list of human-readable errors for every area in a deed payload.
// Only checks landParcels if they're present in the payload, so a
// position-only PUT doesn't trip over older, unit-less data.
function deedAreaErrors(deed) {
  const errors = [];
  if (!deed || !Array.isArray(deed.landParcels)) return errors;
  const num = deed.deedInfo?.deedNumber ? `Deed ${deed.deedInfo.deedNumber}` : "Deed";
  deed.landParcels.forEach((lp, i) => {
    const e = areaUnitError(lp?.area, lp?.areaUnit, `${num}, parcel ${i + 1} total purchase area`);
    if (e) errors.push(e);
    (lp?.plots || []).forEach((pl, j) => {
      const pe = areaUnitError(pl?.area, pl?.areaUnit, `${num}, parcel ${i + 1} plot ${j + 1} area`);
      if (pe) errors.push(pe);
    });
  });
  return errors;
}

module.exports = { AREA_UNITS, formatArea, displayArea, plotAreaTotal, deedAreaErrors };
