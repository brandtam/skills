---
name: write-pr
description: Write a pull request as short bullets that prove every claim, after checking the branch adds no shortcuts, then push and open it with approval. Use when the user says "open a PR", "write a PR description", "create pull request", "update the PR body", or invokes /write-pr.
license: MIT
metadata:
  version: "1.0.0"
---

# Write PR

A PR states what the branch does now and proves it. It is short facts, never a story. Shortcuts
block it. Work is finished, not deferred.

## Step 1: Gather fresh state

Run these in parallel. Never reuse results from earlier in the conversation:

```
git status
git branch --show-current
gh repo view --json defaultBranchRef -q .defaultBranchRef.name
```

Then, with that default branch as `<base>`:

```
git fetch origin <base>
git log origin/<base>..HEAD --oneline
git diff origin/<base>...HEAD --stat
git diff origin/<base>...HEAD
gh pr list --head <current-branch> --json number,url,title,body
```

Also read `AGENTS.md` or `CLAUDE.md`, and any docs they point to for PRs, checks or design review.

Stop and tell the user if:

- The branch **is** the default branch. Offer to create a branch first.
- There are no commits on the branch.
- The branch is a release branch (`release/*`), or its PR was opened by a release script. Release
  PR bodies are generated. Don't rewrite them.
- A PR already exists. Show its link and ask whether to **update its body** or **stop**.
- There are uncommitted changes. Ask whether to **commit first** (`write-commit`), **proceed
  anyway** (they won't be in the PR) or **stop**.

## Step 2: Gates

Each gate must pass before you draft. A failed gate stops the PR. It is never written up in the PR.

### No shortcuts

1. Run `scripts/scan-diff.sh origin/<base>`. It lists suppressed errors (`@ts-ignore`,
   `eslint-disable`, `as any`), skipped or focused tests, `TODO`, `FIXME`, `HACK`, bypassed checks
   (`--no-verify`, `|| true`) and deleted test files.
2. Read the diff for what the scan can't see: loosened assertions, lowered thresholds, disabled
   checks in config, hardcoded values or fixed waits standing in for a real fix, code copied
   instead of shared.
3. Fix every shortcut on the branch, then rerun the scan.
4. If a hit is the real fix or a false positive (the word "TODO" in a to-do list feature), show
   it to the user and say why. Go on only if they agree.

### Every claim proven

1. Run the repo's checks now, on `HEAD`: build, lint, typecheck, tests, evals and any check its
   docs name. Use the commands `AGENTS.md`, `README.md` or `package.json` give. A failure stops
   the PR.
2. New behavior has a test or eval. A fix has a test that reproduces the bug. Show it fails
   without the change: run it against `<base>`'s code, for example in a temporary worktree with
   the new test copied in, and keep the failing output.
3. Visual or motion changes need a screenshot or recording, and the repo's design review
   checklist if it has one.
4. A claim you can't prove gets proven, or comes out of the PR. Proving it later is deferred
   work, which needs the user's permission (below).

### Changeset

If the repo has `.changeset/`, the branch carries its changeset (use `write-changeset`) and the
changeset check passes. A PR that needs none gets the `skip-changeset` label and a one-line
reason under Evidence.

### No deferred work

- Work is not deferred. Finish it on this branch, including problems that are pre-existing, not
  ours or unrelated to the PR's goal.
- In the rare case work truly can't be done here, stop and ask the user for permission to defer
  it. Say what it is and why it can't be done on this branch. Only an explicit yes counts.
- With permission, file each item before the PR opens, in the repo's ticket system: the one
  `AGENTS.md`, `CLAUDE.md` or the repo's docs name, or GitHub issues if there is none. The ticket
  says what's missing, why it was deferred, what done looks like and where in the code it lives.
  Show the draft and get approval before filing it.
- Deferred work is never a `TODO` in the code. The scan blocks it.

## Step 3: Write

**Title:** imperative, the result, 70 characters at most, no full stop. Match the prefix style of
the repo's recent PR titles: none if they have none, `feat:` and `fix:` only if they use them.

**Body:** fill `assets/pr-template.md`. If the repo has its own template
(`.github/pull_request_template.md` or `.github/PULL_REQUEST_TEMPLATE/`), keep its headings and
apply these rules inside them. Drop any shortcut section it has, and any follow-up section unless
there is permitted deferred work.

- **What changes:** 3 bullets at most. What people see or what the code does now, starting with
  Added, Fixed, Improved, Changed or Removed. Use the changeset's words without pasting it.
- **Why and how:** 4 bullets at most. The cause or purpose as a fact. The implementation choices
  a reviewer needs. Link the issue the PR addresses. Use `Closes #123` only when it does.
- **Evidence:** one bullet per claim, each with its proof: the command and its result, the test
  or eval name, or the screenshot. Include the clean diff scan and the changeset line.
- **Deferred work:** only when the user permitted a deferral. Add this heading last, with one
  bullet per item: what it is, and its ticket link. A PR with no deferred work has no such
  section, not even an empty one.

Call out, as a bullet under Why and how, anything a reviewer would otherwise have to discover:
breaking changes, migrations, new env vars or secrets, new dependencies.

### Style

- Bullets only. No paragraphs anywhere.
- One fact per bullet: one sentence, no full stop, 200 characters at most.
- Present tense, describing the code as it is now.
- No journey: never "initially", "tried", "turned out", "after investigating", "we decided",
  "ended up", or any history of attempts or review rounds.
- No filler: never "This PR", "In order to", "Note that", "basically", "just".
- No future work outside a Deferred work section: never "follow-up", "next steps", "later", "in a
  future PR" or "out of scope".
- Use the repo's own words (`CONTEXT.md`, docs, UI labels).
- Never add `Co-Authored-By`, `Signed-off-by`, `Generated with` or any other credit line.

Before showing the draft, check it against every rule above and rewrite what fails. Examples:
`references/examples.md`.

## Step 4: Approval

Show the title and body in a code block, then ask:

- **Open PR:** push the branch if needed and create the PR
- **Make changes:** revise from the user's feedback, then ask again
- **Copy only:** leave the text, push nothing
- **End now**

Never push or create or edit a PR until the user picks **Open PR**.

## Step 5: Open

Push if the branch has no upstream: `git push -u origin <branch>`. Then:

```
gh pr create --base <base> --title "<title>" --body "$(cat <<'EOF'
<body>
EOF
)"
```

Ask about `--draft` if the user hasn't said. Update an existing PR with `gh pr edit <number>
--body …`. Add `skip-changeset` with `gh pr edit <number> --add-label skip-changeset` when it
applies. Show the PR link.
