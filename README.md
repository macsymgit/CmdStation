# CmdStation (Tauri 2)

A desktop app for starting, stopping, and monitoring long-running terminal commands — dev servers, build watchers, background scripts — all in one window.

This is a full rewrite of the original [Electron version](https://github.com/supnate/command-pad) in **Tauri 2** (Rust backend + WebView frontend). It is smaller, faster to start, and ships native installers for macOS and Windows.

## Features

- Add/edit/delete commands with optional working directory, URL shortcut, and per-command env vars
- Run and stop commands with one click; process tree is killed on stop (no orphan children)
- Streaming output with ANSI color rendering and full-text search
- Drag-and-drop reorder
- `sudo` support (macOS/Linux) with a per-run password prompt — password is never stored
- Optional OS notification when a command finishes
- Optional auto-restart on non-zero exit
- Persistent settings: extra PATH, output line limit, light/dark/system theme
- Auto-updater via GitHub Releases

## Command execution

Commands run through the system shell on both platforms, so shell features
behave consistently:

- **macOS / Linux:** executed via `/bin/sh -c "<command>"`
- **Windows:** executed via `cmd /c "<command>"`

This means operators like `&&`, `|`, `;`, environment-variable expansion
(`$VAR` / `%VAR%`), and globbing work as you'd type them in a terminal. The
configured **Extra PATH** is appended to the inherited `PATH` for every command.

The per-run `sudo` password is sent once to the running process and is **never
written to disk** — you'll be prompted again after restarting the app. For the
same reason, **auto-restart on crash is not available for `sudo` commands**:
there's no stored password to feed the prompt on an unattended restart, so
those commands just stop and wait for you to run them again.

## Backup, migrate & restore

All your data — the command list **and** settings — lives in a single JSON file,
`state.json`, written atomically to the OS config directory:

| Platform | Path |
|----------|------|
| Windows  | `%APPDATA%\com.webows.cmdstation\state.json` |
| macOS    | `~/Library/Application Support/com.webows.cmdstation/state.json` |
| Linux    | `~/.config/com.webows.cmdstation/state.json` |

**To back up:** copy `state.json` somewhere safe. That's the whole backup — there
is no separate database.

**To migrate or restore:**

1. **Quit CmdStation** on both machines first. The app loads `state.json` once at
   startup and rewrites it on every change, so a running app will overwrite a file
   you drop in.
2. Copy `state.json` to the same path on the target machine (create the
   `com.webows.cmdstation` folder if it doesn't exist).
3. Launch CmdStation — your commands and settings load from the file.

Notes:

- Each command's working directory (`cwd`) is stored as an **absolute path**. After
  migrating to a different machine, make sure those directories exist or update the
  commands.
- **Extra PATH** is machine-specific; adjust it in Settings if the target machine
  differs.
- The `sudo` password is never persisted, so it is never part of a backup.

## Install

Download the latest installer from [Releases](https://github.com/macsymgit/CmdStation/releases):

| Platform | File |
|----------|------|
| macOS (Apple Silicon) | `CmdStation_x.x.x_aarch64.dmg` |
| macOS (Intel) | `CmdStation_x.x.x_x64.dmg` |
| Windows | `CmdStation_x.x.x_x64-setup.exe` |

The installers aren't code-signed yet, so Windows or macOS may show a security warning. Updates are signed, and the app checks the signature before it installs one.

**Upgrading from 1.1.0 or earlier:** download and install the latest version by hand, because in-app updates don't work in those versions.

## Development

### Prerequisites

- [Rust](https://rustup.rs/) stable toolchain
- Node.js 20+, pnpm 9+
- **Windows only:** VS 2022 Build Tools with the "Desktop development with C++" workload

### Dev mode

```bash
pnpm install
pnpm tauri dev
```

Vite dev server starts on `:5173` with HMR; Tauri window opens automatically.

### Tests

```bash
pnpm vitest run          # frontend (Vitest)
cd src-tauri && cargo test   # Rust
```

### Production build

The updater requires a signing key. Set it up once before your first build:

**1. Generate a key pair** (skip if you already have one):

```bash
pnpm tauri signer generate
```

Copy the output private key and password for the next step. The public key must be set as `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.

**2. Create a `.env` file** in the project root (never commit this):

```
TAURI_SIGNING_PRIVATE_KEY=<your private key>
TAURI_SIGNING_PRIVATE_KEY_PASSWORD=<your password>
```

**3. Build using the provided script:**

```bash
# macOS / Linux
./scripts/build.sh

# Windows (PowerShell)
.\scripts\build.ps1
```

The scripts load `.env` automatically before invoking `pnpm tauri build`.

Outputs: `src-tauri/target/release/bundle/nsis/*.exe` (Windows) or `bundle/dmg/*.dmg` (macOS).

### Release CI

1. Set the new version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then run `cargo update --workspace --manifest-path src-tauri/Cargo.toml` to update `Cargo.lock`. Merge the change into `main`.
2. Tag the merged commit with the same version (for example `v1.2.3`) and push the tag. GitHub Actions (`.github/workflows/release.yml`) builds installers for macOS arm64/x64 and Windows x64 and creates a draft release in this repo.
3. Test the draft's installers, add release notes and publish it as the latest release. The updater reads `latest.json` from there, so users get the update only once you publish.

Required repository secrets: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. They sign the updates, not the installers. Apple code signing is off; to turn it on, add the `APPLE_*` secrets listed in `release.yml` and uncomment those lines.

After running `pnpm tauri signer generate`, copy the public key output into `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`, and store the private key in `.env` (see [Production build](#production-build)).

## Architecture

Two-process model: a Rust backend (`src-tauri/`) and a React WebView frontend (`src/`) that talk over Tauri IPC (`src/lib/tauri.ts` ↔ `src-tauri/src/ipc.rs`), with frontend state held in Zustand stores (`src/store/`).

```
src/                    React + TypeScript frontend
  features/             One folder per UI feature
  store/                Zustand stores (cmds, settings, bootstrap)
  lib/                  Typed Tauri wrappers (tauri.ts, types.ts)
src-tauri/src/          Rust backend
  commands/             Tauri command handlers (CRUD, folders, runner, settings)
  runner/               Process runner (WinRunner / PtyRunner + OutputBuffer)
  model.rs              Shared data types
  state.rs              AppState (Arc<Mutex<_>> fields)
  store.rs              JSON persistence with atomic write
```
