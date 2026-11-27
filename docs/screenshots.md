# Screenshot shot list (for docs/tutorial-ko.md)

Save each image as PNG in `docs/images/` with the file name below. Keep every image under
1 MB and about 1600 px wide (2x retina is fine, then downscale). Crop to the relevant window.

**Privacy:** use a demo Zotero library (open-access papers only) or blur titles, notes, your name,
email, file paths with your user name, and the Claude sidebar history. No real API keys or tokens.

| # | File | Where | What to capture | Highlight / annotate |
| --- | --- | --- | --- | --- |
| 0 | `00-hero-highlight.png` | Zotero reader | A PDF page with 2–3 Claude highlights and the annotation sidebar open | none (cover image) |
| 1a | `01-mac-zotero-install.png` | macOS Finder | Zotero disk image window: drag Zotero icon to Applications | arrow from icon to folder |
| 1b | `01-win-zotero-install.png` | Windows | Zotero installer, default install location page | box around Next |
| 2 | `02-zotero-allow-apps.png` ✅ | Zotero Settings → Advanced | "Allow other applications on this computer to communicate with Zotero" ticked, with "Available at http://localhost:23119/api/" visible | red box on checkbox; number the path: Settings → Advanced → checkbox |
| 2b | `02b-zotero-settings-menu-mac.png` (optional) | macOS menu bar | Zotero → Settings… menu open | box on Settings… |
| 2c | `02c-zotero-settings-menu-win.png` (optional) | Windows | Edit → Settings menu open | box on Settings |
| 3 | `03-nodejs-lts.png` | nodejs.org | Download page with the LTS button | box on LTS |
| 4 | `04-claude-code-tab.png` ✅ | Claude desktop app | Code tab selected, new session prompt box empty | box on "Code" tab |
| 5 | `05-add-plugins-menu.png` ✅ | Claude desktop app | "+" → Plugins submenu (Search plugins / Manage plugins) | box on "+" and Plugins |
| 6 | `06-plugin-browser-marginalia.png` | Claude plugin browser | Search "Marginalia", plugin card with Install | box on Install (only after directory listing) |
| 6b | `06b-plugin-install-command.png` | Claude Code tab | `/plugin install marginalia --marketplace seoulcity/marginalia-zotero` typed, and the confirmation prompt | box on confirm |
| 7 | `07-plugin-settings.png` | Claude | The plugin settings prompt with "Allow changes…" and "Start Zotero automatically" | none |
| 8 | `08-status-ready.png` | Claude Code tab | Reply to "Zotero 연결됐는지 확인해줘" showing all checks passed | none |
| 8b | `08b-status-local-api-off.png` | Claude Code tab | Same request with the Zotero setting off: Claude explaining the fix steps | box on the fix steps |
| 9 | `09-zotero-approval-dialog.png` | Zotero | Local API authorization dialog naming "Claude (Marginalia plugin)" with Allow / Always Allow / Deny | label each button (1 Allow, 2 Always Allow, 3 Deny) |
| 10 | `10-highlight-result.png` | Zotero reader | The highlighted sentence from section 3-2 | arrow to highlight |
| 11 | `11-import-subcollection.png` | Zotero main window | Collection tree with the new "Week 5" subcollection selected and imported PDFs listed | box on subcollection |
| 12 | `12-clear-write-authorizations.png` ✅ | Zotero Settings → Advanced | "Clear Write Authorizations" button | box on button |
| 13 | `13-plugin-manage-update.png` | Claude desktop app | + → Plugins → Manage plugins with Marginalia (update / uninstall) | box on Marginalia row |

## Check while capturing (not verified yet)

These UI labels in the tutorial come from documentation, not from screens we have looked at.
Correct the tutorial text if the screen says something else:

- ~~Claude desktop app plugin menu wording~~ — verified: "+" → Plugins → Search plugins / Manage plugins; sidebar "Plugins"; Code view is the `</>` icon.
- Whether `/plugin install … --marketplace …` works in the desktop app's input box (typing it in a shell fails with `no such file or directory: /plugin`).
- How the plugin settings (`userConfig`) prompt looks in the desktop app, and when it appears.
- Zotero: where "Check for Updates…" is on macOS (Help menu or Zotero menu).
- Zotero in Korean: the exact Korean labels for Settings, Advanced, Miscellaneous and the checkbox.
- Windows: whether a restart of the Claude app is needed after installing Node.js.

✅ = captured. Zotero shots are cropped to the Settings window so the library behind it is not shown.
