# Changelog

## 0.1.0

- Keep the appearance color swatch and live preview in sync when editing the
  hex color field.

- Return to Browse icons when canceling the icon picker and to the original
  appearance action when closing the book chooser or editor.

- Return keyboard focus to the filename editor's Preview action after closing
  its review, and to Edit note locations after closing the editor in Settings.

- Remove excessive blank space in narrow native settings rows by bundling the
  reviewed Material Plugins UI 0.1.1-preview.4 presentation update.

- Apply book colors and icons to restored background tabs before their first
  activation, and restore decorations when the host mounts or replaces tab headers.

- Validate expanded folder-note filenames before selection or rename planning;
  report unsafe folders without hiding other books or guessing another note name.

- Decorate Explorer rows when they mount or are replaced, including after startup
  and in detached windows; cancel observers and queued work when services stop.
- Read only the current configuration-directory filename record. Keep standalone index defaults, reject invalid current records, and leave old root files untouched. Remove previous-settings transfer screens and imports.

- Bundle the pinned Material Plugins native UI foundation with scoped generated
  styles, preserved native search, draft/focus updates and renderer cleanup.
- Lead with book appearance, separate tab display preferences from shared data,
  and add source navigation, health freshness and ownership recovery.
- Add appearance validation, explicit Cancel, icon-picker focus return and
  inline failures; distinguish opening a book from editing its appearance.
- Separate applied/proposed filenames, retain fields across mode changes, add
  Reset draft, and summarize reviewed writes before raw record details.
- Recheck ownership after queued migration work drains and expose incomplete
  rollback without hiding preference-restoration failures.
- Harden draft-release checks for exact versions, source ancestry and all assets.

- Rename the display/package identity to Book Settings / obsidian-book-settings,
  preserving the book-workspace plugin ID, commands and saved settings.

- Add standalone read-only book health and a declared optional diagnostic capability for coordinator aggregation.

- Initial standalone Book Settings implementation with current settings-note discovery.
- Optional API v1 service ownership with independent current settings.
