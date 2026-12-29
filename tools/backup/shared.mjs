// Shared by backup.mjs and restore.mjs. Uses only what comes with Node.
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";

// The live project (Canada). Its address isn't a secret: app.js has it too.
export const LIVE_URL = "https://zenbysgqefvgmrzfevpz.supabase.co";
export const BUCKET = "receipts";

// Every table and its unique column, in the order a restore must add them:
// a record needs its thing first, a thing needs its household first.
// When a new sql/ file adds a table, add it here too.
export const TABLES = [
  ["households", "id"],
  ["household_members", "user_id"],
  ["profiles", "user_id"],
  ["app_admins", "user_id"],
  ["receipt_folders", "folder"],
  ["household_invites", "code"],
  ["assets", "id"],
  ["maintenance_records", "id"],
  ["record_line_items", "id"],
  ["reminders", "id"],
  ["feedback", "id"],
  ["scan_checks", "id"],
  ["usage_log", "id"],
];

// The secret key stays in the Mac's Keychain, never in a file.
export function readKey(name) {
  try {
    const key = execFileSync("security", ["find-generic-password", "-s", name, "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (key) return key;
  } catch { /* explained below */ }
  throw new Error(`No key called "${name}" in your Keychain. See tools/backup/README.md, "Set up once".`);
}

// Send one request to Supabase. Returns { body, headers }; body is raw bytes.
function sendOnce(url, { method, headers, body }) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const request = client.request(url, { method, headers }, (response) => {
      const parts = [];
      response.on("data", (part) => parts.push(part));
      response.on("error", reject);
      response.on("aborted", () => reject(new Error("The connection dropped.")));
      response.on("end", () =>
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(parts) }));
    });
    request.setTimeout(60000, () => request.destroy(new Error("Supabase took too long to answer.")));
    request.on("error", reject);
    request.end(body);
  });
}

// A small helper tied to one project and its key.
export function connect(baseUrl, key) {
  async function send(method, address, { json, bytes, headers = {}, tries = 1 } = {}) {
    const allHeaders = { apikey: key, ...headers };
    // Older keys (they start with "eyJ") are also needed here.
    if (key.startsWith("eyJ")) allHeaders.Authorization = "Bearer " + key;
    let body = bytes;
    if (json !== undefined) {
      body = Buffer.from(JSON.stringify(json));
      allHeaders["Content-Type"] = "application/json";
    }
    if (body) allHeaders["Content-Length"] = body.length;

    for (let attempt = 1; ; attempt++) {
      let answer, problem;
      try {
        answer = await sendOnce(baseUrl + address, { method, headers: allHeaders, body });
        if (answer.status < 300) return answer;
        problem = new Error(`${method} ${address.split("?")[0]} failed (${answer.status}): ${answer.body.toString().slice(0, 300)}`);
      } catch (error) {
        problem = error;
      }
      // Try again only if it may be a passing problem.
      const mayPass = !answer || answer.status === 429 || answer.status >= 500;
      if (!mayPass || attempt >= tries) throw problem;
      await new Promise((done) => setTimeout(done, attempt * 1000));
    }
  }

  // Reading is safe to repeat, so it gets three tries.
  const read = (address, headers) => send("GET", address, { headers, tries: 3 });
  const readJson = async (address, headers) => JSON.parse((await read(address, headers)).body);

  // Every row of a table. Supabase gives at most 1,000 at a time.
  async function readTable(table, uniqueColumn) {
    const rows = [];
    for (;;) {
      const answer = await read(`/rest/v1/${table}?select=*&order=${uniqueColumn}&limit=1000&offset=${rows.length}`,
        { Prefer: "count=exact" });
      const page = JSON.parse(answer.body);
      const total = Number((answer.headers["content-range"] || "").split("/")[1]);
      if (!Number.isInteger(total)) throw new Error(`Supabase didn't say how many rows ${table} has.`);
      rows.push(...page);
      if (rows.length === total) return rows;
      if (page.length === 0 || rows.length > total) throw new Error(`${table} changed while it was being read. Run this again.`);
    }
  }

  async function readAccounts() {
    const accounts = [];
    for (let page = 1; ; page++) {
      const { users } = await readJson(`/auth/v1/admin/users?page=${page}&per_page=200`);
      if (users.length === 0) return accounts;
      accounts.push(...users);
    }
  }

  // Every file in the bucket, looking inside each folder.
  async function listFiles(folder = "") {
    const files = [];
    for (let offset = 0; ;) {
      const { body } = await send("POST", `/storage/v1/object/list/${BUCKET}`, {
        json: { prefix: folder, limit: 100, offset, sortBy: { column: "name", order: "asc" } }, tries: 3,
      });
      const page = JSON.parse(body);
      for (const item of page) {
        const name = folder ? folder + "/" + item.name : item.name;
        if (item.id === null) files.push(...await listFiles(name)); // no id means it's a folder
        else files.push({ name, type: item.metadata?.mimetype || "application/octet-stream", size: item.metadata?.size });
      }
      if (page.length === 0) return files;
      offset += page.length;
    }
  }

  return { send, read, readJson, readTable, readAccounts, listFiles };
}

export const fileAddress = (name) =>
  `/storage/v1/object/${BUCKET}/` + name.split("/").map(encodeURIComponent).join("/");

export const fingerprint = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Where a file goes inside a backup. Refuses names that would land outside it.
export function inside(folder, name) {
  const full = path.resolve(folder, name);
  if (!full.startsWith(path.resolve(folder) + path.sep)) throw new Error("Unexpected file name: " + name);
  return full;
}

function filesIn(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
}

// Check a backup without the internet: every file is there and unchanged, and
// everything a row points to is in the backup. Returns { manifest, data, problems }.
export function checkBackup(folder) {
  const manifestPath = path.join(folder, "manifest.json");
  if (!existsSync(manifestPath)) throw new Error("Not a finished backup (no manifest.json): " + folder);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const problems = [];

  for (const [name, expected] of Object.entries(manifest.fingerprints)) {
    const full = inside(folder, name);
    if (!existsSync(full)) problems.push("Missing file: " + name);
    else if (fingerprint(readFileSync(full)) !== expected) problems.push("Changed or damaged file: " + name);
  }
  for (const full of filesIn(folder)) {
    const name = path.relative(folder, full);
    if (name !== "manifest.json" && path.basename(name) !== ".DS_Store" && !(name in manifest.fingerprints)) {
      problems.push("Unexpected file: " + name);
    }
  }
  if (problems.length > 0) return { manifest, data: null, problems };

  const load = (name) => JSON.parse(readFileSync(path.join(folder, name), "utf8"));
  const data = { accounts: load("accounts.json"), files: load("files.json"), tables: {} };
  for (const [table] of TABLES) {
    if (!(`data/${table}.json` in manifest.fingerprints)) problems.push("This backup has no table called " + table);
    data.tables[table] = `data/${table}.json` in manifest.fingerprints ? load(`data/${table}.json`) : [];
  }

  // Does everything a row points to exist in the backup?
  const ids = (rows) => new Set(rows.map((row) => row.id));
  const { tables } = data;
  const links = [
    ["household_id", ids(tables.households)],
    ["asset_id", ids(tables.assets)],
    ["record_id", ids(tables.maintenance_records)],
    ["user_id", ids(data.accounts)],
    ["created_by", ids(data.accounts)],
    ["private_to", ids(data.accounts)],
  ];
  for (const [table, rows] of Object.entries(tables)) {
    for (const [column, known] of links) {
      const lost = rows.filter((row) => row[column] && !known.has(row[column])).length;
      if (lost > 0) problems.push(`${table}: ${lost} row(s) point to a missing ${column}`);
    }
  }
  const fileNames = new Set(data.files.map((file) => file.name));
  const noReceipt = tables.maintenance_records.filter((r) => r.receipt_path && !fileNames.has(r.receipt_path)).length;
  if (noReceipt > 0) problems.push(`maintenance_records: ${noReceipt} record(s) point to a missing receipt`);

  return { manifest, data, problems };
}
