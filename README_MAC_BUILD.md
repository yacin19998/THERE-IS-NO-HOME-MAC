# THERE IS NO HOME — macOS desktop starter

This folder adds an Electron desktop wrapper around the supplied HTML5 game.
The original game code and assets are retained. The Playgama remote SDK script
has been removed from this standalone build so the packaged game does not try
to contact Playgama at launch.

## Build the macOS installer

A macOS computer with Node.js LTS installed is required to create and test the
macOS `.dmg` reliably.

1. Install Node.js LTS from https://nodejs.org/
2. Open Terminal in this folder.
3. Run:

   npm install
   npm run dist:mac

4. Find the `.dmg` and `.zip` in the `release/` folder.

## Important notes

- This is a first packaging scaffold, not a tested Mac release.
- Build and test it on a real Mac before publishing.
- An unsigned build may trigger macOS Gatekeeper warnings. For public
  distribution, sign and notarize the app with an Apple Developer account.
- The game's existing keyboard/mouse controls are retained. Test pointer lock,
  fullscreen, audio, save persistence, and quitting on macOS.
- Do not upload the `node_modules/` folder or the `release/` build output.
