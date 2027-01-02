**UPDATE:The official wh3mm v.3.2.0 incorporates a better version (when Play is clicked: "playGameClicked: launch request ed (play)" and when Continue is clicked: "onContinueGameClicked: launch requested") of the implementation of this custom version's aim of having an as-early-as-possible record in wh3 logs of game start for reasons explained in the Intro below. Many thanks to the mod authors for kindly making that change. According to ChatGPT: the only possible benefit of this custom vesion over the official is that the official writes those entries in an asynchronous way (an asynchronous-write) which could result in a weaker write path (write-completion guarantee) but the [LAUNCH ATTEMPT] added by this custom mm does not have that problem. But for me that's not enough of a reason to keep using this so I'll switch back to using the official version: https://shazbot.github.io/WH3-Mod-Manager/download/**

# WH3 Mod Manager custom launch-logging updater

## TLDR

This starter kit creates a **custom Windows WH3 Mod Manager release feed**. The custom build adds a timestamped entry to `main.log` as soon as the shared `startGame` handler receives a launch request. This updates automatically (using this repo). This is tested and working as of official wh3mm v.3.2.0.

## Intro

Hey dudes, so I'm testing mods at the moment, making my Karak Azul overhaul mod (and some Dwarf-related submods to integrate with that and enhance Dwarf play).

I'm super new to modding, and on ChatGPT's advice I have made a custom version of Prop Joe/Shazbot's WH3 Mod Manager (that updates automatically when Prop Joe/Shazbot's updates) which adds a "[LAUNCH ATTEMPT]" entry to Prop Joe/Shazbot's WH3 Mod Manager's main.log as quickly as possible after after clicking "Play" or "Continue". This is because I want a game-start record (a record that shows when a game run started, ie when I clicked the "Play"/"Continue") that my desktop AI app (and I) can check  so that it knows which game logs and crash reports are relevant for that game run (by seeing which logs were edited after that game-start record) and thus can check those relevant game logs and crash reports to ID what mods errors caused a crash.

afaik the earliest existing game-start record is but it's later than [LAUNCH ATTEMPT] so if a crash happens before used_mods.txt is written there is no record of when the game-started began so we won't know which (ie the time from when) crash-related logs are for that crash (so won't know which logs to check for a crash)

Existing entries in the main.log, approximately starting with "making temp dir" to "starting game", are also written quite early (but later than this repo's "[LAUNCH ATTEMPT]"( in  main.log after clicking "Play"/"Continue". But making temp dir is written multiple times in the same game run which means there is not automatic way to know which of its instances indicates the start of a game run. " playGameClicked"  is written in  main.log before all of them but only fires when "Play" and not "Continue" is clicked. Prop Joe (on Discord: Da Modding Den here: https://discord.com/channels/373745291289034763/1325876725267042334/1588565360003780670) has also recommended that "starting game" is early enough to serve this purpose but I wanted to leave this repo up in case someone else wants an (afaik) early as possible marker of game start. 

##GitHub functions

The same custom build checks this repository for its updates instead of checking the official Shazbot repository directly. A GitHub Actions workflow checks the official repository hourly. When a newer official release is found, it checks out that exact source tag, applies the modification with strict source checks, builds the Windows ZIP using the project's documented Node/Yarn versions, and publishes a patched release here. Your installed custom manager can then receive that patched ZIP through its normal in-app updater.

## Important requirements

- You need a **public GitHub repository** for this kit. The manager's update checker makes unauthenticated requests to GitHub's public Releases API, so a private repository will not work with this configuration.
- This is a one-time bootstrap. You must build and install the first custom release manually. After that, the workflow prepares later releases and the manager can install them through its own updater.
- The initial custom package version is suffixed with `-custom.1` (for example, `2.33.0-custom.1`). This makes the next official version (for example, `2.33.1`) compare as newer under Semantic Versioning.
- GitHub scheduled workflows are periodic, not guaranteed to run at the exact scheduled minute. The workflow checks hourly; you can also run it manually from the Actions tab.
- The workflow deliberately stops if the expected source-code insertion points are missing or duplicated. It will not guess how to patch a substantially changed upstream launch handler.

## One-time setup

1. Open the repository's **Releases** page and download the asset named like `wh3mm-win32-x64-2.33.0-custom.1.zip`.
2. Close WH3 Mod Manager. Back up its existing installation folder. Extract the downloaded ZIP into that installation folder, preserving the folder structure and allowing the custom files to replace the official ones.
3. Start the custom `wh3mm.exe`. Its update checker now looks at your public custom repository.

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
