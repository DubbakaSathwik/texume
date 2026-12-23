# Putting Texume online

About ten steps, in this order. You need accounts on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register), [Render](https://render.com) (sign up with GitHub) and [NVIDIA](https://build.nvidia.com). Button names on those sites can change a little.

**Never put a password, key or deploy hook in chat, in a file here, or in a screenshot.** This repository is public.

## 1. Merge
Merge `phase-4-deployment` into `main` on GitHub. The checks run. The deploy step says "Nothing was deployed" for now, which is expected.

## 2. Database (Atlas)
1. Create a project called `texume`, then a **Free** cluster. Choose Singapore, the region that `render.yaml` uses, or change both.
2. **Database Access**: add a user with an automatically generated password. Under specific privileges, give it two roles, both on the database `texume` only: `readWrite` for the data, and `dbAdmin` to set the rules for each collection.
3. **Network Access**: add `0.0.0.0/0`. This lets Render in, and leaves the password as the only lock, so use the generated one. Step 9 narrows it.
4. **Connect**, then **Drivers**: copy the connection string and put the user's password in it. Keep it for step 4.

## 3. AI key (NVIDIA)
Create an API key at [build.nvidia.com](https://build.nvidia.com). Read their terms: free access may not cover a public product.

## 4. Render
1. Choose **New**, then **Blueprint**, and pick the `texume` repository. Render reads `render.yaml` and lists three services, all free.
2. Fill in what it asks for:

| Name | Value |
|---|---|
| `MONGODB_URI` | The connection string from step 2 |
| `NVIDIA_API_KEY` | The key from step 3 |
| `CORS_ALLOWED_ORIGINS` | `https://texume.onrender.com` |

3. Apply. The first build takes longest, because it installs LaTeX.

## 5. Check the addresses
Open each service in Render and look at its address. If a name was taken, Render adds letters to it.

- **`texume-api`, Environment:** `CORS_ALLOWED_ORIGINS` must be exactly the website's address, with `https://` and no `/` at the end. `COMPILER_URL` must be the compiler's address.
- **`texume`, Environment:** `NEXT_PUBLIC_API_BASE_URL` must be the API's address.

Correct any that are wrong or empty, then deploy that service again with **Manual Deploy**.

## 6. Let GitHub deploy
In Render, each service has a **Deploy Hook** under Settings. In GitHub, open the repository's **Settings**, then **Secrets and variables**, then **Actions**.

| Tab | Name | Value |
|---|---|---|
| Secrets | `RENDER_HOOK_COMPILER` | Hook of `texume-compiler` |
| Secrets | `RENDER_HOOK_API` | Hook of `texume-api` |
| Secrets | `RENDER_HOOK_SITE` | Hook of `texume` |
| Variables | `SITE_URL` | The website's address |

Then open **Actions**, choose the latest **Checks** run on `main`, and re-run all jobs. The `deploy` job now deploys and checks the live site. From here on, every merge to `main` does this by itself.

## 7. Protect `main`
GitHub **Settings**, then **Rules**, then **Rulesets**: add a branch ruleset for the default branch.
- Require a pull request before merging, with 0 approvals because you work alone
- Require these status checks: `frontend`, `compiler`, `backend`, `browser (web)`, `browser (phone)`, `security / packages`, `security / secrets`, and the three `security / code` ones
- Block force pushes

Under **Settings**, then **Advanced Security**, turn on **Dependabot alerts** and **Dependabot security updates**. Secret scanning is already on.

## 8. Before you share the link
- [ ] The latest `Checks` run on `main` is green, including `deploy`
- [ ] You can sign up, paste, approve, fill, edit and download a PDF, on a computer and on a phone
- [ ] What the AI wrote matches what you pasted
- [ ] `main` is protected, and Dependabot alerts are on
- [ ] You made a backup (below)

Open the site a few minutes before a demo. Free services sleep after 15 minutes, and waking takes about a minute.

## 9. Narrow the database's network access
In Render, `texume-api` shows its outbound addresses under **Connect**, then **Outbound**. Add those to Atlas **Network Access**, check that the site still works, then remove `0.0.0.0/0`. Other Render customers share these addresses, so the password still matters.

## Everyday tasks

**Check the live site** at any time, from the repository root. It changes nothing:

```bash
node scripts/check-live.mjs https://texume.onrender.com
```

**Back up.** Atlas Free makes no backups, so do this weekly and before big changes. It needs Docker, asks for the connection string, and saves into `backups/`, which Git ignores:

```bash
scripts/backup.sh save
```

**Restore** goes into a new database name, so nothing is overwritten. The database user needs `readWrite` and `dbAdmin` on that name too. To use it, set `MONGODB_DB_NAME` in Render to the new name:

```bash
scripts/backup.sh restore backups/FILE.gz texume_restored
```

**Undo a bad release:** in Render, open the service's **Events** and roll back to the earlier deploy, or revert the merge on GitHub. Database changes are not undone by either.

**Change the database structure:** add a numbered file in `backend/migrations/`. The live API runs new ones before it starts. If one fails, the new version does not start.

**Replace a key:** change it in Render, deploy, check the site, and only then delete the old key.

## If something is wrong
`https://<API address>/health` tells you most of it:

| You see | Meaning |
|---|---|
| Nothing for up to a minute | The service is waking |
| `"status": "degraded"` | The database does not answer. Check `MONGODB_URI` and Network Access |
| The API does not start, and its log says `not allowed to do action [collMod]` | The database user lacks `dbAdmin` on `texume` (step 2) |
| `"compiler": "starting"` that never changes | `COMPILER_URL` is wrong, or the compiler is down |
| `"compiler": "wrong_secret"` | `COMPILER_SHARED_SECRET` differs between the two services |
| Fine, but the site cannot connect | `CORS_ALLOWED_ORIGINS` or `NEXT_PUBLIC_API_BASE_URL` is wrong |
| AI buttons fail | Check `NVIDIA_API_KEY` and NVIDIA's limits |
| AI buttons stop working one day | NVIDIA retires old models. Set `AI_TEXT_MODEL` and `AI_VISION_MODEL` on `texume-api` to a current one that reads images, then run the real-AI tests |

## When real people depend on it
Do these before opening Texume to the public, or above about 60 active users:
1. Build "Delete my data", and add an email service for "forgot password" and checking emails.
2. Move Atlas to a paid tier with backups, and set billing alerts.
3. Move the API and compiler to paid Render instances, so that they do not sleep or run out of the 750 free hours a month they share.
4. Replace every key made during development, and read the accepted findings in [SECURITY.md](SECURITY.md) again.
