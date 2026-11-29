# Book Settings: shared UI adoption and publication

Prepared and implemented locally 2026-11-01 on the user's implementation command.
See the current ledger and `toolkit-adoption-verification.md` for source, build,
native evidence and the remaining public gates. No Git initialization, remote
connection, push or release was performed.

## Identity and scope

- Product: **Book Settings**, formerly Book Workspace.
- Repository/package: `obsidian-material-plugins/obsidian-book-settings`
  / `obsidian-book-settings`. The supplied remote exists privately and is empty;
  this local project still has no Git metadata/remote.
- Stable Obsidian ID and installation folder: `book-workspace`. Keep private
  data, commands, CSS namespaces and contract keys stable through the UI work.
- Existing Quartz counterpart: `quartz-root-books-workspace`, independently
  versioned. UI adoption needs no new Quartz repository or portable contract.
- Local version is 0.1.0, not evidence of a published release. Native API minimum
  is 1.13.0, matching the current declarative settings API.

The plugin remains useful without Quartz Workspace Sync. Its API-v1 runtime
owns `book-appearance` and `book-naming` only while active. No discovery listing
or UI control grants writes. Keep controller/write-gate and preview validation.

## Reviewed implementation

| Surface           | Current implementation                                                                                            | Required migration                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Settings home     | `src/settings.ts`: declarative `getSettingDefinitions()`, runtime-triggered `update()`, a retained filename draft | Shared native sections/context with appearance first; targeted metadata refresh must preserve drafts/focus                   |
| Appearance        | `src/book-metadata.ts`: native Modal, live preview/icon picker, Save, stale-source check                          | Book/source note context, inline validation, explicit Cancel, pending/error state and focus restoration                      |
| Filename controls | `src/convention-settings.ts`: global/local draft editor, Preview and review modal                                 | Applied/proposed distinction, complete filename examples, summaries before raw record bytes, actionable inline feedback      |
| Writes            | `src/main.ts`, `src/note-convention-controller.ts`, `src/settings-note-write-gate.ts`                             | Preserve one owner, token/epoch revalidation, drain/rollback/collision protections; no data migration in a UI refactor       |
| Diagnostics       | `src/book-health.ts`, optional `bookHealth: 1` capability                                                         | Compact read-only summary, expandable issues/source links; QWS aggregates the same diagnosis                                 |
| Decorations       | `src/decorations.ts`: tab/folder icons, accent and status navigation                                              | Accurate tab-only icon preference; distinguish Open book from Edit appearance; keyboard semantics and explained empty states |
| Build             | `esbuild.config.mjs` bundles `src/main.ts`; existing `styles.css` is a release asset                              | Bundle a pinned toolkit archive and source-owned scoped CSS reproducibly; no sibling import or fifth runtime plugin          |
| Release           | `.github/workflows/release.yml` builds any tag and creates a draft                                                | Add full checks, exact tag/package/manifest agreement and branch provenance checks before release authorization              |

The toolkit initially creates its own native rows. This plugin receives native
rows from Obsidian's declarative renderer. Before integration, add a small shared
adapter for an **existing native Setting**, rather than recreate rows or discard
search/indexing. `SettingDefinitionRender.render` can return a cleanup function;
use it for disposal on rerender, plus plugin unload/dialog close. Metadata updates
must not call `update()` recursively or replace a user's focused draft.

## Work order

| ID   | Work                                              | Acceptance                                                                                                                                                                                                              |
| ---- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BS01 | Capture baseline and confirm renamed identity     | Current check/build results, native installed assets/owner/version, unchanged ID and note bytes; preserve unrelated existing work                                                                                       |
| BS02 | Packed shared native-row proof                    | Extend only needed presentation adapters; choose a fresh UI preview version/hash, pack it, consume a reviewed vendored archive with licence/provenance; one real Book section with native cleanup/search/focus verified |
| BS03 | Settings home and ownership                       | Definition/purpose and book context, appearance first, separate local preferences/shared data, active/paused/conflict recovery; preserve standalone behaviour                                                           |
| BS04 | Appearance, filenames, diagnostics and navigation | Complete B01–B10 below, with inline errors, explicit effects and stable actions/drafts; no inherited private settings or silent record writes                                                                           |
| BS05 | Regression and native host proof                  | Automated checks/build, disposable standalone packed consumer, actual Obsidian checks with QWS absent/disabled/active/conflicting, light/dark/narrow/keyboard/unload and unchanged source data                          |
| BS06 | Publication readiness                             | Reviewed source/artifacts/version/licences, truthful contract declarations and installation evidence, hardened draft-release workflow and explicit remaining public gates                                               |

BS02 is the first implementation slice. After it passes, validate an Exerciser
dialog against the same package (toolkit T06) before broadening the shared API
or claiming the four-plugin design system is proven. Finish Book journeys in
coherent slices and update this ledger plus the workspace audit evidence.

## Audit acceptance: B01–B10

1. **B01:** define a book as a first-level folder with its recognized note;
   show the exact appearance source and affected host surfaces.
2. **B02:** compact read-only health, freshness and expandable actionable issues.
3. **B03:** appearance/local display first; note locations second; health and
   migration secondary. Use one consistent page anatomy.
4. **B04:** current applied names versus unsaved proposed names, consistent
   Markdown filename examples, reset draft and Preview.
5. **B05:** summarize notes renamed, records changed and notes not created;
   record bytes go in Details. Distinguish no-op, conflict, stale, pending,
   failure and rollback. Preserve explicit Apply/Cancel and controller checks.
6. **B06:** open actual global/local source notes and supported helper settings,
   with missing-note explanations; never silently change helper preferences.
7. **B07:** feature-specific owner/paused states before writes. Disable blocked
   actions with recovery; preserve harmless drafts and truthful effective values.
8. **B08:** Book color/icon, live preview, source context, inline validation,
   Cancel and icon-picker focus restoration; keep failed edits available.
9. **B09:** distinguish navigation from appearance editing; keyboard semantics,
   focus and useful no-books recovery for status/tab controls.
10. **B10:** label existing `showBookLabel` as **Show book icons on tabs**;
    explain Explorer behaviour separately. Do not invent a new preference or
    imply the existing switch controls Explorer icons.

Shared requirements: explicit Material Plugins association where useful; owner,
source, compatibility review and watch coverage are separate facts. Do not imply
Workspace Sync manages every setting. Scope styles to their owning surface and
implementation version; preserve native theme/fonts and reduced-motion behaviour.

## Checks and evidence

Run `npm ci`, `npm run check`, `npm run build` and whitespace checks. Add only
meaningful behavioural regressions for touched logic, state/lifecycle and build
assembly. A source rename does not require tests that repeat string literals.
Test real runtime authority, stale callbacks, repeated submissions, malformed
appearance, filename collision/stale previews/rollback, native search/indexing,
draft/focus preservation and cleanup. Recheck unchanged contract fixtures.

Record archive source/version/hash/licence, bundle hashes, minimum host version,
active owner and exact installed assets. A type check or fake DOM does not prove
native behaviour. Do not copy development assets into a personal downstream fork.

## Publication plan and gates

1. Finish the packed/native proofs; select independent plugin/UI package versions
   based on actual published state. Never overwrite an existing release/tag.
2. With explicit authorization, initialize/connect the prepared local project to
   the verified empty/private `obsidian-book-settings` repository. Recheck the
   remote before setting it. Preserve extraction attribution/licence; visibility
   changes and publication remain separately authorized.
3. Complete CI and harden the release workflow: required check/build, numeric tag
   matching `package.json`/`manifest.json`, correct `versions.json`, reviewed main
   ancestry, and draft assets `main.js`, `manifest.json`, `styles.css` with
   provenance. Keep agent plans/tooling and machine paths out of release assets.
4. Publish only after explicit authorization. Use registry-delivered UI dependencies
   when actually available, or a reviewed self-contained archive with complete
   reproducible build/licence evidence. UI dependencies remain bundled.
5. Verify `book-workspace` availability/identity in the Community Directory and
   submit the actual Book Settings implementation when authorized. Upstream QWS
   approval does not cover this independent plugin.
6. Only after real source/releases and installation evidence exist, add reviewed
   public provider metadata to `plugin-contracts`; until then keep capability
   cards labelled local/unpublished. Review both hosts before a paired listing.
7. Coordinate reader-before-writer deployment for filename conventions. A new UI
   release does not authorize a vault filename migration, public catalog refresh,
   template release pin change or downstream synchronization.

## Current ledger

| ID   | Local outcome                                                                                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BS01 | Baseline captured: 99 tests/build, installed Book Workspace 0.1.0/active owner, asset differences and unchanged stable ID; note/preference bytes preserved                                                                                         |
| BS02 | Pinned vendored UI 0.1.1-preview.2 with provenance/licence, native existing-row adapter/cleanup/search, reproducible CSS assembly and isolated offline consumer proof                                                                              |
| BS03 | Appearance-first native sections; definition, source/context, local preferences, active/paused recovery and targeted metadata updates preserve drafts/focus                                                                                        |
| BS04 | B01–B10 implemented: appearance validation/Cancel/pending/errors/picker return, applied/proposed filenames/reset/preview/review, source/helper navigation, compact health/freshness, keyboard controls and accurate tab-only preference            |
| BS05 | 102 tests, full checks/build and byte-identical isolated assets; native lifecycle/theme/narrow/two-version/keyboard/ownership conflict checks pass; standalone and installed-reader evidence is in the verification record                         |
| BS06 | Local release preparation complete: exact metadata/tag/default-branch checks, full verification and attested draft assets; public source/history, release version choice, visibility, publication/Directory/provider rollout remain explicit gates |

The same UI archive also powers Exerciser's bounded name-entry dialog (toolkit
T06); its full settings/journey adoption remains separate. The plugin stays at
local version 0.1.0 with minAppVersion 1.13.0; neither is a published claim. No
shared note data, filename records, downstream fork or release pin was migrated.
