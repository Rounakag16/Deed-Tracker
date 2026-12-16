import { useState, useEffect, useCallback, useRef } from "react";
import { api, setUnauthorizedHandler } from "./api";
import LandingPage from "./components/LandingPage";
import LoginPage from "./components/LoginPage";
import {
  isContinuingSession,
  markSignedIn,
  signOutEverywhere,
  clearSignedIn,
  setRemoteLogoutHandler,
} from "./auth/tabSession";
import WorkspaceList from "./components/WorkspaceList";
import Canvas from "./components/Canvas";
import SearchWorkspace from "./components/SearchWorkspace";
import LineageGraph from "./components/LineageGraph";
import DeedTableView from "./components/DeedTableView";
import CommandPalette from "./components/CommandPalette";
import { customConfirm } from "./utils/confirm";

export default function App() {
  // Auth gate: "checking" until we know; then "out" (landing/sign-in) or "in".
  const [authStatus, setAuthStatus] = useState("checking");
  const [user, setUser] = useState(null);
  const [publicView, setPublicView] = useState("landing"); // "landing" | "login"
  const [notice, setNotice] = useState("");

  const [workspace, setWorkspace] = useState(null);
  const [tab, setTab] = useState("canvas"); // "canvas" | "search" | "lineage" | "table"
  const [selectedDeedId, setSelectedDeedId] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [navError, setNavError] = useState("");
  // True while the canvas holds drafts/links/sidebar edits not yet saved.
  // Leaving the canvas unmounts it, which would silently discard them.
  const unsavedRef = useRef(false);
  const handleUnsavedChange = useCallback((v) => {
    unsavedRef.current = v;
  }, []);

  const confirmLeave = async () => {
    if (tab !== "canvas" || !unsavedRef.current) return true;
    const ok = await customConfirm("You have unsaved deeds, links or edits on the canvas. Leave and discard them?");
    if (ok) unsavedRef.current = false;
    return ok;
  };

  const switchTab = async (next) => {
    if (next === tab) return;
    if (!(await confirmLeave())) return;
    setTab(next);
  };

  const handleSelectSearchResult = async (deed) => {
    if (!(await confirmLeave())) return;
    setNavError("");
    if (workspace && String(deed.workspaceId) === String(workspace._id)) {
      setSelectedDeedId(deed._id);
      setTab("lineage");
      return;
    }
    // Result belongs to a different workspace than the one currently open -
    // switch to it first.
    try {
      const ws = await api.getWorkspace(deed.workspaceId);
      setWorkspace(ws);
      setSelectedDeedId(deed._id);
      setTab("lineage");
    } catch (e) {
      setNavError(`Could not open that deed's workspace: ${e.message}`);
    }
  };

  const leaveWorkspace = async () => {
    if (!(await confirmLeave())) return;
    setWorkspace(null);
    setTab("canvas");
    setSelectedDeedId(null);
  };

  const resetAppState = () => {
    setWorkspace(null);
    setTab("canvas");
    setSelectedDeedId(null);
    setPaletteOpen(false);
  };

  // Session ended underneath us (expired, idle timeout, signed out in another
  // tab, or a 401 from any API call): back to the sign-in screen.
  const handleSessionEnded = useCallback((message) => {
    clearSignedIn();
    setUser(null);
    setAuthStatus("out");
    setPublicView("login");
    setNotice(message);
    resetAppState();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => handleSessionEnded("Your session has ended. Please sign in again."));
    setRemoteLogoutHandler(() => handleSessionEnded("You were signed out."));
    return () => setUnauthorizedHandler(null);
  }, [handleSessionEnded]);

  // On load: a reload (or another open DeedTracker tab) keeps the session;
  // coming back after closing the site revokes any leftover session so the
  // user has to sign in again.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const continuing = await isContinuingSession();
      if (continuing) {
        try {
          const { user } = await api.me();
          if (cancelled) return;
          setUser(user);
          setAuthStatus("in");
          return;
        } catch {
          clearSignedIn();
        }
      } else {
        await api.logout().catch(() => {});
      }
      if (!cancelled) setAuthStatus("out");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignedIn = (u) => {
    markSignedIn();
    setNotice("");
    setUser(u);
    setAuthStatus("in");
  };

  const handleSignOut = async () => {
    if (!(await confirmLeave())) return;
    await api.logout().catch(() => {});
    signOutEverywhere();
    setUser(null);
    setAuthStatus("out");
    setPublicView("landing");
    setNotice("");
    resetAppState();
  };

  // Global keyboard shortcuts
  useEffect(() => {
    if (authStatus !== "in") return;
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [authStatus]);

  if (authStatus === "checking") {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-ink-faint text-sm">Loading…</div>
    );
  }

  if (authStatus !== "in") {
    return publicView === "login" ? (
      <LoginPage
        notice={notice}
        onSignedIn={handleSignedIn}
        onBack={() => {
          setNotice("");
          setPublicView("landing");
        }}
      />
    ) : (
      <LandingPage notice={notice} onSignIn={() => setPublicView("login")} />
    );
  }

  const accountMenu = (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-ink-faint hidden sm:inline" title="Signed in">
        {user?.username}
      </span>
      <button
        onClick={handleSignOut}
        className="text-ink-muted hover:text-ink border border-border px-3 py-1.5 rounded-lg hover:bg-surface-raised transition-colors"
      >
        Sign out
      </button>
    </div>
  );

  if (!workspace) {
    return <WorkspaceList onOpen={setWorkspace} accountMenu={accountMenu} />;
  }

  return (
    <div className="h-screen flex flex-col">
      <div className="bg-surface border-b border-border shrink-0">
        <div className="max-w-6xl mx-auto px-4 flex items-center gap-4">
          <button
            onClick={leaveWorkspace}
            className="text-sm text-ink-faint hover:text-ink-muted py-3"
          >
            ← All workspaces
          </button>
          <button
            onClick={() => switchTab("canvas")}
            className={`py-3 border-b-2 text-sm px-2 ${
              tab === "canvas" ? "border-brass font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            Workspace
          </button>
          <button
            onClick={() => switchTab("search")}
            className={`py-3 border-b-2 text-sm px-2 ${
              tab === "search" ? "border-brass font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            Search
          </button>
          <button
            onClick={() => switchTab("table")}
            className={`py-3 border-b-2 text-sm px-2 flex items-center gap-1.5 ${
              tab === "table" ? "border-brass font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M10 4v16M4 4h16a1 1 0 011 1v14a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1z" />
            </svg>
            Table
          </button>
          <button
            onClick={() => switchTab("lineage")}
            className={`py-3 border-b-2 text-sm px-2 ${
              tab === "lineage" ? "border-brass font-medium text-ink" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            Lineage
          </button>
          <div className="flex-1" />
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex items-center gap-2 text-sm text-ink-faint hover:text-ink-muted transition-colors px-3 py-1.5 rounded-lg hover:bg-surface-raised"
            title="Search deeds (Ctrl+K)"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <kbd className="text-[10px] bg-surface-raised border border-border rounded px-1.5 py-0.5">Ctrl+K</kbd>
          </button>
          {accountMenu}
        </div>
      </div>

      {navError && (
        <div className="bg-brick/10 border-b border-brick/30 text-brick px-4 py-2 text-sm flex items-center gap-3">
          <span className="flex-1">{navError}</span>
          <button onClick={() => setNavError("")} className="text-xs hover:underline">Dismiss</button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto">
        {tab === "canvas" ? (
          <Canvas workspace={workspace} onView={() => switchTab("lineage")} onUnsavedChange={handleUnsavedChange} />
        ) : tab === "search" ? (
          <SearchWorkspace workspace={workspace} />
        ) : tab === "table" ? (
          <DeedTableView
            workspace={workspace}
            onSelectDeed={handleSelectSearchResult}
          />
        ) : (
          <LineageGraph
            workspace={workspace}
            onBack={() => switchTab("canvas")}
            initialSelectedId={selectedDeedId}
          />
        )}
      </div>

      {paletteOpen && (
        <CommandPalette
          workspace={workspace}
          onSelectDeed={(deed) => { setPaletteOpen(false); handleSelectSearchResult(deed); }}
          onClose={() => setPaletteOpen(false)}
        />
      )}
    </div>
  );
}
