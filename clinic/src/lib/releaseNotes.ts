// Newest first. Add an entry whenever the version in package.json / tauri.conf.json / Cargo.toml is bumped.
export const RELEASE_NOTES: { version: string; notes: string[] }[] = [
  {
    version: "1.1.1",
    notes: [
      "Installer now closes a running copy of the app and clears the old screen cache, so the app no longer opens blank after an update.",
      "If something goes wrong, the app shows a message with the version number that you can photograph and send to support.",
      "Version number and these notes are shown under Settings and on the license screen.",
    ],
  },
  {
    version: "1.1.0",
    notes: [
      "Search shows every match: keep scrolling to load more, with an 'End of list' label at the bottom.",
      "Search by full name: type first, father's and grandfather's name to narrow common names.",
    ],
  },
  {
    version: "1.0.1",
    notes: ["Fully offline installer for clinic PCs without internet."],
  },
  {
    version: "1.0.0",
    notes: ["First release."],
  },
];
