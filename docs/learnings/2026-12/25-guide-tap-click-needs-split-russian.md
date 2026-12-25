# Guide Tap/Click lines need separate Russian sentences

2026-12-25. English Guide lines interpolate `Tap`/`Click` (`{tap} an empire`, `one-{tap} Propose`). Russian cannot reuse that slot: `коснуться` takes the genitive (`коснитесь империи`), `нажать` takes `на` + accusative (`нажмите на империю`), and `одним нажмите` is not a phrase. Split the catalog into touch and mouse strings (`peaceTapTouch` / `peaceTapMouse`, `dealWebTabsTouch` / `dealWebTabsMouse`) instead of filling `{tap}` after a Russian verb. The same split belongs in later Guide chapters (6.11, 6.12).
