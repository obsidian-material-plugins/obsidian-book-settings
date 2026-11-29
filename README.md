# Book Settings

Choose book appearance and shared settings-note filenames, with optional coordinator integration.

This is an unreleased local implementation. It has no Community Directory entry or published release yet.

Formerly called Book Workspace. Book Settings owns book appearance and shared
settings-note filenames; Quartz Workspace Sync provides optional discovery,
monitoring and coordination. The source/package name is `obsidian-book-settings`.
The existing plugin ID and installation folder remain `book-workspace`, so this
name change does not move saved settings or require a data migration. The source
repository is prepared separately from this unreleased development build.

It works independently and may negotiate companion-integration/v1 with Quartz Workspace Sync.
The coordinator must support that API before both plugins can run together; incompatible enabled coordinators pause this plugin.
No plugin is installed, enabled, or configured automatically.

## Shared settings

Read only plugin-settings.json in the vault configuration directory. Use index.md when it is absent; invalid or unsupported current records pause settings-note features. Old root records are left untouched. Loading creates no record or default properties.

Book appearance and local display preferences come first. The compact applied
filename summary opens **Edit note locations**, where the detailed editor keeps
a separate draft and explicit Preview/Apply. Valid custom inputs show complete
Markdown filenames; invalid drafts are retained when the editor is reopened.
Open-book and appearance pickers name their task and show the source note.
Filename changes separate applied names from the draft, summarize affected notes
and records before Apply, and reject collisions or stale previews. Record bytes
are available under Details. Opening settings, editing a draft, resetting it, or
cancelling a review does not migrate notes or create records.
Folder-name patterns are checked again after expansion. An unsafe resulting name
blocks its rename preview; book discovery skips that folder and health explains
the exact problem while other books remain available.

## Development

Requires Node 22.15 or newer. Run npm ci, npm run check, and npm run build. Install development assets main.js, manifest.json, and styles.css into a disposable vault under the book-workspace plugin folder. No coordinator or sibling checkout is required for tests.

The native UI package is bundled independently; users do not install another UI
plugin. This unpublished build pins `@obsidian-material-plugins/obsidian-ui`
0.1.1-preview.4 through a reviewed archive in `vendor/`, with its licence and
source/file hashes in `obsidian-ui-provenance.json`. No sibling checkout is
required. Edit `src/styles.css`; building assembles the package stylesheet and
plugin styles into the release asset. After building, `npm run check:standalone`
installs from locked dependencies outside the checkout, runs the full checks
and compares all three release assets byte for byte.

Appearance edits and filename changes require the active Book owner. A paused
appearance editor keeps its draft and explains how to reopen it after recovery.
The filename review distinguishes a stale or blocked operation, pending Apply,
completed rollback and rollback requiring attention. Source-note links and helper
settings are read/navigation actions; they do not change helper preferences.

Initial functionality is extracted from [Quartz Workspace Sync](https://github.com/obsidian-material-plugins/obsidian-root-books-workspace) under 0BSD. The implementations and releases remain independent.

## Book health

The settings page reports missing folder notes and invalid portable appearance
without requiring a coordinator. A compatible coordinator may aggregate the same
read-only diagnostics through the declared book-health capability.
