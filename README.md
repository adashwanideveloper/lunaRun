<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-lockup-dark.png">
    <img src="assets/logo-lockup-light.png" alt="lunaRun" width="340">
  </picture>
</h1>

<p align="center">
  <strong>Run every PHP, Node.js and database version you need, side by side.</strong><br>
  A free, open-source local development environment for PHP &amp; Laravel on Windows, macOS and Linux.
</p>

<p align="center">
  <a href="https://github.com/userAshwani/lunaRun/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/userAshwani/lunaRun?include_prereleases&label=latest&color=4F46E5"></a>
  <a href="https://github.com/userAshwani/lunaRun/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/userAshwani/lunaRun/total?color=4F46E5"></a>
  <a href="https://github.com/userAshwani/lunaRun/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/userAshwani/lunaRun/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/github/license/userAshwani/lunaRun?color=4F46E5"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-4F46E5">
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#why-lunarun">Why lunaRun</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="#development">Development</a>
</p>

---

## Download

The links below always point to the **newest release**, so they never need updating. Every release is built
automatically by GitHub Actions from a version tag.

| Platform | Download |
|---|---|
| **Windows** 10 / 11 (64-bit) | [**lunaRun for Windows** (.exe installer)](https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-windows-x64-setup.exe) · [.msi](https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-windows-x64.msi) |
| **macOS** 12+ (Apple silicon and Intel) | [**lunaRun for macOS** (.dmg)](https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-macos-universal.dmg) |
| **Linux** (64-bit) | [AppImage](https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-linux-x64.AppImage) · [.deb](https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-linux-x64.deb) · [.rpm](https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-linux-x64.rpm) |

All versions and their change notes are on the [Releases page](https://github.com/userAshwani/lunaRun/releases).

<details>
<summary><strong>The installers are not code-signed yet: what your computer will say</strong></summary>

- **Windows:** the `.exe` installer is per user and needs no administrator rights. SmartScreen may say "Windows protected
  your PC": choose **More info**, then **Run anyway**.
- **macOS:** Gatekeeper blocks unsigned apps. Try to open it once, then go to **System Settings → Privacy & Security**
  and choose **Open Anyway**; or run `xattr -dr com.apple.quarantine /Applications/lunaRun.app` once.
- **Linux:** make the AppImage executable first: `chmod +x lunaRun-linux-x64.AppImage`.

</details>

> **Status: pre-release.** Everything described below is built and in `main`; it is being tested before `v0.1.0`. Until that
> release is published, the download links serve `v0.0.2`, an early shell without these features.

<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="The Dashboard: projects with Start and Stop, running services and problems" width="860">
</p>
<p align="center">
  <img src="docs/screenshots/project.png" alt="A project: run it, open it, and see what it needs and whether it is installed" width="860">
</p>
<p align="center"><sub>Screens with sample data.</sub></p>

## Getting started

1. **Install** lunaRun and open it. The first-run wizard shows where it will keep its files (you can choose another folder
   now) and checks what your computer has.
2. **Install the Laravel starter pack**: the newest PHP, the Caddy web server, Composer, Node.js LTS and MySQL 8.4. They
   are downloaded from their official sources, checked against a SHA-256, and kept side by side with any version you add later.
3. **Add your project folder** on the Projects page (or drop it on the window). lunaRun reads it, says which versions it
   needs and offers to install what is missing.
4. Press **Start**, then **Open in browser**. The address looks like `http://127.0.0.1:8101`.

**Your database.** lunaRun runs its own MySQL, separate from XAMPP's, and it starts empty. **Open phpMyAdmin** on the
project (or on the Services page) to create and import databases; export from XAMPP's phpMyAdmin and import here.

**Starting a new app instead?** Add an empty folder as a project, press **Open terminal** (a shell with lunaRun's `php`,
`composer` and `node` first on the `PATH`), run `composer create-project laravel/laravel .`, then press **Re-scan**.

## Why lunaRun?

Classic stacks (XAMPP, WAMP, MAMP) give you **one** PHP and **one** MySQL. Real life is different:
one client is still on an old Laravel and PHP 8.1, a new project is on PHP 8.4, and an old WordPress site needs an
older MySQL.

- **Many versions side by side** of PHP, Node.js, Composer, MySQL, MariaDB and Caddy.
- **At the same time:** one project on PHP 8.3 and another on PHP 8.5, both running.
- **Project-aware:** it reads `composer.json`, `composer.lock`, `package.json`, `.nvmrc` and `.env`, and runs the project
  with what it needs. When your `.env` expects a database port another program holds, it offers the one-line fix (with a
  preview and a backup).
- **Lives next to XAMPP:** it uses its own ports, never stops other programs, and says by name who holds a port.
- **Stays out of the way:** closing the window leaves it in the tray with your sites running.
- **Private:** no account, no telemetry. Bug reports are copied by you, with your user name and secrets removed.

## Your files

Everything lunaRun installs or creates (runtimes, databases, settings, logs) is in one folder:
`%LOCALAPPDATA%\lunaRun` on Windows, `~/Library/Application Support/lunaRun` on macOS, `~/.local/share/lunarun` on Linux.
It never writes into your project folders except when you confirm a fix. **Uninstalling the app keeps that folder**, so
your databases survive; delete it yourself if you want everything gone.

## Not yet

`.test` domains and HTTPS, a command-line tool, automatic updates, PostgreSQL and Redis. PHP on macOS and Linux comes from
static builds without the `intl`, `opcache` and `sodium` extensions. macOS and Linux builds pass the automated tests but
have had less hands-on use than Windows. See the [roadmap](docs/ROADMAP.md).

## Platforms

| Platform | Status |
|---|---|
| Windows 10/11 (x64) | Primary target |
| macOS 12+ (Apple Silicon & Intel) | Primary target |
| Linux (x64, AppImage / .deb / .rpm) | Best effort |

## Documentation

| Doc | What's inside |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Product requirements — what we build and why |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Tech stack, components, data model, IPC |
| [docs/RUNTIMES.md](docs/RUNTIMES.md) | Where binaries come from, registry format, install flow |
| [docs/PROJECT-DETECTION.md](docs/PROJECT-DETECTION.md) | How project requirements are detected and resolved |
| [docs/SERVICES.md](docs/SERVICES.md) | Process supervision, ports, config templates |
| [docs/BUILD-AND-RELEASE.md](docs/BUILD-AND-RELEASE.md) | CI, release pipeline, signing, auto-update |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phased task list |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture decision log |
| [docs/TEST-MATRIX.md](docs/TEST-MATRIX.md) | What has been tried on real machines |
| [docs/REPO-SETUP.md](docs/REPO-SETUP.md) | Maintainer guide: GitHub setup |

## Development

You need [Rust](https://rustup.rs), Node.js 24 LTS and [pnpm](https://pnpm.io), plus the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. See [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
pnpm install
pnpm tauri dev      # run the app
pnpm test           # frontend tests
cargo test --workspace
```

## License

[Apache License 2.0](LICENSE).

lunaRun does **not** bundle PHP, MySQL, MariaDB, Node.js or other runtimes. It downloads them on
your request from their official (or documented) sources, and each one keeps its own license.
See [docs/RUNTIMES.md](docs/RUNTIMES.md#licensing).

*lunaRun is not affiliated with Apache Friends (XAMPP), WampServer, Laravel, Oracle (MySQL) or the
MariaDB Foundation. Product names are used only to describe compatibility.*
