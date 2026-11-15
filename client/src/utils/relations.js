// Relation of a purchaser/seller to the relative named alongside them.
// The relative's name is stored in `fatherName` (kept for compatibility);
// `relation` says which relative it is. Keep in sync with
// server/src/utils/relations.js.
export const RELATIONS = [
  { value: "F/O", label: "F/O (Father)" },
  { value: "M/O", label: "M/O (Mother)" },
  { value: "W/O", label: "W/O (Wife of)" },
  { value: "H/O", label: "H/O (Husband of)" },
];
export const DEFAULT_RELATION = "F/O";

// Deeds saved before this field existed have no relation - they were all
// entered as father's names, so F/O is the correct reading for them.
export const relationOf = (person) => person?.relation || DEFAULT_RELATION;

// "Ram Kumar" + { relation: "W/O", fatherName: "Shyam" } -> "W/O Shyam"
export function relativeText(person) {
  const rel = (person?.fatherName || "").trim();
  return rel ? `${relationOf(person)} ${rel}` : "";
}
