import { RELEASE_NOTES } from "../lib/releaseNotes";

export function VersionInfo() {
  const current = RELEASE_NOTES.find((r) => r.version === __APP_VERSION__);
  const older = RELEASE_NOTES.filter((r) => r !== current);

  return (
    <div>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Version {__APP_VERSION__}</div>
      {current && (
        <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13 }}>
          {current.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
      {older.length > 0 && (
        <details style={{ marginTop: 8, fontSize: 13 }}>
          <summary className="muted" style={{ cursor: "pointer" }}>Earlier versions</summary>
          {older.map((r) => (
            <div key={r.version} style={{ marginTop: 6 }}>
              <strong>{r.version}</strong>
              <ul style={{ margin: "2px 0 0", paddingLeft: 18 }}>
                {r.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
