# Book Settings toolkit adoption verification

Verified locally 2026-11-01. No release is published. Stable ID `book-workspace`,
package `obsidian-book-settings`, local version 0.1.0 and minimum host 1.13.0 are
preserved. The supplied repository exists privately and is empty; the local
project remains uninitialized. Public source/history, visibility/version choices,
release/Directory submission and provider/catalog rollout remain separately
authorized. No downstream installation or synchronization was performed.

## Artifact provenance

UI: `@obsidian-material-plugins/obsidian-ui` **0.1.1-preview.2**, bundled from the
reviewed archive in `vendor/`, SHA-256
`2E9379A65999C182F0AB1CF452517023774F675D63ED0098737F85C6339565D7`.
The archive contains six allowlisted files, including 0BSD licence and exact
native adapter declarations. Source is an unpublished local toolkit snapshot,
not a fabricated commit or registry release; the six file hashes are recorded
in `vendor/obsidian-ui-provenance.json`. Both Book and the bounded Exerciser
consumer pin this exact archive. Maintenance policy/prompts and install hooks
are excluded. JavaScript/CSS are bundled independently into each ordinary plugin.

| Release asset | SHA-256                                                            |
| ------------- | ------------------------------------------------------------------ |
| main.js       | `33E5556400A27CA1F65392733114119CDCCF4EC001962A1DA729C5CBB76CD4EA` |
| manifest.json | `8FD68083847558951746331DD061D4A8F6B1A55A2595ADECF03C6B13CF87BC5A` |
| styles.css    | `461C5DD8C34E99F2F5E2002AA8B3C9140607F19998E98C73F96594EE2BCDC422` |

## Automated checks

- Locked dependency installation succeeds. Format, types and lint pass.
- **102 tests pass**: all 99 baseline tests plus queued authority, release
  validation and failed-preference-restoration coverage. Portable fixtures are
  unchanged. Real filesystem migrations, collision/stale validation and rollback
  pass with normal Windows file access; restricted rename failures were recorded
  separately and do not indicate a product failure.
- Production build bundles native UI and assembles source-owned scoped CSS.
- `npm run check:standalone` installs offline into fresh OS-temp outside the
  workspace, runs the full check/build and verifies all three release assets are
  byte-identical. There are no sibling imports or runtime UI plugin requirements.
- Toolkit: 11 tests, packed/offline allowlist proof and native API type compatibility
  pass. Exerciser: build/lint and all 65 tests pass after its bounded integration.
- Release preparation validates numeric tag/package/manifest/minimum-host agreement,
  clean exact-tag source and default-branch ancestry before verification/build.
  All three assets are attested and drafted without overwriting an existing release.
  The remote workflow is not activated or exercised by this local preparation.

## Native host evidence

Actual Obsidian **1.14.5**, in the disposable integration host:

- Native search finds Book controls; renderer rows retain their search identity.
- Existing-row metadata/error cleanup preserves native input identity, help IDs,
  focus and selection. Repeated active/paused refresh retains filename drafts.
- Appearance invalid values remain inline; duplicate/pending saves are blocked;
  rejected edits survive; the real native Lucide picker returns focus to the
  draft. Closing a pending editor prevents stale UI completion callbacks.
- UI 0.1.0 and 0.1.1-preview.2 coexist in light/dark at narrow content width;
  removing either fixture stylesheet does not restyle the other surface.
- Filename review distinguishes pending, incomplete rollback and no-op; the
  no-op view offers one Close action. Ownership refresh during Apply no longer
  leaves its button incorrectly blocked afterward.
- Real installed status/tab controls respond to Enter/Space, distinguish opening
  a book from editing appearance, and close without note changes.
- A compatible no-write test contender creates an actual coordinator conflict.
  Book becomes suspended, its real filename action rejects before writes, its
  native editor action disables, and explicit recovery restores Book as owner.
- Fresh Book startup with the coordinator disabled works independently. The
  coordinator-absent case is also checked separately and its original assets are
  restored before the final coordinated state. The temporary native fixture is
  removed afterward; it is never a required runtime plugin.

All 15 pre-existing host Markdown files and Book preferences retain their
baseline bytes. No filename migration, neutral record creation, helper preference
write or personal-fork copy was performed. Source support, built/installed assets,
active runtime ownership and published availability remain separate evidence.

## Current-only polish — 10 November 2026

The original proof above is dated. Current selected formats and engine/transfer
removal are recorded in the workspace migration ledger. This Book build passes
95 tests, formatting/types/lint and a reproducible isolated offline full check/
build; the exact UI preview.2 archive remains unchanged. The home now opens a
dedicated filename editor from a compact applied summary. Native Obsidian1.15
search finds that entry. At900×700 the editor shows current names, a complete
custom filename and no false unsaved proposal. An invalid draft disables Preview,
survives close/reopen and can be reset. Notes, record and saved preferences are
unchanged by this bounded check. Full current native matrix/release remain open.

A final invalid-record guard adds one regression: 96 source tests and the
matching isolated build now pass. That guard/copy refinement is not yet installed;
the bounded native editor proof above uses the preceding healthy-state build.

## Filename dialog return correction — 23 November 2026

Current local Book108 uses the unchanged bundled UI0.1.1-preview.4 archive.
Native Obsidian1.15.1 reproduced two return failures: closing the filename review
lost Preview, and escaping its parent lost Edit note locations. Direct Enter did
not reopen either dialog. The fix retains explicit opening buttons before busy
actions disable them, uses the caller's active document for fallback, and fences
restoration to a connected caller/live parent/plugin without competing dialogs.

Format/types/lint/all108 tests and production build pass. A fresh offline locked
installation runs full checks/build independently and reproduces all three assets.
An initial system-temp build access failure is retained; the complete permitted
rerun from a task-local temporary directory passes without dependency changes.
No focus test that merely mirrors implementation was added: actual before/after
keyboard reopening is the meaningful evidence. Only built main.js changes to
6164d4044e4c305b69f402a120d256a9d0d5c633f192561f37288d8766b4e88e.

Guarded stopped-host installation and native QWS-absent no-op review pass.
Nested review Close→Enter reopens the review; Escape visibly restores Preview.
Outer editor Escape visibly restores Edit note locations; direct Enter reopens
the editor. Book remains active with QWS paused/absent and offers no Apply for
the no-op. QWS registration/enabled-list restoration, controlled relaunch and
native active owners pass. All72 captured paths verify:60 non-assets original,
12 current-source assets, only Book main intentionally changed; app-window bytes
exact, Settings closed. No domain save, filename/record write, publication or
downstream installation. Wider appearance/detached/unload/rapid and native write
journeys remain open in the workspace migration ledger. Earlier records above
are dated proofs, not current artifact identities or complete certification.
