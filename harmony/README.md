# Legatum HarmonyOS shell

Stage model app for the personal HarmonyOS port. The first HAP is a capability probe: ArkWeb, local origin `https://legatum.local/`, no game files.

This directory does not contain game rules. Saves stay in the WebView origin; do not change `bundleName` `com.zabovsky.legatum` or the origin after the first install.

Signing materials, UDID and passwords stay outside git.

## Build the probe HAP

From this directory, with DevEco Studio's hvigor and the installed HarmonyOS SDK:

```text
"C:\Program Files\Huawei\DevEco Studio\tools\hvigor\bin\hvigorw.bat" assembleHap --mode module -p product=default -p buildMode=debug --no-daemon
```

The unsigned package lands under `entry/build/default/outputs/default/`. Sign it with a debug profile that contains the tablet UDID, then:

```text
hdc install path\to\signed.hap
```

The installed SDK on the build machine is HarmonyOS 6.1.1 / API 24. The tablet reports API 26. compileSdk 26.0.0 waits until DevEco/SDK 26 is installed.
