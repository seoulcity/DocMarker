# Security

## Security model

Marginalia gives Claude tools to read your local Zotero library and, if you allow it, to change it.
It talks only to Zotero's local API on `127.0.0.1` and does not use the network otherwise.

**Zotero's approval dialog is the security boundary for changes.** Every write needs a local API key
that Zotero grants only after you click **Allow** in a Zotero dialog. Marginalia's own checks are
guardrails that reduce mistakes; they are not a sandbox.

### Threats we considered

| Threat | What limits it |
| --- | --- |
| **Prompt injection** from text in a PDF, note or web page asking Claude to change your library | Each write still needs your click in Zotero. Prefer **Allow** over **Always Allow**, read what the dialog and Claude say before approving, or turn `allow_writes` off for read-only use. |
| **Other programs on your computer reading your library** | Zotero's local API serves reads to any local program without a key once you enable it. That is Zotero's design, not Marginalia's; disable the Zotero setting when you don't need it. |
| **Data loss** | No permanent deletion: removal moves items to Zotero's Trash. Edits are sent with Zotero's version check; on a conflict Marginalia re-reads the item once and reapplies only the fields it was asked to change. Annotation type changes that Zotero can't do in place create a new annotation and trash the old one. |
| **Redirecting the server to another host** | `ZOTERO_LOCAL_API` is refused unless it points at `127.0.0.1`, `localhost` or `[::1]` over http. |
| **Path or URL tricks through tool arguments** | Item and collection keys must match Zotero's 8-character format; other values are passed as URL query parameters or JSON bodies. |
| **Importing the wrong file** (for example a key or password file, which would then sync to zotero.org) | Only ordinary document and image types are accepted; hidden files and anything inside hidden folders are refused; Zotero asks for approval. |
| **Starting programs** | Marginalia only starts the Zotero app, from its standard install location or `ZOTERO_APP_DIR`, with fixed arguments and no shell. Turn this off with `auto_launch`. |
| **Code loaded from Zotero** | Marginalia runs Zotero's reading-mode module and the text-position decoder from Zotero's PDF reader, both from your own Zotero installation (`app/omni.ja`). It trusts that installation as much as you do. |

### Known limitations

- An **Always Allow** key lets later changes through without asking, until you clear it in Zotero.
  Zotero's keys are not scoped to a library or to particular kinds of change.
- Marginalia cannot tell whether a request came from you or from instructions planted in content
  Claude read. Your approval in Zotero is what decides.
- Zotero limits approval prompts to five a minute.

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** (Security
Advisories) on https://github.com/seoulcity/marginalia-zotero, or open an issue labelled `security` if the
issue is not sensitive. Include steps to reproduce. We will acknowledge reports and fix confirmed
issues as quickly as we can.

Marginalia is provided "as is", without warranty, under the AGPL-3.0-or-later license.

Last updated: 2026-11-24.
