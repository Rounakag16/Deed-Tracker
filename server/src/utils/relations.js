// How a party is identified by a relative on the deed: "<name>, S/O <relative>".
// The relative's name stays in the existing `fatherName` field (schema field
// names are load-bearing across search/export/highlighting); `relation`
// says which relative it is. Keep in sync with client/src/utils/relations.js.
const RELATIONS = ["S/O", "D/O", "W/O", "Rep By"];

// No longer offered or displayed, but still present on older deeds. The schema
// keeps accepting them so such a deed can be edited without first re-choosing
// every person's relation.
const RETIRED_RELATIONS = ["F/O", "M/O", "H/O", "Heir of"];

// The relation to display: blank when unset or retired.
const relationOf = (person) => (RELATIONS.includes(person?.relation) ? person.relation : "");

module.exports = { RELATIONS, RETIRED_RELATIONS, relationOf };
