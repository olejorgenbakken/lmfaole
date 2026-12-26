---
name: lmfaole-review
description: Use after a change to this repository is written and before it is pushed, and when asked to review one - runs what the machine checks, then a checklist the machine cannot: whether the change went where it belongs, whether shared setup was copied, what was stored and why, addresses and routes, sources and secrets, tests, comments and language, and whether the documents and the commit message were kept in step. Reports findings with where and what to change.
---

# Review a change against this repository's rules

Report **findings with where and what to change**. Do not say «looks good»; say what you checked. Fix what is a clear violation of a
rule, and ask about what is a judgement call rather than deciding it yourself.

This skill reviews a change against *this repository's* decisions. Correctness bugs are `/code-review`; anything a person reads or
looks at is **designsystem-review**, against the floor/reflex/finish tiers of **lmfaole-taste**. Run those too, not instead.

## 1. Know what you are reviewing

```sh
git status
git diff                      # or: git diff main...HEAD, git show <sha>
```

Then read the spec the change was made against (**lmfaole-design**). **A review without a goal is only a taste test.** If there is no
spec, reconstruct the goal in one sentence and say so, so the owner can correct it.

## 2. Run what the machine checks

```sh
npm run check                 # lint, typecheck, every workspace's tests, the design system's skills
npm run build -w <workspace>  # what changed
npm run format:check          # formatting, if the change is large or new files were added
```

A failing check is the first finding, and it is not reviewed around. Note which of these you actually ran; say so where you could not
(no Docker for the visual tests).

## 3. The checklist

**Goal and scope**
- Does the change do what the spec said, and only that? Anything extra is a finding, however small: it belongs in its own commit.
- Is anything in the spec missing or quietly dropped? Say which.
- Is there dead work - a flag no one sets, a fallback for something that cannot happen, an abstraction with one user?

**Where it went** (**lmfaole-design**)
- Is anything here that two workspaces now each have? It belongs in `packages/web` or `packages/worker`.
- Does a shared package branch on an app's name, or carry something only one app wants that no other could? That is a prop, an option
  or a slot, or it stays in the app.
- Did a change to `packages/web` or `packages/worker` get checked against every app or job that uses it, not only its own tests?
- Is there a `className`, `style` or stylesheet in an app? That is the design system's job (**designsystem-ui**).

**Data**
- Is anything stored that the source can give again, or that can be computed? Take it out.
- Is every new column read by something? Is every table narrow, with a comment saying what one row is and why its key is its key?
- Does an app only ever `SELECT` - no write, no migration? Are columns named one by one rather than `SELECT *`?
- Is there a test against the real migration (`migratedSqlite`, `sqliteD1`), not a hand-written fixture?
- What does the page show when the data is not there? Is that the spec's answer, and is it tested?
- Does any of the owner's private data, or an e-mail address, money, health or a home address, reach a public page?

**Addresses and Vercel**
- One address per page: the `base`, the rewrites and headers in `vercel.json`, `apps/forside`'s proxy rewrite and
  `import.meta.env.BASE_URL` all saying the same, no hard-coded `/…`, no custom domain, nothing reaching into another app's path.
- `vercel.json` as the conventions say (the Astro framework, the base rewrite, the security headers); a cron only in
  `apps/jobs/vercel.json`, and no workflow that deploys (Vercel's Git integration does).
- An old address replaced by a 301, not by a page kept alive.

**Sources, limits and secrets**
- Does an app fetch an outside host during a page request? It must not: the source is copied into Supabase by a scheduled job and read
  there, or the page links out.
- Is a scheduled run's call count and duration still true, and inside the function's `maxDuration`? The comment that states it must be
  updated with the change.
- Any secret, key or token in the diff, in a test, in a log line, or in a comment? Any `.env` or `*.json` of credentials
  staged? Stop and say so before anything is pushed.
- Is a new setting listed where that workspace lists its settings, and nowhere else?

**Dependencies**
- A new or changed range: the same in every workspace that names it, and at least seven days old.
- Does `packages/worker` still have no run-time dependency but the platform's own?

**Tests**
- Is the new logic a pure function its test calls directly, with fetch and the database passed in?
- Is the test next to what it tests, run by `node --test`?
- Is a rule that should hold for the next change too in a shared test (`scripts/conventions.test.ts`, `packages/web/src/apps.test.ts`)
  rather than only in this change's own?
- Did a line get added to `KNOWN` in `scripts/conventions.test.ts`? That needs the owner's say-so and a reason; it is never a way to
  make a check pass.

**Words and comments**
- Comments in English, saying *why*. Is there a comment that only restates the code, or one that names this task, a ticket or a
  reviewer? Out.
- Everything on screen in Norwegian bokmål (**designsystem-content**).
- Does a file-top comment still describe the file after the change?

**Documents, kept in step**
- A new rule in the workspace's `AGENTS.md`; a new app, job, script or command in the root `README.md`'s table and the workspace's
  `README.md`.
- Does any document now say something the code no longer does? A stale rule is worse than none.
- The commit message: `<workspace or area>: <what changed>`, one line, saying why where it is not obvious. It is the only record of this
  decision a reader will find later.

## 4. Ask, do not guess

Where the checklist turns up a judgement call, ask rather than deciding quietly - and ask with the options:

- A rule that was bent: was that meant, and should the rule change, or the code?
- Data kept that a source could give again: is there a reason the source cannot be asked?
- A `KNOWN` line, a widened CSP, a new binding, a new dependency: each is a decision, not a detail.
- Scope that grew: should the extra part be its own commit, or come out?

## 5. Report

Group the findings and lead with what would break or mislead. For each: the file and line, what the rule is, and what to change. Then,
plainly, whether the change is ready to push - and, if it is, what will have been checked when it is.
