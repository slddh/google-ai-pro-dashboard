import { useEffect, useState } from "react";
import { DesktopWidgetView } from "./views/DesktopWidgetView";
import { FullDashboardView } from "./views/FullDashboardView";
import { MiniBarView } from "./views/MiniBarView";

function resolveRoute(): string {
  const hash = window.location.hash.replace(/^#/, "");
  if (hash) return hash;
  return window.location.pathname || "/widget";
}

export function App() {
  const [route, setRoute] = useState<string>(() => resolveRoute());

  useEffect(() => {
    const onHashChange = () => setRoute(resolveRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  if (route.startsWith("/minibar")) {
    return <MiniBarView />;
  }
  if (route.startsWith("/dashboard")) {
    return <FullDashboardView />;
  }
  return <DesktopWidgetView />;
}

export default App;
