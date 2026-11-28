# Privacy

DocMarker is a plugin for Claude that works with the Zotero desktop app. It has a small server that runs on your own computer.
DocMarker is made and operated by Books.so Inc. (https://docmarker.org/company).

## What DocMarker collects

Nothing. It has no telemetry, no analytics, no accounts and no servers of its own. Its authors
receive no data from your use of it: not your library, your PDFs, your conversations, or the fact
that you used it.

## What it reads

- Your Zotero library, through Zotero's local API on `127.0.0.1` (items, collections, tags, notes,
  annotations, full text), when Claude calls one of its tools.
- Zotero's reading-mode cache files (`.zotero-sdt-cache`) in your Zotero storage folder, to locate
  text in PDFs.
- Zotero's reading-mode module and PDF reader code inside your installed Zotero app, which it loads
  to read those cache files.
- Files on your computer that you ask it to import into Zotero.

It does not read Claude's memory, chat history or other files.

## What leaves your computer

- **DocMarker itself sends nothing anywhere.** It connects only to Zotero on the same computer.
- **What Claude receives:** tool results (for example titles, abstracts, notes or PDF passages) become
  part of your conversation with Claude, which Anthropic handles under the terms and privacy policy
  of the Claude product you use. Ask only for what you want Claude to see.
- **Zotero sync:** changes DocMarker makes are ordinary Zotero changes. If you sync your library to
  zotero.org, Zotero uploads them as it does any other change.

## What it stores

Nothing on disk. Zotero's write approval key is kept in memory and is discarded when the server
stops (Zotero keeps its own record of "Always Allow" approvals, which you can clear in Zotero's
settings).

## Contact

Questions or concerns: open an issue at https://github.com/seoulcity/DocMarker/issues

Last updated: 2026-11-24.
