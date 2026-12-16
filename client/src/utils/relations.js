// Relation of a purchaser/seller to the relative named alongside them.
// The relative's name is stored in `fatherName` (kept for compatibility);
// `relation` says which relative it is. Keep in sync with
// server/src/utils/relations.js.
export const RELATIONS = [
  { value: "S/O", label: "S/O (Son of)" },
  { value: "D/O", label: "D/O (Daughter of)" },
  { value: "W/O", label: "W/O (Wife of)" },
  { value: "Rep By", label: "Rep By (Represented By)" },
];

// Blank until the user picks one. Older deeds may still hold a retired
// relation (F/O, M/O, H/O, Heir of) or none; none of those maps onto a
// current choice, so they read as "not chosen" rather than a guess.
export const relationOf = (person) =>
  RELATIONS.some((r) => r.value === person?.relation) ? person.relation : "";

// "Rina" + { relation: "W/O", fatherName: "Shyam" } -> "W/O Shyam"
// With no relation chosen, just the relative's name.
export function relativeText(person) {
  const rel = (person?.fatherName || "").trim();
  return rel ? `${relationOf(person)} ${rel}`.trim() : "";
}

// "1. Rina, 2. Mia". Serial numbers are display-only; they aren't saved.
export const numberedNames = (people) =>
  (people || [])
    .map((p) => p.name)
    .filter(Boolean)
    .map((name, i) => `${i + 1}. ${name}`)
    .join(", ");
