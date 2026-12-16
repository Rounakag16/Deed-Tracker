const express = require("express");
const Deed = require("../models/Deed");
const Relationship = require("../models/Relationship");
const asyncHandler = require("../utils/asyncHandler");
const { remarkOf } = require("../utils/linkRemark");

const router = express.Router();

// Map a search "topic" to the Mongo fields it should match against.
const TOPIC_FIELDS = {
  purchaser: ["purchasers.name", "purchasers.fatherName"],
  purchaserName: ["purchasers.name"],
  purchaserFather: ["purchasers.fatherName"],
  seller: ["sellers.name", "sellers.fatherName"],
  sellerName: ["sellers.name"],
  sellerFather: ["sellers.fatherName"],
  deedNo: ["deedInfo.deedNumber"],
  volumeNo: ["deedInfo.volumeNumber"],
  pageNo: ["deedInfo.pageNumber"],
  officeNo: ["deedInfo.officeNumber"],
  mouja: ["landParcels.mouja"],
  sheetNo: ["landParcels.sheetNo"],
  schedule: ["landParcels.schedule"],
  // `number` is a khatian saved before the RS/LR split - it could be either.
  khatiyaNo: ["landParcels.khatiyas.rs", "landParcels.khatiyas.lr", "landParcels.khatiyas.number"],
  khatiyaNoRS: ["landParcels.khatiyas.rs", "landParcels.khatiyas.number"],
  khatiyaNoLR: ["landParcels.khatiyas.lr", "landParcels.khatiyas.number"],
  plotNoRS: ["landParcels.plots.rs"],
  plotNoLR: ["landParcels.plots.lr"],
  area: ["landParcels.area", "landParcels.plots.area"],
  title: ["title"],
};

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

// Field-scoped search builds a RegExp directly from user input. Land-record
// values routinely contain regex metacharacters that are meaningful
// characters in this domain, not markup - a khatian number like "45(a)", a
// decimal area like "2.5", a plot note like "3+4" - so escape them before
// constructing the RegExp. Without this, searching for any of the above
// either throws (unbalanced "(" is an invalid pattern -> 500) or silently
// matches more than intended ("." matching any character).
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/search?q=...&topic=all|purchaser|seller|...&workspaceId=optional&page=1&limit=25
//
// Every topic, including "all", is a case-insensitive substring match
// (regex with the user's input escaped). "all" used to use Mongo's $text
// index, but $text only matches whole words - typing "12" never found deed
// "I-1234", and a half-typed name in the Ctrl+K palette found nothing.
// Workspaces hold at most a few thousand deeds, so scanning is cheap.
const ALL_FIELDS = [...new Set(Object.values(TOPIC_FIELDS).flat())];

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { q, topic = "all", workspaceId, exact } = req.query;
    if (typeof q !== "string" || !q.trim()) {
      return res.status(400).json({ error: "Query param 'q' is required" });
    }
    if (q.length > 200) return res.status(400).json({ error: "Search text is too long" });
    if (topic !== "all" && !Object.prototype.hasOwnProperty.call(TOPIC_FIELDS, topic)) {
      return res.status(400).json({ error: `Unknown topic '${topic}'` });
    }

    const isExact = exact === "true";
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || DEFAULT_LIMIT));

    const filter = {};
    if (workspaceId) filter.workspaceId = workspaceId;

    const pattern = isExact ? `^${escapeRegex(q.trim())}$` : escapeRegex(q.trim());
    const regex = new RegExp(pattern, "i");
    const fields = topic === "all" ? ALL_FIELDS : TOPIC_FIELDS[topic];
    filter.$or = fields.map((field) => ({ [field]: regex }));

    const query = Deed.find(filter)
      .sort({ "deedInfo.deedNumber": 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit);
    const total = await Deed.countDocuments(filter);

    const deeds = await query;

    // Attach immediate lineage (parents/children) for context with populated details.
    const deedIds = deeds.map((d) => d._id);
    const relatedEdges = await Relationship.find({
      $or: [{ sourceDeedId: { $in: deedIds } }, { targetDeedId: { $in: deedIds } }],
    })
      .populate("sourceDeedId", "deedInfo title purchasers sellers")
      .populate("targetDeedId", "deedInfo title purchasers sellers");

    const results = deeds.map((deed) => {
      const parents = relatedEdges
        .filter((e) => {
          const targetId = e.targetDeedId?._id ? String(e.targetDeedId._id) : String(e.targetDeedId);
          return targetId === String(deed._id);
        })
        .map((e) => {
          const src = e.sourceDeedId;
          return {
            _id: src?._id || src,
            deedNumber: src?.deedInfo?.deedNumber || "(no deed no.)",
            title: src?.title || "",
            remark: remarkOf(e),
          };
        });

      const children = relatedEdges
        .filter((e) => {
          const sourceId = e.sourceDeedId?._id ? String(e.sourceDeedId._id) : String(e.sourceDeedId);
          return sourceId === String(deed._id);
        })
        .map((e) => {
          const tgt = e.targetDeedId;
          return {
            _id: tgt?._id || tgt,
            deedNumber: tgt?.deedInfo?.deedNumber || "(no deed no.)",
            title: tgt?.title || "",
            remark: remarkOf(e),
          };
        });

      return { deed, parents, children };
    });

    res.json({ results, total, page, limit });
  })
);

module.exports = router;
