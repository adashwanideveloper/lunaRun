// The hardening scenarios of M1.9 in the REAL app (release build, Windows). It downloads real runtimes and two Laravel
// applications, so it takes several minutes and needs the internet.
//
//   pnpm tauri build --no-bundle
//   node scripts/ui-check/real-scenario.mjs <path to lunarun.exe> <an EMPTY or new short folder, e.g. D:\lr-e2e>
//
// Keep the folder's path short: Laravel's vendor folder overruns Windows' 260-character limit from a deep one.
//
// What it proves and measures (docs/TEST-MATRIX.md):
//   1. PRD §11: a fresh data folder, the first-run starter pack, `composer create-project` of Laravel 12 into a folder
//      with a space and a non-ASCII letter, add, Start, and the page in the browser. Every part is timed.
//   2. A second Laravel app that needs PHP 8.3 runs at the same time as the first, each answering with its own version.
//   3. Coexistence: with whatever holds ports 80, 443 and 3306 (XAMPP on the owner's PC) left running, a project whose
//      .env says DB_PORT=3306 gets lunaRun's MySQL on another port, the one-line fix, its database and its migrations,
//      and the programs that were there before are the same processes afterwards.
//   4. Footprint (NFR-01/02): time to a usable window, and memory with the window closed to the tray.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const [exe, work] = process.argv.slice(2);
if (!exe || !work) {
  console.error("usage: node scripts/ui-check/real-scenario.mjs <lunarun.exe> <new folder>");
  process.exit(2);
}
const root = path.resolve(work);
if (fs.existsSync(root) && fs.readdirSync(root).length > 0) {
  console.error(`${root} is not empty: give a new folder (this script writes only inside it)`);
  process.exit(2);
}
fs.mkdirSync(root, { recursive: true });
const home = path.join(root, "lüna home");
const shop = path.join(root, "my shop ü");
const blog = path.join(root, "blog");
const PORT = 9333;
const times = {};
const notes = {};
const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "ok   " : "FAIL "} ${name}${ok || !detail ? "" : `: ${detail}`}`);
  console.log(results.at(-1));
  if (!ok) process.exitCode = 1;
};
const seconds = (from) => Math.round((Date.now() - from) / 100) / 10;

function powershell(script) {
  return spawnSync("powershell", ["-NoProfile", "-Command", script], {
    encoding: "utf8",
  }).stdout.trim();
}
/** Who listens on 80, 443 and 3306 now, as `port pid program`. */
const listeners = () =>
  powershell(
    "Get-NetTCPConnection -State Listen -LocalPort 80,443,3306 -ErrorAction SilentlyContinue | " +
      "ForEach-Object { '{0} {1} {2}' -f $_.LocalPort, $_.OwningProcess, (Get-Process -Id $_.OwningProcess).Name } | Sort-Object -Unique",
  );
const before = listeners();
notes.listenersBefore = before.split(/\r?\n/).filter(Boolean);
console.log("already listening:", notes.listenersBefore.join(" | ") || "nothing");

let app;
let socket;
const stopApp = () => {
  if (app) spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
};
process.on("exit", stopApp);

let nextId = 1;
const waiting = new Map();
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) =>
  (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result
    ?.result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Start the app and wait until its window shows a page title. Returns how long that took. */
async function launch() {
  const started = Date.now();
  app = spawn(path.resolve(exe), [], {
    env: {
      ...process.env,
      LUNA_HOME: home,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
    stdio: "ignore",
  });
  let url;
  for (let attempt = 0; attempt < 600 && !url; attempt++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      url = targets.find(
        (t) => t.type === "page" && !t.url.startsWith("devtools:"),
      )?.webSocketDebuggerUrl;
    } catch {
      // not listening yet
    }
    if (!url) await sleep(100);
  }
  assert.ok(url, "the app's window never opened its debugging port");
  socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) waiting.get(message.id)(message);
  };
  for (let attempt = 0; attempt < 600; attempt++) {
    if (await evaluate("document.querySelector('h1') !== null")) break;
    await sleep(50);
  }
  return seconds(started);
}

async function invoke(command, args = {}) {
  const answer = await evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${JSON.stringify(args)})
       .then((value) => ({ ok: value ?? null }), (err) => ({ err }))`,
  );
  assert.ok(answer, `no answer from ${command}`);
  if (answer.err) throw new Error(`${command}: ${JSON.stringify(answer.err)}`);
  return answer.ok;
}
/** Wait for a job by its id; throws when it failed. */
async function jobDone(id, minutes = 20) {
  const until = Date.now() + minutes * 60_000;
  while (Date.now() < until) {
    const job = (await invoke("jobs_list")).find((j) => j.id === id);
    if (job && job.state !== "running") {
      if (job.state !== "succeeded") {
        throw new Error(`${job.label}: ${job.state} ${JSON.stringify(job.error)}`);
      }
      return job;
    }
    await sleep(1000);
  }
  throw new Error(`job ${id} did not finish in ${String(minutes)} minutes`);
}
const installed = async (runtime, prefix = "") =>
  (await invoke("runtimes_installed")).find(
    (r) => r.runtime === runtime && r.version.startsWith(prefix),
  );

/** Run PHP the way lunaRun's terminal does: that version first on PATH, with the php.ini lunaRun generated. */
function php(runtime, args, cwd) {
  const config = path.join(home, "config", "php", runtime.version);
  const result = spawnSync(path.join(runtime.dir, "php.exe"), args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      PATH: `${runtime.dir};${process.env.PATH ?? ""}`,
      PHPRC: config,
      PHP_INI_SCAN_DIR: path.join(config, "conf.d"),
      COMPOSER_HOME: path.join(root, "composer-home"),
      COMPOSER_NO_INTERACTION: "1",
    },
  });
  if (result.status !== 0) {
    throw new Error(`php ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}
async function createLaravel(runtime, target) {
  const composer = await installed("composer");
  php(runtime, [
    path.join(composer.dir, "composer.phar"),
    "create-project",
    "laravel/laravel:^12.0",
    target,
    "--no-progress",
  ]);
  // A route that says which PHP answers: this is the test's own project.
  fs.appendFileSync(
    path.join(target, "routes", "web.php"),
    "\nRoute::get('/php', fn () => PHP_VERSION);\n",
  );
}
async function addAndStart(folder) {
  const { project } = await invoke("project_add", { path: folder });
  await jobDone((await invoke("project_start", { id: project.id })).id);
  const site = (await invoke("sites_list")).sites.find((s) => s.projectId === project.id);
  return { id: project.id, address: site.address };
}
async function get(url) {
  const response = await fetch(url);
  return { status: response.status, text: await response.text() };
}
async function screenshot(name) {
  const reply = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(root, `${name}.png`), Buffer.from(reply.result.data, "base64"));
}

try {
  // ---- 1. PRD §11: fresh data folder to Laravel 12 in the browser -------------------------------------------------
  times.firstStart = await launch();
  const onboarding = await invoke("onboarding_get");
  check("a fresh data folder opens on the first-run setup", onboarding.show === true);
  const pack = onboarding.pack.items;
  notes.pack = pack.map((i) => `${i.runtime} ${i.version}`);
  check(
    "the starter pack brings the web server",
    pack.some((i) => i.runtime === "caddy"),
    notes.pack.join(", "),
  );
  let mark = Date.now();
  const jobs = [];
  for (const item of pack) {
    jobs.push(await invoke("runtime_install", { runtime: item.runtime, version: item.version }));
  }
  for (const job of jobs) await jobDone(job.id);
  times.starterPack = seconds(mark);
  await invoke("onboarding_complete");
  check(`the starter pack is installed (${String(times.starterPack)} s)`, true);

  const newest = await installed("php");
  mark = Date.now();
  await createLaravel(newest, shop);
  times.createLaravel = seconds(mark);
  check(`composer create-project made Laravel 12 (${String(times.createLaravel)} s)`, true);

  mark = Date.now();
  const first = await addAndStart(shop);
  const welcome = await get(first.address);
  times.addAndStart = seconds(mark);
  check(
    `the Laravel page answers at ${first.address} (${String(times.addAndStart)} s)`,
    welcome.status === 200 && welcome.text.includes("Laravel"),
    `HTTP ${String(welcome.status)} ${welcome.text.slice(0, 300)}`,
  );
  times.total = Math.round((times.starterPack + times.createLaravel + times.addAndStart) * 10) / 10;
  check(
    `fresh install to Laravel in the browser: ${String(times.total)} s of 300`,
    times.total < 300,
  );

  // ---- 2. Two PHP versions at the same time -----------------------------------------------------------------------
  const available = await invoke("runtimes_available");
  const older = available.runtimes
    .find((r) => r.id === "php")
    .versions.find((v) => v.available && v.version.startsWith("8.3."));
  await jobDone((await invoke("runtime_install", { runtime: "php", version: older.version })).id);
  const second = await installed("php", "8.3.");
  await createLaravel(second, blog);
  const manifest = path.join(blog, "composer.json");
  const json = JSON.parse(fs.readFileSync(manifest, "utf8"));
  json.require.php = "~8.3.0";
  fs.writeFileSync(manifest, JSON.stringify(json, null, 4));
  const two = await addAndStart(blog);
  const [a, b] = await Promise.all([get(`${first.address}/php`), get(`${two.address}/php`)]);
  notes.versions = [a.text.trim(), b.text.trim()];
  check(
    `both run at once, on PHP ${a.text.trim()} and ${b.text.trim()}`,
    a.text.trim() === newest.version && b.text.trim() === second.version,
    `${a.text.slice(0, 200)} / ${b.text.slice(0, 200)}`,
  );
  check("the second one is a Laravel page too", (await get(two.address)).text.includes("Laravel"));

  // ---- 3. Coexistence: a .env that expects port 3306 -------------------------------------------------------------
  await jobDone((await invoke("project_stop", { id: first.id })).id);
  const envFile = path.join(shop, ".env");
  const env = fs
    .readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .filter((line) => !/^#?\s*DB_/.test(line))
    .concat([
      "DB_CONNECTION=mysql",
      "DB_HOST=127.0.0.1",
      "DB_PORT=3306",
      "DB_DATABASE=shop",
      "DB_USERNAME=root",
      "DB_PASSWORD=",
    ])
    .join("\n");
  fs.writeFileSync(envFile, env);
  await invoke("project_detect", { id: first.id });
  await jobDone((await invoke("project_start", { id: first.id })).id);
  const database = await invoke("project_database", { id: first.id });
  notes.databasePort = database?.port;
  const taken3306 = before.split(/\r?\n/).some((line) => line.startsWith("3306 "));
  check(
    `lunaRun's MySQL runs on port ${String(database?.port)}`,
    Boolean(database) && (!taken3306 || database.port !== 3306),
  );
  const change = await invoke("project_env_port_preview", { id: first.id });
  if (database.port === 3306) {
    check("nothing holds 3306 here: there is nothing to fix", change === null);
  } else {
    check(
      `the .env fix is offered: ${change?.before ?? "?"} becomes ${change?.after ?? "?"}`,
      change?.port === database.port,
      JSON.stringify(change),
    );
    await invoke("project_env_port_apply", { id: first.id, change });
  }
  await invoke("project_database_create", { id: first.id });
  const migrated = php(newest, ["artisan", "migrate", "--force"], shop);
  check(
    "artisan migrate runs against lunaRun's MySQL",
    /DONE|Nothing to migrate/.test(migrated),
    migrated,
  );
  check("the page still answers", (await get(first.address)).status === 200);
  const report = (await invoke("diagnostics_get")).text;
  notes.reportPorts = report.split("\n").filter((line) => /^- (80|443|3306|8080)\b/.test(line));
  if (taken3306) {
    check(
      "Diagnostics names what holds 3306",
      /^- 3306: TAKEN by mysqld\.exe/m.test(report),
      notes.reportPorts.join(" | "),
    );
  }
  check(
    "what listened on 80, 443 and 3306 before is untouched (same processes)",
    before.split(/\r?\n/).every((line) => listeners().includes(line)),
    `before: ${before} / now: ${listeners()}`,
  );
  await evaluate("location.hash = '#/'");
  await sleep(2000);
  await screenshot("dashboard-two-projects");
  await evaluate("location.hash = '#/services'");
  await sleep(2000);
  await screenshot("services-two-projects");

  // ---- 4. Footprint ------------------------------------------------------------------------------------------------
  await jobDone((await invoke("project_stop", { id: first.id })).id);
  await jobDone((await invoke("project_stop", { id: two.id })).id);
  for (const row of await invoke("services_list")) {
    if (row.state !== "stopped") await jobDone((await invoke("service_stop", { id: row.id })).id);
  }
  socket.close();
  stopApp();
  await sleep(3000);
  times.laterStart = await launch();
  await sleep(3000);
  powershell(`(Get-Process -Id ${String(app.pid)}).CloseMainWindow() | Out-Null`);
  await sleep(20_000);
  // What Task Manager shows as memory: the private working set, of the app and its WebView2 processes.
  const memory = powershell(
    `$all = Get-CimInstance Win32_Process; $ids = @(${String(app.pid)}); ` +
      "do { $more = @($all | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | ForEach-Object { $_.ProcessId }); $ids += $more } while ($more.Count); " +
      "$mine = Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids -contains $_.IDProcess }; " +
      "'{0} {1} {2}' -f @($mine).Count, [int](($mine | Measure-Object WorkingSetPrivate -Sum).Sum / 1MB), [int](($mine | Measure-Object PrivateBytes -Sum).Sum / 1MB)",
  ).split(" ");
  notes.idle = {
    processes: Number(memory[0]),
    privateWorkingSetMB: Number(memory[1]),
    committedMB: Number(memory[2]),
    runtimesRunning: 0,
  };
  check(
    `idle memory with the window closed: ${memory[1]} of 150 MB`,
    Number(memory[1]) > 0 && Number(memory[1]) <= 150,
  );
  check(
    `the app is still running in the tray with its window closed`,
    powershell(`[bool](Get-Process -Id ${String(app.pid)} -ErrorAction SilentlyContinue)`) ===
      "True",
  );
} catch (error) {
  check("the scenario ran to the end", false, error.stack ?? String(error));
} finally {
  socket?.close();
  stopApp();
  console.log(JSON.stringify({ times, notes }, null, 2));
  fs.writeFileSync(
    path.join(root, "result.json"),
    JSON.stringify({ times, notes, results }, null, 2),
  );
}
