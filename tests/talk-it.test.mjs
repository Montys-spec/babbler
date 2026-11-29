import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");

function createStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  const proxy = new Proxy(
    {
      getItem(k) {
        return store.has(k) ? store.get(k) : null;
      },
      setItem(k, v) {
        store.set(String(k), String(v));
      },
      removeItem(k) {
        store.delete(k);
      },
      clear() {
        store.clear();
      },
      get length() {
        return store.size;
      },
      key(i) {
        return [...store.keys()][i] ?? null;
      },
    },
    {
      ownKeys() {
        return [...store.keys()];
      },
      getOwnPropertyDescriptor(target, prop) {
        if (store.has(prop)) {
          return { enumerable: true, configurable: true, value: store.get(prop) };
        }
        return Object.getOwnPropertyDescriptor(target, prop);
      },
    }
  );
  return { storage: proxy, store };
}

function loadAppContext(initialStorage = {}) {
  const { storage, store } = createStorage(initialStorage);
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    setTimeout,
    clearTimeout,
    localStorage: storage,
    window: {},
    words: [],
    sentences: [],
    gaps: [],
    wordsByDe: new Map(),
    wordsByCat: new Map(),
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const scripts = [
    "util.js",
    "progress.js",
    "rules.js",
    "journey.js",
    "cards.js",
    "audio.js",
    "quiz.js",
    "drills.js",
    "grammar.js",
    "listen.js",
    "speak.js",
    "level.js",
    "backup.js",
  ];
  for (const file of scripts) {
    const code = fs.readFileSync(path.join(ROOT, file), "utf8");
    vm.runInContext(code, ctx, { filename: file });
  }
  // Expose lexical let/const bindings as live properties on ctx for concise test assertions.
  vm.runInContext(`
    Object.defineProperties(globalThis, {
      progress: { get: () => progress, set: (v) => { progress = v; } },
      GRADE: { get: () => GRADE },
      newBudget: { get: () => newBudget, set: (v) => { newBudget = v; } },
      ruleStats: { get: () => ruleStats, set: (v) => { ruleStats = v; } },
      grammarUnits: { get: () => grammarUnits },
    });
  `, ctx);
  return { ctx, store };
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf8"));
}

// ============================================================================
// 1. SM-2 Scheduling, Deterministic Previews & Retention
// ============================================================================

test("SM-2 previews match committed state identically and Hard/Good/Easy are distinct on new cards", () => {
  const { ctx } = loadAppContext();
  const previews = ctx.previewStates("il pane", "2026-05-01");
  assert.equal(previews[1].ivl, 0);
  assert.equal(previews[2].ivl, 1);
  assert.equal(previews[3].ivl, 2);
  assert.equal(previews[4].ivl, 4);
  assert.equal(ctx.intervalLabel(previews[1].ivl), "gleich");
  assert.equal(ctx.intervalLabel(previews[2].ivl), "1 T");
  assert.equal(ctx.intervalLabel(previews[3].ivl), "2 T");
  assert.equal(ctx.intervalLabel(previews[4].ivl), "4 T");

  // Mature card: preview fuzz must match committed state 100%
  ctx.progress["il libro"] = {
    box: 3, ivl: 10, ease: 2.5, reps: 4, lapses: 0, streak: 4,
    last: "2026-04-21", due: "2026-05-01",
  };
  for (let i = 0; i < 30; i++) {
    const p = ctx.previewStates("il libro", "2026-05-01");
    assert.ok(p[2].ivl <= p[3].ivl && p[3].ivl <= p[4].ivl);
    ctx.review("il libro", ctx.GRADE.good, p[3]);
    assert.equal(ctx.progress["il libro"].ivl, p[3].ivl);
    assert.equal(ctx.progress["il libro"].due, p[3].due);
    // Reset for next iteration
    ctx.progress["il libro"] = {
      box: 3, ivl: 10, ease: 2.5, reps: 4, lapses: 0, streak: 4,
      last: "2026-04-21", due: "2026-05-01",
    };
  }
});

test("SM-2 softens lapse cliff for mature cards", () => {
  const { ctx } = loadAppContext();
  ctx.progress["la casa"] = {
    box: 5, ivl: 60, ease: 2.5, reps: 8, lapses: 0, streak: 6,
    last: "2026-03-02", due: "2026-05-01",
  };
  const afterFail = ctx.nextState("la casa", ctx.GRADE.again, { today: "2026-05-01" });
  assert.equal(afterFail.ivl, 0);
  assert.equal(afterFail.lapses, 1);
  assert.equal(afterFail.relearnIvl, 15);
  assert.equal(afterFail.streak, 0);

  ctx.progress["la casa"] = afterFail;
  const afterRelearnGood = ctx.nextState("la casa", ctx.GRADE.good, { today: "2026-05-01" });
  assert.equal(afterRelearnGood.ivl, 15);
  assert.equal(afterRelearnGood.relearnIvl, undefined);

  const afterRelearnHard = ctx.nextState("la casa", ctx.GRADE.hard, { today: "2026-05-01" });
  assert.ok(afterRelearnHard.ivl >= 1 && afterRelearnHard.ivl < afterRelearnGood.ivl);
});

test("SM-2 early review never postpones due date on Hard and prevents Day-1 false lapses", () => {
  const { ctx } = loadAppContext();
  // Card due in 8 days (ivl 10, reviewed 2 days ago)
  ctx.progress["il vino"] = {
    box: 3, ivl: 10, ease: 2.5, reps: 4, lapses: 0, streak: 4,
    last: "2026-04-29", due: "2026-05-09",
  };
  const hardEarly = ctx.nextState("il vino", ctx.GRADE.hard, { today: "2026-05-01" });
  assert.ok(hardEarly.due <= "2026-05-09", `Hard postponed due to ${hardEarly.due}`);

  const goodEarly = ctx.nextState("il vino", ctx.GRADE.good, { today: "2026-05-01" });
  assert.equal(goodEarly.due, "2026-05-09");

  // Brand-new card introduced today, then missed minutes later in Vokabel-Check: 0 lapses!
  ctx.progress["il pane"] = ctx.nextState("il pane", ctx.GRADE.good, { today: "2026-05-01" });
  assert.equal(ctx.progress["il pane"].reps, 1);
  const missedSameDay = ctx.nextState("il pane", ctx.GRADE.again, { today: "2026-05-01" });
  assert.equal(missedSameDay.lapses, 0);
});

test("Leech detection and automatic recovery after mastery", () => {
  const { ctx } = loadAppContext();
  ctx.progress["il treno"] = {
    box: 1, ivl: 2, ease: 1.5, reps: 10, lapses: 4, streak: 1,
    last: "2026-04-29", due: "2026-05-01",
  };
  assert.equal(ctx.isLeech("il treno"), true);

  // Recovered once ivl >= 21 and streak >= 3
  ctx.progress["il treno"].ivl = 21;
  ctx.progress["il treno"].streak = 2;
  assert.equal(ctx.isLeech("il treno"), true);
  ctx.progress["il treno"].streak = 3;
  assert.equal(ctx.isLeech("il treno"), false);
});

test("Smarter de-it unlock requires stabilised it-de card (backward-compatible)", () => {
  const { ctx } = loadAppContext();
  const word = { it: "il tavolo", de: "der Tisch", cat: "Haus", g: "m", rank: 1, stufe: 1 };
  // After 1 tap (reps: 1, ivl: 2): de-it stays locked
  ctx.progress["il tavolo"] = { box: 1, ivl: 2, ease: 2.5, reps: 1, lapses: 0, streak: 1, last: "2026-05-01", due: "2026-05-03" };
  let cards = ctx.buildCards("wort", [word]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].dir, "it-de");

  // After 2nd rep: de-it unlocks
  ctx.progress["il tavolo"].reps = 2;
  cards = ctx.buildCards("wort", [word]);
  assert.equal(cards.length, 2);

  // Legacy card that already has de-it progress stays unlocked even if it-de reps === 1
  ctx.progress["il tavolo"].reps = 1;
  ctx.progress["wort|de-it|il tavolo"] = { box: 1, ivl: 1, ease: 2.5, reps: 1, lapses: 0, streak: 1, last: "2026-05-01", due: "2026-05-02" };
  cards = ctx.buildCards("wort", [word]);
  assert.equal(cards.length, 2);
});

test("Overdue queue interleaves manageable and heavily overdue cards and supports topic-filtered forecast", () => {
  const { ctx } = loadAppContext();
  const today = ctx.dateString(0);
  const mk = (it, ivl, daysAgoDue) => {
    const due = ctx.addDays(today, -daysAgoDue);
    const last = ctx.addDays(due, -ivl);
    ctx.progress[it] = { box: 2, ivl, ease: 2.5, reps: 3, lapses: 0, streak: 3, last, due };
    return { kind: "wort", key: it, dir: "it-de", level: 1, stufe: 1, rank: 1, item: { it } };
  };
  const m1 = mk("m1", 10, 1);   // ratio 1.1 (manageable)
  const m2 = mk("m2", 10, 2);   // ratio 1.2 (manageable)
  const h1 = mk("h1", 5, 30);   // ratio 7.0 (heavy)
  const h2 = mk("h2", 5, 40);   // ratio 9.0 (heavy)
  const picked = ctx.pickRound([h2, h1, m2, m1], 4);
  // Expect 2 manageable first, then 1 heavy, then remaining heavy
  assert.deepEqual(Array.from(picked, (c) => c.key), ["m1", "m2", "h1", "h2"]);

  // Topic-filtered dueForecast
  const filtered = ctx.dueForecast(2, new Set(["m1", "h1"]));
  assert.equal(filtered[0], 2);
  const global = ctx.dueForecast(2);
  assert.equal(global[0], 4);
});

test("1-step Undo snapshot restores card progress and daily counter, and notes persist", () => {
  const { ctx } = loadAppContext();
  const before = ctx.snapshotCard("il gatto");
  ctx.review("il gatto", ctx.GRADE.good);
  assert.ok(ctx.progress["il gatto"]);
  assert.equal(ctx.loadDaily().introduced, 1);

  ctx.restoreCardSnapshot(before);
  assert.equal(ctx.progress["il gatto"], undefined);
  assert.equal(ctx.loadDaily().introduced, 0);

  ctx.setNote("il gatto", "Klingt wie Kater");
  assert.equal(ctx.noteOf("il gatto"), "Klingt wie Kater");
  ctx.setNote("il gatto", "   ");
  assert.equal(ctx.noteOf("il gatto"), "");
});

test("Grammar key migration preserves progress on normalized grammar exercises", () => {
  const oldKey = "gram|artikel|___amico di Marco è simpatico.";
  const newKey = "gram|artikel|___ amico di Marco è simpatico.";
  const { ctx } = loadAppContext({
    "babbler-progress-v1": JSON.stringify({
      [oldKey]: { box: 2, ivl: 3, ease: 2.5, reps: 2, lapses: 0, last: "2026-04-28", due: "2026-05-01" },
    }),
  });
  assert.equal(ctx.progress[oldKey], undefined);
  assert.equal(ctx.progress[newKey].ivl, 3);
});

// ============================================================================
// 2. Rules Recency Weighting (rules.js)
// ============================================================================

test("rules.js uses recency EMA and stays backward-compatible with legacy entries", () => {
  const { ctx } = loadAppContext({
    "babbler-rules-v1": JSON.stringify({ artikel: { seen: 10, missed: 8 } }),
  });
  const initialWeak = ctx.ruleWeakness("artikel");
  assert.ok(initialWeak > 0.7);

  // 5 recent right answers should recover weakness substantially
  for (let i = 0; i < 5; i++) ctx.recordRule("artikel", true);
  assert.ok(ctx.ruleWeakness("artikel") < 0.25, `Expected recovery, got ${ctx.ruleWeakness("artikel")}`);

  const summary = ctx.ruleSummary();
  assert.equal(summary.length, 1);
  assert.equal(summary[0].rule, "artikel");
  assert.ok(summary[0].strength >= 75);
});

// ============================================================================
// 3. Typing, Dictation, Listening Pipeline & Char Diff
// ============================================================================

test("Listening cards use kind 'hoeren', do not consume newBudget, and sentence choice falls back to sentences", () => {
  const { ctx } = loadAppContext();
  const word = { it: "il pane", de: "das Brot", cat: "Essen", g: "m", rank: 1, stufe: 1 };
  const sents = [
    { it: "Buongiorno, signora!", de: "Guten Tag, gnädige Frau!", cat: "Begrüßung", level: 1, rank: 1 },
    { it: "Come stai oggi?", de: "Wie geht es dir heute?", cat: "Alltag", level: 1, rank: 2 },
    { it: "Vorrei un caffè.", de: "Ich hätte gern einen Kaffee.", cat: "Essen", level: 1, rank: 3 },
    { it: "Dove abiti adesso?", de: "Wo wohnst du jetzt?", cat: "Alltag", level: 1, rank: 4 },
  ];
  ctx.words = [word, { it: "il vino", de: "der Wein", cat: "Essen", g: "m" }, { it: "la casa", de: "das Haus", cat: "Haus", g: "f" }, { it: "il libro", de: "das Buch", cat: "Schule", g: "m" }];
  ctx.sentences = sents;
  ctx.progress["il pane"] = { box: 1, ivl: 2, ease: 2.5, reps: 2, lapses: 0, last: "2026-05-01", due: "2026-05-03" };
  ctx.progress["satz|it-de|" + sents[0].it] = { box: 1, ivl: 2, ease: 2.5, reps: 2, lapses: 0, last: "2026-05-01", due: "2026-05-03" };

  const lcWord = ctx.listeningCards("wort", [word], "diktat");
  assert.equal(lcWord[0].kind, "hoeren");
  assert.equal(lcWord[0].itemKind, "wort");

  // Even with newBudget === 0, pickRound still picks listening cards!
  ctx.newBudget = 0;
  const picked = ctx.pickRound(lcWord, 1);
  assert.equal(picked.length, 1);
  assert.equal(ctx.newBudget, 0);

  // Sentence choice with only 1 sentence in topicPool must fall back to sentences, NEVER words
  const lcSent = ctx.listeningCards("satz", [sents[0]], "wahl")[0];
  const task = ctx.makeChoiceTask(lcSent, [sents[0]], sents);
  assert.equal(task.options.length, 4);
  for (const opt of task.options) {
    assert.ok(sents.includes(opt), `Unexpected non-sentence distractor: ${opt.it}`);
  }
});

test("checkDictation distinguishes vocab nouns with spaces from real sentences", () => {
  const { ctx } = loadAppContext();
  const bread = { it: "il pane", de: "das Brot", g: "m" };
  // 2-character error on a vocab noun with space MUST be wrong!
  const resWord = ctx.checkDictation("il pxxe", bread, "wort");
  assert.equal(resWord.right, false);

  // True sentence gets small-slip tolerance (<= 2 edits)
  const sent = { it: "Il treno arriva alle otto.", de: "Der Zug kommt um acht an.", wrong: "Il treno arriva a le otto." };
  const resSent = ctx.checkDictation("Il treno ariva alle oto", sent, "satz");
  assert.equal(resSent.right, true);
  assert.equal(resSent.hard, true);

  // iOS space after apostrophe & typewriter apostrophe accent
  assert.equal(ctx.checkDictation("l' acqua", { it: "l'acqua", de: "das Wasser", g: "f" }, "wort").right, true);
  const resAccent = ctx.checkDictation("la citta'", { it: "la città", de: "die Stadt", g: "f" }, "wort");
  assert.equal(resAccent.right, true);
  assert.equal(resAccent.hard, true);
});

test("checkTyped handles wrong article, missing article, l' space, apostrophe accents, synonyms and char diff", () => {
  const { ctx } = loadAppContext();
  const casa = { it: "la casa", de: "das Haus", g: "f" };
  const acqua = { it: "l'acqua", de: "das Wasser", g: "f" };
  const citta = { it: "la città", de: "die Stadt", g: "f" };
  const perche = { it: "perché", de: "warum" };
  const rimanere = { it: "rimanere", de: "bleiben" };
  const restare = { it: "restare", de: "bleiben" };
  ctx.words = [casa, acqua, citta, perche, rimanere, restare];
  ctx.wordsByDe = new Map([
    ["das Haus", [casa]],
    ["das Wasser", [acqua]],
    ["die Stadt", [citta]],
    ["warum", [perche]],
    ["bleiben", [restare, rimanere]],
  ]);

  // Wrong article feedback
  const wrongArt = ctx.checkTyped("il casa", casa);
  assert.equal(wrongArt.right, false);
  assert.match(wrongArt.verdict, /Falscher Artikel.*casa.*weiblich/);

  // Missing article feedback
  const missingArt = ctx.checkTyped("casa", casa);
  assert.equal(missingArt.right, false);
  assert.match(missingArt.verdict, /Artikel fehlt/);

  // iOS space after apostrophe
  assert.equal(ctx.checkTyped("l' acqua", acqua).right, true);

  // Typewriter apostrophe accent
  const accentApos = ctx.checkTyped("perche'", perche);
  assert.equal(accentApos.right, true);
  assert.equal(accentApos.hard, true);

  // Synonym via wordsByDe
  assert.equal(ctx.checkTyped("restare", rimanere).right, true);

  // Character diff detects substitution / deletion / insertion cleanly
  const diff = ctx.buildCharDiff("la cassa", "la casa");
  assert.ok(diff.some((op) => op.type === "del" && op.got === "s"));
});

// ============================================================================
// 4. Drills, Satzbau & Grammar
// ============================================================================

test("Drills: articleWhy handles mf nouns, gapSolved collapses apostrophe space, Satzbau handles case-only decoys & commas", () => {
  const { ctx } = loadAppContext();
  assert.match(ctx.articleWhy("l'", { g: "mf" }), /statt lo\/la/);
  assert.match(ctx.articleWhy("l'", { g: "f" }), /statt la/);
  assert.match(ctx.articleWhy("l'", { g: "m" }), /statt lo\)/);

  assert.equal(ctx.gapSolved({ text: "___ amico di Marco è simpatico.", answer: "L'" }), "L'amico di Marco è simpatico.");
  assert.equal(ctx.gapSolved({ text: "Vorrei ___ insalata.", answer: "un'" }), "Vorrei un'insalata.");
  assert.equal(ctx.gapSolved({ text: "Vengo ___ ufficio.", answer: "dall'" }), "Vengo dall'ufficio.");
  assert.equal(ctx.gapSolved({ text: "È ___ amico mio.", answer: "un" }), "È un amico mio.");

  // Satzbau case-only decoy
  const sentCase = { it: "Oggi è domenica.", de: "Heute ist Sonntag.", wrong: "Oggi è Domenica.", why: "Wochentage schreibt man klein." };
  const taskCase = ctx.makeSatzbauTask({ kind: "satzbau", item: sentCase, key: "satzbau|1" });
  assert.equal(taskCase.caseSensitive, true);
  assert.equal(taskCase.hasDecoys, true);
  assert.equal(ctx.checkSatzbau("Oggi è Domenica", taskCase), false);
  assert.equal(ctx.checkSatzbau("Oggi è domenica", taskCase), true);

  // Satzbau strips trailing commas from tiles and hides decoy hint when 0 decoys
  const sentComma = { it: "Scusi, dov'è il bagno?", de: "Entschuldigung, wo ist die Toilette?", wrong: "" };
  const taskComma = ctx.makeSatzbauTask({ kind: "satzbau", item: sentComma, key: "satzbau|2" });
  assert.equal(taskComma.hasDecoys, false);
  assert.ok(!taskComma.tiles.some((t) => t.endsWith(",")), `Comma leaked in tiles: ${taskComma.tiles}`);
  assert.equal(ctx.checkSatzbau("Scusi dov'è il bagno", taskComma), true);
});

test("grammarForSession includes up to 2 due exercises from earlier units", () => {
  const { ctx } = loadAppContext();
  const units = readJson("data/grammar.json");
  ctx.prepareGrammar(units);
  const today = ctx.dateString(0);
  // Mark unit 0 done with 2 exercises due today
  units[0].exercises.forEach((ex, i) => {
    const key = "gram|" + units[0].id + "|" + ex.text;
    ctx.progress[key] = {
      box: 2, ivl: 3, ease: 2.5, reps: 2, lapses: 0, streak: 2,
      last: ctx.addDays(today, -3),
      due: i < 2 ? today : ctx.addDays(today, 5),
    };
  });
  const session = ctx.grammarForSession(4);
  assert.equal(session.index, 1);
  const fromUnit0 = session.cards.filter((c) => c.item.unitId === units[0].id);
  assert.equal(fromUnit0.length, 2);
});

// ============================================================================
// 5. Backup Validation & Atomic Rollback
// ============================================================================

test("Backup validation rejects malformed inputs and rolls back atomically on storage failure", () => {
  const { ctx, store } = loadAppContext({
    "babbler-progress-v1": JSON.stringify({ "il pane": { box: 3 } }),
    "babbler-notes-v1": JSON.stringify({ "il pane": "Panini!" }),
  });

  // collectBackup includes babbler-notes-v1
  const collected = ctx.collectBackup();
  assert.equal(collected.app, "Talk-IT");
  assert.ok("babbler-notes-v1" in collected.data);

  // Malformed payloads rejected cleanly
  assert.equal(ctx.validateBackupObject(null).ok, false);
  assert.equal(ctx.validateBackupObject([]).ok, false);
  assert.equal(ctx.validateBackupObject({ app: "Other", data: {} }).ok, false);
  assert.equal(ctx.validateBackupObject({ app: "Talk-IT", data: null }).ok, false);
  assert.equal(ctx.validateBackupObject({ app: "Talk-IT", data: [] }).ok, false);
  assert.equal(ctx.validateBackupObject({ app: "Talk-IT", data: { "foreign-key": "{}" } }).ok, false);
  assert.equal(ctx.validateBackupObject({ app: "Talk-IT", data: { "babbler-progress-v1": "{broken json" } }).ok, false);
  assert.equal(ctx.validateBackupObject({ app: "Talk-IT", data: { "babbler-progress-v1": 123 } }).ok, false);

  // Invalid date handled gracefully
  const okBadDate = ctx.validateBackupObject({
    app: "Babbler",
    created: "not-a-date",
    data: { "babbler-progress-v1": "{}" },
  });
  assert.equal(okBadDate.ok, true);
  assert.equal(okBadDate.dateText, "unbekanntem Datum");

  // Simulate mid-restore QuotaExceededError → exact rollback!
  const origSetItem = ctx.localStorage.setItem;
  let calls = 0;
  ctx.localStorage.setItem = (k, v) => {
    calls++;
    if (calls === 2) throw new Error("QuotaExceededError");
    origSetItem(k, v);
  };
  const restoreRes = ctx.restoreBackupData({
    "babbler-progress-v1": JSON.stringify({ newWord: { box: 1 } }),
    "babbler-daily-v1": JSON.stringify({ limit: 10 }),
  });
  ctx.localStorage.setItem = origSetItem;
  assert.equal(restoreRes.ok, false);
  assert.equal(JSON.parse(store.get("babbler-progress-v1"))["il pane"].box, 3);
  assert.equal(JSON.parse(store.get("babbler-notes-v1"))["il pane"], "Panini!");
});

// ============================================================================
// 6. Full JSON Data & Service Worker Precache Integrity
// ============================================================================

test("All data/*.json files satisfy schema, article, verb coverage and no-clue-leak invariants", () => {
  const v1 = readJson("data/vocab.json");
  const v2 = readJson("data/vocab-2.json");
  const v3 = readJson("data/vocab-3.json");
  const allVocab = [...v1, ...v2, ...v3];
  const seenIt = new Set();
  const articleRe = /^(il |lo |la |i |gli |le |l')/;

  for (const w of allVocab) {
    assert.ok(w.it && w.de && w.cat, `Invalid vocab entry: ${JSON.stringify(w)}`);
    assert.ok(!seenIt.has(w.it), `Duplicate Italian word across vocab files: ${w.it}`);
    seenIt.add(w.it);
    if (w.g) {
      assert.match(w.it, articleRe, `Noun missing definite article: ${w.it}`);
    }
  }

  // Every verb in verbs.json exists in vocab
  const verbs = readJson("data/verbs.json");
  for (const v of verbs) {
    assert.ok(seenIt.has(v.it), `Verb missing from vocabulary: ${v.it}`);
    assert.equal(v.present.length, 6, `Verb present forms != 6: ${v.it}`);
  }

  // No clue-leaking gaps (no ___ glued directly to a letter) and every answer is in options
  const grammar = readJson("data/grammar.json");
  for (const u of grammar) {
    assert.ok(u.id && u.title && u.exercises.length > 0);
    for (const ex of u.exercises) {
      assert.ok(ex.text.includes("___"), `Missing ___ in grammar ${u.id}: ${ex.text}`);
      assert.ok(!/___[A-Za-zÀ-ÿ]/.test(ex.text), `Clue-leaking gap in grammar ${u.id}: ${ex.text}`);
      assert.ok(ex.options.includes(ex.answer), `Answer not in options in grammar ${u.id}: ${ex.text}`);
    }
  }

  const gaps = readJson("data/gaps.json");
  for (const g of gaps) {
    assert.ok(g.text.includes("___"), `Missing ___ in gap: ${g.text}`);
    assert.ok(!/___[A-Za-zÀ-ÿ]/.test(g.text), `Clue-leaking gap: ${g.text}`);
    assert.ok(g.options.includes(g.answer), `Answer not in options in gap: ${g.text}`);
  }

  const sentences = readJson("data/sentences.json");
  for (const s of sentences) {
    assert.ok(s.it && s.de && s.wrong && s.why && s.rule && s.level);
  }

  const dialogues = readJson("data/dialogues.json");
  for (const d of dialogues) {
    assert.ok(d.id && d.title && d.turns.length > 0);
  }

  const core = readJson("data/core.json");
  assert.ok(Array.isArray(core) && core.length > 0);
});

test("sw.js precache list stays 100% in sync with index.html scripts and files on disk", () => {
  const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const htmlSrc = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

  assert.match(swSrc, /const CACHE = "talk-it-v9"/);
  const filesMatch = swSrc.match(/const FILES = \[([\s\S]*?)\];/);
  assert.ok(filesMatch, "FILES array not found in sw.js");
  const swFiles = [...filesMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  // Every listed file exists on disk
  for (const rel of swFiles) {
    if (rel === "./") continue;
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `sw.js lists missing file: ${rel}`);
  }

  // Every script in index.html is in sw.js FILES
  const htmlScripts = [...htmlSrc.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  for (const script of htmlScripts) {
    assert.ok(swFiles.includes(script), `index.html script missing from sw.js FILES: ${script}`);
  }
});

// ============================================================================
// 7. Audio Voice Ranking & Listening Relearn Safety
// ============================================================================

test("audio.js ranks local natural Italian voices ahead of remote/compact voices", () => {
  const { ctx } = loadAppContext();
  const aliceEnhanced = { name: "Alice (Enhanced)", lang: "it-IT", localService: true };
  const federicaLocal = { name: "Federica", lang: "it-IT", localService: true };
  const compactRemote = { name: "Italian Compact", lang: "it-CH", localService: false };
  assert.ok(ctx.scoreItalianVoice(aliceEnhanced) > ctx.scoreItalianVoice(compactRemote));
  assert.ok(ctx.scoreItalianVoice(federicaLocal) > ctx.scoreItalianVoice(compactRemote));
});

test("round.js replays missed listening tasks as listening tasks (never visual cards) and guards empty sessions", () => {
  const { ctx } = loadAppContext();
  const roundCode = fs.readFileSync(path.join(ROOT, "round.js"), "utf8");
  vm.runInContext(roundCode, ctx, { filename: "round.js" });
  vm.runInContext(`
    Object.defineProperties(globalThis, {
      tasks: { get: () => tasks, set: (v) => { tasks = v; } },
      taskIndex: { get: () => taskIndex, set: (v) => { taskIndex = v; } },
    });
  `, ctx);

  // Guard against empty sections: must not throw
  let noticed = false;
  ctx.showEmptySessionNotice = () => { noticed = true; };
  ctx.playSections([]);
  assert.equal(noticed, true);

  // Listening relearn: re-inserts a diktat task, NOT a visual flashcard
  const listenCard = { kind: "hoeren", itemKind: "wort", key: "hoeren|diktat|wort|il pane", item: { it: "il pane", de: "das Brot" } };
  const diktatTask = { type: "diktat", card: listenCard, sectionName: "Hören" };
  ctx.tasks = [diktatTask];
  ctx.taskIndex = 0;
  const idx = ctx.relearnLater(listenCard, diktatTask);
  assert.equal(idx, 1);
  assert.equal(ctx.tasks[1].type, "diktat");
  assert.equal(ctx.tasks[1].retry, true);
});

// ============================================================================
// 8. QA Regression Tests (Early-Review Trap & Mid-Fly Cancel/Quit Race)
// ============================================================================

test("SM-2 card reviewed early on Hard is NOT trapped due forever when reviewed on its due date", () => {
  const { ctx } = loadAppContext();
  ctx.progress["il ponte"] = {
    box: 3, ivl: 10, ease: 2.5, reps: 4, lapses: 0, streak: 4,
    last: "2026-11-20", due: "2026-11-30",
  };
  // Early Hard review on 2026-11-29 (1 day before due)
  const earlyHard = ctx.nextState("il ponte", ctx.GRADE.hard, { today: "2026-11-29", fuzz: 1 });
  assert.ok(earlyHard.due <= "2026-11-30", `Early Hard postponed due to ${earlyHard.due}`);
  ctx.progress["il ponte"] = earlyHard;

  // Now review on the actual due date (2026-11-30): must enter on-time branch, advance due, and keep Hard <= Good <= Easy
  const previews = ctx.previewStates("il ponte", "2026-11-30");
  assert.ok(previews[2].due > "2026-11-30", `Hard did not advance due: ${previews[2].due}`);
  assert.ok(previews[3].due > "2026-11-30", `Good trapped card on due date: ${previews[3].due}`);
  assert.ok(previews[2].ivl <= previews[3].ivl && previews[3].ivl <= previews[4].ivl,
    `Monotonicity violated: Hard=${previews[2].ivl}, Good=${previews[3].ivl}, Easy=${previews[4].ivl}`);
});

test("swipe.js cancel() cancels in-flight fly-out timer and round.js guards answer() after quit", () => {
  const { ctx } = loadAppContext();
  // Controlled timers to deterministically test mid-fly cancellation
  const scheduled = new Map();
  let nextTimerId = 1;
  ctx.setTimeout = (fn) => {
    const id = nextTimerId++;
    scheduled.set(id, fn);
    return id;
  };
  ctx.clearTimeout = (id) => {
    scheduled.delete(id);
  };
  ctx.requestAnimationFrame = () => 1;
  ctx.cancelAnimationFrame = () => {};
  ctx.window = { innerWidth: 390 };

  const swipeCode = fs.readFileSync(path.join(ROOT, "swipe.js"), "utf8");
  vm.runInContext(swipeCode, ctx, { filename: "swipe.js" });
  const roundCode = fs.readFileSync(path.join(ROOT, "round.js"), "utf8");
  vm.runInContext(roundCode, ctx, { filename: "round.js" });
  vm.runInContext(`
    Object.defineProperties(globalThis, {
      inSession: { get: () => inSession, set: (v) => { inSession = v; } },
      tasks: { get: () => tasks, set: (v) => { tasks = v; } },
      taskIndex: { get: () => taskIndex, set: (v) => { taskIndex = v; } },
    });
  `, ctx);

  const fakeCard = {
    style: { transform: "", setProperty() {} },
    classList: { add() {}, remove() {} },
    addEventListener() {},
    setPointerCapture() {},
  };

  let swipedCount = 0;
  const sw = ctx.makeSwipeable(fakeCard, {
    canSwipe: () => true,
    onSwipe: () => { swipedCount++; },
  });

  // Start fly-out, then cancel mid-flight (simulating Quit or Undo during the 250ms animation)
  sw.fly("right", ctx.GRADE.good);
  assert.equal(scheduled.size, 1);
  sw.cancel();
  assert.equal(scheduled.size, 0);
  for (const fn of scheduled.values()) fn();
  assert.equal(swipedCount, 0, "Cancelled fly-out timer must never fire onSwipe");

  // After cancel(), busy must be reset so a subsequent fly-out works cleanly
  sw.fly("right", ctx.GRADE.good);
  assert.equal(scheduled.size, 1);
  for (const fn of [...scheduled.values()]) fn();
  assert.equal(swipedCount, 1);

  // Guard in round.js answer(): must be a no-op when inSession is false
  ctx.tasks = [{ type: "card", card: { key: "il pane", kind: "wort", item: { it: "il pane", de: "das Brot" } } }];
  ctx.taskIndex = 0;
  ctx.inSession = false;
  ctx.answer(ctx.GRADE.good);
  assert.equal(ctx.progress["il pane"], undefined, "answer() must not mutate progress after quitting session");
});

// ============================================================================
// 9. PWA Icon/Name Cache-Busting, sw.js cache.put await & Grammar unitProgress
// ============================================================================

test("PWA manifest, index.html icon links and sw.js cache-busting are properly configured", () => {
  const manifest = readJson("manifest.json");
  assert.equal(manifest.name, "Talk-IT");
  assert.equal(manifest.short_name, "Talk-IT");
  assert.ok(manifest.icons.every((ic) => ic.src.includes("?v=talkit")));

  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(html, /href="manifest\.json\?v=talkit"/);
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="icons\/apple-touch-icon\.png\?v=talkit"/);
  assert.match(html, /href="icons\/icon-192\.png\?v=talkit"/);
  assert.match(html, /name="apple-mobile-web-app-title" content="Talk-IT"/);

  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  assert.match(sw, /ignoreSearch:\s*true/);
  assert.match(sw, /return cache\.put\(/);
});

test("grammar.js unitProgress tracks done/needed/finished accurately", () => {
  const { ctx } = loadAppContext();
  const units = readJson("data/grammar.json");
  ctx.prepareGrammar(units);
  const u0 = units[0];
  let p = ctx.unitProgress(u0);
  assert.equal(p.done, 0);
  assert.equal(p.finished, false);
  assert.ok(p.needed > 0 && p.needed <= 10);

  for (let i = 0; i < p.needed; i++) {
    const key = "gram|" + u0.id + "|" + u0.exercises[i].text;
    ctx.progress[key] = { box: 1, ivl: 2, ease: 2.5, reps: 1, lapses: 0, streak: 1, last: "2026-05-01", due: "2026-05-03" };
  }
  p = ctx.unitProgress(u0);
  assert.equal(p.done, p.needed);
  assert.equal(p.finished, true);
});
