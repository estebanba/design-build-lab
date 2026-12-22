import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "dockview-react/dist/styles/dockview.css";
import "./styles.css";
import { Providers } from "./app/Providers";
import { App } from "./app/App";

// tooltips: the first waits half a second, the next ones along a row show at once (review C1)
{
  let warm = 0;
  document.addEventListener("pointerover", (e) => {
    if (!(e.target as Element).closest?.("[data-tip]")) return;
    window.clearTimeout(warm);
    warm = window.setTimeout(() => document.documentElement.classList.add("tips-warm"), 550);
  });
  document.addEventListener("pointerout", (e) => {
    if (!(e.target as Element).closest?.("[data-tip]")) return;
    window.clearTimeout(warm);
    warm = window.setTimeout(() => document.documentElement.classList.remove("tips-warm"), 400);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>,
);
