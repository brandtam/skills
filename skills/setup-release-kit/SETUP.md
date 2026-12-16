# One-time setup for staged deploys

This file is the only copy of these steps. `SKILL.md` and each repo's `docs/changesets.md` link
here. Update this file when a screen or command changes.

Do this once per repo, after the kit's install PR merges. The first merge to `main` runs a
staging deploy, which fails until Part B is done.

- **Part A** is for the user, in the Cloudflare dashboard. The agent gives one step at a time and
  asks for a screenshot when a screen does not match.
- **Part B** is for the agent, in the terminal, with `gh` and `curl`.

Without deploys, skip to Part B steps 5 and 6.

## Part A: create the Cloudflare API token (user)

Get the zones first: they are the `domains` of each target in `release.config.ts`. A domain that
only redirects to another domain is not a target, and it stays out of the token.

1. Open https://dash.cloudflare.com/profile/api-tokens and sign in to the account that hosts the
   Workers.
2. Click **Create Token**.
3. Find **Edit Cloudflare Workers** and click **Use template**.
4. In **Token name**, type a name for the product, for example `GoBoat.ing CI`.
5. **Zone policy:** click its pencil icon.
   1. Keep **Include** and **Specific zone**.
   2. In **Select…**, choose the first zone.
   3. Click **+ Add more**. Set **Include**, **Specific zone** and the next zone. Do this for each
      zone.
   4. Do not change the permission list. The template selects **Workers Routes**.
   5. The editor has no save button. Leave it open and continue.
6. **Account policy:** click its pencil icon.
   1. Keep **Include**.
   2. In **Select…**, choose the account. Do not choose all accounts.
   3. Do not change the permission list.
7. **User policy:** do not change it.
8. **Token expiration:** choose **No expiration**, or a period and a reminder to replace the token.
9. **Client IP address filtering:** leave it empty. GitHub runners do not have fixed addresses.
10. Click **Continue to summary**. Make sure that:
    - each zone shows `<zone> in <account>` with **Workers Routes: Edit**,
    - the account shows `Entire <account> account` with the Workers permissions,
    - **IP Address Filtering** shows **All IP addresses allowed**.
11. Click **Create Token** and copy the token. Cloudflare shows it only one time.
12. Give the token to the agent through the harness's secret prompt, not the chat.

The first staging deploy attaches new hostnames, such as `staging.<domain>`, with these
permissions. No DNS permission is necessary. `cf` replaces a conflicting DNS record without a
prompt, so make sure that a new hostname has no record to keep.

## Part B: configure GitHub (agent)

Set `R=<owner>/<repo>` and `F=<file that holds the token>`. Read the token only inside the
command that uses it. Do not print it.

1. Verify the token and get the account ID:

   ```sh
   curl -s -H "Authorization: Bearer $(cat "$F")" https://api.cloudflare.com/client/v4/user/tokens/verify
   curl -s -H "Authorization: Bearer $(cat "$F")" https://api.cloudflare.com/client/v4/accounts
   ```

   The first must show `"status":"active"`. The second gives the account `id`. Make sure that the
   name is the account from `release.config.ts`.

2. Set the account ID variable:

   ```sh
   gh variable set CLOUDFLARE_ACCOUNT_ID --repo "$R" --body <account id>
   ```

3. Create the environments and limit them: `staging` to `main`, `production` to `v*` tags.

   ```sh
   for e in staging production; do
     gh api -X PUT "repos/$R/environments/$e" --input - <<<'{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
   done
   gh api -X POST "repos/$R/environments/staging/deployment-branch-policies" -f name=main -f type=branch
   gh api -X POST "repos/$R/environments/production/deployment-branch-policies" -f name='v*' -f type=tag
   ```

   A private repo needs GitHub Pro or a paid organization plan for environments. Without it, the
   calls fail. Then store the token as a repository secret (`gh secret set CLOUDFLARE_API_TOKEN
   --repo "$R" < "$F"`) and skip step 4. The workflow still deploys production only from a `v*`
   tag.

4. Store the token in each environment:

   ```sh
   for e in staging production; do gh secret set CLOUDFLARE_API_TOKEN --repo "$R" --env "$e" < "$F"; done
   ```

5. Create the label, if it does not exist:

   ```sh
   gh label create skip-changeset --repo "$R" --description "No changeset needed" --color ededed
   ```

6. Require the checks on the default branch. With deploys, require **changeset present** and
   **checks**. Without deploys, require only **changeset present**.

   ```sh
   gh api -X POST "repos/$R/rulesets" --input - <<'EOF'
   {"name":"Required checks","target":"branch","enforcement":"active",
    "conditions":{"ref_name":{"include":["~DEFAULT_BRANCH"],"exclude":[]}},
    "rules":[{"type":"required_status_checks","parameters":{"strict_required_status_checks_policy":false,
      "required_status_checks":[{"context":"changeset present"},{"context":"checks"}]}}]}
   EOF
   ```

7. Deploy staging. If a merge to `main` already failed for missing credentials, run its failed
   jobs again (`gh run rerun <run id> --failed --repo "$R"`). Otherwise the next merge deploys.
   Make sure that the deploy job passes and that the staging address returns the new page.

8. Delete the token file.

Do not connect Cloudflare Workers Builds to the repo. A merge would then deploy production without
a tag.
