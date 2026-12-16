const express = require("express");
const Deed = require("../models/Deed");
const Relationship = require("../models/Relationship");
const Workspace = require("../models/Workspace");
const asyncHandler = require("../utils/asyncHandler");
const { deedAreaErrors } = require("../utils/units");

const router = express.Router({ mergeParams: true });

// GET /api/workspaces/:workspaceId/deeds
// Deliberately NOT paginated: the canvas/lineage view needs the complete
// deed graph for a workspace to lay out and wire correctly - paginating
// this list would silently hide deeds from the DAG. Pagination lives on
// the workspace list and search instead, where partial results are safe.
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { workspaceId } = req.params;
    const deeds = await Deed.find({ workspaceId }).sort({ createdAt: 1 });
    res.json(deeds);
  })
);

// POST /api/workspaces/:workspaceId/deeds
// Body: { deeds: [ {...deedFields} , ... ] }  -- supports creating several at once
// (e.g. "add 5 deeds" on the canvas before wiring them together)
// insertMany is run ordered:true, which validates every document up front:
// if any deed fails validation (e.g. missing deed number), none of the
// batch is inserted - matches the all-or-nothing batching Canvas.jsx
// already assumes when it maps created[i] back onto draftDeeds by index.
// The ValidationError is caught by the generic error handler as a 400.
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { workspaceId } = req.params;
    if (!(await Workspace.exists({ _id: workspaceId }))) {
      return res.status(404).json({ error: "Workspace not found" });
    }
    const incoming = (Array.isArray(req.body.deeds) ? req.body.deeds : [req.body]).map(
      // Same stripping as PUT: never let the body pick an _id or workspace.
      ({ _id, __v, createdAt, updatedAt, workspaceId: _w, _tempId, ...fields }) => fields
    );
    if (incoming.length === 0) return res.status(400).json({ error: "No deeds to create" });
    const unitErrors = incoming.flatMap(deedAreaErrors);
    if (unitErrors.length) return res.status(400).json({ error: unitErrors.join("; ") });
    const docs = incoming.map((d) => ({ ...d, workspaceId }));
    const created = await Deed.insertMany(docs, { ordered: true });
    res.status(201).json(created);
  })
);

// PUT /api/workspaces/:workspaceId/deeds/:deedId
// The client already strips _id/__v/createdAt/updatedAt/workspaceId before
// sending an update (see Canvas.jsx's onSave), but that's a client-side
// courtesy, not a guarantee - strip them here too so a stray/old client
// build can't move a deed to a different workspace or overwrite its id
// via the request body.
router.put(
  "/:deedId",
  asyncHandler(async (req, res) => {
    const { workspaceId, deedId } = req.params;
    const { _id, __v, createdAt, updatedAt, workspaceId: _workspaceId, ...fields } = req.body;
    const unitErrors = deedAreaErrors(fields);
    if (unitErrors.length) return res.status(400).json({ error: unitErrors.join("; ") });
    const deed = await Deed.findOneAndUpdate(
      { _id: deedId, workspaceId },
      { $set: fields },
      { new: true, runValidators: true, context: "query" }
    );
    if (!deed) return res.status(404).json({ error: "Deed not found" });
    res.json(deed);
  })
);

// DELETE /api/workspaces/:workspaceId/deeds/:deedId  (cascades to its edges)
router.delete(
  "/:deedId",
  asyncHandler(async (req, res) => {
    const { workspaceId, deedId } = req.params;
    const deed = await Deed.findOneAndDelete({ _id: deedId, workspaceId });
    if (!deed) return res.status(404).json({ error: "Deed not found" });
    await Relationship.deleteMany({
      workspaceId,
      $or: [{ sourceDeedId: deedId }, { targetDeedId: deedId }],
    });
    res.json({ success: true });
  })
);

module.exports = router;
