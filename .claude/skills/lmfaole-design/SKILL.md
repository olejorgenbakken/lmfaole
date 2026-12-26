---
name: lmfaole-design
description: Use when a change to this repository is asked for and before any of it is written - to research what is already there, ask the questions that make the goal unambiguous, and write the spec the work is then done against. Covers which workspace a change belongs in, what is shared, where data lives (a Supabase schema, Supabase Storage, or nowhere), addresses and routes, sources, schedules, the plans' limits, and what is deliberately not built.
---

# Design a change to this repository

**Nothing is written before the goal is clear.** A prompt names a wish; a spec names the change. The work of this skill is to turn one
into the other: read what is already there, ask what the repository cannot answer, write the spec down, and only then build it
(**lmfaole-implement**).

This is not ceremony. Every rule below was once a decision, and a change made without knowing which decision it touches is the
expensive kind: a copy of shared setup, a column no one reads, a second address for the same page, a cron on the wrong job.

## 1. Research first; never ask what the repository answers

A question whose answer is checked in is a question that wastes the owner's time and signals you did not look. Before asking anything,
read, in this order:

| Read | For |
| --- | --- |
| `AGENTS.md` at the root | The five rules the whole repository keeps to |
| `README.md` at the root | Every app, job and package, its address, and how work is run |
| The workspace's own `AGENTS.md` and `README.md` | Its rules; they beat the general ones |
| `packages/web/src/apps.test.ts`, `scripts/conventions.test.ts` | What an app's `vercel.json` and workflow must say, and what is machine-enforced across workspaces |
| `scripts/conventions.test.ts`'s `KNOWN` | What does not keep to the conventions yet, and why |
| `packages/web/src/*.ts`, `packages/worker/src/*.ts` | What is already shared, so it is not written twice |
| `git log -- <path>` | Why the code is as it is; the commit messages are this repository's record of its decisions |

Then say, in a sentence or two, what you found and what it means for the request. That sentence is often enough for the owner to
correct the whole direction before a line is written.

## 2. Ask until the goal is unambiguous

Ask **many** questions, and ask them early; a wrong assumption found after the code is written costs more than any number of
questions. Ask them in one batch where you can, each with the repository's own options as the choices and your recommendation first
(`AskUserQuestion`), because a question with real options is answered in a second and an open one is answered in a paragraph.

The questions worth asking here, by what they settle:

**What and why**
- What should a person be able to do, or see, that they cannot now? Name it as the reader would.
- What is the request *not*? Name the nearest thing you are deliberately leaving out, so scope cannot creep silently.
- Is this one change or several commits on `main`? A change too big for one commit is several, each of which builds and passes.

**Where it belongs**
- Which workspace? A page of an app, a new app (`npm run new-app`), a job in `apps/jobs`, or something two of them share?
- Would two workspaces otherwise each have this? Then it belongs in `packages/web` (an Astro app's setup) or `packages/worker` (a
  job's), and the change is made there, never copied. Ask if it is really the same thing in both, or two things that look alike.
- Is it the design system's? Markup that no component fits becomes a component (**designsystem-components**), not a `className`.

**Data**
- Can the source give it again? Then it is not stored. Can it be computed? Then it is not stored.
- Of what stays: records → **Supabase** (narrow tables, only the columns that are read), files → Supabase Storage, small state → a
  `state` table. Which schema of the one shared project (`site`, `music`, `watching`, `gameplay`, `jobs`; the inventory is in
  `public`)? The project is free tier: 500 MB for everything, pausing after about a week without activity, no automatic backups —
  does the change fit, or is it the one that needs a second project or Pro (the root README)?
- Which columns will actually be read? Name them. A column nothing reads is not added.
- Is any of it the owner's private data, or an e-mail address, money, health or a home address? Those never reach a public page.
- What does the page show while the data is not there (no migration, no import, the database down)? Every reader has an answer to this:
  the checked-in snapshot (`apps/cv`), the checked-in words (`apps/forside`), or no section at all.

**Addresses**
- What address does a person type? Every app is a path of `lmfaole.party` and nothing else: one `base`, its `vercel.json` rewrites and
  headers saying the same, `apps/forside`'s rewrites proxying the path to its Vercel project, no custom domain and no second address
  (the project's own `*.vercel.app` address is not one a person is sent to).
- Does anything else already take that path? `npm run new-app` refuses a name that collides; for a page, check the app's `src/pages`.
- Is an old address being replaced? Then it is a 301 in the app's moved paths, never a page kept alive.

**Sources and time**
- Does it fetch something outside during a page request? A scheduled job copies the source into Supabase and the app reads it there,
  or the page links out to it.
- Does it need to run on its own? Then it is a job in `apps/jobs` with a cron in its `vercel.json`. Sub-daily cron needs Vercel Pro;
  on Hobby the same functions are called from GitHub Actions (the jobs' README).
- How many calls does one run take, and how long does it run? Say the number; the function's `maxDuration` is the ceiling.

**Done**
- What will be checked before it is called done: which `npm` scripts, and what will be looked at in a browser (`npm run preview`, or the Vercel preview deployment)?
- Does a reader see it? Then **designsystem-ux** decides the structure before anything is built, and **designsystem-review** runs before
  it is called done.

Ask a question again, later, when the answer turns out to decide more than it seemed to. And when an answer surprises you, say so and
ask the follow-up; the surprise is usually a rule no one wrote down yet.

## 3. Write the spec

Short, concrete, in the session before the code. A spec is this, and no more:

1. **The goal**, in the reader's words, one sentence.
2. **What is out of scope**, named.
3. **The decisions**: workspace, where data lives and which columns, address and routes, sources and schedule, what is shown when the
   data is missing - each with the one-line reason it was decided that way.
4. **The files** that will change or be made, by path.
5. **Done means**: the checks that pass, what is looked at by eye, and what goes into which `README.md` / `AGENTS.md`.

Get it confirmed. Where the change is more than a commit or two, this is a plan (`EnterPlanMode`), not prose in a message.

**Where it then lives.** This repository keeps no spec files: nothing that can be derived is stored, and a spec that outlives its
change rots. What survives a change belongs in the repository's own documents, in the same commit:

| The lasting thing | Where it goes |
| --- | --- |
| A rule for whoever works here next | The workspace's `AGENTS.md` |
| What a thing is, its address, how it is run | The workspace's `README.md`, and the root `README.md`'s table |
| Why the code is as it is | A comment in the code that says *why*, never what |
| What changed and why, this time | The commit message (`<workspace>: <what changed>`) |
| A rule a machine can keep | A test - `scripts/conventions.test.ts` and its neighbours are the house's own |

## 4. Where the pieces go

| It is | It lives in | Known by |
| --- | --- | --- |
| A page a person reads | `apps/<app>/src/pages`, built from the design system | `designsystem-ux` |
| A whole new place on the site | `npm run new-app -- <name>`, then its row in the root `README.md` | this skill, `lmfaole-implement` |
| Something every Astro app does | `packages/web` (`@lmfaole/web`) | its `AGENTS.md` |
| Something every job does | `packages/worker` (`@lmfaole/worker`) | its `AGENTS.md` |
| Work on a schedule, or a source copied into Supabase | a job in `apps/jobs` + a cron in its `vercel.json` | `lmfaole-implement` |
| Showing what an outside host has | a job that copies it into Supabase, read by the app; or a link out | `lmfaole-implement` |
| A schema more than one thing uses | `packages/db/<schema>/migrations-pg` | `packages/db/README.md` |
| Markup no component fits | `packages/designsystem` | `designsystem-components` |

## 5. What is deliberately not built

Say so, rather than building it, when a request implies:

- **A second address for something.** One page, one address. No custom domain, no `www.`, no sending a person to a `*.vercel.app` address.
- **A second scheduler.** One cron per job in `apps/jobs/vercel.json`; nothing else starts a job on a schedule.
- **Storing what a source can give again, or what can be computed.** Registry data and pictures are fetched, not kept.
- **A login, a session, a cookie that is read on the server.** The pages are the same for every visitor, which is what lets them be kept
  in a shared cache; a cookie read on the server takes that away.
- **A branch on an app's name inside a shared package.** That is a prop, an option or a slot - or it stays in the app.
- **A dependency younger than seven days.** The owner's npm has `min-release-age=7`.
- **A Vercel project, Supabase schema or bucket with no owner in this repository.** What runs where is written here (`vercel.json`,
  migrations, the root README's table); a resource nothing here names is not created, and one kept on purpose is named with its reason.
- **A line in `KNOWN` in `scripts/conventions.test.ts`** to make a check pass. That list is what has not been fixed yet, each with why;
  it grows only with the owner's say-so.

When the right answer is «this should not be built», say that with the reason, and stop. That is a finished piece of work.

## 6. Then

Hand the spec to **lmfaole-implement**. Anything a person sees goes through **lmfaole-taste** and **designsystem-ux** first and
**designsystem-review** last. **lmfaole-review** checks the result against the spec and these rules before it is pushed.
