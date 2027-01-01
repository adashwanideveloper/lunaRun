// phpMyAdmin (D-050) in the REAL app. Windows only (WebView2). Needs the internet for the first download.
//
//   pnpm tauri build --debug --no-bundle
//   node scripts/ui-check/real-phpmyadmin.mjs <path to lunarun.exe> <a lunaRun data folder with PHP, Caddy and MySQL>
//
// The data folder is a throw-away one (for example the one real-scenario.mjs left, after moving its config/ports.json
// aside so that free ports are chosen). It proves: the command is permitted, the official phpMyAdmin is downloaded,
// verified and unpacked, the database, PHP and Caddy start, the page is signed in to lunaRun's MySQL and lists its
// databases without a PHP warning, and no other host name reaches it. It opens one browser tab, as the button does.
// A lunaRun that is already running is not touched: this one gets its own WebView2 profile.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import assert from "node:assert/strict";

const [exe, homeArg] = process.argv.slice(2);
if (!exe || !homeArg) {
  console.error("usage: node scripts/ui-check/real-phpmyadmin.mjs <lunarun.exe> <data folder>");
  process.exit(2);
}
const PORT = 9335;
const home = path.resolve(homeArg);
const app = spawn(path.resolve(exe), [], {
  env: {
    ...process.env,
    LUNA_HOME: home,
    WEBVIEW2_USER_DATA_FOLDER: path.join(path.dirname(home), "webview-phpmyadmin"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
  },
  stdio: "ignore",
});
const stop = () =>
  spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
process.on("exit", stop);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "ok   " : "FAIL "} ${name}${ok || !detail ? "" : `: ${detail}`}`);
  console.log(results.at(-1));
  if (!ok) process.exitCode = 1;
};

let socket;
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
async function invoke(command, args = {}) {
  const answer = await evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${JSON.stringify(args)})
       .then((value) => ({ ok: value ?? null }), (err) => ({ err }))`,
  );
  assert.ok(answer, `no answer from ${command}`);
  if (answer.err) throw new Error(`${command}: ${JSON.stringify(answer.err)}`);
  return answer.ok;
}
async function jobDone(id, minutes = 10) {
  for (let i = 0; i < minutes * 60; i++) {
    const job = (await invoke("jobs_list")).find((j) => j.id === id);
    if (job && job.state !== "running") return job;
    await sleep(1000);
  }
  throw new Error("the job did not finish");
}
/** GET with cookies kept, following redirects, as a browser would; `host` overrides the Host header. */
const jar = new Map();
function get(url, host) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const headers = { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") };
    if (host) headers.host = host;
    http
      .get(
        { hostname: target.hostname, port: target.port, path: target.pathname + target.search, headers },
        (response) => {
          for (const line of response.headers["set-cookie"] ?? []) {
            const [pair] = line.split(";");
            const at = pair.indexOf("=");
            jar.set(pair.slice(0, at), pair.slice(at + 1));
          }
          let body = "";
          response.setEncoding("utf8");
          response.on("data", (chunk) => (body += chunk));
          response.on("end", () => {
            const next = response.headers.location;
            if (next && response.statusCode >= 300 && response.statusCode < 400) {
              resolve(get(new URL(next, url).href, host));
            } else resolve({ status: response.statusCode, body });
          });
        },
      )
      .on("error", reject);
  });
}

try {
  let url;
  for (let i = 0; i < 600 && !url; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      url = targets.find((t) => t.type === "page" && !t.url.startsWith("devtools:"))
        ?.webSocketDebuggerUrl;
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
    waiting.get(message.id)?.(message);
  };
  for (let i = 0; i < 200; i++) {
    if (await evaluate("!!window.__TAURI_INTERNALS__ && !!document.querySelector('h1')")) break;
    await sleep(100);
  }

  const database = (await invoke("services_list")).find((row) => row.kind === "database");
  assert.ok(database, "the data folder has no MySQL or MariaDB");
  const started = await invoke("database_admin_open", { service: database.id, database: null });
  const job = await jobDone(started.id);
  check("phpMyAdmin is opened by its job", job.state === "succeeded", JSON.stringify(job.error));

  const ports = JSON.parse(fs.readFileSync(path.join(home, "config", "ports.json"), "utf8"));
  const port = (ports.ports ?? ports)["tool@phpmyadmin"].port;
  const address = `http://127.0.0.1:${port}/index.php?server=1`;
  console.log("address", address);
  const front = await get(address);
  check(
    "the front page is phpMyAdmin, signed in to lunaRun's MySQL",
    front.status === 200 && front.body.includes("phpMyAdmin") && !/Access denied|Cannot log in/.test(front.body),
    `HTTP ${String(front.status)} ${front.body.slice(0, 400)}`,
  );
  const list = await get(`http://127.0.0.1:${port}/index.php?route=/server/databases&server=1`);
  check(
    "it lists the server's databases",
    list.body.includes("information_schema"),
    list.body.slice(0, 600),
  );
  check(
    "no PHP warning or deprecation is printed",
    !/<b>(Deprecated|Warning|Fatal error)<\/b>|Deprecation Notice/.test(front.body + list.body),
  );
  const other = await get(`http://127.0.0.1:${port}/index.php`, "evil.example");
  check(
    "another host name is not served (no DNS rebinding)",
    !other.body.includes("phpMyAdmin"),
    other.body.slice(0, 200),
  );
  await sleep(3000);
} catch (error) {
  check("the check ran to the end", false, error.stack ?? String(error));
} finally {
  socket?.close();
  stop();
}
