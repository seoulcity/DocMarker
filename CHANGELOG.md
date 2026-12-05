# Changelog

## 0.5.10 — 2026-12-06

- Zotero no longer jumps to the front for every change. DocMarker raises it only when Zotero's
  approval dialog is actually waiting (no answer within 1.5 seconds); with **Always Allow**, or for
  reading, searching and other actions, the window you are working in keeps focus (macOS).

## 0.5.9 — 2026-11-27

- Publisher name corrected to the registered English name, Books.so Inc.

## 0.5.8 — 2026-11-27

- Publisher is now Books.so Inc.; the home page and privacy policy links point to
  https://docmarker.org. No change in behavior.

## 0.5.7 — 2026-11-27

- Tutorial screenshots moved out of the plugin to https://docmarker.org/img/ (the plugin directory's
  scanner kept flagging random bytes inside the image files). No change in behavior.

## 0.5.6 — 2026-11-27

- The step-by-step tutorial is now in English (`docs/tutorial.md`, replacing `docs/tutorial-ko.md`).
  It uses the two-step install (`marketplace add`, then `install docmarker@docmarker`) and shows
  only the screenshots that exist.

## 0.5.5 — 2026-11-27

- Plugin directory checks: removed the `network` field from `plugin.json`; the two settings now
  reach the server as `CLAUDE_PLUGIN_OPTION_ALLOW_WRITES` and `CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH`;
  screenshots re-saved without metadata. No change in behavior.

## 0.5.4 — 2026-11-27

- Renamed from Marginalia to **DocMarker** (plugin id `docmarker`, repository
  `seoulcity/DocMarker`). Environment variables were renamed `DOCMARKER_*` (replaced in 0.5.5
  by `CLAUDE_PLUGIN_OPTION_*`). If you installed `marginalia`, uninstall it and install `docmarker`.
- DocMarker is now described as a plugin for Claude that works with the Zotero desktop app,
  instead of "a Claude plugin for Zotero".
- No other change in behavior.

## 0.5.3 — 2026-11-27

- No Zotero code is shipped any more: the text-position decoder (previously copied into
  `vendor/sdt/`) is now loaded from the user's Zotero installation, like the reading-mode reader.
  Verified identical output on 5,771 text nodes from 8 PDFs; 2,398 of 2,444 existing user
  highlights are reproduced within 6 pt.

## 0.5.2 — 2026-11-27

- Display name is now **Marginalia**; the description says it is a Claude plugin for Zotero.

## 0.5.1 — 2026-11-26

- `zotero_status` is now a setup check: Zotero installed and running, local API on, version,
  changes allowed (Zotero 10+), library access, reading-mode text; each failed check comes with
  step-by-step fixes for the user's operating system.
- Skill: first-use guidance so Claude walks non-technical users through setup.
- Step-by-step tutorial for macOS, Windows and Linux (`docs/tutorial-ko.md`) and a screenshot list.

## 0.5.0 — 2026-11-26

- Starts Zotero automatically when it isn't running (`auto_launch`, on by default) and waits until
  it answers; brings Zotero to the front before an approval dialog (macOS).
- `zotero_import_files`: add local files to a collection or subcollection, stored (`copy`) or
  linked (`link`); refuses hidden files and unsupported types.
- Collections by path: `zotero_resolve_collection`, and `collectionPath`/`createMissing` on
  `zotero_add_to_collection` and `zotero_import_files`; missing subcollections are created in one
  write.
- `zotero_add_to_collection`: `removeFrom` moves items instead of copying.
- Linked PDFs: text search/highlight finds Zotero's cache in the data folder (`ZOTERO_DATA_DIR`).
- Clearer message when the approval dialog gets no answer (now waits 3 minutes).

## 0.4.2 — 2026-11-24

- Fix: `zotero_item_children` left out annotations (Zotero's `/children` omits them unless asked),
  so papers with highlights looked unannotated. It now includes them, with paging, an `itemType`
  filter, and `noteTruncated` instead of silently cutting notes.
- Fix: duplicate-highlight check never saw existing annotations; it now compares position (same
  page, overlapping area), so a passage you already highlighted is skipped.
- `zotero_fulltext`: `offset`/`nextOffset`/`totalChars` to read long PDFs in parts, and a warning
  when Zotero indexed only some pages.
- `zotero_find_in_pdf`: true `total` count and paging (`start`, `limit`, `nextStart`); coordinates
  only on request (`includeRects`).
- `zotero_highlight_text`: no 50-match ceiling when choosing an occurrence.
- One approval for many changes: `zotero_add_tags`, `zotero_add_to_collection` and
  `zotero_trash_item` (now with `keys`) write up to 50 items in a single request;
  `zotero_convert_annotation` creates the new annotation and trashes the old one in one request.
- `zotero_status` respects `ZOTERO_SCOPE`.

## 0.4.1 — 2026-11-24

- Fix: `zotero_list_collections` stopped at 100 collections and could not continue. List tools
  (`zotero_search`, `zotero_list_collections`, `zotero_collection_items`, `zotero_list_tags`) now
  return `total`, `start`, `returned` and `nextStart`, and accept `start` to continue.
- `zotero_list_collections`: lists every collection by default (up to 500 per page), `q` to filter
  by name, `top` for top-level only.

## 0.4.0 — 2026-11-24

- Renamed to **Marginalia for Zotero** (`marginalia`); not affiliated with Zotero.
- License: AGPL-3.0-or-later (`LICENSE`, `NOTICE`).
- Zotero's reading-mode (SDT) reader is now loaded from the user's Zotero installation instead of
  being bundled.
- MCP tool annotations (`title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`,
  `openWorldHint`).
- `allow_writes` option for read-only use; write tools are hidden when it is off.
- Input validation for Zotero keys; local API address restricted to loopback.
- Compact JSON tool output.
- README, PRIVACY, SECURITY.

## 0.3.0

- `zotero_find_in_pdf` and `zotero_highlight_text`: find passages in PDFs and highlight them by text.

## 0.2.0

- Write tools (Zotero 10 local API): items, fields, tags, collections, notes, annotations,
  annotation type changes, trash.

## 0.1.0

- Read-only tools: search, items, children, collections, tags, citations, full text.
