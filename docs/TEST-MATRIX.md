# lunaRun — Test matrix (M1.9)

What has been tried on real machines, and what is still to be tried before and after `v0.1.0`. Automated tests run in CI
on Windows, macOS and Linux for every change; this file is about the **installed app used by hand or by script**.

## The script (Windows)

`scripts/ui-check/real-scenario.mjs` drives the release build through the scenarios below, with a throw-away data folder,
and writes `result.json` (timings and findings) there.

```bash
pnpm tauri build --no-bundle
node scripts/ui-check/real-scenario.mjs target/release/lunarun.exe D:/lunarun-test   # a NEW, short folder; needs internet
```

## Results: Windows 11 Pro, the development PC

XAMPP's Apache (ports 80, 443) and MySQL (3306) were running the whole time.

Run of 2026-12-14 (release build, PHP 8.5.13, Caddy 2.11.9, Composer 2.11.4, Node.js 26.15.0, MySQL 8.4.13).

| Check | Result |
|---|---|
| First-run wizard and starter pack (five runtimes, downloads included) | pass, 56 s |
| `composer create-project laravel/laravel:^12.0` into a folder with a space and `ü` | pass, 266 s |
| Add the project, **Start**, the page answers 200 | pass, 4.5 s |
| **PRD §11: fresh install to Laravel in the browser in under 5 minutes** | **missed: 327 s of 300.** 266 s is Composer downloading and unpacking 142 packages; a second install with its downloads already cached still took 221 s, so on this PC unpacking is the cost. To be timed again on a clean machine |
| Two Laravel apps at once, PHP 8.5.13 and 8.3.37 | pass |
| MySQL beside XAMPP's on 3306: lunaRun's takes 3307, the `.env` fix is offered and applied, the database is created, `artisan migrate` runs | pass |
| Diagnostics names what holds 80 (`httpd.exe`) and 3306 (`mysqld.exe`) | pass |
| XAMPP's processes on 80 and 3306 are the same ones afterwards | pass |
| Window closed: the app stays in the tray | pass |

**Where the time goes (profiled 2026-12-14, downloads already cached, 260 s in all):** resolving, downloading and
unpacking 32 s; **Composer's class scan (`dump-autoload -o`) 215 s**; scripts and migrations 14 s. The same scan run again
on the same 7,822 files took **11 s with lunaRun's PHP and 8 s with XAMPP's**, so the cost is the first read of newly
written files with Windows Defender's real-time protection on, not lunaRun's PHP or its settings. lunaRun cannot change
that without administrator rights (an antivirus exclusion), which it does not ask for (NFR-03).

**Footprint (NFR-01, NFR-02), Windows:** installers 3.7 MB (`.exe`) and 5.0 MB (`.msi`), limit 20 MB. Idle memory with the
window closed, services stopped: **85 to 88 MB** private working set, the figure Task Manager shows (limit 150 MB; committed
memory is about 190 MB). Window usable 1.4 s after start (limit 2 s); 2.2 s on the very first start, which also creates the
WebView2 profile. Not measured on macOS or Linux.

**Found by these runs and fixed:** the starter pack had no web server; the wizard could install from an outdated version
list; a new Laravel app answered HTTP 500 on PHP 8.6 (D-048, D-049). Seen once and not reproduced: a PHP 8.3 worker
crashing (`0xC0000005`) while starting; it is now tried once more (D-049).

## To do by hand on machines only the owner has

For each machine: install the download, follow the steps, and write what happened (and the time) under it.

Steps: (1) install, open; (2) run the wizard with the starter pack; (3) **Projects** → add a Laravel 12 project (or make
one: add an empty folder, **Open terminal**, `composer create-project laravel/laravel .`, **Re-scan**); (4) **Start**, **Open in
browser**; (5) close the window: the tray icon stays and the site still answers; (6) tray → **Quit**: nothing of
lunaRun keeps running; (7) uninstall: the data folder is still there.

| Machine | Install | Wizard | Laravel page | Tray and quit | Uninstall | Notes |
|---|---|---|---|---|---|---|
| Fresh Windows 11 VM | | | | | | |
| macOS 12+ (Apple silicon) | | | | | | |
| macOS 12+ (Intel), if available | | | | | | |
| Ubuntu 22.04 | | | | | | |

## Known quirks to expect

- **Windows `.exe` installer:** installs per user into `%LOCALAPPDATA%\lunaRun`, the same folder the data is in. The
  uninstaller removes only its own two files and leaves the folder if anything else is in it, so data survives.
- **Unsigned builds:** SmartScreen and Gatekeeper warn (see the README).
- **macOS and Linux PHP:** static builds without `intl`, `opcache` and `sodium`.
