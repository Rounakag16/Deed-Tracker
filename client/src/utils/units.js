// Allowed land-area units. Every area value (parcel total area, plot area,
// area transferred on a link) must carry one of these. Keep in sync with
// server/src/utils/units.js - the server enforces the same rule.
export const AREA_UNITS = ["ACRE", "KATHA", "CHATTAK", "SQ FEET", "DECIMAL"];

const hasText = (v) => v != null && String(v).trim().length > 0;

// "2.5" + "ACRE" -> "2.5 ACRE". Older data saved before units existed has
// no unit, so it's shown as-is rather than hidden.
export function formatArea(value, unit) {
  if (!hasText(value)) return "";
  const v = String(value).trim();
  return unit ? `${v} ${unit}` : v;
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
    if (needsUnit(lp.area, lp.areaUnit)) errors.push(`${num}: select a unit for parcel ${i + 1}'s total area`);
    (lp.plots || []).forEach((pl, j) => {
      if (needsUnit(pl.area, pl.areaUnit)) errors.push(`${num}: select a unit for parcel ${i + 1}, plot ${j + 1}'s area`);
    });
  });
  return errors;
}
