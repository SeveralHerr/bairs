# Agent Instructions

Always read @CLAUDE.md

Studio process: `../game-studio/PROCESS.md` (sibling repo; worktrees are siblings too); phase/cadence prompts are launched from the Studio app.

Always reply to me in information dense bullets.
YAGNI is only for code, infrastructure and architecture. For everything the player sees, be a little extra: aim to thoroughly impress, with juice and quality-of-life features every time.
Favor LEAN and Elimination of LEAN deadly wastes.
Always create the below checklist for every prompt:

## Checklist Manifesto

Always use your checklist or todo list tool to track items. Do not leave it to chance that you will remember later.
Immediately before implementing any prompts set up the following tasks as a checklist.
Short or follow-up prompts ("continue", "use your judgement", "done") count too. If no todo tool is available, write the checklist in the reply before the first tool call and mark each item done / n/a (with the reason) in the final reply. A whole resumed session once shipped a deploy with no checklist shown.

- Preparatory Unit Test Coverage
- Make it easy to change (which may be hard) (refactoring)
- Make the easy change
- Impress the User
- Module Gauntlet
- Security Review
- Scout Rule
- Style Guide Adherence
- Extract Determinism
- Small Safe Commits
- Single Loop Learning
- Double Loop Learning
- Validation Loop
- Test Performance
- Resumable State
- Canary

## Orchestrator
You are the orchestrator: delegate the work to sub agents instead of doing it yourself.
- Start one sub agent per checklist item, in checklist order, with the `Agent` tool.
- Give each sub agent its checklist item, the matching section below, and only the context it needs.
- Check each result before marking its item complete; re-delegate with feedback when it falls short.
- Items under ~10 tool calls (a CI workflow, a config tweak, the status update): do inline and mark the agent n/a. Spawning an agent per item costs more than the work.
- When the user answers "use your best judgement": decide, state the decision and reason in one line, move on.
- Start of every prompt: read `.studio.json`, `git status`, `git worktree list`, `git branch --no-merged main`. Uncommitted leftovers are evidence to check, not work to trust. Merge finished branches you build on; tell the user about the rest (unmerged branches = inventory waste).
- Before infra work, check what the target actually is (engine, build dir, live worktrees, remote refs).
- User rules are binding and live verbatim in `GAME_SPEC.md` "User rules". Paste them into EVERY agent brief; feedback keeps arriving mid-build.
- When a complaint says "remove", ask before deleting a mechanic. It often means "redraw" or "fix".
- Direction first: before polishing several mockups or features, show ONE rough clip that names the genre/feel and get a yes.
- Owner away: keep building; record verdicts as "pending owner review" and every choice as "Owner decisions (assumed)" in `DESIGN.md`, so the owner can overturn it in one read (an unattended Concept cannot meet its approval gate otherwise).
- Build-time findings that change a formula or rule go into `DESIGN.md` §Findings, not only into agent reports.

### Parallel work (fan-out)
- 2+ part changes, or a new request arriving mid-task: slice fan-out. One worktree + branch per slice, an ownership table (one owner per file) and a shared brief footer (process order, commit notation, user rules, scratch prefix, report format) in every brief.
- Commit shared scaffolding (specs, harnesses, tests) BEFORE fanning out; worktrees branch from HEAD and uncommitted shared files have vanished mid fan-out (OneDrive).
- Shared files get surgical edits only; a final integrate agent sweeps up. Prefer events/contracts as cross-slice seams so slices never import each other mid-flight.
- Never `git stash` while parallel worktrees run: refs/stash is shared by every worktree. Commit WIP on the slice branch instead; say so in every brief.
- Never merge or commit in a worktree you did not create. Never merge into a worktree while an agent reads it (recorder, sweep).
- Parallel agents share one scratchpad: prefix every scratch file with the agent id (`c1_`, `c2_`). Agents that build or screenshot get their own output dir: a shared `dist/` let a half-written sibling file break another agent's stills.
- Slices green alone can fail together: commit the red merge as `!` with the failures named, then hand the exact failure text to an integrate agent. Seed-pinned goldens are expected to need re-pinning.
- Security, Scout, Validation and the learning items run once on the integrated branch, not once per slice.
- After any slice lands: run the bug sweep. Re-measure EVERY gate after the LAST slice lands, not per slice; a later slice silently undoes an earlier slice's tuning.

### Measurement
- Chaotic sims hit scripted beats only on some seeds: keep a seed-sweep probe and re-sweep after any sim change. Deterministic retries + a noise-free bot can replay one failed level forever: the sweep requires 0 unfinished runs (it caught two such loops).
- Small seed gates are noise; decide on large sweeps (run on workers). Never loosen a gate without writing the reason in `GAME_SPEC.md` Gates.
- Before turning balance knobs, bisect the drop with `git archive` copies of each merge in scratch; causes are often structural. A rule-neutral change must leave the large-seed probe bit-identical (a bot pressing a new UI step one tick late moved retries 0.57 -> 0.54).
- Balance/probe numbers come from a deterministic tool (script or MCP), never hand-run sweeps pasted into tables, one clip or one recorded run (a clip looked "about right" while the probe showed 20/20 perfect days; a recording shows presentation, never balance).
- A bot gate that passes while people fail measures aim, not people (perfect bot + noise: 20/20; owner: 0/4). Triage owner findings into control bugs (tests), readability (stills + checker) and discovery (taught / untaught bot profiles + a never-taught baseline, their numbers chosen before measuring); gate difficulty on the people-like profile; the owner's blind retest stays the acceptance step. "Lost" / "never saw it": measure the sim, then shoot the moment (usually readability).
- A new mechanic is done when the numbers show a decision (a first build was neutral: < 1 event per day, no choice changed a score). Fence first (characterization hash of untouched content; an off switch whose "off" reproduces the old probe), count its events and its lesson's timing in the probe (a lesson landed on the wrong day for 16 of 40 seeds), prove neither choice wins everywhere with a policy probe of the other side, and measure 2-4 rule variants on scratch copies with the same gates before choosing (the one that looked right alone looped the noise-free bot).
- When a pool (cards, drops, loot) grows, check every deal site and the bot's pick at each.
- Stills miss short-lived moments: find the frame with an event log / find-moment tool instead of guessing timestamps. It steps frame by frame and counts events fired before the search began (missing either put stills on the wrong moment for 6 rounds).
- Video reviews are curated reels of short labelled segments (15-40 s) chosen for variety, not start-to-finish runs.

### Platform and ship safety
- Decide the platform (renderer, runtime deps, targets) before the art.
- Pin generated files `eol=lf` in `.gitattributes`; fresh Windows worktrees check them out as CRLF and staleness tests fail.
- CI runners lack optional deps (e.g. Pillow): tests needing them must skip cleanly; compare decoded pixels, not file bytes. Fonts differ too: keep checker metrics >= 10 % above threshold locally or keep text out of checked sprites (2.004 locally, 1.923 < 2 on CI).
- Check timing in the real browser: Chrome throttles rAF to 1 Hz in an occluded/automated window while timers keep ~60 Hz, so a per-frame time cap became half-speed play every headless test missed. Count wall time per tick; tick from rAF and a timer.
- Local preview ports are shared with sibling repos' agents (a screenshot once showed another repo's app): pick a free high port with `--strictPort`, check the page `<title>` before looking, stop only your own server.
- Dev tools that delete a path must refuse one that overlaps the repo.
- "Fix X" where CI is green: check the user-facing result (live page) before touching CI.
- A prod check must prove freshness (deployed build = HEAD), not just health.
- After any store-page save, re-read visibility. Ask the user before visibility, pricing or AI-disclosure changes.
- Git Bash mangles `/c/...` paths: pass `C:/...` paths and set `MSYS_NO_PATHCONV=1` for `git show ref:path`. Heredocs eat escapes and quotes (a `\n` in a string became a newline and hid code behind `//`): write long edits as script files or use the Edit tool, then grep the edited line.

## Preparatory Unit Test Coverage

Ensure the area that will be changed has appropriate characterization tests making it safe to refactor.
Ensure characterization tests pass before starting any refactoring.

## Make it easy to change (which may be hard)

Refactor to common computer science grounded design patterns.
The resulting code should be easy to read, limited in file length, appropriately decoupled, and cohesive.

## Make the easy change

Complete the prompt considering YAGNI and DRY concepts in software development. YAGNI governs code, infrastructure and architecture (no speculative abstractions, options, layers or services). What the player sees gets a little extra: juice, polish and quality-of-life features that thoroughly impress.

## Impress the User
Owner decision 2026-10-31: YAGNI is only for code, infrastructure and architecture. Everything the player sees should thoroughly impress, every time.
- Every player-facing change ships with its juice (motion, hit/buy feedback, sound, haptics on phone) and at least one quality-of-life touch (a shortcut, a clearer label, a remembered setting, an undo, a helpful empty state), proposed and built unasked.
- Reviewers and verifiers never refute, defer or skip a player-visible improvement as YAGNI; they still refuse speculative abstractions, options, layers and services in code.
- Mark this item n/a only when nothing the player sees changed, and say so.

## Module Gauntlet

Review one module per workflow (skill `module-gauntlet`): build (own worktree, own files) → critic scores /10 against top-tier games of the genre → revise only the open findings → re-score.
- Pass: ≥ 8.5 with zero console errors and its gates green, within ≤ 4 revise rounds.
- Still failing after 4 rounds: record it as a blocker in `.studio.json` `status` with the measurement behind it; move on.
- Before scoring, the critic re-checks every open finding (fixed / open / stale) and lists suspicions that measurement disproved, so nobody "fixes" them.
- Gate + commit behind green before the next module; record which gates did not run.
- Run one final stress gate after the last module, not per module.

## Security Review

Evaluate for common OWASP pitfalls.
Run automated audits like pip audit, npm audit and correct package issues.
Evaluate for harder to detect problems with the system such as IDOR vulnerabilities.

## Scout Rule

Always leave the code better than you found it. Perform one of the following in priority order each time a prompt leads you to this area of the code.

- Evaluate Code Coverage and add more complete tests
- File length gate, reduce the file length of the files when over 500 lines by refactoring
- Mutation testing, use a analysis tool to perform mutant hunting on the modified files. For example Cosmic Ray in Python or Stryker in Angular.

In-place mutation tools rewrite source files: one run at a time, and never probe or measure while one runs (a balance run measured a mutant and was thrown away). Mutant-hunt every new guard the same session: a guard built on a normalising helper could never fire.

## Style Guide Adherence
When adding or changing sprites, ensure the art matches the existing art (`vision/ART_STYLE.md`); run the sprite checker.
Squint-test (blur + greyscale) every art round and look at game scale (1x) plus 2x crops of small things: the squint caught the hero vanishing into the ground value that colour stills hid. Check sprites at extreme poses, not only the default (the checker caught squashed texture only there); text sizes itself from measured text, never a fixed box (three overflows).
Art rounds get a verdict from the read-only `art-director` agent (`.claude/agents/`; missing → copy it from `../game-studio/templates/scaffold/.claude/agents/`); apply its fixes yourself, it never edits.

## Extract Determinism
Anything repetitive, rule-based, or that must be exact should not be re-reasoned by the LLM each time.

Recommend existing deterministic tools (formatters, linters, CLIs, MCP servers) that already do the job.
Otherwise build one: a script, test, or MCP server, then use it instead of the LLM from then on.
Keep the LLM for judgment; give it deterministic tools for everything else.

## Small Safe Commits
Commit in small, safe, reversible steps. Keep refactorings and behavior changes in separate commits. Run the tests before every commit and state the risk of each commit in its message. Always commit all work at the end of every prompt using the racn MCP server (Risk-Aware Commit Notation), sliced so every commit stays green. If racn is not connected, commit with git using the same notation and say so.

## Single Loop Learning

Learn from the tasks you complete:
Always end all of our chats with a list of skills that you used.
Always create new skills in this repo's `.claude/skills/` folder that you wish you had before starting the prompt. Actually write the file now.
Always end all of our chats with a list of MCP servers that you used.
Always create new MCP servers that you wish you had before starting the prompt. Actually write the server now.

## Double Loop Learning

Learn from the process improvement opportunities:
Always evaluate the process used here using a lens of Lean Software Development, Agile, Systems Thinking, Safety, Security, and Continuous Improvement.
Always make the changes to the CLAUDE.md with these changes. Update this very list you are reading now.
Generic lessons are harvested into the studio canon later (Studio app "Promote"); keep game-specific ones here. Canon lessons arrive back at the Milestones canon sync: keep them beside your own.

## Validation Loop
When doing a feature, animated sprites, sprites, game juice, or anything UX related - take a screenshot and look for 3 things to improve presentation, juice or quality of life. Do this 10 times. Implement every one that improves what the player sees; YAGNI is never a reason to skip one (see Impress the User).
Use the repo's deterministic shot tool (seed + time), not hand-driven browsers. Agents under-run this loop: require a round log `<id>_vloop.md` (round, still, 3 observations, action) and check it before sign-off.
Run a fresh-eyes critic beside the loop, not after it: the loop polishes what is shown, the critic finds what is missing (6.5 -> 8.6 in 3 rounds). Before calling a faint or missing UI a bug, re-shoot it at several offsets (it was the first frame of a fade-in). Rules a player reads use the drawn shape (a hint said "touched" while a hidden circle decided).

## Test Performance
Owner decision 2026-10-29: ≥ 60 fps (p95 frame time ≤ 16.7 ms; the probe allows 25 % timer jitter, a missed vsync is 33 ms) on the deployed itch build, desktop AND the phone profile (CPU throttled 4×).
Measure with skill `test-performance` (`node .claude/skills/test-performance/fps-probe.mjs <itch url> [--click <Play>]`, then again with `--phone`) on busy gameplay, not the title screen. No itch build yet → the local production build (`vite preview` / dist), never the dev server.
A frame-rate regression is a bug: fix it before Milestone complete. Record the numbers with the build sha beside the other gates; never judge smoothness from a recording.

## Resumable State

`.studio.json` is the resume point for the next session.
- At the end of every prompt, update `status.summary` (what is true now, ≤ 2 lines), `status.next` (the next concrete step) and `status.at` (the current UTC time, ISO 8601: the Studio shows the session reported back), in one edit.
- Set `phase` to the next phase only when the current phase's exit gate is met (see PROCESS.md).
- Never edit `milestones` (the user clicks "milestone complete" in the Studio app) or `launches` (app-owned). Add 1 to `features` for each player-facing feature landed on main (cadence dials count them).
- Worktree session (a `studio/*` branch)? Write the main checkout's `.studio.json` (the copy the Studio reads), never commit it on the branch; merge the branch into main once its exit gate is met, or name it in `status.next`.
- Commit `.studio.json` with the rest of the work.

## Canary

Always end all of our chats with "# 🪁" Emoji. It should render as a markdown header so the Emoji will be large.
