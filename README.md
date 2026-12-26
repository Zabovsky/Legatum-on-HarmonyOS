<p align="center">
  <img src="docs/media/banner.jpg" alt="Legatum. Empires rise and fall. Some are remembered. A painted river valley at dawn." width="100%">
</p>

<p align="center"><strong>English | <a href="README.ru.md">Русский</a></strong></p>

# Legatum on HarmonyOS — an unofficial fork

This repository is a personal, unofficial fork of [samcorcos/legatum](https://github.com/samcorcos/legatum) ([Zabovsky/legatum-on-HarmonyOS](https://github.com/Zabovsky/legatum-on-HarmonyOS)). The original game — a historical turn-based 4X strategy on a hex map — is created and maintained by **Sam Corcos**; the official product and releases live upstream and at [playlegatum.com](https://playlegatum.com). This fork is not a Sam Corcos product and is not the game's release.

**What this fork adds** (all of it written by the fork's owner, Maksim Zabovsky):

- **A HarmonyOS port.** The game runs inside a native HAP shell on a tablet: ArkWeb (Chromium-based WebView) serving the existing Rust→WebAssembly engine from local files under an intercepted `https://legatum.local` origin — fully offline. Immersive fullscreen with no system bars, autosaves that survive an app kill, Continue, and an in-game exit, all through a narrow `window.legatumHarmony` bridge. Built and played on a HUAWEI MatePad Edge (`QXS-W00`, HarmonyOS 7.0.0.130).
- **A complete Russian interface.** Every text surface is translated (9,000+ keys), with a Russian/English switcher in Settings that applies immediately.
- **A portable Windows release.** A one-folder build for Windows 10/11 x64, launched by a shortcut with no installation, no console window and no network access; saves persist between runs. See [RELEASE-WINDOWS.md](RELEASE-WINDOWS.md).
- **Interface fixes** found while playing on a tablet: fullscreen behaviour, save/menu flow in the HAP, and layout fixes such as wrapping the Russian "BUY −N" price inside its button.

## Status

Working, on real hardware, as of 2026-12-26: the signed HAP installs on the MatePad Edge, a solo game against up to seven AI empires plays end to end, map generation takes ~150 ms, autosave and Continue survive a forced app close, and the tablet build runs fully offline with no network requests. Known gaps, kept short: cinematic videos are not bundled (the CDN would not transfer complete files during packaging, so era cards are shown instead), the offline-run checklist (airplane mode, gestures, sound) and the tablet UI pass are still on the roadmap, and a native ARM64 engine is not needed while WebAssembly performs this well.

## What Legatum is

Legatum is an original turn-based 4X strategy for players who enjoy hex-based empire builders. You found cities, research through nine eras, raise armies, make and break alliances, and race your rivals for victory points — with simultaneous turns, a public victory-point race, thirteen peoples each with a signature strength and goal, and an AI that gets no bonuses at any level and plans from the same fogged view a player would have. A full game takes three to six hours. The full description, design rules and media from the original project are preserved upstream.

## Building this fork

On Windows, two batch files in the repository root do everything (installing missing tools where possible, with diagnostics in Russian):

- **`build-harmony.bat`** — builds the tablet HAP: engine WASM → offline web bundle → HAP → install on a connected device via `hdc`. (Being finished in a parallel work stream; `node tools/harmonyos/build-dist.mjs` builds the offline web bundle today.)
- **`build-release.bat`** — builds the portable Windows release into `release\windows\Legatum\`. Details in [RELEASE-WINDOWS.md](RELEASE-WINDOWS.md).

Building the upstream game from source on any platform is described in the original [CONTRIBUTING.md](CONTRIBUTING.md).

## Fork documentation

- [Plan and to-do (plan.md)](plan.md) — the single source of status, in Russian
- [Fork audit](docs/AUDIT.md) · [Upstream comparison](docs/UPSTREAM-COMPARISON.md)
- [Port architecture](docs/ARCHITECTURE.md) · [HarmonyOS porting](docs/HARMONYOS-PORTING.md) · [Offline mode](docs/OFFLINE-MODE.md)
- [Russian localization](docs/RUSSIAN-LOCALIZATION.md) · [Windows release](RELEASE-WINDOWS.md)
- [Upstream sync](docs/UPSTREAM-SYNC.md) · [Saves compatibility](docs/SAVES-COMPATIBILITY.md) · [Build and testing](docs/BUILD-AND-TESTING.md)
- [Roadmap](docs/ROADMAP.md) · [Known issues](docs/KNOWN-ISSUES.md) · [Docs index](docs/README.md)

The root [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/rules/](docs/rules/) describe the game engine itself.

## Licence and relationship to the original

- **Original Legatum code** is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE). All original artwork, cinematics, game writing and the Legatum name and brand are **All Rights Reserved**, © Sam Corcos ([LICENSE-ART](LICENSE-ART)). Commercial use requires a separate licence from Sam Corcos.
- **This fork** is unofficial, personal and non-commercial. It is not a product of, endorsed by, or affiliated with Sam Corcos. The HarmonyOS port (the `harmony/` shell and bridge), the Russian translation, the Windows release tooling and the interface fixes are written by this fork's owner, who retains rights to those contributions under the same licences; the underlying game code and assets remain governed by the original licences above.
- The official game and its browser version: [github.com/samcorcos/legatum](https://github.com/samcorcos/legatum) · [playlegatum.com](https://playlegatum.com).

## Supporting this work

If you would like to support the work on this port, you can do so voluntarily — a donation is not payment for the game and gives no access to anything beyond what is here.

Crypto wallet: **Ethereum `0x56a98d38D4F764cdFa123A2666c0fe23002628b3`**.
