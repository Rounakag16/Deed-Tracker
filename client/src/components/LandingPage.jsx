// Public landing page - the only thing a signed-out visitor can see besides
// the sign-in form. No data is fetched here.

const BRASS = "#c98a3b";
const BRASS_SOFT = "#a9723a";
const VERDIGRIS = "#4f9a8c";
const SURFACE = "#1b2027";
const BORDER_STRONG = "#3a4350";
const INK = "#e9e6dc";
const INK_MUTED = "#8d94a3";

// Decorative lineage sketch: two source deeds converge into one, which then
// splits into two - the converge/diverge idea the app is built around.
function LineageSketch() {
  const node = (x, y, label, sub, accent) => (
    <g>
      <rect x={x} y={y} width="150" height="54" rx="9" fill={SURFACE} stroke={BORDER_STRONG} />
      <rect x={x} y={y + 9} width="3" height="36" rx="1.5" fill={accent} />
      <text x={x + 16} y={y + 23} fontSize="13" fontFamily="Fraunces, Georgia, serif" fontWeight="600" fill={INK}>
        {label}
      </text>
      <text x={x + 16} y={y + 41} fontSize="10.5" fontFamily="Inter, sans-serif" fill={INK_MUTED}>
        {sub}
      </text>
    </g>
  );
  const wire = (x1, y1, x2, y2, dashed) => {
    const my = (y1 + y2) / 2;
    const d = `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
    return (
      <g>
        <path d={d} fill="none" stroke={BRASS} strokeWidth="6" opacity="0.14" style={{ filter: "blur(2px)" }} />
        <path d={d} fill="none" stroke={dashed ? BRASS : BRASS_SOFT} strokeWidth="1.6" strokeDasharray={dashed ? "5,4" : undefined} />
      </g>
    );
  };
  return (
    <svg viewBox="0 0 420 330" className="w-full max-w-[460px]" aria-hidden="true">
      {wire(95, 64, 210, 138)}
      {wire(325, 64, 210, 138)}
      {wire(210, 192, 95, 266)}
      {wire(210, 192, 325, 266, true)}
      {node(20, 10, "Deed 1124", "2.40 ACRE", "#5c6373")}
      {node(250, 10, "Deed 1187", "18 KATHA", "#5c6373")}
      {node(135, 138, "Deed 2031", "Purchaser · Seller", VERDIGRIS)}
      {node(20, 266, "Deed 2310", "1.20 ACRE", "#5c6373")}
      {node(250, 266, "Deed 2356", "unsaved", BRASS)}
    </svg>
  );
}

const FEATURES = [
  {
    title: "Trace the full chain",
    body: "Every deed is a node. Parcels that merge from several sellers or split among several buyers stay connected, back to the root deed.",
  },
  {
    title: "Find any parcel",
    body: "Search by khatiya, RS or LR plot, mouja, deed or volume number, or by any purchaser or seller, and see each match highlighted on the graph.",
  },
  {
    title: "Export and print",
    body: "Download a workspace to Excel, print individual deed records, or print the whole lineage as a tiled A4 poster.",
  },
];

export default function LandingPage({ onSignIn, notice }) {
  return (
    <div
      className="min-h-screen bg-canvas text-ink flex flex-col"
      style={{ backgroundImage: "radial-gradient(#2b323c 1px, transparent 1px)", backgroundSize: "26px 26px" }}
    >
      <header className="border-b border-border bg-canvas/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-md border border-brass/50 bg-brass/10 flex items-center justify-center">
              <span className="w-2 h-2 rounded-full bg-brass" />
            </span>
            <span className="font-serif text-lg font-semibold tracking-tight">DeedTracker</span>
          </div>
          <button
            onClick={onSignIn}
            className="text-sm font-medium border border-border-strong px-4 py-2 rounded-lg hover:bg-surface-raised transition-colors"
          >
            Sign in
          </button>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 pt-16 pb-14 grid lg:grid-cols-[1.1fr_1fr] gap-12 items-center">
          <div className="animate-fade-in-up">
            <p className="text-xs uppercase tracking-[0.2em] text-brass mb-5">Land deed lineage</p>
            <h1 className="font-serif text-4xl sm:text-5xl leading-[1.08] font-semibold mb-6">
              Every deed, every parcel,
              <br />
              <span className="text-ink-muted">every hand it passed through.</span>
            </h1>
            <p className="text-ink-muted text-base leading-relaxed max-w-xl mb-8">
              DeedTracker records how land is bought, divided and combined over the years: who bought from whom,
              which plots and khatiyas moved, and how much area changed hands, recorded in acres, katha, chattak,
              square feet or decimal.
            </p>
            {notice && (
              <div className="mb-6 max-w-xl text-sm bg-brass/10 border border-brass/30 text-brass rounded-lg px-4 py-3">
                {notice}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={onSignIn}
                className="bg-brass hover:bg-brass-soft text-canvas font-medium px-6 py-3 rounded-lg transition-colors active:scale-95 shadow-sm"
              >
                Sign in to DeedTracker
              </button>
              <span className="text-xs text-ink-faint">Authorised users only</span>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end animate-fade-in-up">
            <LineageSketch />
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-6 pb-20">
          <div className="grid md:grid-cols-3 gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-surface border border-border rounded-xl p-6">
                <h2 className="font-serif text-lg font-semibold mb-2">{f.title}</h2>
                <p className="text-sm text-ink-muted leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-6 py-5 text-xs text-ink-faint flex flex-wrap gap-x-6 gap-y-1 justify-between">
          <span>Private records system. Access is restricted to accounts issued by the administrator.</span>
          <span>You are signed out automatically when you close DeedTracker.</span>
        </div>
      </footer>
    </div>
  );
}
