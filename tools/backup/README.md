# Backups

Saves a copy of Grommet's live database and receipt files to this Mac.
It only reads from Supabase, and never changes anything there.

Backups go in the `Grommet Backups` folder in your home folder. That's outside
this repo (which is public) and outside Documents (which may sync to iCloud).
They hold everyone's private receipts and email addresses, so don't share them.

## Set up once

1. In Supabase, open the `grommet` project, then **Settings → API Keys**.
2. Create a new **secret key** called `backup`, and copy it. It can read and
   change everything, so never paste it in code, chat or a file.
3. Run this in Terminal. It asks for the key twice: paste it each time and press
   Return (nothing shows as you paste). It's kept in your Mac's Keychain.

   ```bash
   security add-generic-password -U -a grommet -s grommet-backup -w
   ```

## Back up (about once a week)

From this repo's folder:

```bash
node tools/backup/backup.mjs
```

Wait for "Backup complete and checked." A folder ending in "(unfinished)" is a
backup that failed: run it again, then delete that folder.

## Check the newest backup

```bash
node tools/backup/restore.mjs check
```

## Restore

This fills a **new, empty** Supabase project. It refuses the live one.

1. Create a new Supabase project in Canada.
2. In its SQL Editor, run every file in `sql/` in number order. Skip the ones
   ending in `_test.sql`.
3. Create a secret key there, and save it as `grommet-restore`:

   ```bash
   security add-generic-password -U -a grommet -s grommet-restore -w
   ```

4. Run this with the new project's address:

   ```bash
   node tools/backup/restore.mjs into https://your-new-project.supabase.co
   ```

It ends by comparing everything with the backup.

**Not in a backup:** passwords (people use "Forgot password?" or Google),
Supabase settings (sign-in, emails, the Gemini key) and the `read-receipt`
function, whose code is in this repo.

## Good to know

- Delete each backup within 90 days, including copies on an external drive. The
  privacy page promises this, because backups still hold data people have deleted.
- Only copy backups to an encrypted drive.
- When a new `sql/` file adds a table, add it to `TABLES` in `shared.mjs`. The
  backup stops and tells you if you forget.
