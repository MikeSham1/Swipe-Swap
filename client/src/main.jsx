import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Repo-wide: add red outlines to missing required inputs after submit attempt.
// Also scrolls to the first invalid field.
document.addEventListener(
  "submit",
  (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    form.classList.add("was-submitted");
    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(":invalid");
      if (firstInvalid) {
        const scrollTargetId = firstInvalid.getAttribute?.("data-scroll-target");
        const explicitTarget = scrollTargetId ? document.getElementById(scrollTargetId) : null;
        const customPicker = firstInvalid.closest?.(".custom-picker");
        const scrollTarget =
          explicitTarget ||
          customPicker?.querySelector?.(".custom-picker-input") ||
          (firstInvalid instanceof HTMLElement ? firstInvalid : null);

        if (scrollTarget && typeof scrollTarget.scrollIntoView === "function") {
          requestAnimationFrame(() => {
            scrollTarget.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
            if (scrollTarget instanceof HTMLElement && typeof scrollTarget.focus === "function") {
              scrollTarget.focus({ preventScroll: true });
            }
          });
        }
      }
      e.preventDefault();
    }
  },
  true
);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
