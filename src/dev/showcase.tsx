import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";

import { Showcase } from "../showcase/Showcase";

const lab = new URLSearchParams(location.search).has("lab");
const Lab = lazy(() => import("../lab/Lab").then(({ Lab }) => ({ default: Lab })));
if (lab) document.title = "Obstacle lab · Marble Mayhem";

const root = document.querySelector<HTMLDivElement>("#app");

if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      {lab ? (
        <Suspense fallback="Loading lab…">
          <Lab />
        </Suspense>
      ) : (
        <Showcase />
      )}
    </StrictMode>,
  );
}
