import React from "react";
import { logFrontendError } from "../lib/api";

type State = { error: Error | null; componentStack: string };

/**
 * Last-resort error screen. If React rendering throws anywhere, the operator
 * (non-technical, offline, can only take photos) would otherwise stare at a
 * blank white window. This replaces it with a photographable report. Styles
 * are inline so the screen renders even if the stylesheet failed to load.
 */
export default class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { error: null, componentStack: "" };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const stack = info.componentStack ?? "";
    this.setState({ componentStack: stack });
    logFrontendError("react-crash", `${String(error)} | component stack: ${stack}`);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          overflow: "auto",
          background: "#7f1d1d",
          color: "#fff",
          padding: "40px",
          fontFamily: "'Segoe UI', system-ui, sans-serif",
          zIndex: 99999,
        }}
      >
        <h1 style={{ fontSize: "26px", margin: "0 0 12px" }}>
          The app ran into a problem and stopped
        </h1>
        <p style={{ fontSize: "17px", maxWidth: "700px", lineHeight: 1.5 }}>
          Your patient data is <b>not</b> lost. Please <b>take a photo of this whole
          screen</b> and send it to support, then press the button below to restart
          the app.
        </p>
        <button
          onClick={() => window.location.reload()}
          style={{
            fontSize: "17px",
            padding: "10px 24px",
            margin: "8px 0 24px",
            border: "none",
            borderRadius: "6px",
            background: "#fff",
            color: "#7f1d1d",
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Restart the app
        </button>
        <pre
          style={{
            background: "rgba(0,0,0,0.35)",
            padding: "14px",
            borderRadius: "6px",
            fontSize: "13px",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            maxWidth: "900px",
          }}
        >
          {String(this.state.error)}
          {"\n"}
          {this.state.componentStack.split("\n").slice(0, 12).join("\n")}
        </pre>
        <p style={{ fontSize: "13px", opacity: 0.85 }}>
          App version {__APP_VERSION__} — {new Date().toLocaleString()} — details also
          saved to error.log
        </p>
      </div>
    );
  }
}
