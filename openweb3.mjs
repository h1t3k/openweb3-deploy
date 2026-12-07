#!/usr/bin/env node
// openweb3 deploy <folder>: send a built site folder to openWeb3 and print a one-time link. Open the link on any device
// with MetaMask to see the price and confirm; nothing is paid until then.
//   OPENWEB3_TOKEN=<deploy token from the publish page> openweb3 deploy ./dist
// Node 20 or newer; no other packages. OPENWEB3_API overrides the server (tests).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const API = (process.env.OPENWEB3_API ?? "https://openweb3.dev/api").replace(/\/$/, "");
const SITE = (process.env.OPENWEB3_SITE ?? "https://openweb3.dev").replace(/\/$/, "");
const PART = 25 * 1024 * 1024; // the server takes at most LIMITS.part bytes a request; bigger files go up in parts

const die = (m) => { console.error(`openweb3: ${m}`); process.exit(1); };
const [cmd, folder] = process.argv.slice(2);
if (cmd !== "deploy" || !folder) die("usage: OPENWEB3_TOKEN=<token> openweb3 deploy <folder>");
const token = process.env.OPENWEB3_TOKEN ?? "";
if (!/^ow3_[0-9a-f]{64}$/.test(token)) die("set OPENWEB3_TOKEN to the deploy token you made on the publish page");

async function call(path, init = {}) {
  let r;
  for (let tries = 0; ; tries++) { // the server limits how fast one address may call it: wait and ask again
    r = await fetch(`${API}/${path}`, init);
    if (r.status !== 429 || tries === 20) break;
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) die(`${path.split("?")[0]}: ${body.error ?? r.status}`);
  return body;
}

// 1. The folder, every file with its size.
const root = statSync(folder).isDirectory() ? folder : die(`${folder} is not a folder`);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(join(dir, e.name)) : e.isFile() ? [join(dir, e.name)] : []);
const all = walk(root).map((p) => ({ path: relative(root, p).split(sep).join("/"), size: statSync(p).size, full: p }));

// 2. A session (the token stands in for the bot check), and the server's own folder rules.
const s = await call("session", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: "{}" });
const check = await call(`session/${s.id}/check`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ files: all.map(({ path, size }) => ({ path, size })) }) });
if (check.errors.length) die(check.errors.map((e) => `${e.path}: ${e.why}`).join("\n"));
for (const x of check.skipped) console.log(`left out  ${x.path} (${x.why})`);
const keep = new Set(check.kept.map((f) => f.path));
const files = all.filter((f) => keep.has(f.path));

// 3. The files, one request each, big ones in parts.
const q = (o) => new URLSearchParams(o).toString();
for (const f of files) {
  const bytes = readFileSync(f.full);
  if (bytes.length <= PART) {
    await call(`session/${s.id}/file?${q({ path: f.path })}`, { method: "PUT", body: bytes });
  } else {
    const { upload } = await call(`session/${s.id}/file?${q({ path: f.path, action: "start", size: bytes.length })}`, { method: "POST" });
    const parts = [];
    for (let i = 0, n = 1; i < bytes.length; i += PART, n++) {
      const r = await call(`session/${s.id}/file?${q({ path: f.path, upload, part: n })}`, { method: "PUT", body: bytes.subarray(i, i + PART) });
      parts.push(r); // R2 answers { partNumber, etag }
    }
    await call(`session/${s.id}/file?${q({ path: f.path, upload, action: "done" })}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ parts }) });
  }
  console.log(`sent      ${f.path}`);
}

// 4. The fingerprint the page checks: SHA-256 of the manifest as the server returns it (sorted by path, byte order).
const list = files.map((f) => ({ path: f.path, size: f.size, sha256: createHash("sha256").update(readFileSync(f.full)).digest("hex") }))
  .sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
const fingerprint = createHash("sha256").update(JSON.stringify(list)).digest("hex");
const link = `${SITE}/publish#link=${s.id}.${fingerprint}`;
console.log(`\n${files.length} files ready. Open this link on a device with MetaMask to see the price and confirm:\n\n${link}\n\nIt lasts 24 hours. Nothing is paid until you confirm in your wallet.`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFileSync } = await import("node:fs");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### openWeb3\n\n${files.length} files ready. [Open the publish link](${link}) on a device with MetaMask to see the price and confirm. It lasts 24 hours.\n`);
}
