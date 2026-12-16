const express = require("express");
const mongoose = require("mongoose");
const Deed = require("../models/Deed");
const Relationship = require("../models/Relationship");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router({ mergeParams: true });

// GET /api/workspaces/:workspaceId/relationships
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { workspaceId } = req.params;
    const relationships = await Relationship.find({ workspaceId });
    res.json(relationships);
  })
);

// BFS: is `target` reachable from `start` by following existing edges
// forward (source -> target)? Used to reject an edge that would close a
// multi-hop cycle (A->B->C, then someone tries to add C->A).
function hasPath(adjacency, start, target) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const node = queue.shift();
    if (node === target) return true;
    for (const next of adjacency.get(node) || []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

// POST /api/workspaces/:workspaceId/relationships
// Body: { relationships: [ { sourceDeedId, targetDeedId, remark }, ... ] }
// Supports creating several edges at once - "connect mode" batches its picks
// and sends them all when you hit Save.
//
// Cycle prevention: rejects any candidate edge source->target where target
// can already reach source via existing edges (that would mean source
// ends up reachable from itself once the new edge is added: A->B->...->A).
// Checked against existing saved edges AND earlier edges in the same
// batch, so a cycle introduced entirely within one batch is also caught.
// All-or-nothing: if any candidate is a self-loop or would close a cycle,
// none of the batch is inserted, so the user gets one clear error instead
// of a half-applied save.
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { workspaceId } = req.params;
    const raw = Array.isArray(req.body.relationships) ? req.body.relationships : [req.body];
    // Whitelist fields - the body must not be able to choose _id/workspaceId.
    const incoming = raw.map((r) => ({
      sourceDeedId: String(r?.sourceDeedId ?? ""),
      targetDeedId: String(r?.targetDeedId ?? ""),
      note: r?.remark ?? "",
    }));
    if (incoming.length === 0) return res.status(400).json({ error: "No links to create" });

    const selfLoop = incoming.find((r) => r.sourceDeedId === r.targetDeedId);
    if (selfLoop) {
      return res.status(400).json({ error: "A deed cannot derive from itself" });
    }

    if (incoming.some((r) => typeof r.note !== "string")) {
      return res.status(400).json({ error: "Link remark must be text" });
    }

    // Both ends must be real deeds in THIS workspace. Without this check a
    // link could point at a deed in another workspace (or at nothing),
    // producing edges no view can draw and that cascade deletes miss.
    const ids = [...new Set(incoming.flatMap((r) => [r.sourceDeedId, r.targetDeedId]))];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({ error: "Invalid deed id in link" });
    }
    const found = await Deed.countDocuments({ _id: { $in: ids }, workspaceId });
    if (found !== ids.length) {
      return res.status(400).json({ error: "A link refers to a deed that is not in this workspace" });
    }

    const existing = await Relationship.find({ workspaceId }, "sourceDeedId targetDeedId");
    const adjacency = new Map();
    const addEdge = (s, t) => {
      if (!adjacency.has(s)) adjacency.set(s, new Set());
      adjacency.get(s).add(t);
    };
    existing.forEach((r) => addEdge(String(r.sourceDeedId), String(r.targetDeedId)));
    const existingPairs = new Set(existing.map((r) => `${r.sourceDeedId}>${r.targetDeedId}`));

    // Drop exact duplicates (already saved, or repeated within this batch)
    // up front instead of relying on the unique index to reject them.
    const toInsert = [];
    const seenPairs = new Set();
    for (const r of incoming) {
      const pair = `${r.sourceDeedId}>${r.targetDeedId}`;
      if (existingPairs.has(pair) || seenPairs.has(pair)) continue;
      seenPairs.add(pair);
      if (hasPath(adjacency, r.targetDeedId, r.sourceDeedId)) {
        return res.status(400).json({
          error: "That link would create a cycle (a deed derived from itself through an earlier chain)",
        });
      }
      addEdge(r.sourceDeedId, r.targetDeedId);
      toInsert.push({ ...r, workspaceId });
    }

    const skipped = incoming.length - toInsert.length;
    const created = toInsert.length ? await Relationship.insertMany(toInsert, { ordered: true }) : [];
    if (skipped > 0) {
      return res.status(207).json({ created, warning: `${skipped} link(s) already existed and were skipped` });
    }
    res.status(201).json(created);
  })
);

// PUT /api/workspaces/:workspaceId/relationships/:relationshipId
// Body: { remark }. Only the remark is editable — source/target/workspace are
// structural and shouldn't change after creation.
router.put(
  "/:relationshipId",
  asyncHandler(async (req, res) => {
    const { workspaceId, relationshipId } = req.params;
    const { remark } = req.body;
    if (typeof remark !== "string") {
      return res.status(400).json({ error: "Link remark must be text" });
    }
    // An older link's area is already part of the remark the user just edited
    // (see utils/linkRemark.js), so clear it or it would show twice.
    const updates = { note: remark, areaTransferred: "", areaTransferredUnit: "" };
    const rel = await Relationship.findOneAndUpdate(
      { _id: relationshipId, workspaceId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!rel) return res.status(404).json({ error: "Relationship not found" });
    res.json(rel);
  })
);

// DELETE /api/workspaces/:workspaceId/relationships/:relationshipId
router.delete(
  "/:relationshipId",
  asyncHandler(async (req, res) => {
    const { workspaceId, relationshipId } = req.params;
    const rel = await Relationship.findOneAndDelete({ _id: relationshipId, workspaceId });
    if (!rel) return res.status(404).json({ error: "Relationship not found" });
    res.json({ success: true });
  })
);

module.exports = router;
