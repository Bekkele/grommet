// Saves a copy of Grommet's live data to this Mac. It only reads from
// Supabase: it never changes or deletes anything there, or any older backup.
// Run it with:  node tools/backup/backup.mjs     How it works: README.md
import os from "node:os";
import path from "node:path";
import { mkdirSync, renameSync, existsSync, writeFileSync } from "node:fs";
import { LIVE_URL, TABLES, checkBackup, connect, fileAddress, fingerprint, inside, readKey } from "./shared.mjs";

// In your home folder, because Documents and Desktop may be copied to iCloud.
const BACKUPS = path.join(os.homedir(), "Grommet Backups");

async function main() {
  const live = connect(LIVE_URL, readKey("grommet-backup"));

  // e.g. "2026-12-28 at 21.15.07"
  const now = new Date();
  const two = (number) => String(number).padStart(2, "0");
  const name = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` +
    ` at ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}`;
  const finished = path.join(BACKUPS, name);
  // It gets its real name only once it's complete and checked.
  const folder = finished + " (unfinished)";
  if (existsSync(finished) || existsSync(folder)) throw new Error("There's already a backup called " + name);

  const fingerprints = {};
  function save(fileName, bytes) {
    const full = inside(folder, fileName);
    mkdirSync(path.dirname(full), { recursive: true, mode: 0o700 }); // only you can open it
    writeFileSync(full, bytes, { mode: 0o600, flag: "wx" });
    fingerprints[fileName] = fingerprint(bytes);
  }
  const saveJson = (fileName, value) => save(fileName, Buffer.from(JSON.stringify(value, null, 2)));

  console.log("Reading the database…");
  // Has someone added a table this script doesn't know about?
  const { paths } = await live.readJson("/rest/v1/", { Accept: "application/openapi+json" });
  const known = new Set(TABLES.map(([table]) => table));
  const unknown = Object.keys(paths).map((p) => p.slice(1)).filter((t) => t && !t.startsWith("rpc/") && !known.has(t));
  if (unknown.length > 0) throw new Error("New table(s) not in the backup: " + unknown.join(", ") + ". Add them to TABLES in shared.mjs.");

  // Children first (line items before records before things), so something
  // added while this runs can't be saved without the thing it belongs to.
  const counts = {};
  for (const [table, uniqueColumn] of [...TABLES].reverse()) {
    const rows = await live.readTable(table, uniqueColumn);
    counts[table] = rows.length;
    saveJson(`data/${table}.json`, rows);
  }
  const accounts = await live.readAccounts();
  saveJson("accounts.json", accounts);

  const files = await live.listFiles();
  console.log(`Saving ${files.length} receipt files…`);
  for (const file of files) {
    const { body } = await live.read(fileAddress(file.name));
    if (file.size !== undefined && body.length !== file.size) throw new Error("A receipt didn't download fully. Run this again.");
    save("receipts/" + file.name, body);
  }
  saveJson("files.json", files);

  writeFileSync(path.join(folder, "manifest.json"), JSON.stringify({
    madeAt: now.toISOString(), project: LIVE_URL, accounts: accounts.length, files: files.length, counts, fingerprints,
  }, null, 2), { mode: 0o600 });

  // Read it all back from the disk before calling it done.
  const { problems } = checkBackup(folder);
  if (problems.length > 0) {
    throw new Error("The backup was saved but didn't pass its check:\n  " + problems.join("\n  ") + "\nIt's in: " + folder);
  }
  renameSync(folder, finished);

  console.log(`\nBackup complete and checked.
  ${counts.assets} things, ${counts.maintenance_records} records, ${counts.record_line_items} line items, ${counts.reminders} reminders
  ${accounts.length} accounts, ${files.length} receipt files
  Saved in: ${finished}`);
}

main().catch((error) => {
  console.error("\nBackup NOT complete. " + error.message);
  process.exitCode = 1;
});
