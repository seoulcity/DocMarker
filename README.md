# DocMarker

*A plugin that lets Claude work with your reference library.*

DocMarker lets Claude work with the Zotero library on your own computer. Claude can search your
library, read abstracts, notes and PDF text, format citations, and — with your approval in Zotero —
add items, notes, tags and PDF annotations. Its main trick: ask Claude to find passages in your
PDFs and it highlights them exactly where they are, the same way you would in Zotero's reader.

> DocMarker is an independent project of Books.so Inc. ([docmarker.org](https://docmarker.org)). It is not affiliated with, endorsed by, or sponsored by
> Zotero or the Corporation for Digital Scholarship. Zotero is a registered trademark of the
> Corporation for Digital Scholarship.

**New here?** Step-by-step setup guide for macOS, Windows and Linux:
[docs/tutorial.md](docs/tutorial.md). After installing, just ask Claude "Is Zotero connected?":
it checks your setup and tells you what to click if something is missing.

## What you can ask

- "Find the papers in my *Design of Learning Environments* collection that discuss transfer, and
  highlight the sentences where they define it."
- "Give me APA citations for the three most recent papers I saved about cognitive load."
- "Summarize my highlights and notes on the Castro-Alonso 2021 paper."
- "Tag every paper in Week 3 that uses a randomized experiment with `method:RCT`."
- "Add a note to the Miller 2024 paper with the three main claims and their page numbers."
- "Put the PDFs in ~/Downloads/week5 into *26 Fall/Design of Learning Environments/Week 5*, creating
  the subcollection if it doesn't exist."
- "Move these four papers from *Optional* to *Week 3*."

## Requirements

- The Zotero desktop app on the same computer. If it isn't running, DocMarker starts it in the
  background (turn this off with `auto_launch`).
  - Reading and searching: Zotero 7 or later.
  - Changes (items, notes, tags, annotations, highlights): Zotero 10 or later.
- In Zotero: **Settings → Advanced → Miscellaneous → "Allow other applications on this computer to
  communicate with Zotero"** must be checked.
- Node.js 18 or later on your `PATH` (the plugin runs a small local server with `node`).
- Highlighting text needs a PDF with a text layer that Zotero has processed for its reading mode.
  If a PDF has not been processed yet, open it in Zotero once. Scanned PDFs without text can't be
  highlighted (you couldn't select their text in Zotero either).

## Install

In a terminal:

```bash
claude plugin marketplace add seoulcity/DocMarker
claude plugin install docmarker@docmarker
```

Then start a new Claude session and ask "Is Zotero connected?".

### Settings

| Option | Default | Meaning |
| --- | --- | --- |
| `allow_writes` | on | Off = read-only. On = changes are allowed, and Zotero still asks you to approve each one. |
| `auto_launch` | on | Start Zotero when it isn't running. |

Advanced environment variables for the server: `ZOTERO_SCOPE` (`users/0` by default, or
`groups/<id>`), `ZOTERO_APP_DIR` (folder of your Zotero installation, if it isn't found
automatically), `ZOTERO_DATA_DIR` (your Zotero data folder, default `~/Zotero`; used for linked files). `ZOTERO_LOCAL_API` may only point at `127.0.0.1`, `localhost` or `[::1]`.

## How changes are approved

Zotero itself guards every change. The first time DocMarker wants to write, Zotero shows a
dialog naming "Claude (DocMarker plugin)" with **Allow**, **Always Allow** and **Deny**.

- **Allow** approves one change. We recommend this.
- **Always Allow** approves all future changes from any app using that key, without asking. You can
  revoke it in Zotero: Settings → Advanced → **Clear Write Authorizations**.
- **Deny** changes nothing.

When Zotero's dialog is waiting for you, DocMarker brings the Zotero window to the front so you can
see it. Other actions (searching, reading, highlighting, importing, or changes you already approved
with **Always Allow**) leave the window you are working in alone.

Several highlights for one PDF are sent as a single change, so you approve them once. Tagging,
adding to a collection or trashing up to 50 items at a time also needs only one approval.
DocMarker never deletes permanently: removal moves items to Zotero's Trash.

## Tools

Read-only: `zotero_status`, `zotero_search`, `zotero_get_item`, `zotero_item_children`,
`zotero_list_collections`, `zotero_collection_items`, `zotero_list_tags`, `zotero_cite`,
`zotero_fulltext`, `zotero_find_in_pdf`, `zotero_resolve_collection`.

Changes (need approval in Zotero): `zotero_create_item`, `zotero_update_item`, `zotero_add_tags`,
`zotero_add_to_collection`, `zotero_create_collection`, `zotero_add_note`,
`zotero_add_annotation`, `zotero_convert_annotation`, `zotero_highlight_text`,
`zotero_import_files`, `zotero_trash_item`.

### Importing files

`zotero_import_files` adds files from your computer (PDF, EPUB, Word, PowerPoint, Excel, HTML,
text, images; up to 50 at a time) to a collection or subcollection, given by key or by a path such
as `26 Fall/Design of Learning Environments/Week 5` (`createMissing` creates missing levels).

| Mode | What happens | Approvals |
| --- | --- | --- |
| `copy` (default) | Zotero stores its own copy, which syncs | 1 for all files + 2 per file |
| `link` | Zotero links to the file where it is; not synced, breaks if the file moves | 1 for all files |

For many files, either use `link` and later run Zotero's *Convert Linked Files to Stored Files*, or
choose Always Allow for the session and clear it afterwards. Hidden files and folders (names
starting with `.`) and other file types are refused. Imported PDFs need to be opened in Zotero once
before their text can be highlighted.

List tools return `total` and `nextStart`; Claude keeps calling with `start: nextStart` until every
page is read, so large libraries (hundreds of collections or items) are covered.

## What it runs, reads and connects to

Everything stays on your computer.

- **Runs** `node server/index.mjs` from this plugin, as a local MCP server.
- **Starts Zotero** when it isn't running (`open -g -a Zotero` on macOS, `zotero.exe` on Windows,
  `zotero` on Linux), and brings it to the front only while an approval dialog is waiting (macOS).
- **Connects** only to Zotero's local API at `http://127.0.0.1:23119/api` (no internet access, no
  other hosts).
- **Reads files** on disk:
  - Zotero's reading-mode cache next to each PDF (`<Zotero data>/storage/<key>/.zotero-sdt-cache`),
    to find where text is on the page.
  - Two pieces of Zotero's own code inside your installed Zotero app (`app/omni.ja`): the
    reading-mode module (`resource/document-worker/structured-document-text.js`) and the
    text-position decoder section of Zotero's PDF reader (`resource/reader/reader.js`). DocMarker
    loads and runs them from your Zotero installation instead of shipping a copy of Zotero's code.
- **Reads files you ask it to import** (only ordinary document and image types, never hidden files)
  and sends them to Zotero on `127.0.0.1`.
- **Writes** only through Zotero's local API, after Zotero's approval dialog. It writes no files.
- **Collects nothing.** No telemetry, no analytics, no accounts. See [PRIVACY.md](PRIVACY.md).

## Troubleshooting

| Message | Fix |
| --- | --- |
| "Cannot reach Zotero" | Start the Zotero app, or turn on `auto_launch`. |
| "did not answer within 90s" | Zotero may be waiting on a dialog (update, profile); check its window. |
| "No answer in Zotero's approval dialog" | The dialog is in the Zotero window; answer it within 3 minutes. |
| "No collection ... under ..." | Check the path (the message lists what exists), or pass `createMissing`. |
| "Zotero local API is disabled" | Turn on the setting under Requirements. |
| "has not generated the reading-mode text (SDT)" | Open that PDF in Zotero once, then retry. |
| "Could not find the Zotero app" | Set `ZOTERO_APP_DIR` to the folder Zotero is installed in. |
| "Write denied" | You clicked Deny; nothing changed. |
| "Too many authorization prompts" | Zotero allows 5 approval prompts a minute; wait and retry. |
| A passage is reported as unresolved | Quote it more exactly, or give the page. Passages broken by a page header or figure may not match. |

## Development

```bash
node --test
claude plugin validate --strict .
```

Security reports: see [SECURITY.md](SECURITY.md). Changes: [CHANGELOG.md](CHANGELOG.md).

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Parts of the text-position logic
are ported from Zotero's reader (AGPL-3.0).
