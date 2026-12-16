const mongoose = require("mongoose");
const { AREA_UNITS } = require("../utils/units");
const { remarkOf } = require("../utils/linkRemark");

// Directed edge: targetDeed "derives from" sourceDeed.
// A deed can appear as sourceDeedId on many edges (diverges into several
// later deeds) and/or as targetDeedId on many edges (converges from several
// earlier deeds) - that's the whole graph model.

const relationshipSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    sourceDeedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Deed",
      required: true,
      index: true,
    },
    targetDeedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Deed",
      required: true,
      index: true,
    },
    // The API exposes a single `remark` (see toJSON below), stored in `note`.
    // The two area fields only hold values on links saved by older versions.
    areaTransferred: { type: String, default: "" },
    areaTransferredUnit: { type: String, enum: ["", ...AREA_UNITS], default: "" },
    note: { type: String, default: "" },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, { areaTransferred, areaTransferredUnit, note, ...rest }) => ({
        ...rest,
        remark: remarkOf(doc),
      }),
    },
  }
);

relationshipSchema.index(
  { workspaceId: 1, sourceDeedId: 1, targetDeedId: 1 },
  { unique: true }
);

module.exports = mongoose.model("Relationship", relationshipSchema);
