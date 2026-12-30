# WH3 Mod Manager custom launch-logging updater

This starter kit creates a **custom Windows WH3 Mod Manager release feed**. The custom build adds a timestamped entry to `main.log` as soon as the shared `startGame` handler receives a launch request. The same custom build checks this repository for its updates instead of checking the official Shazbot repository directly.

A GitHub Actions workflow checks the official repository hourly. When a newer official release is found, it checks out that exact source tag, applies the modification with strict source checks, builds the Windows ZIP using the project's documented Node/Yarn versions, and publishes a patched release here. Your installed custom manager can then receive that patched ZIP through its normal in-app updater.

## Important requirements

- You need a **public GitHub repository** for this kit. The manager's update checker makes unauthenticated requests to GitHub's public Releases API, so a private repository will not work with this configuration.
- This is a one-time bootstrap. You must build and install the first custom release manually. After that, the workflow prepares later releases and the manager can install them through its own updater.
- The initial custom package version is suffixed with `-custom.1` (for example, `2.33.0-custom.1`). This makes the next official version (for example, `2.33.1`) compare as newer under Semantic Versioning.
- GitHub scheduled workflows are periodic, not guaranteed to run at the exact scheduled minute. The workflow checks hourly; you can also run it manually from the Actions tab.
- The workflow deliberately stops if the expected source-code insertion points are missing or duplicated. It will not guess how to patch a substantially changed upstream launch handler.

## One-time setup

1. Create a **new public repository** on GitHub, for example `WH3MM-Custom-Updater`. Do not initialise it with a README, licence or `.gitignore`.
2. Extract this kit and upload/commit its contents to the repository's default branch. The `.github` directory must be at the repository root.
3. In the repository's **Settings → Actions → General → Workflow permissions**, allow the workflow to have read and write permissions. The workflow also declares `contents: write`.
4. Open **Actions → Build patched WH3 Mod Manager → Run workflow**. Run it once. It will build the newest official source and publish a custom Windows release.
5. Open the repository's **Releases** page and download the asset named like `wh3mm-win32-x64-2.33.0-custom.1.zip`.
6. Close WH3 Mod Manager. Back up its existing installation folder. Extract the downloaded ZIP into that installation folder, preserving the folder structure and allowing the custom files to replace the official ones.
7. Start the custom `wh3mm.exe`. Its update checker now looks at your public custom repository.

## After setup

- The scheduled workflow checks upstream hourly and publishes a patched release when a new official release appears.
- When the custom manager reports an update, use its normal in-app update process. The downloaded release already contains the launch-log change and the custom update-feed setting.
- You do not need Node.js, Yarn, Git or a source checkout installed on your own PC for later updates; those are used by GitHub's Windows build runner.

## What gets logged

The patch inserts this line at the start of the shared launch handler:

```ts
console.log(`[LAUNCH ATTEMPT] ${new Date().toISOString()} - startGame request received`);
```

The main process redirects `console.log` to the manager's Electron log, so the entry should appear in `main.log`. It is recorded when the launch request reaches the main-process handler, before the subsequent mod staging/copying operations. It records the shared launch request, not which UI button name was used; both Play and Continue use this shared launch path in the source examined for v2.33.0.

## Source and build details

- Upstream source: https://github.com/Shazbot/WH3-Mod-Manager
- The workflow builds the exact latest official release tag, not the moving `master` branch.
- The upstream README documents `yarn make` and identifies Node `20.18.1` and Yarn `1.22.22` as the maintainer's build versions.
- The custom update-feed changes are applied to the two GitHub repository references used by the manager's `getUpdateData` handler.

## Troubleshooting

- If the workflow stops with `PATCH FAILED`, do not bypass the check. The upstream launch/update code has changed; inspect the new source and update the patch script deliberately.
- If the workflow cannot publish a release, check the repository's Actions write permission and that the workflow token has `contents: write`.
- If the in-app updater does not detect a published release, confirm the custom repository is public, the release is the latest non-draft release, the asset name contains `win32-x64`, and the installed custom version is lower than the release tag under Semantic Versioning.
- Keep a copy of your original official Mod Manager ZIP so you can restore it if needed.
