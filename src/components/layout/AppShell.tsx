import { useEffect, useState, type ReactNode } from "react";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import { useSignOut } from "./useSignOut";

const COLLAPSED_KEY = "sidebar-collapsed";

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

/** Signed-in layout: sidebar + sticky top bar around the page. */
function AppShell({ children }: { children: ReactNode }) {
  const signOut = useSignOut();
  const [collapsed, setCollapsed] = useState(readCollapsed);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_KEY, String(collapsed));
    } catch {
      /* storage unavailable */
    }
  }, [collapsed]);

  return (
    <div className="app">
      <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)} onSignOut={signOut} />
      <div className="main">
        <TopBar onSignOut={() => void signOut()} />
        <main className="page-body">{children}</main>
      </div>
    </div>
  );
}

export default AppShell;
