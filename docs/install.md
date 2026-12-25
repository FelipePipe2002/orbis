<!-- Open Historia — portions (install, network, Android build) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). -->
# Installing and Hosting

The short way is in the [README](../README.md#start-playing): clone, install, fetch the map, build, start the server. This page has the rest: playing from another device, a server without a screen, and builds as an app.

The installers, the website (openhistoria.com) and the APK that the original project publishes do not contain the changes made in Orbis.

## Reaching the server from another device

Out of the box the server answers **only the machine it runs on** — which covers
the desktop app, Termux on the same phone, and a browser on the same computer.

To play from your phone or another computer, turn on
**Settings → Advanced → Network → "Let other devices connect"**. It takes effect
immediately (no restart), it is remembered for next time, and it shows you the
exact address to type into the Android app, so you never have to go and find
your own IP:

> Type this into the Android app:
> `http://192.168.1.20:3000`

Worth knowing before you do: **the game's API has no password.** While sharing is
on, anyone who can reach that address can read, change and delete your games and
scenarios — the server can't tell them apart from you. That's fine on a home
network you control and a bad idea on café, hotel, dorm or office Wi-Fi. The
switch is off by default for that reason, not because sharing is discouraged.

Running headless — Termux, a NAS, a box with no screen to click a toggle on? Set
`OH_HOST`. It overrides the setting and makes the in-game switch read-only, so a
script and a player can't disagree about who can reach the server:

```bash
OH_HOST=0.0.0.0 node server/server.js      # every interface
OH_HOST=192.168.1.20 node server/server.js # one interface only
```

| Variable | Default | What it does |
| --- | --- | --- |
| `OH_HOST` | unset | Which interface to listen on. Overrides the Settings toggle and locks it. Anything but loopback puts the API on your network. |
| `OH_ALLOW_REMOTE_RELAY` | off | Lets other devices use this server's AI relay. Off means the relay only answers this machine, so it can't be used as a proxy by anyone else on the network. The same switch is in Settings → Advanced → Network ("Let other devices send AI calls through this server", shown while sharing is on); this variable overrides it and locks it. |
| `OH_RATE_LIMIT` | `1200` | Requests per minute per network client (loopback is exempt). |

> [!TIP]
> **Running the server only — Termux/Android, a headless box, a NAS?** Skip the
> desktop-app tooling:
>
> ```bash
> npm install --omit=dev --omit=optional
> ```
>
> That drops Electron and its build chain (783 packages → 286) while keeping
> everything the client build and the server actually need. On Android it is the
> difference between working and not: Electron publishes no Android build, so its
> install script exits with *"Electron builds are not available on platform:
> android"*. A plain `npm install` still succeeds there — Electron is an
> `optionalDependency`, so npm reports the failure and carries on — but there is no
> reason to download it in the first place.

> **Note:** the large map binaries (`*.pmtiles`, `public/assets/*-seed.*`, and the stock
> world `server/data/stock/regions.geojson`) are **not** in the repo — they are
> hosted as [GitHub Release assets](https://github.com/Open-Historia/open-historia/releases/tag/map-data)
> and downloaded by `scripts/fetch-map-assets.mjs`. Run it once after cloning
> (`node scripts/fetch-map-assets.mjs`); the desktop app runs it for you on first
> launch — no Git LFS needed. The website and the Android app carry their own web-sized
> set, which their builds download themselves (`scripts/stage-map-assets.mjs`).


## Building the apps yourself

These builds come from the original project and have not been tried with the changes of Orbis. A desktop build looks for updates in the releases of this repository, where there are none yet. It still keeps its saves in the `open-historia` folder of the original app, so do not run both on one computer. The beta and the Android app still carry the old name.

**Desktop** (Node.js 22.12 or newer): `npm run dist:win`, `npm run dist:mac` or `npm run dist:linux`. See [Delivery, Deploy & Releases](delivery-and-deploy.md).

**Website:** see [WEB-DEPLOY.md](../WEB-DEPLOY.md) and [Web Build](web-build.md).

**Android:** see [Android App](mobile.md).

<details>
<summary>Build the APK yourself (needs the Android SDK)</summary>

```bash
npm run build:android          # the app's bundle → dist-android/
cd mobile
npm install
npm run map                    # fetches + verifies the map data into map-cache/
npm run www                    # stages the bundle and the map into www/
npx cap sync android
cd android && ./gradlew assembleDebug   # gradlew.bat on Windows
```

The APK lands in `mobile/android/app/build/outputs/apk/debug/`. (Or open
`mobile/android` in Android Studio and press Run.) Maintainers: the
**Build Android APK** action in the Actions tab builds and republishes the
release APK — run it after changing `mobile/` or the client. See
[docs/mobile.md](mobile.md).

</details>

## The map editor

Open any scenario's editor and choose **Open Map Editor**, or visit `http://localhost:3000/?editor=1`. Draw regions, split and merge borders, paint owners, import cities, then **Apply & Play**. See [Map Editor](map-editor.md).

## Rebuilding scenarios and the built-in map

To rebuild an official preset from source (specs live in `scripts/presets/`):

```bash
node scripts/presets/build-preset.mjs scripts/presets/wwii-1939.spec.mjs
```

The built-in Modern Day map is authored in the Scenario Workshop and lives in the repo as
`server/seed/default/regions.geojson` (with its cities, world and colours beside it); the server
copies that seed into its data directory on first run and whenever the seed's `builtInMap` changes.
`node scripts/build-default-map.mjs` regenerates the *stock* GADM world instead — the map every
scenario without one of its own (the hub presets) renders on.
