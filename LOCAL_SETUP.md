# Local setup with VS Code

This repo is a static site plus small client-side tools. There is no build step.

## 1. Clone and open
```bash
git clone https://github.com/photozonegraphy-org/open-source.git
cd open-source
code .
```
Install the recommended extensions when VS Code prompts (Live Server, GitLens).

## 2. Edit and save live
- Right-click `index.html` (or any tool's `index.html`) > **Open with Live Server**.
- Edit and press **Ctrl+S**. The browser reloads on every save.
- Alternative without extensions: Terminal > Run Task > **Serve site locally (port 8080)**, then open http://localhost:8080.
- Auto-save is off by default; to turn it on use File > Auto Save.

## 3. Test
Terminal > Run Task > **Test: Text Case Converter**, or:
```bash
node text-case-converter/tests/test.cjs
```

## 4. Commit and sync from VS Code
1. Source Control panel (Ctrl+Shift+G): review changes, type a message, click **Commit**.
2. Click **Sync Changes** (or Push). Sign in to GitHub when prompted.
3. Work on a branch for anything non-trivial: Ctrl+Shift+P > "Git: Create Branch".
4. Update `CHANGELOG.md` and docs when behavior changes (see `AGENTS.md`).

## 5. Several repos together (website, live folder, assets-1)
Keep each repo as a sibling folder, each with its own `.git`:
```
Websites/
  open-source/
  photozone-live/
  assets-1/
```
In VS Code use File > Add Folder to Workspace for each, then File > Save Workspace As... (`photozone.code-workspace`). Source Control then lists each repo separately, so you commit and sync each one on its own. Keep the workspace file outside the repos, or don't commit it.
If pages in one repo load files from `assets-1`, serve them from one parent folder, or point to the assets repo's published URL.
