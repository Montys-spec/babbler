# Talk-IT – Progress (formerly Babbler)

## Done
- **Session 1 (2026-10-17, Claude Code):** smallest working version.
  - Start screen, flashcards (tap to reveal, "Weiter"), done screen, 10 words.
  - `start.command` to run it locally. Tested by Monty, committed (e722cb1).

- **Session 2 (2026-10-17, Claude Code):** swipe cards + new design.
  - 50 words in 5 categories (Begrüßung, Essen & Trinken, Zahlen, Familie & Freunde, Alltag).
    Each word now has a `cat` field, shown small on the card.
  - Each round = 10 random words from the list.
  - Tap card → German appears → swipe right = "gewusst", swipe left = "nicht gewusst".
    Same via buttons (✓ / ✗) or arrow keys on desktop (Space/Enter reveals).
  - Card tilts while dragging and shows a "Gewusst" / "Nicht gewusst" stamp.
  - Result screen: score (e.g. 7 / 10), list of missed words, "Fehler wiederholen".
  - Progress bar on top, ✕ button back to the start.
  - New design: dark green + mint, dark mode by default; light version if the device is in light mode.
  - Results are NOT saved yet – they are gone after closing the app.
  - Status: tested by Claude (phone size, dark + light) and by Monty, works. Committed (065783a).

- **Session 3 (2026-10-17, Claude Code):** 537 words + saved progress + topics.
  - 537 words (≈ A1–A2 basic vocabulary) in 14 topics, incl. verbs (infinitive),
    adjectives (masculine form) and small words (pronouns, question words, prepositions).
    Within each topic the most useful words come first.
  - Progress is saved on the device (localStorage, key `babbler-progress-v1`) – see `progress.js`.
    Card box system: right → next box (due again after 1, 3, 7, 14, 30 days), wrong → due today again.
    "sicher" = box 3 or higher (known 3× in a row).
  - Each round: due words first, then new words (mixed across topics), max. 10.
  - Start screen: stats (heute fällig / neu / sicher), "Vokabeln üben" = all topics,
    topic list with progress bar – tap a topic to practise only that one. "Fortschritt zurücksetzen" link.
  - Card shows "· neu" next to the topic for words never seen before.
  - Status: tested by Claude in the browser and by Monty, works. Committed (ffe7afe).

- **Session 4 (2026-10-17, Claude Code):** sentences, both directions, "Fehler finden", new start screen.
  - 126 sentences (`data/sentences.json`), 9 per topic in 3 levels (1 = very short, 3 = past tense,
    longer sentences). A level opens once 70 % of the level below were answered right at least once
    (per chosen topic). Every sentence also has a deliberately wrong version + a one-line rule.
  - Both directions: IT → DE and DE → IT, for words and sentences. Each direction has its own progress.
    "Gemischt": the DE → IT card of an item only appears once its IT → DE card was answered right
    (recognise first, then recall); it queues a little later so it mixes with new words.
  - Fehler finden: 4 sentences, 1–2 contain a mistake (spelling or grammar).
    Tap the faulty ones → "Prüfen" shows correction, rule and German translation.
    Not stored in the card progress.
  - Code split into small files (see below). Old progress stays valid.
  - After Monty's feedback (same session): **no choosing of exercise type or direction** –
    Monty wants to just press "Üben" and do what the app says.
    - Each round = 10 tasks in random order: 1–2 "Fehler finden", 2–4 sentence cards, rest word cards
      (numbers vary randomly). Both directions mixed in automatically (DE → IT from about round 3).
    - A "Fehler finden" task counts as solved when all 4 sentences were judged correctly.
    - Result: "x / 10 Aufgaben gelöst", list of everything that went wrong,
      "Fehler wiederholen" replays the missed cards.
    - Start screen: "sicher" for Vokabeln and Sätze, "Üben", "10 pro Runde", swipe instructions,
      then the Thema dropdown (remembered on the device, `babbler-settings-v1`).
  - Status: tested by Claude in the browser (mixed rounds, topic filter, result screen) and by Monty,
    works. Committed.
  - Claude's suggestions for next steps (Monty decides): PWA + hosting, pronunciation button,
    new task types (multiple choice, fill the gap), article colours + plural, "Fehler finden" that
    remembers weak rules, progress backup, typing answers for DE → IT.
    Monty picked: pronunciation, new task types, article colours + plural, rule memory, typing.

- **Session 5 (2026-10-17, Claude Code, overnight):** Monty's five picks. Monty allowed committing
  without his test this time; each feature was tested by Claude in the browser and committed separately.
  1. **Pronunciation** (`audio.js`, 2719e9e): 🔊 on flashcards and in quiz feedback reads the Italian
     with the device's built-in Italian voice (Web Speech API, offline). On DE → IT cards only after revealing.
  2. **Article colours + plural** (4697247): all 259 nouns in `vocab.json` got `"g"` (m / f / mf) and,
     where sensible, `"pl"` (irregular plurals checked by hand: le uova, le braccia, gli uomini …;
     no plural for mass nouns like il latte). Article shown blue (masculine) / pink (feminine),
     plural shown after revealing. Legend on the start screen.
  3. **Multiple choice + fill the gap** (`quiz.js`, `data/gaps.json`, c353449): new quiz screen.
     Multiple choice = right translation out of 4 (same kind of word, same topic).
     Fill the gap = 70 new sentences (5 per topic, levels like the sentences), 3 options,
     German translation as hint, rule afterwards.
  4. **Typing** (af416e4): German word shown, type the Italian. Only for words already recognised
     IT → DE. Accents missing = right with hint; article missing or one typo (incl. swapped letters)
     = wrong with a "Fast" hint.
  5. **Rule memory** (`rules.js`, c1a4a3b): every sentence and gap has a `"rule"` tag. Found/overlooked
     mistakes and gap answers are counted per rule (`babbler-rules-v1`). "Fehler finden" picks faulty
     sentences weighted by weakness (up to 8×) and shows "Mehr Übung bei: …" once it knows enough.
  - Round mix now: each of the 10 slots is drawn by chance – word card 30, sentence card 18,
    multiple choice 13, gap 13, typing 13, Fehler finden 13 (max. 2 Fehler finden, 3 gaps, 3 typing).
  - Multiple choice, gap and typing answers count for the card progress like a swipe.
  - Status: all tested by Claude (dark + light, phone size, many simulated rounds). Committed.
    Monty clicked through it afterwards and liked it.

- **Session 6 (2026-10-18, Claude Code):** Etappen + topic fold-out (Monty's feedback).
  - The "0 / 537 sicher" overview is replaced by **Etappen** (`journey.js`): every solved task is one
    step, 30 steps = one Etappe, shown as 10 blocks ("Etappe 3 · 18 / 30", "Noch 12 gelöste Aufgaben
    bis Etappe 4"). Below it one thin overall bar: words & sentences answered right at least once.
    On first start, earlier practice is counted (sum of all card boxes), so nobody starts at zero.
    Result screen shows the Etappe after the round, or "Etappe 2 geschafft – weiter mit Etappe 3".
    Kept calm on purpose: no points, badges or streaks (AGENTS.md: no gamification).
  - **Topic fold-out** instead of the native dropdown: one row "Thema · Alle Themen ⌄"; tapping opens
    the list of all topics inline, tapping a topic selects it and closes the list.
  - Status: tested by Claude in the browser and by Monty, works. Committed.

- **Session 7 (2026-10-18, Claude Code):** vocabulary Stufen (Monty's wish).
  - Words now in three files: `data/vocab.json` = Stufe 1 Grundwortschatz (537, unchanged),
    `data/vocab-2.json` = Stufe 2 Alltag (625: extends the 14 topics + new topics
    Gefühle & Charakter, Freizeit & Hobbys, Einkaufen), `data/vocab-3.json` = Stufe 3
    Fachwortschatz (336: Finanzen, Recht & Regulierung, Technik & IT). Total 1,498 words.
    The Stufe comes from the file (set when loading); all nouns have gender/plural.
  - Specialist topics got 9 sentences (3 levels) and 5 gaps each (in `sentences.json` / `gaps.json`).
    Sentences and gaps belong to the Stufe of their topic.
  - Unlocking (`unlockedStufe` in `cards.js`): with "Alle Themen", Stufe 2 opens once 70 % of the
    Stufe 1 words were answered right at least once (376 words); Stufe 3 likewise after Stufe 2 (438).
    **A topic picked in the fold-out is fully open** (all Stufen), so specialist topics can be
    practised any time. Fold-out shows tags "Stufe 2" / "Fachwortschatz".
  - New cards: two queues (first-time items / German→Italian of known items), each sorted by
    Stufe → level → rank, merged 2 : 1 (`mixNewCards` in `progress.js`), so reversed old words
    never block new ones. Ranks are counted per topic *and* Stufe, so a new Stufe mixes all topics.
  - Start screen: the "Gesamt" bar is replaced by "Stufe 1 · Grundwortschatz · 12 / 376" with
    "Noch 364 Wörter bis Stufe 2".
  - Status: tested by Claude in the browser (unlocking simulated for all Stufen, 30 mixed rounds)
    and by Monty, works. Committed.

- **Session 8 (2026-10-17, Claude Code):** iPhone version (PWA) + backup/transfer.
  - Hosting decision (Monty): **GitHub Pages**, with his existing GitHub account. GitHub CLI (`gh`)
    installed via Homebrew with his OK; Homebrew had to build it from source and installed Go
    (~250 MB) as a build tool – Claude offered to remove Go afterwards.
  - `manifest.json` + `icons/` (512, 192, 180 px; "B." on dark green) + iPhone meta tags in
    `index.html` → "Zum Home-Bildschirm" opens Babbler full screen with its own icon.
  - `sw.js` (service worker) = offline mode, strategy "network first": online every file is fetched
    fresh (so updates arrive immediately – this also fixes the old browser-cache problem), offline the
    stored copy is used. All app files are stored on install. **New files must be added to FILES in sw.js.**
  - `backup.js`: "Sicherung speichern" (share sheet on iPhone/Mac Safari → AirDrop/Dateien; download
    elsewhere) and "Sicherung laden" (file picker, checks the file, asks before replacing, reloads).
    The file contains all `babbler-…` keys (progress, rule memory, Etappen, topic).
    Transfer Mac → iPhone: on the Mac "Sicherung speichern" → AirDrop → on the iPhone app "Sicherung laden".
  - `.claude/launch.json`: extra test server "babbler-test" on port 8002 (the in-app browser only allows
    service workers on servers it started itself).
  - Tested by Claude: all 24 files stored; with the server switched off the app loads and a round starts;
    backup saved and restored on an empty device; foreign files are refused.
  - Status: tested by Monty on the Mac, works. Committed.
  - Publishing: GitHub account "Montys-spec", public repository "babbler", GitHub Pages from `main`.
    Commits use GitHub's private address (343699428+Montys-spec@users.noreply.github.com, set only for
    this repository); the email in all earlier commits was replaced before the first upload (Monty's choice).
    To publish an update later: commit, then `git push` – GitHub Pages updates within about a minute.
  - **Live: https://montys-spec.github.io/babbler/** (repo: https://github.com/Montys-spec/babbler).
    Checked by Claude: all files online, service worker active on the live site, 24 files stored for offline use.
  - Local leftovers on Monty's Mac only (not uploaded): tag `backup-before-email-change` and
    `refs/original/…` from the email rewrite – they still contain the old email; can be deleted later.

- **Session 9 (2026-10-19, Claude Code):** grammar + sessions in sections (Monty's wish).
  - **Sessions in 5 sections** instead of a random mix, fixed order, one kind of task per section,
    each with a title screen ("Abschnitt 2 von 5 · Vokabel-Check" + one line what to do):
    1 Vokabeln (8 word cards) · 2 Vokabel-Check (4: multiple choice + up to 2 typing) ·
    3 Sätze (3 sentence cards) · 4 Grammatik (explanation + 3 unit exercises + 1 topic gap) ·
    5 Fehler finden (1). 20 tasks ≈ 10 minutes. Sizes in `SESSION` in `app.js`; empty sections are skipped.
    Result screen shows the score per section. Title screens don't count as tasks.
  - **Grammar** (`data/grammar.json`, `grammar.js`): 19 units in learning order, 152 exercises (gap with
    3 options, German translation as hint, rule afterwards). Topics: Substantive & Adjektive (Geschlecht,
    Artikel, Mehrzahl, Adjektive), Pronomen (Subjekt, Possessiv, reflexiv, Objekt direkt/indirekt + piacere),
    Verben & Adverbien (essere/avere, Präsens -are/-ere/-ire, andare/fare/stare/venire, Modalverben,
    Perfekt mit avere/essere, Adverbien -mente/bene/male), Präpositionen (Gebrauch, + Artikel).
    Each unit: short German explanation, table, tips. A unit is done at 70 % of its exercises answered
    right once; then the next one is current (≈ 3–4 sessions per unit). One due exercise of an earlier
    unit replaces one exercise. After all units: random repetition.
  - Start screen: row "Grammatik · Thema 3 von 19 · …" opens the Grammatik screen (all units by topic,
    ✓ done / ● current; tap = explanation). Text under "Üben": the 5 sections.
  - `sw.js`: cache "babbler-v2", new files grammar.js and data/grammar.json in FILES.
  - Status: tested by Claude in the browser (structure, explanations on phone width, unit progression,
    15 simulated sessions without errors) and by Monty, works. Committed and published.

- **Session 10 (2026-10-24, Claude Code):** listening, speaking, Niveau (Monty's ideas + Claude's plan).
  Monty's decisions: speaking is **self-check** (no speech recognition – offline, nothing leaves the
  phone); sessions stay **about 20 tasks** (fewer plain word cards at higher levels).
  - **Niveau 1–5** (`level.js`): from known words (answered right once) + finished grammar units –
    1 Einstieg (0/0) · 2 Grundlagen (80 words, 2 units) · 3 Aufbau (200, 5) · 4 Fortgeschritten (400, 9)
    · 5 Sicher (700, 14). `SESSION_PLANS` sets per Niveau: word cards 8→4, check 4→3, typing 1→3,
    listening tasks, sentence cards 3→2, highest conversation level (0 → 1 → 2 → 3).
    Start screen: "Niveau 2 · Grundlagen", bar, "Für Niveau 3: x/200 Wörter · y/5 Grammatik-Themen ·
    neu: Sprechen" (replaces the Stufe line; Stufen still open by themselves). Line under "Üben" lists
    the sections. Result screen: "Niveau 3 erreicht: Aufbau · neu: Sprechen" when it happens.
  - **Hören** (`listen.js`, from Niveau 2): ▶ Anhören / 🐢 Langsam instead of the text; only known items.
    N2: 3 words → choose meaning · N3: 1 word + 2 sentences · N4: 2 sentences + dictation of a word ·
    N5: 1 sentence + dictation of a word and a short sentence. Dictation check: accents optional,
    small slips in a sentence count as right ("Fast perfekt"). Own progress keys `hoeren|…`.
    Skipped automatically if the device has no speech output.
  - **Sprechen** (`speak.js`, `data/dialogues.json`, from Niveau 3): 12 conversations, 44 turns,
    levels 1–3 (Kennenlernen, Café, Verabredung, Über dich · Restaurant, Bahnhof, Weg, Arzt ·
    Wochenende, Vorstellungsgespräch, Meinung, Hotel). One conversation per session, turns in order,
    on the card screen: question read aloud + German hint → answer out loud → tap: model answer,
    meaning of the question, other possible answers → "✓ Konnte ich / ✗ Noch nicht". Due conversations
    first, then the next new one. Progress keys `sprechen|<id>|<turn>`.
  - Session order: Vokabeln → Vokabel-Check → Hören → Sätze → Grammatik → Sprechen → Fehler finden.
  - `sw.js`: cache "babbler-v3" with the new files.
  - Status: tested by Claude in the browser (all 5 Niveaus, 40 random sessions, level-up, dictation
    check, screens at phone width) and by Monty, works. Committed and published.

- **Session 11 (2026-10-24, Claude Code):** review of the beginner path + bigger pools (Monty's feedback).
  Findings: (1) words came topic by topic, so "sì" was new word no. 71 and "no" no. 85 (≈ session 7–10)
  while "il corpo" came in session 1; (2) at Niveau 1 sentences and "Fehler finden" appeared before any
  words or rules were known – guesswork; (3) pools were small (153 sentences, 3 topics without any).
  Changes:
  - **Core words first** (`data/core.json`, 112 everyday words in learning order: sì, no, grazie,
    per favore, io, essere, avere, 1–10, pane, acqua, dove? …). `putCoreWordsFirst` in app.js gives them
    the first ranks; all other words follow, still mixed across topics. sì / no now come in session 1.
  - **Sentence cards only from 40 known words** (`SENTENCES_FROM_WORDS` in level.js); until then their
    slots go to word cards. Sentence level is capped per Niveau (`satzLevel`: 1, 1, 2, 3, 3).
  - **"Fehler finden" from Niveau 2**, and only with mistake types already met in grammar
    (`coveredRules()`: rules of finished units + the current one, spelling always, word choice from
    Niveau 3). Topic gaps in the grammar section follow the same rule.
  - Beginner path now (simulated): S1–5 Vokabeln · Check · Grammatik; Sätze from about S6;
    Niveau 2 around S12 → Hören + Fehler finden.
  - **Pools:** sentences 153 → 389 (every topic incl. Gefühle, Freizeit, Einkaufen; 173 at level 1),
    grammar exercises 152 → 228 (12 per unit), conversations 12 → 18 (64 turns, 6 per level).
    `data/grammar.json` and `data/dialogues.json` are now pretty-printed (one field per line).
  - `sw.js`: cache "babbler-v4", `data/core.json` added.
  - Status: tested by Claude in the browser (12-session beginner run, all Niveaus × 4 topics, no
    planted mistake outside the covered rules) and by Monty, works. Committed and published.
- **Session 12 (2026-11-26, Claude Code):** audit of the agent rules (AGENTS.md), decided with Monty:
  - "What Babbler is" now describes the current app (vocabulary, sentences, grammar, listening,
    speaking, spotting mistakes) instead of "Version 1: flashcards and simple sentences".
  - "No gamification" made precise: no points, streaks, badges or rewards; showing progress is fine.
  - New commit rule: the agent tests each step itself and may commit without asking; **pushing**
    (= publishing on GitHub Pages) still only after Monty says so.
  - **Calmer progress display** (Monty's choice "C: calm + detail page"): the start screen shows only
    one line – "Niveau 2 · Grundlagen", a thin bar for the way to the next Niveau and what is missing
    ("Noch 80 Wörter und 2 Grammatik-Themen bis Niveau 3 · neu: Sprechen"). The Etappe blocks are gone
    from the start and result screens; the result screen shows the same Niveau line.
  - Tapping the line opens the new **Fortschritt** page (`stats.js`): Niveau with separate bars for
    words and grammar plus the route of all five Niveaus; words gekonnt / sicher / insgesamt and every
    topic (grouped by Stufe, two-tone bar: light = gekonnt, strong = sicher); grammar with a link to all
    explanations; solved tasks, current Etappe, sentences and conversations.
  - `level.js`: `levelHintText` and `levelShare` (bar = way from the current Niveau to the next,
    words and grammar half each). `sw.js`: cache "babbler-v5", `stats.js` added.
  - Status: tested by Claude in the browser (dark + light, iPhone size, fresh / middle / highest
    Niveau texts, links back and forth, result screen, no errors). Committed and published.
- **Session 13 (2026-11-26, Claude Code):** big overhaul (Monty: "in-depth overhaul … rebuild the app").
  - **Spaced repetition like Anki (SM-2)** in `progress.js`: every card has its own interval and
    ease. After revealing a card you rate it **Nochmal / Schwer / Gut / Leicht**; each button shows
    when the card comes back. Swiping still works (left = Nochmal, right = Gut). Quiz tasks rate
    themselves (wrong = Nochmal, right with an accent slip = Schwer, right = Gut). Hard cards
    (low ease) come back more often; ease recovers slowly with "Gut".
  - **Relearning in the session:** a card you did not know comes back about 4 tasks later
    (at most twice), marked "Nochmal".
  - **Daily limit for new words** (10/15/20/30, default 20, in "Mehr"); reviews always first; when
    many reviews are waiting, fewer new words come. "+10 neue Wörter" on the home screen.
  - **Schwierige Wörter** (forgotten 4× after being known) are listed on the Fortschritt page and
    can be practised in an extra round from the home screen.
  - Old progress is converted automatically (box → interval). Every entry still keeps its "box",
    so older app versions and older backups keep working.
  - **New task types from the data** (`drills.js`): Artikel wählen (all known nouns), Mehrzahl
    (known nouns), Verbformen Präsens + Perfekt (new `data/verbs.json`: 57 verbs, gated by the
    grammar units you have reached), Satz bauen (known sentences; one or two words from the
    faulty version join as decoy tiles). Drills and topic gaps only use due or new items.
  - **Bigger pools:** grammar 228 → 380 exercises (20 per unit), topic gaps 85 → 186 (every topic,
    the three Stufe-2 topics included), conversations 18 → 27 (9 per level).
  - **Grammar pace:** a unit is done at 70 % but at most 10 known exercises; sessions bring mostly
    new exercises of the current unit (4 + 1 topic gap + verb drills). The unit explanation shows
    the first two times only (always readable in the Grammatik tab).
  - **Session order:** Wiederholen → Neue Wörter → Vokabel-Check → Hören → Sätze → Grammatik →
    Sprechen → Fehler finden. Section title screens show the first 3 times, then only the name
    under the progress bar.
  - **Redesign:** new home "Heute" (greeting, fällig / neue Wörter / Minuten, one button), tab bar
    (Heute · Grammatik · Fortschritt · Mehr), settings page "Mehr" (daily limit, how it works,
    backup, reset), rating buttons, result screen with score ring and "Morgen fällig",
    Fortschritt with a 7-day forecast. Italian text in a serif (New York on iPhone), interface in
    SF Rounded; dark mode first, warm light mode.
  - `sw.js`: cache "babbler-v6" with `drills.js` and `data/verbs.json`.
  - Status: tested by Claude in the browser – 90 simulated days of one session per day (no
    errors, every multiple-choice task has exactly one right answer, Satz bauen accepts the right
    order), conversion of old progress, dark + light, iPhone size. Committed and published.
- **Session 14 (2026-11-26, Claude Code):** new name and a bug fix.
  - **Name: Talk-IT** (Monty's choice; generic pattern for other languages, e.g. Talk-ES).
    Changed: page title, home-screen name and manifest, a small "Talk-IT" wordmark on the home
    screen, backups ("app": "Talk-IT", file `talk-it-sicherung-….json`; old "Babbler" backups still
    load), file headers, `start.command`, AGENTS.md. New icon: mint speech bubble with "IT".
    Kept on purpose: folder `Babbler`, repository `babbler` and its address
    https://montys-spec.github.io/babbler/ (renaming would break the installed iPhone app), and the
    storage keys `babbler-…` (renaming would lose the progress).
  - **Bug fixed:** when the next flashcard appeared, its answer was visible for about a quarter
    second while fading out (the fade of the previous card ran on the new text). `showCard` in
    `round.js` now switches the fade off while refilling the card (`.card.no-anim` in style.css).
    Measured in the browser: the answer stays invisible until you tap.
  - `sw.js`: cache "talk-it-v7".
  - Status: tested by Claude in the browser. Committed and published.
- **Session 15 (2026-11-26, Claude Code):** iPhone feedback.
  - More space at the top: on the iPhone the content started right under the status bar, where
    iOS fades it (the date looked washed out). `main` now has 28 px extra below the status bar.
  - Home: "neue Wörter" showed 11 although a session with many due words brings only 1. Home and
    session now use the same rule (`newWordsPerSession` in app.js); with more than 20 due words
    a note explains that reviews are caught up first (up to 15 per session).
  - `sw.js`: cache "talk-it-v8".
  - Status: tested by Claude in the browser. Committed and published.
- **Session 16 (2026-11-29, Antigravity):** comprehensive Efficiency, Efficacy & Functionality rework.
  - **Reliability & data safety (`backup.js`, `sw.js`, `round.js`, `app.js`, `swipe.js`):**
    - Atomic backup validation & restore (`backup.js`): validates plain object shape, `babbler-` key
      prefix, valid JSON values, and invalid dates *before* modifying `localStorage`, with automatic
      snapshot rollback on storage errors and `reader.onerror`. Full reset now also clears
      `babbler-intros-v1`, `babbler-settings-v1`, and `babbler-notes-v1`.
    - Service worker (`sw.js`, cache `talk-it-v9`): switched to stale-while-revalidate with
      `AbortController` timeout for instant startup, and restricted `index.html` offline fallback
      strictly to navigation requests (never HTML for `.js`/`.json`).
    - Home screen topic picker immediately refreshes today's numbers (`showToday()`), and `today-due`,
      `today-new`, and `allDone` consistently filter by the selected focus topic.
    - Guarded empty sessions gracefully (no `NaN%` or crashes), added mid-session quit confirmation
      when progress has been made, ignored OS/browser modifier combos (`Cmd/Ctrl/Alt`) in all keyboard
      handlers, prevented empty/unfocused `Enter` submission in typing tasks, fixed multi-touch &
      non-primary mouse buttons + `prefers-reduced-motion` in `swipe.js`, removed `background-attachment:
      fixed` (iOS scroll jank), and added light/dark `theme-color` meta tags.
  - **Pedagogical efficacy (`progress.js`, `cards.js`, `listen.js`, `quiz.js`, `drills.js`, `rules.js`, `grammar.js`, `data/grammar.json`, `data/vocab-2.json`):**
    - Upgraded SM-2 scheduling: deterministic rating previews (button interval always matches committed
      interval), distinct Hard (`1 T`) vs Good (`2 T`) vs Easy (`4 T`) on new cards, softened lapse
      cliff (mature cards retain 25% stability on relearn instead of dropping to 1 day), early-review
      safety (`Hard` never postpones due date), Day-1 false-lapse prevention in `Vokabel-Check`,
      automatic leech recovery (`ivl ≥ 21`, 3+ streak) with per-word deduplication, smarter `de-it`
      unlock (`reps ≥ 2` or `ivl ≥ 3`), and interleaved overdue queue ordering (`elapsed / ivl`).
    - Fixed listening & dictation pipeline: listening cards now use `kind: "hoeren"` + `itemKind`
      so they never consume `newBudget` and replay as listening tasks when missed; sentence choice
      distractors always fall back to `sentences`; dictation no longer mistakes spaced vocab nouns
      (`il pane`) for sentences.
    - Typing & dictation upgrades: touch-friendly Italian accent bar (`à è é ì ò ù`) that keeps input
      focus, iOS `l' ` normalization, typewriter apostrophe accents (`citta'` → Hard + tip),
      wrong-article gender feedback (`il casa` → weiblich), and character-level visual diff.
    - Drills & data fixes: non-breaking spaces in `promptWithBlank`, fixed `l'acqua` spacing & `mf`
      explanation (`statt lo/la`), case-sensitive Satzbau decoys, stripped trailing commas from tiles,
      hidden decoy hint when 0 decoys, shown `sentence.why` on wrong Satzbau, recorded all missed
      drills into the session summary, normalized 4 clue-leaking gaps in `data/grammar.json` (with
      automatic progress key migration), and added `offrire` & `rimanere` to `data/vocab-2.json`.
    - Recency-weighted rule tracking (EMA in `rules.js`) driving `spot`, `topicGaps`, and verb drills
      and displayed on **Fortschritt**; up to 2 due exercises from earlier units in `grammar.js`.
  - **Efficiency & functionality (`audio.js`, `round.js`, `stats.js`, `browser.js`, `index.html`, `style.css`):**
    - Pre-indexed `wordsByDe`, `wordsByCat`, and `wordExampleMap` (contextual example sentences shown
      on flashcard backs & vocabulary browser), cached daily counter, O(N) `mixNewCards` & `spot.js`,
      single `levelInfo()` pass per render, active-screen-only progress bar updates, and zero forced
      synchronous `offsetWidth` reflows per card.
    - New features: 1-step Undo for flashcard ratings (`↩ Rückgängig` / `Z`), personal mnemonics
      ("Eselsbrücken" in `babbler-notes-v1` on card backs, leech list, and vocab browser), full
      Vocabulary Browser & Search (`browser.js`, opened from **Fortschritt**), `"Dieses Thema üben"`
      targeted unit practice on **Grammatik**, ranked Italian voice selector + test button + auto-speak
      toggle in **Mehr**, `🐢` slow audio on flashcards & feedback, desktop shortcuts (`R`/`S`/`Z`/`Space`/`Escape`),
      and a11y polish (`:focus-visible`, `inert`, `aria-live`, `aria-current`, `aria-pressed`).
  - **Simplified Fortschritt & Grammatik + iPhone PWA icon/name polish (`stats.js`, `grammar.js`, `manifest.json`, `index.html`, `sw.js`, `style.css`):**
    - **Fortschritt** decluttered to ~1.5 iPhone screens: one top **Übersicht** card (Niveau,
      compact bars to next Niveau, 3-tile glance for Wörter / Grammatik / Sätze, Wörterbuch & Suche,
      and collapsible `Alle 5 Niveaus`), up to 5 compact **Schwierige Wörter** rows (with `"Alle N
      anzeigen"` toggle), clean **Nächste 7 Tage** chart (`"Fällige Karten pro Tag"`), and closed-by-default
      `<details>` sections for `Wörter nach Thema`, `Regel-Überblick`, and `Weitere Zahlen` (redundant
      standalone Grammatik card removed).
    - **Grammatik** simplified to an **Aktuelles Thema** hero card (`Erklärung` + `Üben` side by side,
      or `Zufällig üben` once all 19 are done), simple filter pills (`Alle` · `Offen` · `Geschafft`),
      strict linear `1 → 19` learning order, and a compact progress subtitle on the detail screen.
    - **iPhone PWA name & icon refresh**: `manifest.json` (`name`/`short_name`: `"Talk-IT"`) and
      `index.html` (`apple-touch-icon` 180×180, `icon-192`, `manifest.json`) carry `?v=talkit`
      cache-busting, matched cleanly by `sw.js` (`ignoreSearch: true` and awaited `cache.put()`).
  - **QA hardening (`progress.js`, `swipe.js`, `round.js`, `util.js`, `quiz.js`, `spot.js`):**
    - Fixed SM-2 early-review check (`today < e.due` and `late = Math.max(0, daysBetween(e.due, today))`)
      so cards reviewed early never get trapped due on their due date.
    - Added `swiper.cancel()` cancelling in-flight fly-out timers on Quit and Undo + guarded `answer()`
      with `if (!inSession) return;`.
    - Added `isInteractiveControl()` so global `Enter`/`Space` shortcuts never hijack focused `<button>` controls.
  - **Automated tests (`tests/talk-it.test.mjs`):** zero-dependency `node --test` suite (23 tests)
    verifying SRS math, early-review safety, mid-fly swipe cancel/quit safety, grading, drills,
    backup validation/rollback, audio ranking, PWA cache-busting, grammar progress, and full JSON +
    `sw.js` integrity. All 20 `.js` files pass `node --check` and all 23 tests pass.

## iPhone: install & transfer progress
1. On the iPhone open **Safari** → https://montys-spec.github.io/babbler/ (address keeps the old name) → Teilen (□↑) →
   **"Zum Home-Bildschirm"** → Hinzufügen. Then always start Babbler from the home-screen icon.
2. Transfer from the Mac: open Babbler on the Mac as before (start.command) → tab **Mehr** → **"Sicherung speichern"**
   → AirDrop to the iPhone (in Chrome the file is downloaded; then Finder → right-click → Teilen → AirDrop).
3. On the iPhone, **in the home-screen app** (not in a Safari tab – they have separate storage):
   tab **Mehr** → **"Sicherung laden"** → choose the file (Dateien → Downloads) → confirm.

## Files
- `index.html` – all screens: the four tabs (Heute, Grammatik, Fortschritt, Mehr) and the session
  screens (section title, card, spot, quiz, result); the tab bar
- `style.css` – design (colours defined once at the top)
- `util.js` – small helpers (find element, switch screen, shuffle, random number)
- `progress.js` – spaced repetition (SM-2 like Anki), daily limit for new words, choosing cards
- `rules.js` – counting right/wrong per grammar rule, weighted picking
- `journey.js` – Etappen: counting solved tasks (shown on the Fortschritt page)
- `cards.js` – turns words/sentences into cards (direction, sentence levels), coloured articles
- `audio.js` – pronunciation (🔊)
- `swipe.js` – the drag/swipe gesture for the card
- `round.js` – a session: sections, flashcards with rating buttons, relearning, result screen
- `spot.js` – one "Fehler finden" task
- `quiz.js` – multiple choice, fill the gap, typing
- `drills.js` – drills built from the data: Artikel, Mehrzahl, Verbformen, Satz bauen
- `grammar.js` – grammar units: current unit, explanations, Grammatik screen
- `level.js` – Niveau 1–5, the session plan per Niveau, the progress line text
- `stats.js` – the Fortschritt page (all progress details, rule overview, leeches with Eselsbrücken)
- `browser.js` – vocabulary browser & search (all words, filters, audio, examples, Eselsbrücken)
- `listen.js` – listening tasks (hear → choose, dictation)
- `speak.js` – speaking: conversations as self-check cards
- `app.js` – home screen "Heute", settings, putting a session together, loading & indexing the data,
  registers the service worker
- `backup.js` – validated atomic backup & transfer of the progress (file)
- `sw.js` – service worker: stale-while-revalidate offline mode (list of all app files inside)
- `tests/talk-it.test.mjs` – zero-dependency Node (`node --test`) automated verification suite
- `manifest.json`, `icons/` – iPhone app name and icons
- `data/vocab.json`, `data/vocab-2.json`, `data/vocab-3.json` – words of Stufe 1 / 2 / 3
  (`{ "it", "de", "cat", "g"?, "pl"? }`), order matters (most useful first); every `it` unique across all three
- `data/sentences.json` – sentences (`{ "cat", "level", "it", "de", "wrong", "why", "rule" }`)
- `data/gaps.json` – gap sentences (`{ "cat", "level", "text" with ___, "answer", "options", "de", "why", "rule" }`)
- `data/core.json` – the most important everyday words (Italian text), learned first in this order
- `data/verbs.json` – verbs for the verb drills (`{ "it", "de", "unit", "present": [6 forms], "pp",
  "aux"? }`); "unit" = grammar unit that unlocks the verb; no "aux" = no Perfekt drill (aux unclear)
- `data/dialogues.json` – conversations (`{ "id", "level", "title", "situation",
  "turns": [{ "q", "qDe", "hint", "answers": [model answer, alternatives…] }] }`)
- `data/grammar.json` – grammar units in learning order (`{ "id", "topic", "rule", "title", "intro",
  "table": { "head", "rows" }, "tips", "exercises": [gap-like objects] }`); progress keys `gram|<id>|<text>`
- `start.command` – local starter (double-click)
- `.claude/launch.json` – lets Claude Code start the same local server for its own browser tests

## Notes on the content
- Progress is keyed by the Italian text (`it`), so every `it` must be unique within its file.
  Changing an `it` text later resets that item's progress.
- Months are given without article (Italian normally uses none: "a gennaio"); days with article (il lunedì).
- Adjectives are listed in the masculine singular form only (e.g. "piccolo", not "piccola").
- Each "wrong" sentence contains exactly one mistake, chosen so that it is clearly wrong in standard
  Italian (no colloquial variants that some speakers accept).
- No translation is uncertain; words with several meanings have a note in brackets.
- Stufe 3 – worth knowing / please double-check if it matters professionally:
  - English loanwords used in Italian: la compliance, il rating, la privacy, il budget, il backup,
    il cloud, la mail (also "l'e-mail"), i social media (colloquially "i social").
  - "il consiglio di amministrazione" is translated "Verwaltungsrat / Vorstand"; Italian and
    German/Swiss board structures don't map one to one.
  - "il codice fiscale" is the Italian personal tax code, translated "Steuernummer".
  - "la Borsa" (stock exchange) is written with a capital B, unlike "la borsa" (bag).

## Next
- Monty: test the updated Talk-IT build locally (`start.command`) and on iPhone before pushing.
- Ideas, not decided: a level 4 for sentences; feminine/plural forms for adjectives;
  more conversations.

## Open questions
- Rename the GitHub repository / web address to "talk-it" too? Only together with re-installing
  the app on the iPhone (progress would need a backup first, see below).
