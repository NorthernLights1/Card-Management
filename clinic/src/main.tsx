import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { logFrontendError } from "./lib/api";

// Every uncaught error must end up visible on screen AND in error.log — the
// operator can photograph a message, but nobody will ever open devtools on
// the clinic PC. Vanilla DOM (no React) so the banner works even if React
// itself is wedged.
function showErrorBanner(detail: string) {
  const id = "global-error-banner";
  let banner = document.getElementById(id);
  if (!banner) {
    banner = document.createElement("div");
    banner.id = id;
    banner.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:99998;background:#b91c1c;color:#fff;" +
      "font:14px/1.5 'Segoe UI',system-ui,sans-serif;padding:10px 44px 10px 14px;" +
      "white-space:pre-wrap;word-break:break-word;";
    const close = document.createElement("button");
    close.textContent = "✕";
    close.setAttribute("aria-label", "Dismiss");
    close.style.cssText =
      "position:absolute;top:6px;right:8px;background:none;border:none;color:#fff;" +
      "font-size:16px;cursor:pointer;";
    close.onclick = () => document.getElementById(id)?.remove();
    banner.appendChild(close);
    const text = document.createElement("div");
    text.id = `${id}-text`;
    banner.appendChild(text);
    document.body.appendChild(banner);
  }
  const text = document.getElementById(`${id}-text`);
  if (text) {
    text.textContent =
      "Something went wrong — please take a photo of this message and tell support " +
      `what you were doing:\n${detail}\n(App version ${__APP_VERSION__} — also saved to error.log)`;
  }
}

window.addEventListener("error", (e) => {
  const detail = `${e.message} (at ${e.filename}:${e.lineno})`;
  logFrontendError("uncaught-error", detail);
  showErrorBanner(detail);
});

window.addEventListener("unhandledrejection", (e) => {
  const detail = String(e.reason);
  logFrontendError("unhandled-rejection", detail);
  showErrorBanner(detail);
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
