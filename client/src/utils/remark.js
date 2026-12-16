// Remark shortened to fit on a wire between two cards. The full text is in the
// link popover, the lineage panel and the printed relationship list.
export function shortRemark(remark, max = 32) {
  const s = (remark || "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}
