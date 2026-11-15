// How a party is identified by a relative on the deed: "<name>, F/O <relative>".
// The relative's name stays in the existing `fatherName` field (schema field
// names are load-bearing across search/export/highlighting); `relation`
// says which relative it is. Keep in sync with client/src/utils/relations.js.
const RELATIONS = ["F/O", "M/O", "W/O", "H/O"];
const DEFAULT_RELATION = "F/O";

module.exports = { RELATIONS, DEFAULT_RELATION };
