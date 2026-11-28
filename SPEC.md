# Lifting Log — Design Spec

> What the app does now, and why: the source of truth for its behavior. Anything built traces back to a section here; behavior it doesn't cover is asked about before it's built (CLAUDE.md). Open questions and ideas are GitHub issues (§9).

---

## 1. Problem

Hand-typed workout notes (e.g. in Apple Notes) record what happened but don't tell me what to do next. Working out next week's weights means scrolling back, comparing, and guessing — and RPE / targets usually never get written down at all.

**The app is an intelligent logger:** I log my sets in the gym, and it uses my own history to suggest next session's weights and reps. "Intelligent" means a deterministic progression algorithm — **no LLM/AI service**.

## 2. Platform & architecture

- **PWA** (installable web app, added to the iPhone home screen). No App Store.
- **React + TypeScript**, built with **Vite**.
- **Local-first data** in the browser's IndexedDB, via **Dexie**: the app reads and writes on the device, so it works offline. Data is also to be kept in a server database (Cloudflare D1), synced in the background: under way in #64. Until that ships, data leaves the device only through a backup the user exports.
- **Offline-capable** (service worker via `vite-plugin-pwa`) — gym signal is unreliable.
- **Free static hosting** on Cloudflare (ARCHITECTURE.md, "Hosting and security").
- **Pounds only.**
- **Backup:** export downloads `logtelligent-YYYY-MM-DD.json` (program + all sessions, with a format version); **import** restores a backup file, replacing all data after a confirm.
- **Progression engine is pure TypeScript**, unit-tested in isolation (CLAUDE.md, "Architecture rules").

## 3. Non-goals

Not part of the app; adding one is a scoping decision for the owner:

- Rest timer (rest is self-judged).
- Push notifications / reminders.
- Apple Watch or Apple Health integration.
- LLM / AI coaching.
- Native iOS app or App Store distribution.
- Logging warm-up sets.
- Visual polish beyond "clear and fast to use one-handed."

## 4. Screens and UI conventions

- Three tabs: **Today** (the next session, or the one in progress), **History** (§5.3) and **Program** (§5.1, §5.5, §5.6, backup).
- Built for one hand on a phone: every tap target is at least 44 px, and no screen scrolls sideways or clips a button label at 375 px or 320 px wide.
- The weight and reps inputs use a large text size. A logged-set row's text ("Set 1 · 225 × 5") is centred vertically in its row.
- Confirms for destructive or unusual actions are the browser's native `confirm()`, so their buttons are OK and Cancel.

## 5. Core user flows

### 5.1 Set up a program
1. Create training days in rotation order (e.g. Upper A, Lower A, Upper B, Lower B for a ULRUL split).
2. Add exercises to each day, in order, from the exercise bank or as custom exercises.
3. Configure each exercise (§6.1).
4. Enter each exercise's starting numbers (below).

Each day has a fixed set of exercises, and the same lift can appear twice on one day (a template's main lift and its volume work); each entry keeps its own scheme and per-exercise progression. In Today's list of exercises still missing starting numbers, an exercise whose day holds its lift twice is tagged with its scheme if not Adaptive, else its tier ("Back Squat (Waves)", "Back Squat (Accessory)"); if both tags would read the same, with its summary line. Upper A and Upper B use different exercises; swapping exercises within a day from week to week is discouraged, because it breaks tracking.

**The Program tab**, top to bottom: the effort scale card (§5.6); the templates (below) while there are no active days; the days and their exercises; the "Change your program" card (§5.5) while there are active days; backup. Each exercise shows one summary line, the same format everywhere ("Primary · 3 × 5–7 · Barbell", "Primary · Linear +5 lb · 3 × 5 · Barbell", "Primary · Waves +5 lb · Barbell"): a scheme other than Adaptive with its setting, equipment by its label, "per side" wherever it applies, and the effort target only on the Program tab and never for Linear or Waves. A Waves exercise shows no sets × reps, since its wave sets them (§6.11). A range with equal ends shows as one number.

**Exercise bank:** the exercises in `src/program/bank.ts`, built in (no network), text only. Each has a name, tier, equipment, default rep range, sets, unilateral, a one-line description, and a placeholder starting weight.
- "Add exercise" opens the bank grouped by body area (Chest, Back, Shoulders, Arms, Legs, Core), a display label only, not a muscle-group model. Groups start collapsed, with a count. Typing in the search box filters across all groups and opens every group with a match.
- **Search** matches the name and a few common nicknames per exercise (e.g. "RDL" → Romanian Deadlift, "OHP" → Overhead Press), ignoring case and punctuation; every word typed must match.
- **Custom…** covers anything not listed.
- **After picking,** the usual exercise form opens, prefilled with the bank's defaults, description and placeholder starting weight: review, enter starting numbers, Save. Bank and custom exercises share this flow. The defaults are copied into a normal, fully editable exercise; no link to the bank is stored. An exercise joining a lift with history copies some setup from it instead (§6.9).

**Starting numbers (seed):** no session can start until every exercise has them (a primary joining a lift with history is the exception, §6.9, and a Linear exercise can use another's, §6.10).
- **Primary lifts:** a weight × reps you could do confidently: hard, but you wouldn't fail. Prompt along the lines of: *"Enter a weight and reps you're confident you could do: hard, but you wouldn't fail."* It is recorded as a set at **RPE 7** and produces the seed e1RM (§6.4).
- **Accessory lifts:** a weight at the **bottom of the configured rep range**, e.g. *"What's a weight you can do 15 lateral raises (per side) with that would be hard, but achievable?"* It is recorded as weight × bottom-of-range reps at **RPE 8** (informational: accessories don't use e1RM). The first suggestion is that weight at the bottom of the range.
- **Linear exercises** (§6.10): a weight only, the first session's weight for the rep target.
- **Waves exercises** (§6.11): as for a primary, a weight × reps you could do confidently, recorded at RPE 7, whatever the tier.
- The seed is an estimate; if it's off, the progression rules correct it: at worst, one easy (or failed) week, and the next is accurate.
- The exercise form and the walkthrough (below) share one starting-numbers entry with this wording. The form shows a **placeholder** weight as a suggestion: the bank's, snapped down onto the exercise's typed loads. The walkthrough fills in a value instead, and only it offers stack quick picks.

**Templates:** three ship. A **4-day Upper/Lower**, built from bank exercises with their bank defaults:
- **Upper A:** Bench Press, Barbell Row, Dumbbell Shoulder Press, Lat Pulldown, Lateral Raise, Triceps Pushdown
- **Lower A:** Back Squat, Romanian Deadlift, Leg Press, Lying Leg Curl, Standing Calf Raise
- **Upper B:** Overhead Press, Pull-Up, Incline Dumbbell Press, Seated Cable Row, Dumbbell Curl, Face Pull
- **Lower B:** Deadlift, Bulgarian Split Squat, Leg Extension, Seated Leg Curl, Hanging Leg Raise

A **3-day Novice A/B**, Workout A and B alternated, every exercise a primary on Linear (§6.10) at 5–5, +5 lb (the deadlift +10 lb):
- **Workout A:** Back Squat 3 × 5, Bench Press 3 × 5, Deadlift 1 × 5
- **Workout B:** Back Squat 3 × 5, Overhead Press 3 × 5, Deadlift 1 × 5

A **4-day Main Lift + Volume (5/3/1-style)**, Boring But Big: each day's main lift is a primary on Waves (§6.11) at the increment shown, followed by the same lift, under the same name, as an Adaptive accessory at 5 × 10 (so it shares the lift's history, §6.9), then one accessory with its bank defaults:
- **Press:** Overhead Press (Waves +5 lb), Overhead Press 5 × 10, Lat Pulldown
- **Deadlift:** Deadlift (Waves +10 lb), Deadlift 5 × 10, Hanging Leg Raise
- **Bench:** Bench Press (Waves +5 lb), Bench Press 5 × 10, Seated Cable Row
- **Squat:** Back Squat (Waves +10 lb), Back Squat 5 × 10, Lying Leg Curl

Templates are offered while the program has no active days, with building your own as the alternative; switching from another program is "Change your program" first (§5.5). Applying one needs no confirm. It produces a normal, fully editable program, its days added after any archived ones; the effort scale is kept. Each template exercise joins the lift of the same name (§6.9). A template can set each exercise's sets, rep range, target RPE, tier and scheme with its settings, copied in when it's applied; anything it doesn't set is the bank's default. The same bank exercise can appear on several days with different settings.

**Guided starting-numbers walkthrough:** after picking a template, and from Today's seed gate for any program with exercises missing starting numbers. One screen per exercise still missing them; the seed gate's rules are unchanged.
- **Next** saves that exercise's starting numbers straight away. **Finish later** leaves; the seed gate resumes at the first exercise still missing numbers. There is no Back button (edit an exercise on the Program tab instead).
- **Pre-fill:** the lift's latest weight when it has history (§6.9), else the bank's placeholder weight for an exercise whose name matches a bank exercise, snapped down onto its stack; primaries also get the **top of their rep range** as reps, and Waves exercises 5 reps, whatever the tier (their rep range isn't used). Others start blank.
- **Weight stacks:** a cable or machine exercise without a stack asks for one on its screen, with quick picks (5 lb steps, 10 lb steps) or the gym's own list typed in. The last pick is offered first on the next cable/machine exercise. Stacks stay per exercise (§6.2).

**Rotation:**
- It contains **training days only**; rest days are not slots.
- The next day is the one after the last day logged, wrapping from the final day to the first (`(lastIndex + 1) % days.length`): after Lower B comes Upper A.
- **Days with no exercises are skipped** by the rotation and the Today screen.
- **If the last day logged has since been archived** (e.g. after changing programs), the rotation starts again at the first day.
- "The last day logged" is the latest finished session's day, even if all its sets were deleted afterwards; deleting a session moves the rotation back to the session before it (§5.4).
- One full pass through the rotation = one **week** (cycle). "Last week's numbers" means the previous pass.

### 5.2 Run a session (the main flow)
1. The app opens to the **next day in the rotation**, with the day's "Last time: …" note under its name (below).
2. I can choose a different day, but only after an explicit acknowledgement. Example: I did Lower A but forgot to log it; I can still log Upper B. A skipped day is simply not logged, and the rotation continues from the day I *did* log.
3. A **warm-up reminder banner** at the top of the session, dismissible for that session. It ramps to the day's first exercise at its suggested weight: *"Warm up for Bench Press (225): 5–10 min easy cardio, then ramp: 45 × 10, 110 × 5, 155 × 3, 190 × 1."* Ramp weights are the lightest load, then ~50%, ~70% and ~85% of the working weight, snapped down to available loads (duplicates dropped). With no working weight to ramp to (e.g. unweighted bodyweight), only the cardio line shows. Warm-up sets are not logged.
4. Each exercise shows its suggested weight and rep target. Exercises in a deload week are marked as such (§6.7), a Waves exercise in week 4 included (§6.11).
5. I log each working set. The next set **pre-fills** from the previous set's weight and reps (never its effort), so a repeat set is one tap. A Waves prescribed set pre-fills from that set's weight and rep target in the suggestion, the AMRAP set with its minimum reps.
6. When the last set of an exercise is entered, validation runs (§6.6) and any message is shown.
7. Finish the session (below), or discard it ("Discard this session? Its logged sets will be deleted."), which also discards its note.

**Sets:**
- **Set target:** the configured count, halved (rounded up) in a deload week (§6.7); a Waves exercise's is the wave's three sets (§6.11), week 4 included; a substitute's is the configured count. The exercise's header shows "2 of 3 sets", and "3 of 3 sets + 1 extra" with extras.
- Once the target is logged, the new-set form is hidden and **+ Add set** offers an extra set (below), for originals and substitutes alike.
- Logged sets stay editable (weight, reps, effort where it's asked) and deletable until the session is finished, and afterwards in the finished-session editor (§5.4).
- **Adaptive and Linear: one working weight** among the prescribed sets: changing one changes the others (§6.3). **Waves:** each prescribed set has its own weight, and changing one never changes another (§6.11). Effort is asked on an Adaptive or Linear primary's first set (§6.3, §6.10), and on a Waves exercise's AMRAP set (optional; none in week 4). A substitute follows its own rules, whatever the scheme of the exercise it replaces.
- **Deleting set 1 of a primary:** where set 1's effort is required (Adaptive), if the set that would become set 1 has no effort, the delete asks for one: that set opens in the form with effort required, and the delete and the effort are saved together; Cancel keeps set 1. Deleting a later set never asks.
- **Deleting a prescribed set of a Waves exercise:** the sets after it move up a place and keep their weights and effort. The AMRAP set is always the third prescribed set (§6.11), and the form for the missing set pre-fills from the plan for that place.
- **Deleting every prescribed set** of an exercise makes it "not done" for that session (no fail, no stack), as with a skip, even if extras are kept (the session can still finish).

**Extra sets** (beyond the prescribed ones):
- **Recorded, not counted:** shown in the session and in History, tagged "extra", but left out of validation (the floor rule and "range filled", §6.5–6.6) and of the e1RM. Only prescribed sets steer suggestions, so "sets are never added by progression" (§6.2) still holds. They're stored marked as extra, since the configured count can change later.
- **Own weight,** so an extra can be a lighter back-off set: changing a prescribed set's weight never changes an extra, and changing an extra changes only that extra.
- **No effort asked:** weight × reps only. An extra pre-fills from the set before it (without effort).
- **Extras stay extras:** deleting a prescribed set reopens the form for a prescribed set rather than promoting an extra.
- No limit beyond the backup's 100 sets per exercise. A substitute's extras are tagged the same way.

**Finishing:**
- **Short sessions:** finishing with fewer prescribed sets than the target asks for confirmation: "Only 2 of 3 sets logged. Finish anyway?" Only prescribed sets count, so 2 prescribed plus 1 extra out of 3 still asks "Only 2 of 3". With no note, it adds "(No note for next time.)"; with a note, or when no confirm shows, nothing changes. The session is then treated as normal: validation runs on the logged sets only, and a missing set is not a fail. (Leaving early or feeling unwell shouldn't count against progression.)
- Finishing saves each exercise's prescription (§6.8).

**Note for next time:**
- An optional note above Finish on every session. Plain text, up to 200 characters, with a counter near the limit; whitespace only counts as no note.
- It saves when the field is left (leaving the session screen, or the app going to the background, counts) and on Finish. Discarding a session discards its note. It's editable with the session (§5.4).
- **"Last time: …"** shows under the day's name on Today before starting, and at the top of the live session: the note from the last finished session of that same training day. If that one has none, nothing shows.
- History shows it on every exercise's row for that session.

**Exercise menu (⋯):** each exercise in a live session has a menu with **replace** and **delete**.
- **Replace** shows a notice along the lines of: *"This will be tracked as volume only and not used for estimates."* The substitute is a free-text name; its sets are logged as weight × reps (no effort asked), with no suggestion, floor rule or stacks, and with one working weight (§6.3). Sets already logged for the original that day (extras included) stay recorded, but the whole session is kept out of the original's progression (A6). They're shown tagged: "Logged before replacing: 225 × 5 @ 8 · 225 × 4 · Extra: 185 × 8".
- **Delete** skips the exercise **for today only**, discarding any sets logged for it today. The program is unchanged, and progression treats it as not done (no fail, no stack).
- **Undo:** while the session is open, a replaced exercise can be un-replaced (discarding the substitute's sets) and a skipped one restored. After Finish, both are read-only.
- **History:** a replaced session shows under the original exercise as "Replaced with …" with the substitute's sets, and no e1RM or chart point.

### 5.3 Review history
1. Pick a **lift** (exercises with the same name, §6.9).
2. See every finished session of that lift from every day, newest first, each tagged with its day: date, every set (weight × reps, effort where logged, §5.6), the extras on their own line ("Extra: 185 × 8 · 185 × 7"), the note (§5.2), and the estimated 1RM over time for primary lifts. Each row has **Edit** (§5.4). An exercise that has ever been logged in one session with another exercise of the lift has all its rows tagged after the day ("Squat · Waves"), worded as the tag in §5.1 from the exercise's current settings, so changing its tier or scheme rewords its past rows.

- **The picker** lists each lift once, under the first day it's on: **active lifts** grouped by day, then lifts with no active exercise that have history in an **"Archived"** group. Only finished sessions count as history, so an exercise archived mid-session appears once a finished session has it, never with "No sessions logged yet."
- **e1RM:** each point is **that session's e1RM** (from its first set alone, §6.4), not the running average. Deload sessions are listed and tagged but get no e1RM point. It's a **small line chart** (inline SVG, no chart library) above the session list, and shown on each session row. Sessions over 10 effective reps are drawn hollow on the chart, since they count toward the running e1RM only when nothing lower does (§6.4).
- A session whose sets were all deleted drops out of History (§5.4).

### 5.4 Edit a finished session
- **Any finished session** can be edited, however old: each History row's **Edit** opens that whole session, every exercise in it, with the same set list and set form as a live session. There's no new-set form, no ⋯ menu, no warm-up banner and no Finish; **Done** closes it. Each change saves as it's made.
- **What can change:** a set's weight, reps and effort; deleting a set (extras included); the note; deleting the whole session. Adding sets (extras too), and undoing a replace or skip, stay closed.
- **Same rules as a live session** (§5.2): set weights and where effort is asked, by scheme; set 1 of a primary keeps its effort; deleting every prescribed set makes the exercise "not done" (no fail, no stack).
- **Progression recomputes:** state is derived by replaying history (§6.6), so an edit recomputes everything after it, with no cut-off. The session's validation messages are judged against the sessions before it in **replay order**: by start time, then by id for sessions that started at the same moment. It's judged by its saved prescription (§6.8), which editing doesn't change.
- **Outcome messages:** each exercise's validation message shows whenever it has sets, not only when all its target sets are in, since the replay judged it however many there were.
- **Set counts:** a session with a saved prescription shows "2 of 3 sets" (the target halved for a deload week), as when live. One without (finished before v1.3.0) shows the sets logged, "3 sets" or "1 set + 2 extras", since today's program may differ from what was prescribed then.
- **Deleting the session:** from the editor, after a confirm that names the day and date and says every exercise's sets in it are deleted, not just the one whose History row was tapped. It's removed entirely, and the rotation continues from the session before it (§5.1).
- **Deleting the last set** asks whether to delete the whole session. No keeps it, empty: it drops out of History but still counts as that day's session for the rotation.

### 5.5 Change your program
Abandons the current program entirely, to pick a template or build your own.
- **Where:** with active days, a **"Change your program"** card at the bottom of the Program tab: the note *"Consistency beats novelty: most programs work if you stick with them."* and a **Change your program…** button. With no active days, the templates show instead, at the top (§5.1). There's no direct "replace with a template": switching to one is Change your program, then the template.
- **The confirm:** *"Change your program? Days with logged sessions are archived and their history kept; the rest are deleted."*, then the lifts with history among the active exercises (up to 3 names, then "and 4 more"): *"Bench Press, Back Squat and Deadlift keep their history for your next program."* ("keeps its" for one), then the open session, if any: with sets, *"Your open session (4 sets logged) will be discarded."* (it may have started on an earlier day), like losing unsaved progress; with none, *"Your open session has nothing logged yet, so it will be discarded."*
- **OK:** days with finished history are archived and their history kept, as with any delete (§6.1); the rest are deleted. Every open session is discarded; its sets aren't history, so they don't decide whether a day is archived. Same-named lifts pick their history up in the next program (§6.9). The rotation starts at the new program's first day (§5.1). The effort scale is kept.

### 5.6 Effort scales
The program has an **effort scale** that sets how effort is entered and shown. All three are stored as an **RPE number** (6–10), so the engine, logged sets and e1RM math (§6.4) are the same for each, and switching loses nothing.

| Scale | Input | Maps to RPE |
|---|---|---|
| **RPE** | A picker, half steps 6–10 | as entered |
| **Reps left** | "How many more reps could you have done?" 0 · 1 · 2 · 3 · 4+ | 10 · 9 · 8 · 7 · 6 |
| **Perceived effort** | 5 labeled buttons, stacked (the labels don't fit five across a phone): Easy · Moderate · Challenging · Very hard · Failed on the last rep | 6 · 7 · 8 · 9 · 10 |

- Chosen on a card at the top of the Program tab, with a one-line explanation that it estimates 1-rep maxes, which drive suggested weights. The card's description area is always as tall as the longest of the three descriptions, so switching scales doesn't move the rest of the tab.
- **Default for a new program: Reps left.** A program (or backup) with no stored scale means **RPE**.
- The scale sets the wording of the target-effort field (§6.1), the effort input in a session (§6.3) and how a set is shown. The seed prompt (§5.1) mentions no effort, so it's the same on every scale.
- **Showing a set:** RPE `225 × 4 @ 8`; Reps left `225 × 4 · 2 left`; Perceived effort `225 × 4 · Challenging`.
- **Values between a scale's buttons** (e.g. 8.5 in Reps left) show as the nearest label, **rounding toward harder** on a tie (8.5 → "1 left" / "Very hard"). Only the display rounds; the stored value is unchanged unless re-entered.
- **Switching** is allowed at any time, including during a session. Nothing stored changes; the pickers and labels re-render in the new scale.

## 6. Domain rules

The app hosts **progression schemes**: each turns an exercise's history into its next session (§8). A scheme belongs to a program exercise, defaulting to **Adaptive** (§6.3–6.7); **Linear** (§6.10) and **Waves** (§6.11) are the others. Exercise configuration (§6.1), load steps (§6.2), stored prescriptions (§6.8) and lifts (§6.9) are shared by every scheme; the parts of them that are Adaptive's alone are marked "Adaptive" in place.

### 6.1 Exercise configuration
Per exercise, set at program-setup time:

| Setting | Notes |
|---|---|
| Tier: **primary** or **accessory** | My call per exercise — "primary" means compound-like demands, not a fixed list of lifts |
| Rep range / intent | Configurable, never hard-coded |
| Number of working sets | |
| **Equipment type** | e.g. `barbell`, `dumbbell`, `cable`, `machine`, `bodyweight`. Supplies default load steps (§6.2) |
| **Progression profile** | How this exercise's load can change (§6.2) |
| Unilateral | Reps are always recorded **per side** (e.g. single-arm or alternating DB curls: 30×15 = 15 each side) |
| Target RPE (primary lifts) | First-set target, half steps, default 8; worded in the program's effort scale (§5.6) |
| **Progression scheme** | Adaptive (the default), Linear with its increment (§6.10) or Waves with its increment (§6.11). A Linear exercise has one Reps number (a range with equal ends) and no target RPE; a stored target is kept for switching back. Waves sets every set's reps, and its three sets, from the wave, so the configured rep range, set count and target RPE aren't used by it: its form shows the increment and hides them, keeping their stored values. Waves isn't offered for bodyweight equipment (the form offers Adaptive and Linear): choosing bodyweight on a Waves exercise moves it to Adaptive, and once the scheme is fixed, a Waves exercise isn't offered bodyweight equipment. Fixed once the exercise has a finished session: to change it, add the exercise again |
| Starting numbers (seed) | §5.1 |

**Not in the setup form:** the max relative jump, a fixed 10% for every exercise (§6.2).

**Editing the program:** any setting but the scheme can be changed at any time; progression replays history under the current settings, except that each finished session keeps its own saved rep range (§6.8). Deleting an exercise or day that has history **archives** it (hidden from the program, history kept); one with none is deleted outright.
- **History** here means finished sessions, plus the open session if it has sets for that exercise or day.
- **Removing the open session's day:** if the open session is on that day and has no sets, it's discarded along with the day, and the confirm says so. (Changing programs discards every open session, §5.5.)

**Bodyweight** exercises can only be **accessories**. Their loads are **added weight**: 0, 5, 10, 15… up to 200 lb (overridable). They use Adaptive or Linear, not Waves (§6.11). Adaptive: every jump from 0 exceeds 10%, so they progress by reps up to the rep ceiling, then add 5 lb.

**Dumbbell** weights are **per hand** (incline press 70 = 70 lb in each hand).

### 6.2 Progression profile (load steps)
A fixed pound increment doesn't work across exercises: +5 lb is under 2% on a 300 lb squat, but +2.5 lb is 20% on a 12.5 lb lateral raise. Each exercise needs its own description of how it progresses.

**Three layers, combined:**
1. **Equipment-type defaults** supply the available loads:
   - Barbell: 5 lb total jumps (2.5 lb plate per side), starting at a 45 lb empty bar, up to 1000 lb. A different bar uses the per-exercise override.
   - Dumbbell, per hand: 10, 12.5, 15, 17.5, 20, 22.5, then 25 to 150 lb in 5 lb steps.
   - Bodyweight: added weight, 0 to 200 lb in 5 lb steps (§6.1).
   - Cable / machine: a stack list I enter (e.g. …99, 110, 121…).
2. **Per-exercise override** of those loads for my gym's actual equipment (e.g. "this gym has 22.5s").
3. **Max relative jump** (≈ 10%) on top. Adaptive: if the next available load is a bigger jump than this, progress by **reps** instead of weight, extending the effective top of the rep range.

**Adaptive's rep extension** (the rest of this section):

**Rep ceiling:** the rep extension is capped at **120% of the top of the configured range, rounded up**: `ceil(top × 1.2)`. At the ceiling, the engine takes the next load step even if it exceeds the max relative jump, so lateral raises don't get stuck at sets of 25+ because the next dumbbell is a big relative jump.
- Examples: 3–5 → ceiling 6; 8–12 → 15 (14.4 rounded up); 15–20 → 24.
- A percentage, not a fixed "+5", because it scales with the range: +5 is huge on 3–5 and small on 15–20.

**Rep extension step:** when the range is filled but the next load is too big a jump, the effective top rises by **10% of the configured top, rounded up, minimum 1**: `Math.max(Math.ceil(top * 0.1), 1)`. When the new top is filled (same >50% rule), it rises again, capped at the ceiling.
- Examples: top 5 → step 1; top 7 → 1; top 12 → 2; top 20 → 2 (so 15–20 extends 20 → 22 → 24).

When the ceiling is filled, take the load step and reset to the bottom of the configured range.

**Consequence:** with standard dumbbells, *every* jump below ~70 lb exceeds 10% (15 → 17.5 is 16.7%; 20 → 22.5 is 12.5%; 25 → 30 is 20%), so light dumbbell accessories (and some cable ones) will effectively always progress via the rep ceiling. That's intended. A barbell primary's 5 lb jump is usually well under 10% (225 → 230 ≈ 2%), and a set far above the range (e.g. 12 reps on a 3–5 range) is handled by the e1RM: the new estimate raises next session's weight (§6.4).

**Sets are never added by progression.** The working-set count is fixed in configuration; progression changes only reps and load. (Extra sets are the lifter's and aren't counted, §5.2.)

### 6.3 Adaptive: primary lifts
- **Effort is asked on the first set only, and required there.** Only the first set's effort is ever used (§6.4); efforts already stored on later sets are kept and shown.
- **Effort is RPE in half steps from 6 to 10** (6, 6.5 … 10), entered in the program's effort scale (§5.6).
- **The first set is the source of truth** for progression: its weight, reps and RPE drive next session's suggestion.
- **All sets use one working weight** (extra sets aside, §5.2).
- Sets 2+ are recorded in full. They don't steer the progression math, but they **feed validation** (§6.6).

### 6.4 Adaptive: estimated 1RM (primary lifts)
- Each first set produces an **estimated 1RM (e1RM)**, adjusted for RPE: reps in reserve are added to the reps performed. Effective reps = `reps + (10 − RPE)`, so 225×7 @ RPE 7 (~3 in reserve) is estimated as a ~10-rep-max effort.
- **Formula:** the e1RM is the **average of Epley, Brzycki, and Lombardi**:
  - Epley `w × (1 + r/30)`
  - Brzycki `w × 36 / (37 − r)`
  - Lombardi `w × r^0.1`
  - These are three curve-fits of the same set, not independent measurements: their agreement is a sanity check, not added confidence.
- **Shared by the lift:** the running e1RM below is the lift's (§6.9), from the first sets of all its sessions on every day.
- **Lower-rep sessions first:** a session counts toward the running e1RM only if it was prescribed for **10 or fewer effective reps** (the top of its rep range plus the reps in reserve its target effort leaves, `max + (10 − target RPE)`; a Linear session's rep target, §6.10; a Waves session prescribes at most 5 reps and no reps in reserve, so it always counts, W38), unless none in the window were; then the higher-rep ones are used. Rep-max formulas are least reliable at high reps, and people differ in how many reps they manage at a given load.
  - **Judged by the prescription, not the reps done,** so a great day on a 6–8 range (9 reps @ 8) never drops out (I9). The range is the session's saved one (§6.8), else today's; the target RPE is today's (it isn't saved).
- **Running e1RM:** the average of the e1RMs from **up to the last 3 sessions within the last 4 weeks**.
  - Average over **however many sessions exist** (1, 2, or 3); divide by the actual count, never padding with 0 or a placeholder.
  - **Returning from a break** (no session in the 4-week window): use a **discounted e1RM from one past session** and show a note with the discount: "Returning from a break: estimate lowered 15%." The next real session then replaces it. Deload and replaced sessions are ignored throughout, as above.
    - **Which session:** the most recent one (any rep count), unless a lower-rep session (10 or fewer effective reps, as above) is **no more than 28 days older** than it; then the most recent such session. A lower-rep session estimates better, but not at the cost of a big gap in recency (I8, A13). The 28 days are measured from the most recent session, not from today.
    - **The discount** depends on the chosen session's age today: **28 to 55 days → 90%**, **56 to 83 days → 85%**, **84 days or more → 80%** (the floor) (A4, A14). The tiers are first guesses, to revisit after real use.
  - Layoff overshoot beyond that is caught by the fail/deload logic (§6.6).
- **No history yet:** a primary lift's first e1RM comes from its **setup seed** (§5.1): weight × reps treated as RPE 7. The seed is used **only until the lift's first real session** (on any day) and is **not** averaged into the running e1RM afterward, so a bad guess can't linger for three sessions.
- **Weight-selection rule:** the program stores **intent** (e.g. "3 sets, first set ~RPE 8, 3–5 reps") and the engine chooses the weight:
  1. Target reps = **midpoint of the rep range, rounded up** (3–5 → 4; 5–7 → 6). The midpoint leaves room on both sides: a good day lands above it, a bad day can still clear the floor.
  2. For each available load, predicted reps = reps to failure (the averaged formula, inverted numerically) − (10 − target RPE).
  3. Suggest the **heaviest available load whose predicted reps ≥ target reps**. If none does (only with a very low e1RM), suggest the lightest load.
  - Progress is implicit: if I get stronger, the e1RM and the chosen load rise; if not, the load holds.

### 6.5 Adaptive: accessory lifts
- Effort is not asked (accessories don't use e1RM, so it would be informational only). Efforts already stored are kept and shown.
- **All sets use one working weight**, as for primary lifts.
- Progression is **double progression**: work up through the rep range at a fixed weight; once the range is filled, move up one load step (§6.2) and drop back to the bottom of the range.
- **"Range filled": more than 50% of working sets reach the top of the range.** In practice: 2 sets → both; 3 sets → 2; 4 sets → 3.

### 6.6 Adaptive: validation, floor rule and fatigue stacks
Progression state (stacks, the last successful numbers, deloads, rep extensions) is never stored: it's derived by replaying each exercise's finished sessions, oldest first, under the rules below.

**Floor rule:** when the last set of an exercise is entered, check every working set against the **bottom of its rep range**. Any set below it = a **failed** session for that exercise. (Not a total-volume comparison: volume drops naturally when weight goes up and reps reset, so it would penalize successful progression.)

**Fatigue stacks:** each exercise carries its own count.
- A **failed** session adds **one stack** and **reverts** next session to the last successful numbers.
  Message: *"Failed to hit minimums, next week's weight will be lowered."*
  The suggestion card's note for a revert to a real past success: *"Last session missed the minimums, so the weight is back to your last successful numbers."* A revert to numbers never lifted (no successful session yet, below) never says "successful": *"Weight lowered one step."* when the weight dropped, the lightest-load note when it couldn't (below), and no note when it's the weight that failed (E4g).
- If the reverted session **succeeds**, the next session retries the heavier numbers that failed.
- If the reverted session **also fails**, that is a second stack.
- **A stack clears only on success at the heavier numbers that originally failed.** Success at the reverted weight does *not* clear it; otherwise alternating A-success / B-fail would loop forever without triggering a deload.
- **Two stacks on the same exercise** trigger a **deload** for that exercise (§6.7). Stacks never combine across exercises: one on bench plus one on lateral raises is not two.
- Stacks **reset to 0 after a deload**.
- **While an exercise has stacks > 0, the stack logic decides next session's numbers, not the e1RM rule:** `stacks > 0 ? stackState.nextNumbers : e1rmPick`, where `nextNumbers` is either the **revert** (last successful numbers) or the **retry** (the exact numbers that failed), not always "the previous weight."
- "Last successful numbers" = the weight and rep target of the most recent session for that exercise that passed the floor rule (for a primary lift, since its last deload, §6.7).
- **No successful session yet:** if a session fails before any has succeeded (e.g. an optimistic seed, or since a primary lift's deload), the stack is added as usual and the revert goes to **one load step below the failed weight** (accessories: at the bottom of the range). Those numbers then act as the reference numbers: reverts and deloads use them as they would the last successful numbers, though never lifted.
- **At the lightest load:** when the failed weight is already the exercise's lightest available load, or below it (e.g. a seed of 80 on a pulldown whose lightest load is 88), there's no step below: the next session stays at the lightest load, or moves up to it. The card says *"You're at the lightest load and still missing the minimums. Check this exercise's starting numbers, or add lighter loads."*, with an **Edit exercise** link that opens that exercise's form on the Program tab (D9, D10). Primary lifts and accessories alike.
- **Off-plan weight:** sessions are classified by the weight actually lifted. At or above the weight that failed counts as the **retry** (success clears the stack); below it counts as a revert-level session (success keeps the stack, a fail adds one).

Example:
| Week | Attempt | Result | Stacks after | Next week |
|---|---|---|---|---|
| 1 | Weight A | Hit top of range | 0 | Weight B (heavier) |
| 2 | Weight B | A later set below floor | 1 | Revert to A |
| 3 | Weight A | Success | 1 | Retry B |
| 4 | Weight B | Success | 0 | Progress normally from B |
| 3 (alt.) | Weight A | Fail | 2 | **Deload** |

**Scope: the floor rule and fatigue stacks apply to every exercise, primary and accessory.** Stacks are tracked **per exercise** (under review: #87, related exercises deloading together), so fatigue on an accessory can never stall or deload a primary lift (or any other exercise). What differs by tier is the deload itself (§6.7).

### 6.7 Adaptive: deload
Triggered per exercise when it reaches two fatigue stacks. Lasts **one week** (one pass through the rotation). Deload sessions are **excluded from e1RM and progression calculations** and **not subject to the floor rule**. Afterward, stacks are at 0.

**Primary lifts:**
- **Volume:** about half the working sets (rounded up).
- **Load:** about 10% lighter than the last successful weight, **snapped down** to an available load (§6.2). Target effort ~RPE 6. **Reps:** the last successful rep target (e.g. 225 × 4 → deload 2 × 4 @ 200). ("Intensity" in lifting means load relative to max, not perceived effort; halving it would be far too light.)
- **Afterward:** the weight comes from the **running e1RM** (§6.4), at the last successful rep target and the configured target RPE, snapped down to an available load, with no cap at the last successful weight. The failed sessions are in the e1RM window, so the lift steps back in proportion to how badly it was missed, with no fixed step. (With no e1RM at all, it resumes at the last successful numbers, with an accessory's notes, below.) Once these numbers are set, the pre-deload success no longer counts as the last successful numbers, so a fail before the next success reverts one load step below the failed weight (§6.6, E4c); a later fail reverts to that next success (E4e).
  - Rationale: deloads are triggered per lift, so the trigger can't tell general fatigue from a stall on that lift. Going back to the last successful load treats every deload as fatigue and can lead straight back into the same stall.

**Accessory lifts:**
- **Same load, about half the working sets (rounded up)**, at the last successful rep target, for one week. A 1-set exercise stays at 1 set (`ceil(0.5) = 1`).
- **Afterward:** resume at the last successful numbers, which a fail before the next success reverts to (E4d). The card's note: *"Deload done: back to your last successful numbers."*, or *"Resuming after the deload."* when the deload came before any success, so they're the reference numbers, never lifted (§6.6, E4f).
- Rationale: accessories are mostly volume work; a lighter-touch deload is enough.

Deload conventions vary between coaches and programs; these values are a sensible starting point, not settled science.

### 6.8 Stored prescriptions
- **What's saved:** each exercise's **rep range and set count**, on **Finish**, from the program's settings at that moment. Not the target RPE: the e1RM uses the effort logged, and §6.4's lower-rep filter deliberately judges past sessions by today's target RPE, so changing it re-judges them. Nor the tier or loads (the gym's equipment, not a prescription). An open session uses the current settings, so a range fixed mid-session applies to it. Editing a finished session doesn't change its prescription.
- **Judging:** the progression replay and the finished-session editor judge each session by its own rep range (Adaptive's floor rule, "range filled", rep ceiling and extension, §6.2–6.6). Sessions finished before v1.3.0 have none and use the exercise's current settings everywhere they're judged (History, Today and the finished-session editor alike), so a range change can still re-judge them, even when saved ones follow. The rep range is the only stored setting the replay reads; the set count is for display (§5.4).
- **Adaptive: a rep-range change is a fresh start:** when a session's range differs from the one before it, or the current range differs from the last session's, progression starts afresh from there. Fatigue stacks, the last successful numbers and any pending revert, retry or deload are cleared. Primary lifts go back to the e1RM rule (§6.4), which doesn't depend on the range; accessories restart at the bottom of the new range at the weight they'd have been suggested. A fail before the next success reverts one load step below, as with no success yet (§6.6). Examples H1–H5 (§7.H).

### 6.9 Lifts
Bench is bench, whether it's 3 × 3–5 on a heavy day or 3 × 12–15 on a light one.
- **A lift is a name:** exercises with the same name, ignoring case and punctuation (as the bank search compares names), are one lift, wherever they are in the program. Nothing extra is stored: sessions belong to the exercise, so renaming one ("Bench" → "Bench Press") brings its sessions into that lift, and renaming one to something new ("Paused Bench") makes it a lift of its own, with its sessions.
- **Whatever the equipment:** a custom dumbbell "Bench Press" shares its e1RM with a barbell one; to keep them apart, name them differently ("DB Bench Press"). Bank and template additions copy the lift's equipment, so they match.
- **Shared:** History (§5.3) and the running e1RM, with lower-rep sessions first (§6.4). Adaptive's primaries pick their weight from it; Linear's and Waves' parts in it are in §6.10 and §6.11. Each exercise's deload weeks, worked out by its own replay, stay out of the e1RM (§6.7). The seed is dropped once the lift has a real session on any day (§6.4).
- **Per exercise:** the prescription and, in Adaptive, the floor rule, stacks, reverts, retries, deloads and rep extension (§6.2–6.8). Linear's progression is shared by exercises with the same prescription (§6.10). Waves' wave, training max and misses belong to the program exercise alone (§6.11). A failed heavy day never reverts or deloads the light day. Two exercises of one lift may be on the same day: each progresses under its own scheme and settings, while sharing the lift's history and running e1RM.
- **A new exercise joining a lift with history** (added, or from a template):
  - a **primary** needs no starting numbers, since the lift's e1RM picks its weight (Linear's first weight, §6.10); the exercise form shows them as optional: "Optional: Bench Press already has an estimated 1RM from your history.";
  - an **accessory** is still asked, since its range may differ, pre-filled with the lift's latest weight (skipping deload weeks);
  - a **bank or template** exercise copies **equipment, loads and one-sided** from the lift's most recently logged exercise (your gym), and keeps its own rep range, sets and target RPE (the programming: the template's, else the bank's). A custom exercise is entered by hand.
- **Templates** need no matching: a template exercise joins the lift of the same name, so its history is simply there. Examples I1–I9 (§7.I).

### 6.10 Linear
A fixed weight increase every successful session, with its own failure rule. No effort target or fatigue stacks, and the e1RM picks only a primary's first weight.
- **Increment:** a setting on the program exercise. A template sets each of its exercises' increments; an exercise the user adds, or switches to Linear, starts at 5 lb, whatever its name. The next weight is the first available load (§6.2) at or above the last weight plus the increment: an increment that falls between loads takes the next load up, and one past the heaviest load takes the heaviest. With no loads to snap to (a cable or machine with no stack entered), it's the exact sum.
- **Rep target:** one number, the top of the rep range (a template sets 5–5) plus any reps added at the top of the loads (below); the set count is the configured one.
- **Success:** every prescribed set reaches the rep target. The session is judged at the weight of its first set (§6.6). The next session adds the increment, and the miss count clears.
- **Miss:** any prescribed set under the rep target, or a prescribed set not logged. The next session repeats the weight and rep target. A miss at a different weight than the one before starts the count at 1.
- **Reset:** the third miss in a row at the same weight resets the weight **10% lighter**, snapped down to an available load (never below the lightest), and the count restarts. Increases continue from there. The first session after a reset is marked as a deload in History (§5.3); it's judged like any other.
- **Top of the loads:** at the exercise's heaviest available load, a success adds **1 rep** to the rep target instead of weight; a miss repeats that target. The added reps go, putting the rep target back to the top of the range, when a success below the heaviest load raises the weight, on a reset or a break, when a heavier load is added (history replays under the current loads, so that weight is no longer the top), and on a rep-range change (below). A miss at any weight keeps them: a lighter weight lifted while reps are added is judged against the raised target (L33). The heaviest load is the last of the exercise's loads (§6.2). With no loads (a cable or machine with no stack entered) there's no heaviest, so this never applies. A session at or above the heaviest load counts as at it, and the next session stays at the weight lifted.
- **Rep-range change:** the weight is kept and there's no fresh start (unlike Adaptive, §6.8): each finished session is judged by its own saved rep range, the next by the new one, and the miss count carries on. Reps added at the top of the loads are cleared, so the new range's top is the target; a suggestion that would have added a rep shows no reason, as at a fresh start.
- **Starting weight:** for a primary whose lift has an e1RM from a real session (§6.9), the heaviest available load for the rep target at RPE 7, as an Adaptive primary picks it (§6.4); its seed isn't used. Otherwise the seed's weight, entered as a weight only (§5.1).
- **Shared across days:** Linear exercises in one lift (§6.9) with the same rep range and set count, archived ones included, share one progression: the weight, miss count, resets, added reps and breaks come from all their sessions together, in date order, so a squat on Workout A and Workout B goes up every session. Each uses its own increment and loads. One with no seed uses the seed of another in the group, so starting numbers are asked once. History marks each session on the exercise it was logged under. A different rep range or set count, or another scheme, progresses apart.
- **Returning from a break:** with no session in the 4-week window (§6.4), the weight is **10% below the last successful weight**, snapped down, at the top of the range. The last successful weight is the weight of the last session that succeeded; if none ever did, the last weight attempted. The miss count clears.
- **Bodyweight:** the increments go on the added weight (§6.1), starting from 0; a reset or a break at 0 stays at 0.
- **e1RM:** a Linear session whose first set has effort logged feeds the lift's running e1RM (§6.9), since those are real sets; one marked as a deload doesn't. It's high-rep (§6.4) when its rep target is over 10, since Linear prescribes no reps in reserve. History shows no e1RM for a Linear exercise.
- **Extra sets and substitutes:** extra sets are recorded and shown but don't count (§5.2); substituted sessions don't count either, for success or for the miss count.
- **On screen:** the weight and rep target, no effort target (effort is asked on a primary's first set, but optional), and a reason: "+5 lb" (the actual increment), "Top of the loads: +1 rep", "Repeat: reps missed last time", "Reset: missed 3 times in a row", or after a break "Returning from a break: weight lowered 10%." A fresh start shows none. Examples L1–L42 (§7.L).

### 6.11 Waves
5/3/1-style four-week waves of percentages of a training max (TM). Each Waves exercise has its own wave and TM, whatever lift it is (§6.9). The engine always prescribes three sets from the wave, whatever the configured set count. Not offered for bodyweight equipment (§6.1).

**Weeks:** the last set of weeks 1–3 is the AMRAP set (as many reps as possible); its prescribed reps are its minimum, written `5+`.

| Week | Set 1 | Set 2 | Set 3 |
|---|---|---|---|
| 1 | 65% × 5 | 75% × 5 | 85% × 5+ |
| 2 | 70% × 3 | 80% × 3 | 90% × 3+ |
| 3 | 75% × 5 | 85% × 3 | 95% × 1+ |
| 4 (deload) | 40% × 5 | 50% × 5 | 60% × 5 |

- **Weight per set:** the percentage of the TM, snapped to the **nearest** available load (§6.2); an exact tie rounds up, never below the lightest load. With no loads to snap to (a cable or machine with no stack entered) it's exact. The suggestion carries a weight and rep target per set, marking the AMRAP set. The one-working-weight rule (§5.2, §6.3) is Adaptive's and Linear's.
- **Starting TM:** 90% of the lift's running e1RM (§6.4) at the exercise's first Waves session, from the lift's other exercises' sessions before it, else 90% of the seed's e1RM (starting numbers entered as for a primary, §5.1); snapped down to an available load. With neither, it needs starting numbers. After that the TM moves only by the rules below, never by the e1RM, and all of it is derived by replay.
- **What advances the wave:** each finished session of the program exercise with at least one prescribed set logged is one week. A substituted session (§5.2) and a session with no prescribed set don't advance it. Extra sets are recorded and shown but don't count (§5.2). The week after week 4 is week 1 of the next cycle.
- **A session's outcome:** judged on the AMRAP set alone (the third prescribed set, weeks 1–3): met when its reps reach the minimum, a miss when under it or **not logged** (the session's note says why, §5.2). Sets 1 and 2 never fail a session. Week 4 has no AMRAP and is a deload. The result is success, fail or deload.
- **Cycle end (after week 4):** if any AMRAP in the cycle was missed, the TM drops 10% (TM × 0.9, snapped down to an available load; one drop however many were missed) instead of rising. Otherwise it rises by the increment: the first available load at or above TM + increment (the exact sum with no loads; past the heaviest load, the heaviest). The increment is a setting on the program exercise: a template sets it (+5 lb press and bench, +10 lb squat and deadlift); an exercise the user adds, or switches to Waves, starts at 5 lb, whatever its name (as Linear, §6.10).
- **Returning from a break:** with no session in the 4-week window (§6.4), the TM, as it stands after any cycle-end change, drops 10% (snapped down), any missed AMRAP in the unfinished cycle is cleared (so only one drop), and the wave restarts at week 1.
- **Effort and e1RM:** effort is asked (optional) on the AMRAP set instead of the first set, and that set alone feeds the lift's running e1RM (§6.9); effort on other sets is ignored for it, and an AMRAP set with no effort gives no e1RM. Deload weeks don't feed it (§6.7), and History marks them as deloads. A Waves session counts as lower-rep (§6.4).
- **On screen:** the week ("Week 2 of 4", or "Week 4 of 4 · Deload"); each set's weight and reps ("160 × 5"); the AMRAP set, marked, with its minimum ("210 × 5+ (AMRAP)"); the training max ("Training max 245 lb"); and a reason: "Training max +10 lb" (the actual change), "Training max lowered 10%: an AMRAP was missed last cycle", or after a break "Returning from a break: training max lowered 10%". A fresh start and a mid-cycle week show none. A Waves session's outcome shows no message.
- Examples W1–W42 (§7.W).

## 7. Worked examples → test cases

Each example is one unit test named with its stable ID (e.g. `it('B3: ...')`). Numbers come from the formulas in §6.4, not estimates. If a rule changes, update its examples. Groups A–E are **Adaptive's**, L is **Linear's**, W is **Waves'**. F (rotation) and G (reference data) are shared. H and I show the shared rules (§6.8, §6.9) through Adaptive's results. Each new scheme adds a group of its own, and its own H- and I-style examples where they apply.

Unless stated: barbell loads in 5 lb steps; dumbbell rack 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35…; e1RM values rounded to 0.1 lb (tests allow ±0.1). `225×4 @8` is 225 lb for 4 reps at RPE 8.

### 7.A Estimated 1RM (§6.4)

| ID | Given | Expected |
|---|---|---|
| A1 | First set 225×4 @8 | Effective reps 6. Epley 270.0, Brzycki 261.3, Lombardi 269.2 → **e1RM 266.8** |
| A2 | First set 225×4 @10 | Effective reps 4 (no reps in reserve added) → **e1RM 253.0** |
| A3 | Last 3 sessions within 4 weeks: 225×4 @8, 225×5 @8, 230×4 @8 | Session e1RMs 266.8, 273.6, 272.7 → **running e1RM 271.1** |
| A4 | Most recent session 6 weeks ago (225×4 @8), none since | 42 days old → 90%: 266.8 × 0.9 → running e1RM **240.1** + **"returning from a break: estimate lowered 10%"** note. At 3–5 @8 this suggests **200 × 4** (225 before the break) |
| A5 | Last 3 sessions, the middle one a deload | Deload **ignored**: the average uses the 3 most recent *non-deload* sessions in the window |
| A6 | A session where the exercise was **replaced** by a substitute | Substitute's sets **ignored** for the original exercise's e1RM (§5.2) |
| A7 | Only 2 sessions ever, both within 4 weeks: 225×4 @8, 225×5 @8 | (266.8 + 273.6) / **2** → **270.2**. Not divided by 3; no zero padding |
| A8 | Only 1 session ever, within 4 weeks: 225×4 @8 | Running e1RM **266.8** (divided by 1; no break penalty) |
| A9 | Primary, no sessions, seed 225×5 (treated as RPE 7), range 3–5 @8 | Seed e1RM **280.4** → **suggest 235 × 4** (predicted 4.2) |
| A10 | Seed 225×5, then one real session 225×4 @8 | Running e1RM **266.8**: the real session alone; the seed is **dropped**, not averaged |
| A11 | Accessory, no sessions, seed 15 lb × 15 (recorded RPE 8), range 15–20 | **Suggest 15 × 15** (bottom of range) |
| A12 | Any exercise with no seed | App **blocks** starting a session and routes to setup |
| A13 | No session in 4 weeks; 225×4 @8 on 3–5 six months ago, 185×12 @8 on 10–12 five weeks ago | The lower-rep session is more than 28 days older than the latest, so the **5-week-old** session is used: 267.3 × 0.9 = **240.5** |
| A14 | Most recent session 10 weeks ago (225×4 @8), none since | 70 days old → **85%**: 266.8 × 0.85 = **226.8**, note "estimate lowered 15%" |

### 7.B Primary-lift suggestions (§6.4 weight-selection rule)

| ID | Given | Expected |
|---|---|---|
| B1 | Running e1RM 271.1; 3–5 @8 | Target 4. At 225 predicted 4.6 ✓; at 230 predicted 3.8 ✗ → **suggest 225 × 4** |
| B2 | Only session: first set 225×12 @8 (far above 3–5) | e1RM 325.0 → **suggest 270 × 4** (predicted 4.6). The e1RM corrects the overshoot, not the rep ceiling |
| B3 | Only session: first set 225×7 @7; 5–7 @8 | e1RM 294.4; target 6 → **suggest 235 × 6** (predicted 6.2) |
| B4 | Primary with stacks > 0 | From stack state (7.D), **not** the B rule |

### 7.C Accessory double progression (§6.2, §6.5)

Incline DB press: range 6–8, 3 sets. Lateral raise: range 15–20, 3 sets, dumbbell, ceiling `ceil(20 × 1.2)` = 24.

| ID | Given | Expected |
|---|---|---|
| C1 | Incline: 70×8, 70×8, 70×7 | 2 of 3 at top → filled. 70 → 75 is 7.1% (≤ 10%) → **suggest 75 × 6** |
| C2 | Incline: 70×8, 70×7, 70×6 | 1 of 3 at top → not filled → **suggest 70, target 8** |
| C3 | Incline, 2 sets: 70×8, 70×7 | 1 of 2 at top; more than 50% of 2 = both → not filled → **suggest 70, target 8** |
| C4 | Lateral raise: 15×20, 15×20, 15×18 | Filled. 15 → 17.5 is 16.7% (> 10%) → step `max(ceil(20 × 0.1), 1)` = 2 → **suggest 15, effective top 22** |
| C5 | Lateral raise, effective top 22: 15×22, 15×22, 15×19 | Filled → 22 + 2 = **effective top 24** (the ceiling) |
| C6 | Lateral raise, effective top 24: 15×24, 15×24, 15×22 | Ceiling filled → take the jump anyway → **suggest 17.5 × 15** (reset to bottom) |
| C7 | Lat pulldown, cable stack …110, 121, 132…, range 8–12: 121×12, 121×12, 121×10 | Filled. 121 → 132 is 9.1% (≤ 10%) → **suggest 132 × 8** |
| C8 | Ceilings | 3–5 → 6; 5–7 → 9; 8–12 → 15; 15–20 → 24 |
| C9 | Rep extension steps | Top 5 → 1; top 7 → 1; top 12 → 2; top 20 → 2 |

### 7.D Floor rule and fatigue stacks (§6.6)

Bench, range 3–5, 3 sets. Given is the state before the session, then the session.

| ID | Given | Expected |
|---|---|---|
| D1 | Stacks 0; 225×5, 225×4, 225×3 | All ≥ 3 → **success**. Stacks 0. Next from the e1RM rule |
| D2 | Stacks 0, last success 225; 235×4, 235×3, 235×2 | Set 3 < 3 → **fail**. Stacks **1**. Next **225** (revert). Message: *"Failed to hit minimums, next week's weight will be lowered."* |
| D3 | Stacks 1, failed numbers 235; 225×5, 225×4, 225×3 | Success at the reverted weight → stacks **stay 1**. Next **235** (retry) |
| D4 | Stacks 1, retrying 235; 235×4, 235×3, 235×3 | Success at the failed weight → stacks **0**. Next from the e1RM rule |
| D5 | Stacks 1, reverted to 225; 225×4, 225×3, 225×2 | Fail again → stacks **2** → **deload** next week |
| D6 | Bench stacks 1, lateral raise stacks 1 | **No deload** for either. Stacks never combine across exercises |
| D7 | Stacks 0; then 235 ✗, 225 ✓, 235 ✗ | Stacks 1, stays 1, then **2** → **deload**. The 225-success / 235-fail loop cannot continue forever |
| D8 | Accessory (lateral raise, 15–20): 15×20, 15×16, 15×14 | Set 3 < 15 → **fail**, stacks +1. The floor rule applies to accessories too |
| D9 | No success yet (seed 45×5); 45×4, 45×3, 45×2 | **Fail**, stacks 1. 45 is the lightest load, so the revert **stays at 45 × 4**, with the lightest-load note, not "Weight lowered one step." |
| D10 | Lat pulldown (accessory, 8–12, stack 88, 99, 110…), seed 80, below the lightest load; 80×8, 80×7, 80×6 | **Fail**, stacks 1. The revert **moves up to 88 × 8**, the lightest load, with the lightest-load note |

### 7.E Deload (§6.7)

E1–E2c give the deload session; E4–E4g the weeks after.

| ID | Given | Expected |
|---|---|---|
| E1 | Bench (primary), 3 sets, last success 225 × 4, stacks 2 | **2 sets** (`ceil(3/2)`), **200 lb** (225 × 0.9 = 202.5, snapped down), target RPE 6 |
| E2 | Lateral raise (accessory), 3 sets, last success 15, stacks 2 | **2 sets** (`ceil(3/2)`), **same load 15** |
| E2b | Accessory, 4 sets | **2 sets** (`ceil(4/2)`), same load |
| E2c | Accessory, 1 set | **1 set** (`ceil(1/2)` = 1), same load |
| E3 | Deload session with a set below the floor | **No fail**, no stack added (the floor rule doesn't apply) |
| E4 | Bench: 225×5 @8, 225×4, 225×3 ✓; then 235×3 @10, 235×2, 235×2 ✗ twice (stacks 2); deload 200×4 @6, 200×4. The week after | Running e1RM (273.6 + 256.5 + 256.5) / 3 = **262.2**, the deload left out. At the last successful rep target 4 @8 → **220 × 4** (predicted 4.2), below the last successful 225; stacks **0** |
| E4b | Lateral raise (accessory): the week after the deload in E2 | Resume at the **last successful numbers** (**15 × 15**); stacks **0** |
| E4c | E4, then the week after: 220×4 @8, 220×3, 220×2 ✗ | Stacks **1**; revert to **215 × 4**, one load step below 220 (the deload cleared the last success, 225), with the lowered-weight message |
| E4d | E4b, then the week after: 15×15, 15×14, 15×15 ✗ | Stacks **1**; revert to the **last successful numbers** (**15 × 15**) |
| E4e | E4, then 220×4 @8, 220×4, 220×3 ✓; then 225×4 @8, 225×3, 225×2 ✗ | Stacks **1**; revert to **220 × 4**, the success after the deload |
| E4f | Lateral raise, no success yet: 15×15, 15×14, 15×15 ✗ (revert to 12.5 × 15, "Weight lowered one step."); 12.5×15, 12.5×14, 12.5×15 ✗ (stacks 2); deload 12.5×15, 12.5×15. The week after | Resume at the reference numbers, **12.5 × 15**; stacks **0**; note "Resuming after the deload." |
| E4g | E4f, then 12.5×15, 12.5×14, 12.5×15 ✗ | Stacks **1**; revert to **12.5 × 15**, the weight that failed: never a success, so no note says "successful", and the weight didn't drop, so **no note** |
| E5 | E4's history, with the deload week logged as 200×5 @6 (e1RM 255.4) | Running e1RM stays **262.2**: deload sets don't change it |

### 7.L Linear (§6.10)

A barbell squat, 3 sets of 5 (range 5–5), +5 lb, seed 135, unless stated. `3×5` is three sets of 5 at that weight; `✗` is a session with a missed set. Sessions are consecutive and recent unless stated.

| ID | Given | Expected |
|---|---|---|
| L1 | No history | **135 × 5**, 3 sets; no reason |
| L2 | 135 3×5 | **140 × 5**, "+5 lb" |
| L3 | Deadlift, 1 set of 5, +10 lb: 225 × 5 | **235 × 5**, "+10 lb" |
| L4 | 135 3×5; 140 5, 5, 4 ✗ | **140 × 5**, "Repeat: reps missed last time" |
| L5 | 135 3×5; 140 ✗; 140 ✗ | **140 × 5**, "Repeat: reps missed last time" |
| L6 | 135 3×5; 140 ✗; 140 ✗; 140 ✗ | **125 × 5**, "Reset: missed 3 times in a row" (140 × 0.9 = 126, snapped down) |
| L7 | L6, then 125 3×5 | **130 × 5**, "+5 lb"; that 125 session is marked as a deload |
| L8 | 135 3×5; 140 ✗; 140 ✗; 140 3×5; 145 ✗; 145 ✗ | **145 × 5**, "Repeat": the success cleared the count, so it's two misses |
| L9 | 135 3×5; 140 ✗; 140 ✗; 135 ✗ (a lighter weight) | **135 × 5**, "Repeat": the count restarted at the new weight |
| L10 | 200 3×5 six weeks ago, nothing since | **180 × 5** (200 × 0.9, snapped down), "Returning from a break: weight lowered 10%." |
| L11 | 200 3×5, then 205 ✗, six weeks ago, nothing since | **180 × 5**: the last success was 200 |
| L12 | 135 ✗ six weeks ago, nothing since | **120 × 5**: never succeeded, so the last weight attempted, 135 × 0.9 = 121.5, snapped down |
| L13 | Increment 2.5: 135 3×5 | **140 × 5**, "+5 lb" (137.5 isn't a load, so the next one up) |
| L14 | Dumbbell lunge 3 × 8 (8–8), +5 lb, rack as above: 22.5 3×8 | **30 × 8**, "+7.5 lb" (27.5 isn't a load) |
| L15 | Cable machine, loads 100, 110, 120, +5 lb: 100 3×5 | **110 × 5**, "+10 lb" |
| L16 | 135 3×5, plus an extra set of 135 × 3 | **140 × 5**: the extra set doesn't count |
| L17 | 135 3×5; 140 5, 5 (the third set not logged) | **140 × 5**, "Repeat": a prescribed set not logged is a miss |
| L18 | 135 3×5; 140 ✗; 140 ✗; a session replaced by a substitute | **140 × 5**, "Repeat": the substitute isn't a third miss |
| L19 | Loads 100, 110, seed 100: 100 ✗ three times | **100 × 5**, "Reset: missed 3 times in a row": never below the lightest load; the count restarts |
| L20 | No history; the lift's e1RM is 273.6 from another exercise (225 × 5 @ 8) | **215 × 5**, no reason: the heaviest load for 5 reps at RPE 7; the seed isn't used |
| L35 | No seed, no history, and the lift has no e1RM | **Needs starting numbers** |
| L21 | An Adaptive bench and a Linear squat, each with a deload-marked session | History marks each exercise's deloads by its own scheme; Adaptive's are as before |
| L22 | 135 3×5; 140 ✗; 140 ✗, both stored at 5–5. Range now 3–3 | **140 × 3**, "Repeat": the weight is kept, with no fresh start |
| L23 | L22, then 140 3, 3, 2 ✗ (stored at 3–3) | **125 × 3**, "Reset": the miss count carried across the range change |
| L24 | Cable, loads 100, 110, 120: 120 3×5 | **120 × 6**, "Top of the loads: +1 rep" |
| L25 | L24, then 120 3×6 | **120 × 7**, "Top of the loads: +1 rep" |
| L26 | L24, then 120 6, 6, 5 ✗ | **120 × 6**, "Repeat": the raised target stays |
| L27 | L24, then 120 ✗ three times | **100 × 5**, "Reset" (120 × 0.9 = 108, snapped down): back to the range's top |
| L28 | L24 six weeks ago, nothing since | **100 × 5**, "Returning from a break": back to the range's top |
| L29 | Loads 100, 110, 120, +15 lb: 110 3×5 | **120 × 5**, "+10 lb": past the heaviest load, the heaviest |
| L30 | L24, stored at 5–5, then range now 3–3 | **120 × 3**, no reason: the added rep is cleared and the new top is the target; the weight is kept |
| L31 | Pull-up (bodyweight), 3 × 8 (8–8), +5 lb, seed 0: 0 3×8 | **5 × 8**, "+5 lb" |
| L32 | Pull-up as L31: 0 ✗ three times | **0 × 8**, "Reset": a reset at 0 stays at 0 |
| L33 | L24, then 110 3×5 | **110 × 6**, "Repeat": while a rep is added, a lighter weight is judged against the raised target, so fewer reps is a miss |
| L34 | Squat on two days, both Linear with effort logged: 3 × 5 (5–5) at 225×5 @8 (e1RM 273.6), and 3 × 12 (12–12) at 185×12 @8 (267.3) | The 12–12 session is high-rep (rep target 12, no reps in reserve), so with a lower-rep session in the window it's skipped: lift e1RM **273.6** (as I1) |

Shared across days: a squat on Workout A and on Workout B, both 3 × 5 (5–5), +5 lb, seed 95 on A only, unless stated. Sessions alternate A, B, A…

| ID | Given | Expected |
|---|---|---|
| L36 | No history | B needs no starting numbers; both suggest **95 × 5** |
| L37 | A 95 3×5 | B: **100 × 5**, "+5 lb" |
| L38 | A 95 3×5; B 100 3×5; A 105 3×5 | B: **110 × 5**, "+5 lb"; A also suggests 110 |
| L39 | A 95 ✗; B 95 ✗; A 95 ✗ | B: **85 × 5**, "Reset: missed 3 times in a row" (95 × 0.9 = 85.5, snapped down): misses count across both |
| L40 | L39, then B 85 3×5 | A: **90 × 5**, "+5 lb"; History marks that B session as the deload, on B |
| L41 | B is 5 × 5 (with seed 95): A 95 3×5 | B: **95 × 5**, no reason; A: 100 × 5: a different set count progresses apart |
| L42 | B's increase is +10 lb: A 95 3×5 | B: **105 × 5**, "+10 lb"; A: 100 × 5, "+5 lb" |

### 7.W Waves (§6.11)

A barbell squat on Waves unless stated: 5 lb loads from 45, increment +10, TM 245 once started. "Nearest" = nearest available load, an exact tie rounds up. `5+` is an AMRAP set with that minimum; set 3 of weeks 1-3 is the AMRAP set. Sessions in a table are a week apart unless stated, so no break applies.

Starting TM (§6.11):

| ID | Given | Expected |
|---|---|---|
| W1 | First Waves session; the lift's running e1RM is 273.6 (225 × 5 @8) | TM = 273.6 × 0.9 = 246.2, snapped down: **245** |
| W2 | First Waves session; no real session in the lift; seed 225 × 5 (treated as RPE 7, e1RM 280.4) | TM = 280.4 × 0.9 = 252.4, snapped down: **250** |
| W3 | First Waves session; no seed, and the lift has no e1RM | **Needs starting numbers** |
| W4 | W1's TM 245; the lift's e1RM later rises to 290 from other sessions | TM stays **245**: it's set from the e1RM at the exercise's first Waves session only, and after that moves only by the cycle rules (255 after a met cycle, +10) |

Weights per week, TM 245 (each cell: percentage, exact weight, snapped weight). Sets 1 and 2 are not AMRAP; set 3 is, in weeks 1-3:

| ID | Week | Set 1 | Set 2 | Set 3 |
|---|---|---|---|---|
| W5 | 1 | 65% = 159.25 → **160 × 5** | 75% = 183.75 → **185 × 5** | 85% = 208.25 → **210 × 5+** (AMRAP) |
| W6 | 2 | 70% = 171.5 → **170 × 3** | 80% = 196 → **195 × 3** | 90% = 220.5 → **220 × 3+** (AMRAP) |
| W7 | 3 | 75% = 183.75 → **185 × 5** | 85% = 208.25 → **210 × 3** | 95% = 232.75 → **235 × 1+** (AMRAP) |
| W8 | 4 (deload) | 40% = 98 → **100 × 5** | 50% = 122.5 → **125 × 5** (a tie, rounds up) | 60% = 147 → **145 × 5** (no AMRAP) |

A full cycle and the cycle increase, +10 lb, TM 245, every AMRAP met:

| ID | Given | Expected |
|---|---|---|
| W9 | Weeks 1-4 logged as prescribed, AMRAPs 210 × 7, 220 × 5, 235 × 3, no AMRAP in week 4 | After week 4: TM 245 + 10 = **255**. Next session is week 1 of cycle 2: 65% = 165.75 → **165 × 5**, 75% = 191.25 → **190 × 5**, 85% = 216.75 → **215 × 5+** |
| W10 | As W9 but the AMRAPs are exactly the minimums (210 × 5, 220 × 3, 235 × 1) | Met (the minimum counts): TM **255** |
| W11 | As W9, increment 2.5 | TM 245 + 2.5 = 247.5, not a load, so the next load up: **250** |
| W12 | As W9 but sets 1 and 2 fall short (160 × 4, 185 × 4) with the AMRAP met (210 × 5) | Only AMRAP sets are judged: TM **255** |
| W13 | Week 1 logged as 160 × 5, 185 × 5 only (the AMRAP set not logged); weeks 2-4 as prescribed | An AMRAP set not logged is a miss (the session's note says why, §5.2; as Linear, §6.10). The session still advances the wave. At the end of the cycle: TM 245 × 0.9 = 220.5, snapped down: **220** (instead of 255) |
| W14 | Week 1: 160 × 5, 185 × 5, 210 × 5, plus an extra set 210 × 9; weeks 2-4 as prescribed | The extra set doesn't count (§5.2): the AMRAP is the third prescribed set, 5 = minimum, met. TM **255** |

A missed AMRAP and the TM drop:

| ID | Given | Expected |
|---|---|---|
| W15 | TM 245, week 1's AMRAP 210 × 4 (minimum 5); weeks 2-4 met | At the end of the cycle: TM 245 × 0.9 = 220.5, snapped down: **220** (instead of 255). Next session, week 1 of cycle 2: 65% = 143 → **145 × 5**, 75% = 165 → **165 × 5**, 85% = 187 → **185 × 5+** |
| W16 | TM 245, week 2's AMRAP 220 × 2 (minimum 3); weeks 1, 3, 4 met | TM **220**: one miss anywhere in the cycle drops it, at the cycle's end |
| W17 | As W15 and week 2 also misses (220 × 2) | One drop only: TM **220**, not 198 |
| W18 | Week 1 AMRAP missed (210 × 4), and before the cycle ends the lift's e1RM rises | The drop still applies at cycle end: TM **220** |

What advances the wave:

| ID | Given | Expected |
|---|---|---|
| W19 | No sessions | Suggests week 1 |
| W20 | Week 1 logged | Suggests week 2: 70% = 171.5 → **170 × 3**, 195 × 3, 220 × 3+ |
| W21 | Week 1 logged, then a session where the exercise was replaced by a substitute (§5.2) | Still suggests **week 2**: a substituted session doesn't advance the wave |
| W22 | Weeks 1-3 logged, then a session with no prescribed sets logged | Still suggests **week 4**: a session with nothing counted is skipped |
| W23 | Weeks 1-4 logged | Suggests week 1 of the next cycle |
| W24 | History marking (`replay`) for 8 finished sessions, a week apart | Sessions 4 and 8 are marked **deload**; others are not. A replaced session is passed through unmarked and isn't counted |

Returning from a break (the TM drop applies to the TM as it stands after any cycle-end change):

| ID | Given | Expected |
|---|---|---|
| W25 | TM 245, weeks 1-2 logged, then nothing for 6 weeks | TM 245 × 0.9 = 220.5 → **220**; the wave restarts at week 1: **145 × 5, 165 × 5, 185 × 5+** (not week 3) |
| W26 | TM 245, weeks 1-4 all met (TM 255 after the cycle), then nothing for 6 weeks | TM 255 × 0.9 = 229.5 → **225**; week 1: 65% = 146.25 → **145 × 5**, 75% = 168.75 → **170 × 5**, 85% = 191.25 → **190 × 5+** |
| W27 | Week 1 logged 27 days ago, nothing since | No break: week 2, TM 245 |
| W28 | Weeks 1-2 logged, a 6-week gap, then week 1 logged, in the replay of the full history | The session after the gap is week 1 of the restarted wave (TM 220) and it advances normally to week 2 |
| W29 | A missed AMRAP earlier in the cycle, then a 6-week break | The break restarts the wave and clears the miss: TM 245 × 0.9 → **220** once, not dropped twice |

Weights between available loads:

| ID | Given | Expected |
|---|---|---|
| W30 | Dumbbell rack (...30, 35, 40, 45...), TM 50, week 1 | 65% = 32.5 → **35 × 5**, 75% = 37.5 → **40 × 5**, 85% = 42.5 → **45 × 5+** (each a tie, rounded up) |
| W31 | Cable stack in 10 lb steps (...100, 110, 120...), TM 190, week 1 | 65% = 123.5 → **120 × 5**, 75% = 142.5 → **140 × 5**, 85% = 161.5 → **160 × 5+** |
| W32 | Barbell, TM 100, week 4 | 40% = 40, below the lightest load (45) → **45 × 5**; 50% → **50 × 5**; 60% → **60 × 5** |
| W33 | Cable machine with no stack entered (no loads), TM 200, week 1 | Exact: **130 × 5, 150 × 5, 170 × 5+** |
| W34 | TM drop to a value between loads: TM 250 with a missed AMRAP, barbell | 250 × 0.9 = 225 → **225** (exact load); TM 245 → 220.5 → **220** (snapped down, never up to 225) |

Effort and e1RM:

| ID | Given | Expected |
|---|---|---|
| W35 | Week 1 AMRAP 210 × 8 @10, set 1 logged with effort @8 | The e1RM comes from the AMRAP set, not set 1: effective reps 8, Epley 266.0, Brzycki 260.7, Lombardi 258.5 → **e1RM 261.7** |
| W36 | The same session with no effort on the AMRAP set (effort only on set 1) | The session gives **no e1RM** (the effort on set 1 is ignored) |
| W37 | Week 4 (deload) with effort logged on its sets | **Not in the lift's e1RM**, as E5 |
| W38 | Waves session with a 5+ AMRAP, and a Linear/Adaptive session of 12 prescribed reps in the same lift window | The Waves session is not high-rep (prescribed reps 5 or fewer, no reps in reserve), so the lower-rep rule (§6.4) keeps it and skips the 12-rep one |

Outcome, per session:

| ID | Given | Expected |
|---|---|---|
| W39 | Week 1, AMRAP 210 × 5 (min 5) | Result **success**; the outcome carries no Adaptive state |
| W40 | Week 1, AMRAP 210 × 4 | Result **fail**; no state |
| W41 | Week 4 (deload week) | Result **deload**; no state |
| W42 | Linear's outcome for any session | Carries no `state` either (no made-up `{ stacks: 0, next: ... }`) |

### 7.F Rotation (§5.1)

Days: [Upper A, Lower A, Upper B, Lower B].

| ID | Given | Expected |
|---|---|---|
| F1 | No sessions logged yet | **Upper A** (index 0) |
| F2 | Last logged Upper B (index 2) | **Lower B** |
| F3 | Last logged Lower B (index 3) | **Upper A** (wraps: `(3 + 1) % 4 = 0`), the start of a new week |
| F4 | Last logged Upper A; the user overrides to Upper B and logs it | **Lower B** (rotation continues from the day actually logged) |

### 7.G Reference data

Upper A, logged 2026-10-01 (bench target range set to 3–5 for this example). This log predates the app and has no RPE or explicit targets, so it's input for shaping examples, not a gold standard.

| Exercise | Sets |
|---|---|
| Bench | 225×4, 225×4, 225×3 |
| Incline DB Press | 70×6, 70×6 |
| Lat Pulldown | 121×12, 121×9, 121×8 |
| Seated Cable Row | 99 stack (2 plates below) ×12, same ×10 |
| DB Lateral Raise (single arm) | 12.5×20, 15×15 |
| DB Overhead Extension | 25×15, 25×12, 25×7 |
| DB Curl | 30×15 (per side), 30×9 (per side) |

### 7.H Stored prescriptions (§6.8)

Bench: primary, 3 sets. Lateral raise: accessory, 3 sets, dumbbell rack as above. "Stored" means the session saved that rep range on Finish.

| ID | Given | Expected |
|---|---|---|
| H1 | Bench session stored at 3–5: 225×4, 225×4, 225×3. Range now 8–12 | Judged at 3–5 → **success**, stacks 0. The range changed since, so a fresh start: **next from the e1RM rule** |
| H2 | The same session with no stored range (logged before v1.3.0); range now 8–12 | Judged at today's 8–12 → **fail**, stacks 1 (the current settings, as before v1.3.0) |
| H3 | Lateral raise at 15–20, stored: seed 15, then 15×20, 15×20, 15×18 (plan: 15, effective top 22, C4). Range now 10–12 | Fresh start → **suggest 15 × 10, effective top 12**, stacks 0 |
| H4 | Bench at 3–5, stored: 225×5 @8, 225×5, 225×4 ✓, then 235×4 @8, 235×3, 235×2 ✗ (stacks 1, revert to 225). Range now 5–7 | Fresh start → stacks **0**, **no revert**: next from the e1RM rule |
| H5 | H3, then a session stored at 10–12: 15×9, 15×8, 15×8 | Below 10 → **fail**, stacks 1. No success since the fresh start → **revert to 12.5 × 10** (one step below) |

### 7.I Lifts (§6.9)

Bench Press on two days: Upper A at 3–5 @8 and Upper B at 10–12 @8, both primary, barbell. Sessions within 4 weeks unless stated.

| ID | Given | Expected |
|---|---|---|
| I1 | Upper A: 225×5 @8 (e1RM 273.6). Upper B: 185×12 @8 (e1RM 267.3) | Upper B's 10–12 @8 is high-rep (12 + 2 > 10), so with a lower-rep session in the window it's skipped: lift e1RM **273.6**. Upper A suggests **230 × 4** (predicted 4.1); Upper B (target 11) suggests **190 × 11** (predicted 11.9) |
| I2 | Only Upper B's 185×12 @8 in the window | No lower-rep session, so the high-rep one counts: lift e1RM **267.3**. Upper A suggests **225 × 4** (predicted 4.1) |
| I3 | Upper A: 225×5, 225×4, 225×3 ✓, then 235×4, 235×3, 235×2 ✗. Upper B: one success | Upper A: stacks **1**, revert to 225. Upper B: stacks **0**, plan normal. Stacks never cross exercises, even within a lift |
| I4 | A new primary Bench Press, no starting numbers, joins the lift from I1 (range 3–5) | **Not blocked** by the seed gate (A12 doesn't apply): suggests **230 × 4** from the lift's 273.6 |
| I5 | Upper A: seed 225×5, no sessions. Upper B: one real session 225×4 @8 | Upper A's running e1RM is **266.8**: the lift has a real session, so the seed is dropped (A10 across days) |
| I6 | Upper B's deload week (its own replay says deload) logs 205×5 @6 | **Ignored** in the lift's e1RM, as A5 |
| I7 | Names "Bench Press", "bench-press" and "BENCH  PRESS"; and "Paused Bench" | The first three are **one lift**; "Paused Bench" is another |
| I8 | No session in 4 weeks; Upper A's 225×5 @8 six weeks ago, Upper B's 185×12 @8 five weeks ago | Returning from a break from the **lower-rep** session, since it's within 28 days of the latest (and 42 days old → 90%): 273.6 × 0.9 = **246.2**; Upper A suggests **205 × 4** (predicted 4.5) |
| I9 | A 6–8 @8 primary: 225×7 @8, then a great day 225×9 @8 (9 + 2 = 11 effective reps) | 6–8 @8 isn't high-rep (8 + 2 = 10), so **both count**: (287.4 + 301.7) / 2 = **294.5** |

## 8. Contracts (signatures are in code, `src/engine/`)

The engine takes per-exercise history as dated sessions (not bare `LoggedSet[][]`), since the 4-week window, deload exclusion (A5) and substitute exclusion (A6) all need per-session data.

A **progression scheme** is one interface with three functions; the UI and storage get suggestions, validation and replays only through it, never from a scheme's own modules. Shared helpers (load steps, rotation, counted sets) are called directly. The engine returns the program exercise's scheme (Adaptive unless the exercise sets another).
- **Suggestions:** `suggest(config, history, asOf, lift) => Suggestion`. Waves' also carries a weight and reps per set (§6.11), its first set's being the suggestion's `weight` and `reps`. `lift` holds the other same-named exercises' sessions, each marked by the replay of the exercise that logged it, so a scheme can replay across exercises (§6.9). Adaptive and Linear use them only for the e1RM; Waves only for its starting TM and the e1RM.
- **Validation:** `evaluate(config, history, sets, date) => SessionOutcome` (a result and an optional message), `date` being the session's, so a scheme can judge it as its replay will (Linear's break, §6.10). State belongs to each scheme: Adaptive's outcome adds its `ProgressionState`; Linear's and Waves' carry none.
- **Replay:** `replay(config, history) => ExerciseSession[]` returns the history with each session marked as a deload or not, and as high-rep or not (§6.4); a session may also name the set its e1RM comes from (Waves: the AMRAP set), the first by default. History's deload marking calls it through each exercise's scheme (§6.9).
- **State is never passed in or stored:** each scheme replays `history` under its own rules (Adaptive: `deriveState(config, history)`, ARCHITECTURE.md, "Progression state is derived").

## 9. Open questions and ideas

They're GitHub issues, labeled `question` (undecided behavior) or `enhancement` (ideas for later versions), not kept here.
