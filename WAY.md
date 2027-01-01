# WAY.md: how to finish lunaRun (handoff for a cloud coding agent)

> **For the agent reading this.** The owner will say "study WAY.md and complete this". Do this, in order:
>
> 1. Read this file fully, then [CLAUDE.md](CLAUDE.md) (the rules; they win over this file), then
>    [TRACKER.md](TRACKER.md) sections 0, 1 and 5 (what the project is, where it stands, known traps).
> 2. `git pull`, `git log --oneline -8`, `git status`, and look at the open pull requests (`gh pr list`).
> 3. Work through **section 4 (the task list) top to bottom**. The owner has given standing permission (2026-12-12 and
>    2027-01-01) to go on from one task to the next **without stopping to ask**, because the whole point of the cloud
>    session is speed. You still stop at anything marked **OWNER** (section 3) and say what you need.
> 4. After every task: the gate (section 6) must be green, update [TRACKER.md](TRACKER.md) (done log, next step),
>    tick [docs/ROADMAP.md](docs/ROADMAP.md), add a [CHANGELOG.md](CHANGELOG.md) line under `## [Unreleased]`, commit
>    (Conventional Commit, requirement IDs, **no AI attribution**), push, and watch CI until it is green.
> 5. When the list is done or blocked, finish with a short report: what changed, how it was verified, what is left,
>    what the owner must do. Update the **status block in section 1** of this file.

**The repository is now `adashwanideveloper/lunaRun`** (https://github.com/adashwanideveloper/lunaRun), branch `main`. It used
to be `userAshwani/lunaRun`; the old address still redirects, and the docs and code still use it (task A0). The local
`origin` of the owner's PC also still has the old address. Connect the cloud session to the **new** name.

The repository is **public** (Apache-2.0), so GitHub Actions minutes on the standard runners are free (D-015). That is the
single most useful fact for a cloud session: **CI gives you real Windows, macOS and Linux machines**. The owner only has
one Windows PC, so anything that must be proven on macOS or Linux has to be proven through CI (section 5).

---

## 1. Where the project stands (status block, update it)

Last updated by the local session on **2027-01-01**.

lunaRun is a cross-platform desktop app (Tauri 2 in Rust, React and TypeScript front end) that installs several PHP, Node,
Composer, MySQL, MariaDB and Caddy versions side by side, reads a project's `composer.json`, `package.json` and `.env`,
and runs the project with the versions it needs. Think of it as a multi-version, project-aware XAMPP for Laravel.
Read [docs/PRD.md](docs/PRD.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full picture.

| Milestone | State |
|---|---|
| M0 (scaffold, CI, release pipeline) | done |
| M1.1 to M1.8 (download, registry, runtimes, services, detection, projects and sites, tray, wizard, settings, diagnostics, dashboard) | done, CI green on Windows, macOS, Linux |
| M1.9 hardening | done on Windows: end to end from a fresh data folder, two PHP versions at once, running beside XAMPP, footprint, README. **Open:** the test matrix on other machines, timing PRD section 11 on a clean machine |
| **phpMyAdmin for lunaRun's databases** (FR-SV-13, D-050) | **started, not finished, not in `main`.** It is one unfinished commit on the branch **`wip/phpmyadmin`** (see task B) |
| `v0.1.0` release | **not published.** Needs the owner's word "release" (section 3) |
| Phase 2 and 3 | not started |

The public release `v0.0.2` is an early shell. Everything else is in `main` only.

**Measured on the development PC (Windows 11), release build:** installers 3.7 MB (`.exe`) and 5.0 MB (`.msi`); about
85 MB of memory with the window closed; window usable in 1.4 s; a fresh data folder to a Laravel 12 page in the browser
took 327 s against a 300 s goal, of which 215 s was Windows Defender scanning Composer's new files (see
[docs/TEST-MATRIX.md](docs/TEST-MATRIX.md)). Nothing of lunaRun's was slow.

---

## 2. Map of the code (read this before you grep)

```
crates/luna-core/      ALL business logic. Never depends on Tauri. Unit tests next to the code, integration tests in tests/.
  src/paths.rs           LunaHome (the one data folder), safe_remove (the only way to delete)
  src/download.rs        resumable, SHA-256 verified downloads        src/extract.rs  zip-slip guarded extraction
  src/registry/          what can be installed (registry/registry.json, refreshed daily by a workflow)
  src/runtimes/          one adapter per runtime, install and uninstall flow, php.ini generation
  src/services/          supervisor (start/stop/restart policy), ports, Caddy/PHP/database definitions, logs
  src/projects/          detect() and resolve(): what a project needs, which installed runtime fits
  src/sites.rs           a site and a port per project, the Caddyfile, reload without restart
  src/launch.rs          start/stop a project; database fixes (.env DB_PORT, create database); phpMyAdmin
  src/phpmyadmin.rs      phpMyAdmin: pinned release, install, config.inc.php (D-050)
  src/onboarding.rs      first-run wizard data and the "Laravel starter pack"
  src/settings.rs  src/report.rs (Diagnostics)  src/terminal.rs  src/opener.rs  src/dbadmin.rs
src-tauri/             thin adapter: IPC commands (commands.rs), events, tray, app state. No logic here.
src/                   React front end. features/<area>/, shared components/, generated types in src/bindings/ (never edit).
scripts/ui-check/      screenshot, contrast and real-window scripts (Windows real-window ones need WebView2)
docs/                  PRD, ARCHITECTURE, RUNTIMES, SERVICES, PROJECT-DETECTION, BUILD-AND-RELEASE, ROADMAP, DECISIONS (D-001..D-050)
```

**Adding an IPC command** takes: the function in `src-tauri/src/commands.rs`; its name in `COMMANDS` in
`src-tauri/build.rs` and in `generate_handler!` in `src-tauri/src/lib.rs`; `allow-<kebab-name>` in
`src-tauri/capabilities/default.json`; a typed wrapper in `src/lib/ipc.ts`; the generated
`src-tauri/permissions/autogenerated/<name>.toml` (created by the build, commit it); and a test. Unit tests mock the
backend, so a missing capability is only caught in a real window or by the test `command_registration.rs`.

**Rules that bite** (all in CLAUDE.md, repeated because they are the ones agents break): business logic only in
`luna-core`; every delete through `LunaHome::safe_remove`; never write into a user's project folder except through an
explicit, previewed, backed-up action; no admin rights for normal use; every download SHA-256 verified; spawn processes
with argument arrays; never log `.env` values or passwords; `PathBuf` only, and test paths with a space and a non-ASCII
letter; typed `LunaError` codes; all UI strings through `src/i18n/locales/en.ts`; UI follows the design standard in
CLAUDE.md (light theme default, both themes verified, four states per screen, tokens not hex colours).

---

## 3. What only the OWNER can do (stop and say so; do not work around)

- **Say "release".** Only then: `pnpm bump 0.1.0` (dry run first), commit, tag `v0.1.0`, push the tag. The release
  workflow builds the installers and publishes when every build passes (see
  [docs/BUILD-AND-RELEASE.md](docs/BUILD-AND-RELEASE.md)). Never tag, retag or delete a tag or release without the
  owner's explicit word; a published tag may already be downloaded.
- Try the installed app on a **clean Windows PC and on a Mac** (and Ubuntu if they have one) and report, using the table in
  [docs/TEST-MATRIX.md](docs/TEST-MATRIX.md). The **real-window** scripts under `scripts/ui-check/real-*.mjs` need
  Windows with WebView2, and the system tray needs a desktop: a cloud agent cannot run these.
- Secrets and accounts: a GitHub token for the registry generator's Caddy step, code-signing certificates (Windows, Apple
  Developer), the updater signing key for M2.4. Never print or commit one.
- Decisions that cost money or publish something: signing, the product name (PRD Q1), a domain.
- The two test folders `D:\lr-e2e*` on the owner's PC are theirs to delete.

Everything else in section 4 you may do yourself.

---

## 4. The task list (in order)

### A0. The repository was renamed: fix every place that still says `userAshwani` (do this first, before any release)

`main` is green, but the GitHub account/repository name changed to `adashwanideveloper/lunaRun`. The old address redirects
today, which is a weak promise: if anyone ever registers the old account name and a repository called `lunaRun`, every
old link breaks. **The shipped app fetches its version list from the repository**, so this is not only cosmetic.

1. `rg -n userAshwani` (34 hits in 15 files at the time of writing). The ones that matter most:
   - `crates/luna-core/src/registry/load.rs`: the built-in address of `registry/registry.json` on `main` (D-018). Change it
     to the new name, and check `Downloader` follows GitHub's redirects for anyone still on an older build (it is
     HTTPS only; see `download.rs`). Add a test that pins the address.
   - `README.md`: the release download links and the badges (the links use `releases/latest/download/...`).
   - `Cargo.toml` (`repository`), `.github/ISSUE_TEMPLATE/*.yml`, `scripts/registry/generate.mjs`,
     `scripts/ca-bundle/update.mjs`, `scripts/check-machine.mjs` and its test, docs (`DECISIONS.md`, `RUNTIMES.md`,
     `TRACKER.md`), and the two tests that mention it (`settings-page.test.tsx`, `settings-scenarios.mjs`).
2. Check `tauri.conf.json` and `.github/workflows/*.yml` for any hard-coded owner name (the updater endpoint arrives with
   M2.4 and must use the new name from the start).
3. The owner's PC: `git remote set-url origin https://github.com/adashwanideveloper/lunaRun.git` (tell them; do not do it
   from the cloud).
4. Run the gate, push, and confirm the README download links resolve after the next release (task E).

### A. Get `main` and the open pull requests into a clean state (about an hour)

1. `gh pr list`. As of this file: registry refresh PR and four Dependabot PRs (tauri Rust group, tauri npm group,
   rust-minor-patch, npm-minor-patch). **Merge them one at a time**, oldest first, letting CI pass on each. After each
   merge: `git pull`, `pnpm install`, and check `pnpm-lock.yaml` is sane. Merging several at once once broke the
   lockfile (TRACKER section 5, trap 14); the fix is `git show <merge>^2:pnpm-lock.yaml > pnpm-lock.yaml`, `pnpm install`.
2. A bump can break the build: a newer `tauri-build` once embedded the Windows manifest itself and made our own manifest
   a duplicate (fixed in `24f0274`); a newer `vite` deprecated `server.host/port/protocol` in `vite.config.ts` and made
   ESLint fail. If a PR is red, **fix it with a commit on its branch or on `main`** rather than leaving it red.
3. Run the gate (section 6) after the last merge. `main` must be green on all three systems.

### B. Finish and verify phpMyAdmin (FR-SV-13, D-050)

**Why it exists.** The owner ran a real project in lunaRun: lunaRun's MySQL is separate from XAMPP's and starts empty,
so the site showed "Table doesn't exist" once XAMPP's MySQL was stopped. They asked for a phpMyAdmin that opens lunaRun's
own database, to create and import databases.

**Where the work is.** On the branch **`wip/phpmyadmin`**: one commit (`e1c24ee`) on top of `main` at `12ab8b6`, pushed, not
merged, and **not gated** (the full test run was cut off; the front-end tests and the new Rust tests passed earlier). It
does not trigger CI by itself. Start with
`git fetch && git switch wip/phpmyadmin && git rebase origin/main`, run the gate (section 6), fix what it finds, then open a
pull request into `main` (or merge it yourself once CI is green on all three systems). It also carries the doc edits
that describe the feature (PRD FR-SV-13, D-050, SERVICES, ROADMAP, CHANGELOG, a README paragraph) and two small
fixes found in the owner's screenshots (the page no longer keeps the "`.env` file was not changed" message once the port is
right, and no longer says PHP "needs to be running" while the site is up). **`main` does not claim phpMyAdmin exists.**

**What is built** (read `docs/DECISIONS.md` D-050, `docs/SERVICES.md` "phpMyAdmin"; all of it is on that branch):
`crates/luna-core/data/phpmyadmin.json` pins phpMyAdmin 5.2.3 (official URL and SHA-256 checked by hand against
files.phpmyadmin.net); `src/phpmyadmin.rs` downloads, verifies and unpacks it into `LUNA_HOME/tools/phpmyadmin/<version>`
and writes `config.inc.php` (one server per installed MySQL/MariaDB, `root`, no password, version check and error
reports off); `SiteManager::set_tool` serves it as one more Caddy site on `127.0.0.1`; `ProjectLauncher::open_admin`
and `run_open_admin` (job key `tool:phpmyadmin`) install it, start the database, a PHP pool and Caddy, and return the
address; the IPC command `database_admin_open`; the front end in `src/features/database-admin/`, with a button on each
database row of the Services page and on a project's run card. Stopping a project keeps what phpMyAdmin uses.

**Proven so far:** unit tests (pinned release, config escaping), an integration test with stand-in services
(`tests/launch.rs`, `phpmyadmin_is_installed_once_...`), three front-end tests, the front-end and Rust gates, and a manual
check that 5.2.3 renders on PHP 8.5.13 without a warning.

**Not proven, in this order:**
1. **Unix: phpMyAdmin needs PHP's `mysqli`, and the macOS and Linux static PHP builds do not have it** (they have
   `mysqlnd` and `pdo_mysql`, see `data/php-extensions.json` and docs/RUNTIMES.md). **Nothing handles this yet:** on those
   systems the button would install phpMyAdmin and then show its "mysqli extension is missing" page. At the very least make
   `open_admin` refuse first with a clear error (`NOT_FOUND`, `details.reason = "mysqli"`, a sentence in `en.ts` under
   `admin.*`, and a test with an `Os::Linux` rig). **Then decide and build the real Unix answer:** either
   (a) **Adminer** (one PHP file, PDO based; it refuses a password-less login unless a tiny plugin wraps `login()`),
   served the same way as phpMyAdmin, used on Unix (or everywhere); or (b) self-built static PHP with `mysqli` (PRD Q3/Q5).
   (a) is the small, safe choice. Record it as D-051.
2. **A real-app check on Windows** (OWNER, or any Windows machine): `pnpm tauri build --debug --no-bundle`, then
   `node scripts/ui-check/real-phpmyadmin.mjs target/debug/lunarun.exe <a data folder with PHP, Caddy and MySQL>`. It
   proves the capability is permitted, the download verifies, the page is signed in to lunaRun's MySQL, lists databases
   with no PHP warning, and a foreign `Host` header is not served. It opens one browser tab.
3. **An `#[ignore]`d online test** `crates/luna-core/tests/phpmyadmin_online.rs`, like `web_online.rs`: real PHP, Caddy and
   MySQL from the real registry, real phpMyAdmin download, `open_admin`, then HTTP requests with cookies (front page signed
   in, `route=/server/databases` lists `information_schema`, no `Deprecated`/`Warning`, `Host: evil.example` is not served).
   Run it on all three systems through the workflow in task C. On Unix it covers whatever answer you chose in (1).
4. Screenshots of the new button in both themes at 1400 and 900 wide (`scripts/ui-check/services-shots.mjs`,
   `projects-shots.mjs` already exist; add the button to their scenarios) and a contrast run
   (`scripts/ui-check/contrast.mjs --page services`, `--page projects`).
5. Check for a newer phpMyAdmin release (`https://www.phpmyadmin.net/home_page/version.json`); if you update the pin, the
   SHA-256 must come from `.../phpMyAdmin-<v>-all-languages.zip.sha256` and the download must be re-verified.

### C. Real-machine tests on macOS, Linux and Windows through GitHub Actions (the highest-value task)

The `*_online.rs` tests in `crates/luna-core/tests/` download the real runtimes and run them; they are `#[ignore]`d and
**no workflow runs them**. They have only ever run on the owner's Windows PC.

1. Add `.github/workflows/online.yml`: `workflow_dispatch` plus a weekly `schedule`, a matrix of `ubuntu-latest`,
   `macos-latest` (Apple silicon) and `windows-latest` (and `macos-13` for Intel if still offered), using the shared
   `.github/actions/setup`. Run
   `cargo test -p luna-core --test runtimes_online --test web_online --test sites_online --test terminal_online --test databases_online --test envfix_online --test download_online --test extract_online -- --ignored --nocapture`.
   `fail-fast: false`, generous timeouts, upload logs on failure. Lint it with actionlint first (TRACKER section 7).
2. **Fix whatever fails on macOS and Linux.** Expect real findings: static PHP builds lack `intl`, `opcache`, `sodium` and
   `mysqli`; PHP-FPM instead of `php-cgi`; file permissions and the executable bit; Unix sockets; `open`/`xdg-open`;
   paths with spaces and non-ASCII letters; case-sensitive file systems; macOS quarantine flags; Linux `PATH` and
   terminal emulators. Each fix gets a test that also runs in normal CI where possible.
3. Port [scripts/ui-check/real-scenario.mjs](scripts/ui-check/real-scenario.mjs) into an `#[ignore]`d Rust test
   `crates/luna-core/tests/scenario_online.rs` that runs on all three systems: fresh `LUNA_HOME` with a space and a
   non-ASCII letter; the starter pack (`onboarding::starter_pack`) installed through `Installer`; `composer create-project
   laravel/laravel:^12.0` with the installed PHP and Composer (`runtimes::php_environment` gives the environment PHP needs); add the
   project; `ProjectLauncher::start`; `GET /` returns 200 and contains "Laravel"; a second project on another PHP
   version answers at the same time; stop everything. Record timings in [docs/TEST-MATRIX.md](docs/TEST-MATRIX.md) under
   a "CI runners" heading. This is the PRD section 11 proof for macOS and Linux.
4. Build the app on all three systems and keep the installers as artifacts: the existing
   `Build & Release` workflow has a "just build" mode (`workflow_dispatch`, no release).

### D. Other M1.9 leftovers

- README, docs and screenshots that mention only Windows results: add macOS/Linux results from task C.
- `docs/TEST-MATRIX.md`: fill in the "CI runners" section; leave the owner's hand-test rows empty.
- If task C shows the macOS or Linux experience is not good enough for `v0.1.0`, say so plainly in the report and in the
  README "Not yet" section; do not hide it.

### E. Release `v0.1.0` (only after the owner says "release")

`pnpm bump 0.1.0 --dry-run`, then the real bump, commit, tag `v0.1.0`, push the tag, watch the workflow, check the draft
turns public and that `https://github.com/userAshwani/lunaRun/releases/latest/download/lunaRun-windows-x64-setup.exe`
works, update the README status note (it says the links serve `v0.0.2` until then) and TRACKER.

### F. Phase 2 (after the release; each is a milestone in [docs/ROADMAP.md](docs/ROADMAP.md))

Suggested order, cheapest and safest first. Each needs the topic doc and a DECISIONS entry for anything architectural.

1. **M2.5** PHP extension toggles UI and "enable the missing extension" from detection (FR-RT-10, FR-PJ-06): pure
   `luna-core` plus one page; `php_config.rs` already edits `php.ini` in place.
2. **M2.8** "Update to latest patch" per line (FR-RT-08) and service autostart (FR-SV-12).
3. **M2.6** `.lunarun.json` read/write (FR-PJ-10) and file watching with a re-scan prompt (FR-PJ-11). Writing into a user's
   project folder is the one place golden rule 3 applies: preview, backup, explicit click.
4. **M2.10** Detection for Symfony and WordPress (FR-PJ-13): a new detector plus golden fixtures under
   `crates/luna-core/tests/fixtures/`.
5. **M2.7** New runtimes (PostgreSQL, Valkey, Mailpit): new adapters, registry generator entries (`scripts/registry/`),
   detection hints. Remember PRD Q3 and D-003 (nothing bundled, checksums always).
6. **M2.3** `luna` CLI (`crates/luna-cli`), opt-in shims, clean uninstall.
7. **M2.4** Auto-update and registry signature verification. **OWNER** must create the updater key pair and the
   repository secret first; do everything else and document the one command they need.
8. **M2.1 and M2.2** `.test` domains (hosts file helper with elevation) and local HTTPS (Caddy internal CA and trust
   flow). These need administrator rights for one specific action each (golden rule 4) and must be tried by the owner on
   real machines; build them, test what can be tested, and ask the owner to test the elevation and trust prompts.
9. **M2.9** Xdebug. Phase 3 items after that.

---

## 5. How to test things you cannot run locally

- **Any operating system:** a GitHub Actions run. Push a branch or use `workflow_dispatch`, then
  `gh run watch <id> --exit-status` and `gh run view <id> --log-failed`. Make the failure visible in the log (print the
  data you need), because you cannot attach a debugger.
- **Unix code from a Windows machine:** `cargo clippy -p luna-core --all-targets --target x86_64-unknown-linux-gnu -- -D warnings`
  (and `x86_64-apple-darwin`) after `rustup target add`, with `CC_<target>=true AR_<target>=true` (TRACKER section 7).
- **Front end without the desktop app:** `pnpm build`, `pnpm exec vite preview --host 127.0.0.1 --port 1420`, and
  `scripts/ui-check/*-shots.mjs` with `playwright-core` (`PLAYWRIGHT_CORE`, see `scripts/ui-check/README.md`). They use a
  fake Tauri bridge, so they prove layout and states, not IPC permissions.
- **What a cloud Linux container can run:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `cargo test -p luna-core`,
  `cargo clippy`. Building or testing `src-tauri` needs the Tauri system libraries; copy the `apt-get install` line from
  `.github/actions/setup/action.yml`.

---

## 6. The gate (every task, before every push)

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace                 # also regenerates src/bindings; commit any change
```

CI runs the same on Ubuntu, plus `cargo test --workspace` on Windows and macOS. **CI is the judge**: green on all three
systems, or the task is not done. If `main` goes red, fixing it is the first job.

Commit messages: Conventional Commits with requirement IDs, for example
`fix(services): try a start once more after a crash (FR-SV-06)`. **No** `Co-Authored-By`, no "Generated with" line, no
mention of any AI, in commits or pull request text (CLAUDE.md rule 3). Push to `main` (the owner works alone); if the
cloud environment only allows branches, use a branch and a pull request per task, keep it small, and merge it yourself
once CI is green. Never force-push, never rewrite pushed history.

---

## 7. Traps that already cost time (more in TRACKER.md section 5)

- A test that builds a Windows path as a string (`C:\Users\x`) **fails on Linux and macOS**: build paths with `join`.
- Tests that take "a free port, release it, and use it as a dead address" are flaky when other tests run in parallel:
  use port 1 (`registry_load.rs`).
- Tests pinning an upstream version number break when upstream publishes: assert the shape.
- `tauri-build` 2.8 embeds the Windows manifest in every target: `build.rs` must not add one.
- The job list is ordered running first, then finished newest first: the first job of a key is its current state.
- ts-rs regenerates `src/bindings/` during `cargo test`; CI fails if the committed files differ.
- i18next's types reject template-string keys and very deep `t` arguments: use literal keys, pass keys not `t`.
- `composer create-project` of a Laravel app is slow on Windows because Defender scans new files: not a lunaRun bug.
- A PHP newer than the framework supports (8.6 with Laravel 12) answers HTTP 500: the starter pack and detection follow
  `crates/luna-core/data/laravel-php.json`, which must be kept current (D-049).
- The registry (`registry/registry.json`) is downloaded by the app from `main`; the daily workflow only opens a pull
  request. A stale registry on `main` means users get a stale list (D-018).

---

## 8. Definition of done, for any task

Tests for new logic (unit next to the code, golden fixtures for detection); the gate green on all three systems; UI
changes checked in both themes at 1400 and 900 wide with the contrast script and all four states present; every string
in `en.ts`; a `DECISIONS.md` entry for anything architectural; docs that state facts updated (PRD, SERVICES, RUNTIMES,
PROJECT-DETECTION, BUILD-AND-RELEASE); TRACKER.md and ROADMAP.md and CHANGELOG.md updated **in the same commit**; the
tree clean and pushed.
