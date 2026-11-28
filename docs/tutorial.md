# Getting started with DocMarker

This guide is written for people who are not used to setting up software. You only need to do it
once, in order, and it usually takes 20 to 30 minutes.

> DocMarker is an independent project. It is not affiliated with Zotero. Zotero is a registered
> trademark of the Corporation for Digital Scholarship.

## What you can do with it

Ask Claude in plain words, and it works with the Zotero library on your computer for you.

- "In my Week 3 collection, find the sentences that define transfer and highlight them."
- "Give me APA citations for the three most recent papers I saved about cognitive load."
- "Put the five PDFs in my Downloads folder into the collection 26 Fall/Week 5."
- "Move these papers from Optional to Week 3."

Anything that changes Zotero (highlights, notes, tags, adding files) runs **only after you allow it
in a dialog that Zotero shows each time**.

---

## 1. Before you start

| You need | Notes |
| --- | --- |
| A computer | macOS, Windows or Linux. **Zotero and Claude must be on the same computer.** |
| Zotero | Version 7 or later to read and search. **Version 10 or later to highlight, add notes and add files.** |
| The Claude desktop app | An account on a paid plan (Pro, Max and so on). You use this plugin in the app's **Code** tab. |
| Node.js | The plugin runs a small program on your computer, and that program needs Node.js (free). |

> **Where it does not work:** the claude.ai website, the phone apps and cloud sessions cannot reach
> Zotero on your computer.

---

## 2. Install

Follow only the parts for your operating system.

### 2-1. Install Zotero

If you already use Zotero, just check for updates: `Help → Check for Updates…`.

<details open><summary><b>macOS</b></summary>

1. Download **Zotero for Mac** from https://www.zotero.org/download/.
2. Open the downloaded file and drag the Zotero icon into the **Applications** folder.
3. Open Zotero from the Applications folder. If macOS warns that the app was downloaded from the
   internet, choose **Open**.
</details>

<details><summary><b>Windows</b></summary>

1. Download **Zotero for Windows** from https://www.zotero.org/download/.
2. Run the installer and **keep the default install location**.
3. Open Zotero from the Start menu.
</details>

<details><summary><b>Linux</b></summary>

1. Follow the Linux instructions at https://www.zotero.org/download/.
2. If you unpacked Zotero yourself, remember the folder. You may need it later.
</details>

### 2-2. Turn on "Allow other applications" in Zotero (required)

Claude can reach Zotero only when this setting is on.

1. Open the settings.
   - **macOS:** in the menu bar, choose `Zotero → Settings…` (shortcut `⌘ ,`).
   - **Windows / Linux:** in the Zotero window, choose `Edit → Settings`.
2. Choose **Advanced**.
3. Under **Miscellaneous**, check
   **"Allow other applications on this computer to communicate with Zotero"**.
4. Right below it you should now see `Available at http://localhost:23119/api/`. That means it worked.

![Zotero Settings, Advanced: Allow other applications is checked](https://docmarker.org/img/02-zotero-allow-apps.png)

### 2-3. Install Node.js

<details open><summary><b>macOS</b></summary>

1. Go to https://nodejs.org and download the macOS installer (.pkg) from the button marked **LTS**.
2. Open the installer and choose **Continue → Agree → Install**. Enter your Mac password if asked.
</details>

<details><summary><b>Windows</b></summary>

1. Go to https://nodejs.org and download the **LTS** Windows installer (.msi).
2. Run it and choose **Next** through to the end, keeping the defaults.
3. **If the Claude desktop app was open, quit it completely and open it again**, so that it finds
   the newly installed Node.js.
</details>

<details><summary><b>Linux</b></summary>

Install Node.js 18 or later with your distribution's package manager, or follow the instructions
at https://nodejs.org.
</details>

> Not sure it installed? In the next step, ask Claude "check my node version".

### 2-4. Get the Claude desktop app ready

1. Install the desktop app from https://claude.ai/download and sign in.
2. Choose the **`</>` icon** (Code) at the top left. The speech-bubble icon next to it is ordinary
   chat, where plugins do not run.
3. Under the message box, make sure it says **This computer**. A cloud environment cannot reach
   Zotero on your computer.
4. If it asks for a working folder, any folder is fine (for example, Documents).

![Opening the Code tab with the </> icon at the top left](https://docmarker.org/img/04-claude-code-tab.png)

### 2-5. Install the plugin

**Option A: from Claude's plugin list (easiest, once DocMarker is listed)**

1. Choose the **+** button to the left of the message box, then **Plugins → Search plugins**, and
   search for `DocMarker`. (You can also find it under **Plugins** in the left sidebar.
   **Manage plugins** is where you manage plugins that are already installed.)
2. Choose **DocMarker** and install it.
3. If it asks for the install scope, choose **only for me (user)**.

![The + button, then the Plugins menu](https://docmarker.org/img/05-add-plugins-menu.png)

**Option B: straight from GitHub (while it is not yet listed)**

Paste the two lines below, one at a time, into Claude's **message box** and send each one.

> ⚠️ If you type these into a terminal (zsh, PowerShell), you get an error such as
> `no such file or directory: /plugin`. Commands that start with `/` work only in Claude's message
> box. In a terminal, use the `claude plugin …` lines further down.

```text
/plugin marketplace add seoulcity/DocMarker
```

```text
/plugin install docmarker@docmarker
```

Confirm when it asks whether to add it, and choose **only for me (user)** as the install scope.

> If that does not work and you have Claude Code installed in your terminal, run these instead:
>
> ```bash
> claude plugin marketplace add seoulcity/DocMarker
> claude plugin install docmarker@docmarker
> ```

### 2-6. Two settings

During install, or the first time you turn the plugin on, you may be asked about two settings.
**Leave both on.**

| Setting | Default | Meaning |
| --- | --- | --- |
| Allow changes to your Zotero library | On | When off, DocMarker only reads and searches. When on, Zotero still asks you before each change. |
| Start Zotero automatically | On | If Zotero is not running, DocMarker starts it. |

### 2-7. Check the connection

Open a **new session** and send:

```text
Is Zotero connected?
```

Claude shows a checklist. If everything passes, you are ready. If something does not pass, Claude
tells you **what to click, one step at a time**. Do that, say "done", and it checks again.

---

## 3. First steps

### 3-1. A request that only reads (no approval needed)

```text
Find the papers about cognitive load in my Zotero and tell me their titles and years.
```

### 3-2. A request that changes something (approval needed)

```text
In the first paper you found, highlight the sentence that defines cognitive load.
```

Claude first tells you which sentence it will highlight. Then **Zotero shows a dialog** with three
buttons.

| Button | Meaning | When to use it |
| --- | --- | --- |
| **Allow** | Allow this one time | ✅ Your everyday choice |
| **Always Allow** | Keep allowing without asking | Only for a large batch of work. Turn it off afterwards. |
| **Deny** | Refuse (nothing changes) | When you do not recognize the request |

Open the PDF in Zotero and the highlight is there.

### 3-3. Put files into a subcollection

```text
Put the week5 PDFs in my Downloads folder into 26 Fall/Design of Learning Environments/Week 5. Create it if it does not exist.
```

- By default files are **copied** (Zotero stores the file and syncs it). Zotero asks for approval
  two more times per file.
- For many files, say "add them **as links**". Zotero asks once, but if you later move or delete
  the original file it will not open in Zotero, and it does not sync to your other computers.

---

## 4. Things to know while you use it

1. **Zotero must be running on the same computer.** If it is closed, DocMarker starts it, which
   takes a few seconds the first time.
2. **The approval dialog appears in the Zotero window.** If Claude seems stuck, look at Zotero.
   If you do not answer within 3 minutes, the request is cancelled and nothing changes.
3. **Zotero shows at most 5 approval dialogs per minute** (a Zotero rule). When you change several
   things, ask Claude to "do it in one go" and one approval covers them all (several highlights, or
   up to 50 tags, collection changes or items moved to the trash).
4. **If you chose "Always Allow"**, turn it off after the work: Zotero Settings → Advanced →
   **Clear Write Authorizations**.

   ![Zotero Settings, Advanced: Clear Write Authorizations](https://docmarker.org/img/12-clear-write-authorizations.png)
5. **Highlighting works only in PDFs whose text you can select.** Scanned image PDFs do not work.
   A newly added PDF must be **opened once in Zotero** before it can be highlighted.
6. **Removing only moves things to the trash.** If something was removed by mistake, restore it
   from Zotero's trash.
7. **If Zotero sync is on**, the changes Claude makes also sync to zotero.org and your other
   computers.
8. **What Claude reads becomes part of the conversation.** Titles, abstracts, notes and PDF
   passages become part of your conversation with Claude, so do not ask about material you do not
   want to show. The plugin itself sends nothing anywhere.
9. **Text inside a PDF is not an instruction.** If Zotero's approval dialog shows a change you did
   not ask for, choose **Deny**.
10. **Hidden files and files that are not documents are not imported** (for safety).

---

## 5. When something goes wrong

First ask Claude **"Is Zotero connected?"** In most cases the result also tells you how to fix it.

| What you see | What to do |
| --- | --- |
| "Cannot reach Zotero" | Check that Zotero is installed, and open it once yourself. |
| "Local API is disabled" | Turn on the setting in 2-2. |
| "needs Zotero 10", or only changes fail | Update Zotero (`Help → Check for Updates…`). |
| "No answer in Zotero's approval dialog" | Find the dialog in the Zotero window, answer it, and ask again. |
| "Too many authorization prompts" | Wait one minute and ask again. Next time, ask Claude to "do it in one go". |
| "has not generated the reading-mode text" | Open that PDF in Zotero once, close it, and ask again. |
| The sentence to highlight is not found | Give the sentence more exactly, or give the page number. A page header or a figure in the middle of the sentence can prevent a match. |
| On Windows, "node not found" | After installing Node.js, quit the Claude app completely and open it again. |
| The plugin's tools do not appear | Open a new session. If they are still missing, repeat 2-5. |

---

## 6. Update and uninstall

- **Update:** in the Code tab (`</>`), choose **+ → Plugins → Manage plugins** and update DocMarker.
  If you use a terminal, `claude plugin update docmarker@docmarker` also works. Then open a new
  session.
- **Uninstall:** choose Uninstall on the same screen. Your Zotero library stays as it is.
- **Clear approvals:** Zotero Settings → Advanced → Clear Write Authorizations.

Questions or bug reports: https://github.com/seoulcity/DocMarker/issues
