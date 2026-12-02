# Quiet Orbit

**[Open the web app](https://kutaycerrah24.github.io/quiet-orbit/)**

Quiet Orbit is a focus desk in English, German and Turkish, with study, night and space scenes. Some scenes use still photographs, while the train, downpour, night drive, and original block-style cabin use videos. Selecting **Block Cabin** starts its quiet piano track. The Moon, Saturn, and Earth backgrounds come from NASA mission imagery. The side panels hold a study summary, editable notes, tasks, and audio controls.

## Download Quiet Orbit 1.0.1

- **Windows 10 or 11, x64.** [Download the Windows ZIP](https://github.com/kutaycerrah24/quiet-orbit/releases/download/v1.0.1/Quiet-Orbit-1.0.1-Windows-x64.zip)
- **macOS 13 or later with an Apple M-series chip.** [Download the Apple Silicon ZIP](https://github.com/kutaycerrah24/quiet-orbit/releases/download/v1.0.1/Quiet-Orbit-1.0.1-macOS-Apple-Silicon.zip)
- **macOS 13 or later with an Intel processor.** [Download the Intel ZIP](https://github.com/kutaycerrah24/quiet-orbit/releases/download/v1.0.1/Quiet-Orbit-1.0.1-macOS-Intel.zip)

[Installation steps](#desktop-app) · [All releases](https://github.com/kutaycerrah24/quiet-orbit/releases)

## Preview

[![Quiet Orbit in Local Mode with the Saturn scene, focus timer, and music controls](docs/quiet-orbit-saturn.jpg)](https://kutaycerrah24.github.io/quiet-orbit/)

## Run locally

From the folder containing `index.html`, run:

```sh
python -m http.server 3000
```

Open [localhost:3000](http://localhost:3000). The site files live in `dist/`. The web-only source ZIP places them at its root for GitHub Pages.

## Desktop app

The desktop app bundles the same workspace and its media. Scenes, notes, tasks, the timer, and study history work with local files. Spotify and YouTube require an internet connection and remain subject to the services’ playback availability. Data belongs to the desktop app’s profile on that computer.

- **Windows 10 or 11, x64.** Extract the ZIP and run the Setup file. It installs for your account and adds a Start menu entry.
- **macOS 13 or later.** Check your chip or processor in **Apple menu → About This Mac**, extract the matching ZIP, and move **Quiet Orbit.app** to **Applications**.

Windows setup is unsigned. The macOS bundles are ad-hoc signed and are not notarized. Windows SmartScreen or macOS Gatekeeper may prompt when opening the files.

### Develop and build

At the project root with Node.js 24 and npm, run `npm ci` and `npm start`. On Windows, run `npm run dist:win` for the installer. On macOS, run `npm run dist:mac` for both architectures. The built files go in `release/`.

The desktop shell is in `desktop/main.cjs`. Its stable local origin serves the bundled workspace and keeps session data in Electron’s app profile. Windows uses a per-user NSIS installer. On Mac, the packaging command signs the bundles locally with `codesign`.

### Share on GitHub

Extract the desktop source ZIP into your repository and keep the directory structure. Put the installer and the two Mac ZIP files in a **v1.0.1** GitHub Release as release assets. For GitHub Pages, publish the contents of `dist/` separately.

## Use the focus desk

- Select a language on the welcome screen or use the flags under the logo at any time. English is the default. Your preference is saved in this browser.
- Open **Duration and alarm** to set **Focus (min)** and **Break (min)** or to choose and preview an alarm sound. Keep the site open while the timer runs. At zero, the ring stays full until you start the next session or reset it.
- Add a **Reminder** in the bottom corner to show a note when your focus session ends.
- Choose **Local**, **Spotify**, or **YouTube** in the music player. Local playback includes the built-in tracks and audio files you select on your device. Selected files are played in the browser and are retained for the current page.
- Spotify supports playlist, album, and track links, with ready-to-open study playlists. Spotify controls playback in its official embed and may provide a preview depending on the listener and browser. **Open in Spotify** opens the same content in Spotify.
- The YouTube music player accepts video and playlist links and has ready-made focus choices. Its dedicated volume controls appear when the official player connects.
- Switch between **Local Mode** and **YouTube Mode** at the top. In YouTube mode, select a suggested video or paste a YouTube link below the player. Use the player's own playback and volume controls. The timer, study summary, notes, and tasks are shared between the modes. Switching to YouTube mode stops the local workspace's music and ambient audio.
- In **Settings**, show or hide tools, choose their side, or change their order. The reminder can move to either bottom corner. Hiding the music or ambient panel stops its playback.
- Grey and brown noise have independent controls and play from gapless Web Audio buffers. Storm audio can also play independently.
- **Today’s study** counts every completed focus timer as one round. The total includes completed focus time and breaks. The summary follows the date in your browser.
- After a focus session, Venus offers an optional rating and a short note. Open **Statistics** for daily and weekly totals, a Monday-to-Sunday focus chart, and dated sessions with their ratings and notes. Select a chart day to open its daily entries.
- Pick a scene under **Study**, **Night**, or **Space**. Videos blend into the next cycle, with a matching photo when reduced motion is enabled. On devices with a mouse, the scene also follows pointer movement subtly.

Notes, tasks, timer settings, the current timer, the local widget layout, and preferences are saved in `localStorage` for the current browser and site address. Each completed session has its own record with the end time, duration, and mode, plus an optional rating and note. Daily and weekly reports are calculated from those records. Clearing the site's browser data removes the records.

## Find your way around the code

- `index.html` defines the workspace, its panels, and their controls.
- `translations.js` holds the language catalogue. `i18n.js` applies it to text, labels and placeholders and stores the selected language.
- `style.css` controls the colors, layout, and timer ring.
- `app.js` saves data and handles scene selection, notes, tasks, and the reminder.
- `backdrop.js` blends the two copies of a local video at each loop boundary and manages the large YouTube scene player.
- `timer.js` runs the focus and break timer and schedules the alarm.
- `sound.js` handles the local, Spotify, and YouTube music sources and the noise switches.
- `widgets.js` handles tool visibility, sidebar placement, and order.
- `study-log.js` records completed timers and reflections, and renders daily and weekly statistics.
- `assets/` holds local photographs, videos, audio, and fonts.
- `kaynaklar.html` contains the media credits and licenses.

## Media

Photographs and live-action videos come from [Pexels](https://www.pexels.com/license/). The block-style cabin animation was created for Quiet Orbit. The night images come from NASA missions. The music, noise recordings, and alarms come from Wikimedia Commons. Keep `kaynaklar.html` when you redistribute these assets.

To replace a picture, save a new WebP image under the same name in `assets/`. For example, `kafe.webp` is the café photograph. To replace the downpour video, use `saganak-dongu.mp4` and update its matching `saganak.webp` poster. Update the credits in `kaynaklar.html` too.
