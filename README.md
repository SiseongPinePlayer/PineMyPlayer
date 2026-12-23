# Pine Player MyPlayers

A collection of **MyPlayers** for Pine Player on macOS. A MyPlayer is a player design (a "skin") built from HTML, CSS and JavaScript.
It covers everything from simple themes to WebGL music visualizers that react to the live spectrum.

- [Install](#install)
- [MyPlayers](#myplayers)
- [Development](#development)
  - [How a MyPlayer works](#how-a-myplayer-works)
  - [Set up the repository](#set-up-the-repository)
  - [Create a MyPlayer by hand](#create-a-myplayer-by-hand)
  - [Develop with Claude Code](#develop-with-claude-code)
  - [Develop with Codex](#develop-with-codex)
  - [Check, debug and package](#check-debug-and-package)
  - [Release](#release)
- [Contributing](#contributing)
- [License](#license)

## Install

1. Download a `.myplayer` file below, or from the [latest release](../../releases/latest).
2. Double-click the file to install it in Pine Player.
3. Open it from **Window › My Player** (마이 플레이어).

If you install a newer version of a MyPlayer you already have, it replaces the old one and keeps your settings.

## MyPlayers

### Neon Tide

Glowing silk ribbons ripple to the music above a reflective water surface.  
[⬇ NeonTide.myplayer](../../releases/latest/download/NeonTide.myplayer)

<img src="docs/screenshots/NeonTide.jpg" alt="Neon Tide">

### Neon Tide 3D

Nine WebGL scenes, picked at random for each song or chosen from the scene menu at the top right: Liquid Crystal, Particle Nebula, Spectrum Tunnel, Neon Terrain, Fractal, Boombox Fleet, Duck Parade, Whale Voyage and Pine Wind.  
[⬇ NeonTide3D.myplayer](../../releases/latest/download/NeonTide3D.myplayer)

<img src="docs/screenshots/NeonTide3D.jpg" alt="Neon Tide 3D — Pine Wind" width="49%"> <img src="docs/screenshots/NeonTide3D-2.jpg" alt="Neon Tide 3D — Spectrum Tunnel" width="49%">

### Marble Muse

A marble bust on a mirror floor, ringed by a 3D spectrum and orbiting colored lights. Drag to look around, scroll to zoom.  
[⬇ MarbleMuse.myplayer](../../releases/latest/download/MarbleMuse.myplayer)

<img src="docs/screenshots/MarbleMuse.jpg" alt="Marble Muse">

### Robo Groove

A cute robot dances on the same stage. Its dance follows the tempo of the song, and it does a special move on big beats.  
[⬇ RoboGroove.myplayer](../../releases/latest/download/RoboGroove.myplayer)

<img src="docs/screenshots/RoboGroove.jpg" alt="Robo Groove">

### Reel Deck

A vertical, classic reel-to-reel tape deck. The reels wind with the song position and the VU meters move with the sound.  
[⬇ ReelDeck.myplayer](../../releases/latest/download/ReelDeck.myplayer)

<img src="docs/screenshots/ReelDeck.jpg" alt="Reel Deck">

### SpinRoom

A turntable in a room that takes its colors from the album art.  
[⬇ SpinRoom.myplayer](../../releases/latest/download/SpinRoom.myplayer)

<img src="docs/screenshots/SpinRoom.jpg" alt="SpinRoom">

### My Music Server

A black aluminium music server with a front display, left and right spectrum analyzers, and an up-next list.  
[⬇ MyMusicServer.myplayer](../../releases/latest/download/MyMusicServer.myplayer)

<img src="docs/screenshots/MyMusicServer.jpg" alt="My Music Server">

### Christmas Card

A handwritten Christmas card that plays your music.  
[⬇ ChristmasCard.myplayer](../../releases/latest/download/ChristmasCard.myplayer)

<img src="docs/screenshots/ChristmasCard.jpg" alt="Christmas Card">

### Sunset

A sunset gradient with a spectrum, in two versions.  
[⬇ Sunset.myplayer](../../releases/latest/download/Sunset.myplayer) · [⬇ Sunset2.myplayer](../../releases/latest/download/Sunset2.myplayer)

<img src="docs/screenshots/Sunset.jpg" alt="Sunset" width="300"> <img src="docs/screenshots/Sunset2.jpg" alt="Sunset2" width="300">

### Standard Stamp

The standard player, with the album art of the current song framed like a postage stamp. This is a theme only.  
[⬇ StandardStamp.myplayer](../../releases/latest/download/StandardStamp.myplayer)

<img src="docs/screenshots/StandardStamp.jpg" alt="Standard Stamp" width="74%"> <img src="docs/screenshots/StandardStamp-art.jpg" alt="Standard Stamp — album art close-up" width="24%">

> The screenshots are previews rendered outside the app, with simulated audio, sample songs and a sample cover. Some are shown with the bottom control bar hidden.

## Development

### How a MyPlayer works

Pine Player watches `~/Music/PinePlayerPro/MyPlayer`.
**Each visible sub-folder there is one MyPlayer.** It is listed by folder name in **Window › My Player**, and the app loads it into a web view from `myplayer://<id>/`.
A MyPlayer talks to the app only through the JavaScript SDK object `Pine`.

```text
Neon Tide/
  manifest.json   id, name, version, window size, permissions, settings, translations
  index.html      entry page
  neontide.css    styles
  neontide.js     script (optional)
```

You can build a MyPlayer at three levels:

| Level | What you write | Example here |
|---|---|---|
| Theme | `manifest.json` with `"base": "default"` plus a `theme.css` that sets `--pine-*` variables | Standard Stamp |
| Components | Your own `index.html`, laid out with SDK elements such as `<pine-artwork>`, `<pine-seek>`, `<pine-transport>` and `<pine-tracklist>` | Sunset2 |
| Script | Components plus your own JavaScript using `Pine.on`, `Pine.call` and `Pine.subscribe` | Neon Tide, Reel Deck, Neon Tide 3D |

```js
await Pine.ready;
Pine.on("track", (t) => (title.textContent = t.title));
Pine.on("playback", (p) => playBtn.classList.toggle("on", p.state === "playing"));
playBtn.onclick = () => Pine.send("togglePlay");
// 59-band spectrum, up to 60 times a second (needs the "audio" permission)
Pine.subscribe("spectrum", (s) => draw(s.fine.bands), 60, { detail: "fine" });
```

**Sandbox rules.** Everything must live inside the MyPlayer folder. External URLs, CDNs and `file://` are blocked, so bundle every font, image, library and 3D model you use.
The 3D players in this repository embed their glTF models as base64 in `.js` files (`models.js`, `bust-data.js`, `robot-data.js`) for this reason.
Ask only for the permissions you use: `playback`, `library`, `artwork`, `audio` and `lyrics` need no user prompt, while `library.paths` and `network` do.

**Reference documentation.** Pine Player installs the complete author guide into the MyPlayer folder, at `.claude/skills/pine-myplayer/`:

| File | Contents |
|---|---|
| `SKILL.md` | Workflow, components, the bridge, permissions and sandbox rules, in one page |
| `reference/README.md` | The full author guide, including every command and event |
| `reference/pine.d.ts` | TypeScript types for the whole `Pine` API |
| `reference/pine.css` | SDK default styles and theme tokens |
| `reference/default-myplayer/`, `gallery-myplayer/`, `vinyl-myplayer/`, `rhythm-myplayer/` | Built-in players to learn from |
| `scripts/check_myplayer.py`, `scripts/pack_myplayer.py` | Validator and packager |

A copy of the guide and the types is also in [`My Music Server/README.md`](My%20Music%20Server/README.md) and [`My Music Server/pine.d.ts`](My%20Music%20Server/pine.d.ts).

### Set up the repository

Work directly in the folder the app watches, so every save shows up in Pine Player.

```sh
cd ~/Music/PinePlayerPro/MyPlayer
git init
git remote add origin https://github.com/SiseongPinePlayer/PineMyPlayer.git
git fetch origin
git checkout -t origin/main
```

These commands also work when the folder already exists. The app's own files (`.claude/`, `CLAUDE.md`, `AGENTS.md`) and your other MyPlayers stay where they are, and `.gitignore` keeps the app's files out of the repository.
If a MyPlayer folder with the same name already exists, move it away first.

Then, in Pine Player:

1. Choose the MyPlayer in **Window › My Player**.
2. Turn on **MyPlayer Developer Mode** in the same menu. Saved files then reload instantly, right-click offers **Inspect Element** (Web Inspector), and rejected commands appear in a corner of the window.

### Create a MyPlayer by hand

1. Copy the built-in example and rename it:
   ```sh
   cp -R .claude/skills/pine-myplayer/reference/default-myplayer "My Player"
   ```
2. In `My Player/manifest.json`, set a unique `id` (`user.myplayer`, lowercase), a `name`, `"version": "1.0.0"` and `author`.
3. Edit `index.html`, the CSS and the JS. The app reloads the player on every save.
4. Run the checker and fix every ERROR:
   ```sh
   python3 .claude/skills/pine-myplayer/scripts/check_myplayer.py "My Player"
   ```

### Develop with Claude Code

Pine Player sets this folder up for coding agents. It writes the following and keeps them up to date when the app updates:

- `CLAUDE.md`, which Claude Code loads automatically. It points to the skill and lists the check, package and debug commands.
- `.claude/skills/pine-myplayer/`, a project skill that Claude Code uses whenever you ask for anything about a MyPlayer.

**Setup**

```sh
curl -fsSL https://claude.ai/install.sh | bash      # or: npm install -g @anthropic-ai/claude-code
cd ~/Music/PinePlayerPro/MyPlayer
claude
```

**Workflow.** Describe what you want in plain language, in any language. Claude reads the skill, writes the files, runs `check_myplayer.py`, and tells you how to open the result. For example:

```text
> Make a new MyPlayer called "Aurora" — a full-window WebGL visualizer that reacts to the 59-band spectrum,
  with album art, one-line synced lyrics and a control bar that hides after 3 seconds.
> In Neon Tide 3D, make the wind in the Pine Wind scene stronger and add falling snow.
> Robo Groove's dance is off the beat — check the log and fix it.
> Package Neon Tide 3D.
```

**Tips**

- Keep MyPlayer Developer Mode on. Claude can then read errors from `~/Music/PinePlayerPro/pineplayerpro.log` (`[myplayer <id>]` lines) by itself, so you don't need to copy them.
- For a visual change, attach a reference image or a screenshot. Claude can read images.
- Name the MyPlayer folder in your request. The project rules tell Claude not to touch other MyPlayers or the app's files.
- Ask for a commit when a change is done, and use `/code-review` before you open a pull request.

### Develop with Codex

The same folder works with the OpenAI Codex CLI. Codex reads `AGENTS.md`, which Pine Player also writes. It tells Codex to follow `.claude/skills/pine-myplayer/SKILL.md` and its reference folder before it touches a MyPlayer.

**Setup**

```sh
npm install -g @openai/codex      # or: brew install codex
cd ~/Music/PinePlayerPro/MyPlayer
codex
```

**Workflow.** It is the same as with Claude Code: describe the change, then let Codex edit, check and fix. For example:

```text
> Read AGENTS.md and the pine-myplayer skill, then create a MyPlayer "Vinyl Night": a turntable whose
  record spins while playing, with album art on the label and two analog VU meters.
> Run check_myplayer.py on every MyPlayer and fix all errors.
```

**Tips**

- Codex's default sandbox lets it write only inside the working directory. That is fine for MyPlayer work. To read the debug log, start Codex from `~/Music/PinePlayerPro/MyPlayer` and allow it to read `~/Music/PinePlayerPro/pineplayerpro.log`, or paste the `[myplayer <id>]` lines into the chat.
- The skill's Python scripts need only the system `python3`. No packages are required.

**Both agents**

- **Reusable skills.** You can install your own skills alongside the app's skill, for example one for 3D-model visualizers. Put them in `~/.claude/skills/<name>/SKILL.md` for Claude Code and `~/.codex/skills/<name>/SKILL.md` for Codex.
- **Third-party assets.** When an agent downloads models, fonts or images, use only freely licensed assets (CC0, OFL and similar) and record them in a `CREDITS.txt` inside the MyPlayer folder.

### Check, debug and package

| Task | Command |
|---|---|
| Check one MyPlayer | `python3 .claude/skills/pine-myplayer/scripts/check_myplayer.py "Neon Tide 3D"` |
| Check all MyPlayers | `python3 .claude/skills/pine-myplayer/scripts/check_myplayer.py` |
| Read the debug log | `grep "\[myplayer user.neontide3d\]" ~/Music/PinePlayerPro/pineplayerpro.log \| tail -40` |
| Package one MyPlayer | `python3 .claude/skills/pine-myplayer/scripts/pack_myplayer.py "Neon Tide 3D"` |
| Package all into `dist/` | `tools/release.sh` |

The checker validates a MyPlayer the same way the app does, and also warns about sandbox problems: external URLs, missing files and unknown permissions.
A package is a zip file with the `.myplayer` extension. Packages can contain at most 2000 files, 32 MB per file and 64 MB in total.

### Release

1. Raise `version` in the `manifest.json` of each MyPlayer you changed. The same `id` with a higher version updates installed copies.
2. Commit and push.
3. Package everything and publish a GitHub release:
   ```sh
   GH_REPO=SiseongPinePlayer/PineMyPlayer tools/release.sh --publish v2026.12.30
   ```

Release files have fixed names, such as `NeonTide3D.myplayer`, so the download links in this README always point to the latest release.

## Contributing

1. Fork the repository and create a branch.
2. Make your change in its MyPlayer folder, or add a new folder with a unique `user.<name>` id.
3. Run `check_myplayer.py` and make sure it reports no ERROR. Try the player in Pine Player in both light and dark mode, and at its minimum window size.
4. Raise the MyPlayer's `version`, and add any third-party assets to its `CREDITS.txt`.
5. Open a pull request with a screenshot.

## License

The code is released under the [MIT License](LICENSE).
The bundled third-party assets are not covered by the MIT License and keep their own licenses:

- **3D models (CC0 1.0).** From Poly Haven: Marble Bust 01, Boombox, Rubber Duck Toy and Bronze Whale Statue. From the three.js examples: RobotExpressive by Tomás Laulhé. Details are in each folder's `CREDITS.txt`.
- **Fonts (SIL Open Font License 1.1).** In Christmas Card: Nanum Pen Script, Yomogi, Long Cang and LXGW WenKai TC. The license texts are in `Christmas Card/fonts/OFL-*.txt`.
