// Allowed land-area units. Every area value in the app (parcel total area,
// plot area, area transferred on a relationship) must carry exactly one of
// these. Keep in sync with client/src/utils/units.js.
const AREA_UNITS = ["ACRE", "KATHA", "CHATTAK", "SQ FEET", "DECIMAL"];

const hasText = (v) => typeof v === "string" ? v.trim().length > 0 : v != null && String(v).trim().length > 0;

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
    const e = areaUnitError(lp?.area, lp?.areaUnit, `${num}, parcel ${i + 1} total area`);
    if (e) errors.push(e);
    (lp?.plots || []).forEach((pl, j) => {
      const pe = areaUnitError(pl?.area, pl?.areaUnit, `${num}, parcel ${i + 1} plot ${j + 1} area`);
      if (pe) errors.push(pe);
    });
  });
  return errors;
}

module.exports = { AREA_UNITS, areaUnitError, deedAreaErrors };
