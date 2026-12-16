const { formatArea } = require("./units");

// A link carries one free-text remark, stored in `note`. Links saved before
// that also have an area transferred; it's shown as the start of the remark so
// it isn't lost, and becomes part of the text the next time it's edited.
const remarkOf = (rel) =>
  [formatArea(rel.areaTransferred, rel.areaTransferredUnit), (rel.note || "").trim()]
    .filter(Boolean)
    .join(" - ");

module.exports = { remarkOf };
