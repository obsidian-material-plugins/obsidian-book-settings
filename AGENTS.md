# Book Settings

This independent Obsidian plugin remains useful without Quartz Workspace Sync.
Read README.md and the versioned contracts before changing data semantics.
For the queued toolkit migration, follow `.github/toolkit-adoption-plan.md`.
Local toolkit adoption is implemented; publication is a separate gate. Keep the display name Book Settings and preserve the existing manifest
ID, saved-data location and commands. The source/package folder is independent
of that installed ID.
Keep manifest ID book-workspace, package obsidian-book-settings, and release assets consistent.
Use only API v1 for optional coordinator handoff; stop and drain replaced provider instances before replacements start. No coordinator fallback or settings/provenance transfer.
Never create a filename record or fill existing note defaults on load. Preserve unrelated authored values. Read only the current configuration-directory filename record; old root records are inert.
Validate folder-name token expansion as a complete portable filename before any
lookup or rename plan. Discovery skips only unsafe folders; health names their
error while valid books remain usable. Never normalize an unsafe expansion to
another name or silently treat an invalid detected pattern as an index choice.
Keep fixtures portable and tests standalone; never require sibling checkouts.
Run npm ci, npm run check, npm run build, and whitespace checks before publication.
Preserve the published Community Directory mapping. Obtain user authorization
before changing a remote, pushing, or releasing.

Book health calculations live in `src/book-health.ts` and remain usable
standalone. Optional API v1 `bookHealth: 1` exposes copied read-only diagnostics;
the coordinator aggregates them without adopting book-model ownership.

Explorer rows can appear after layout-ready or be replaced by the host. Observe
their lifecycle without requiring interaction, coalesce refreshes, ignore owned
icon mutations, and disconnect/cancel work when Book services stop. Use each
window's document; never poll or simulate user input to initialize decorations.
Restored background tabs can have deferred views without a loaded file. Resolve
their current public view-state file without loading or activating the view;
observe late/replaced headers and titles in the same per-document lifecycle.
Ignore owned icon mutations and cancel pending tab refreshes on service stop.

Presentation is bundled from the pinned archive under `vendor/`; retain its
provenance and licence. Edit `src/styles.css`; the build generates release
`styles.css`. Native definitions keep search indexing and return renderer
cleanup. Ownership updates call `refreshMetadata()`, preserving drafts and focus.
Retain the exact settings opener before a pending action disables it. Filename
editor/review closure restores connected callers only while the plugin and parent
surface remain live; closing a parent or unloading must not refocus a stale dialog.
Fallback focus capture uses the caller's active document, not a newly constructed
modal's document before the host adopts the window.
Run `npm run check:standalone` after building to prove the archive installs and
all release assets reproduce outside this workspace.
