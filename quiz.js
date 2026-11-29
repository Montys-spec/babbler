// Talk-IT – quiz tasks inside a round, all on the same screen (#screen-quiz):
//   { type: "wahl", card, options }  – multiple choice: pick the right translation out of 4
//   { type: "luecke", card }         – fill the gap: pick the missing word out of 3
//   { type: "tippen", card }         – typing: see the German word, type the Italian one
//   { type: "hoeren" | "diktat" … }  – the same, but you hear the Italian instead (listen.js)
// Answers count for the card's progress just like a swipe (see progress.js).

let quizTask = null;      // the task on screen
let quizAnswered = false;
let quizRight = false;
let quizLastAudio = "";   // Italian text to replay with R / S shortcuts

// ---------- Building tasks ----------

// Multiple choice for a word or sentence card. Wrong options use the same direction and the
// same kind of item (sentence vs noun vs non-noun), preferably from the same topic – so the
// article or item type never gives the answer away. Sentence tasks fall back to `sentences`, NEVER `words`.
function makeChoiceTask(card, topicPool, allPool) {
  const answerText = (item) => (card.dir === "it-de" ? item.de : item.it);
  const isSentence = card.itemKind === "satz" || card.kind === "satz";
  const sameKind = isSentence
    ? (item) => item !== card.item
    : (item) => item !== card.item && Boolean(item.g) === Boolean(card.item.g);
  const fallbackPool = allPool || (isSentence ? sentences : words);

  let candidates = (topicPool || []).filter(sameKind);
  if (candidates.length < 3) candidates = (fallbackPool || []).filter(sameKind);

  const wrong = [];
  for (const item of shuffle(candidates)) {
    const text = answerText(item);
    if (text !== answerText(card.item) && !wrong.some((w) => answerText(w) === text)) wrong.push(item);
    if (wrong.length === 3) break;
  }
  return { type: "wahl", card: card, options: shuffle([card.item].concat(wrong)) };
}

// Gap sentences as cards, so pickRound can choose them (due first, then new).
// Like sentences, harder levels only appear once you have reached that sentence level.
function gapCards(topicGaps, topicSentences) {
  const maxLevel = unlockedLevel(topicSentences);
  return topicGaps
    .map((gap) => ({
      kind: "luecke", item: gap, key: "luecke|" + gap.text, level: gap.level, rank: gap.rank, stufe: gap.stufe,
    }))
    .filter((card) => card.level <= maxLevel || boxOf(card.key) >= 0);
}

// The full sentence with the gap filled in. Strips space after apostrophe answers ("L'" + " amico" → "L'amico").
function gapSolved(gap) {
  if (gap.answer && gap.answer.endsWith("'")) return gap.text.replace(/___\s*/, gap.answer);
  return gap.text.replace("___", gap.answer);
}

// ---------- Showing a task ----------

function showQuizTask(task) {
  quizTask = task;
  quizAnswered = false;
  quizLastAudio = "";
  $("quiz-options").innerHTML = "";
  $("quiz-feedback").innerHTML = "";
  $("quiz-feedback").classList.add("hidden");
  $("quiz-type-form").classList.add("hidden");
  $("btn-quiz").classList.add("hidden");
  $("btn-quiz").disabled = false;
  $("quiz-prompt").lang = "";
  if (task.type === "wahl" || task.type === "hoeren") showChoice(task);
  else if (task.type === "luecke") showGap(task);
  else if (task.type === "tippen" || task.type === "diktat") showTyping(task);
  else if (task.type === "satzbau") showSatzbau(task);
  else showDrill(task);  // artikel, mehrzahl, verb (drills.js)
}

// Listening tasks (listen.js): ▶ buttons instead of the text, read out right away.
function showAudioPrompt(item) {
  quizLastAudio = item.it;
  $("quiz-prompt").className = "quiz-prompt";
  $("quiz-prompt").textContent = "";
  $("quiz-prompt").append(audioPrompt(item.it));
  speak(item.it);
}

function addOption(label, onPick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "quiz-option";
  if (typeof label === "string") button.textContent = label;
  else button.append(label);
  button.addEventListener("click", () => {
    if (!quizAnswered) onPick(button);
  });
  $("quiz-options").append(button);
  return button;
}

function showChoice(task) {
  const card = task.card;
  const listening = task.type === "hoeren";
  $("quiz-label").textContent = listening
    ? "Hören · Was bedeutet das?"
    : card.item.cat + " · Wähle die Übersetzung";
  $("quiz-prompt").className = "quiz-prompt";
  if (listening) showAudioPrompt(card.item);
  else if (card.dir === "it-de") setItalian($("quiz-prompt"), card.item);
  else $("quiz-prompt").textContent = card.item.de;
  $("quiz-hint").textContent = "";

  for (const item of task.options) {
    let label = item.de;
    if (card.dir === "de-it") {
      label = document.createElement("span");
      setItalian(label, item);
    }
    const button = addOption(label, (picked) => answerChoice(item === card.item, picked));
    button.dataset.right = item === card.item ? "1" : "";
  }
}

function showGap(task) {
  const gap = task.card.item;
  $("quiz-label").textContent = gap.cat + " · Lücke füllen";
  $("quiz-prompt").className = "quiz-prompt long";

  // The sentence with a visible blank where the word is missing
  const [before, after] = gap.text.split("___");
  const blank = document.createElement("span");
  blank.id = "quiz-blank";
  blank.className = "gap";
  blank.textContent = "\u00a0".repeat(6);  // non-breaking spaces keep the blank visible
  const afterSpan = document.createElement("span");
  afterSpan.id = "quiz-after";
  afterSpan.textContent = after || "";
  $("quiz-prompt").textContent = "";
  $("quiz-prompt").append(before, blank, afterSpan);
  $("quiz-hint").textContent = gap.de;

  for (const option of shuffle(gap.options)) {
    const button = addOption(option, (picked) => answerGap(option === gap.answer, picked));
    button.dataset.right = option === gap.answer ? "1" : "";
  }
}

function showTyping(task) {
  if (task.type === "diktat") {
    $("quiz-label").textContent = "Diktat · Schreib auf, was du hörst";
    showAudioPrompt(task.card.item);
    $("quiz-hint").textContent = "auf Italienisch";
  } else {
    $("quiz-label").textContent = task.card.item.cat + " · Schreib es auf Italienisch";
    $("quiz-prompt").className = "quiz-prompt";
    $("quiz-prompt").textContent = task.card.item.de;
    $("quiz-hint").textContent = task.card.item.g ? "mit Artikel" : "";
  }
  const input = $("quiz-input");
  input.value = "";
  input.disabled = false;
  input.classList.remove("ok", "bad");
  $("quiz-type-form").classList.remove("hidden");
  $("btn-quiz").textContent = "Prüfen";
  $("btn-quiz").classList.remove("hidden");
  input.focus();
}

// ---------- Checking typed answers ----------

// Lower case, straight apostrophes, collapse iOS space after consonant elision ("l' acqua" → "l'acqua"),
// no end punctuation, single spaces.
function normalizeAnswer(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/([bcdfghjklmnpqrstvwxyz])'\s+/g, "$1'")
    .replace(/[.!?¿¡…,]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Same normalization while keeping original letter case (used for case-sensitive Satzbau decoys).
function normalizeAnswerCaseSensitive(text) {
  return String(text || "")
    .replace(/[’‘`´]/g, "'")
    .replace(/([bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ])'\s+/g, "$1'")
    .replace(/[.!?¿¡…,]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Remove typewriter apostrophe used in place of a stressed final vowel ("citta'" → "citta", "e'" → "e").
function stripTypewriterAccent(text) {
  return text.replace(/([aeiou])'(?=$|\s)/g, "$1");
}

function withoutAccents(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// How many single-letter edits turn a into b: add, remove, change a letter,
// or swap two neighbouring letters ("lirbo" → "libro" counts as one).
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// Character-level alignment between what the learner typed and the expected answer.
// Returns an array of { type: "same" | "del" | "ins" | "sub", got?, want? }.
function buildCharDiff(typed, expected) {
  const a = normalizeAnswer(typed);
  const b = normalizeAnswer(expected);
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const ops = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      ops.push({ type: "same", got: a[i - 1], want: b[j - 1] });
      i--; j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      ops.push({ type: "sub", got: a[i - 1], want: b[j - 1] });
      i--; j--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      ops.push({ type: "ins", want: b[j - 1] });
      j--;
    } else {
      ops.push({ type: "del", got: a[i - 1] });
      i--;
    }
  }
  return ops.reverse();
}

function renderCharDiff(typed, expected) {
  if (!normalizeAnswer(typed)) return null;
  const ops = buildCharDiff(typed, expected);
  if (!ops.some((op) => op.type !== "same")) return null;
  const wrap = element("div", "quiz-diff");
  const label = element("span", "quiz-diff-label", "Vergleich: ");
  const line = element("span", "quiz-diff-line");
  line.lang = "it";
  for (const op of ops) {
    if (op.type === "same") {
      line.append(element("span", "diff-same", op.want));
    } else if (op.type === "sub") {
      line.append(element("span", "diff-del", op.got), element("span", "diff-ins", op.want));
    } else if (op.type === "del") {
      line.append(element("span", "diff-del", op.got));
    } else if (op.type === "ins") {
      line.append(element("span", "diff-ins", op.want));
    }
  }
  wrap.append(label, line);
  return wrap;
}

// Compare the typed text with the Italian word. Any word with exactly the same German
// translation is accepted too (O(1) via wordsByDe). Returns { right, hard?, verdict, showDiff? }.
function checkTyped(typed, item) {
  const got = normalizeAnswer(typed);
  if (!got) return { right: false, verdict: "✗ Keine Antwort – richtig wäre:" };
  const synonyms = (typeof wordsByDe !== "undefined" && wordsByDe.get(item.de))
    || (typeof words !== "undefined" && words.length ? words.filter((w) => w.de === item.de) : [item]);
  const accepted = synonyms.map((w) => normalizeAnswer(w.it));
  if (!accepted.includes(normalizeAnswer(item.it))) accepted.unshift(normalizeAnswer(item.it));

  if (accepted.includes(got)) return { right: true, verdict: "✓ Richtig" };

  const plain = withoutAccents(got);
  const plainAccepted = accepted.map(withoutAccents);
  if (plainAccepted.includes(plain)) {
    return { right: true, hard: true, verdict: "✓ Richtig – achte auf den Akzent:", showDiff: true };
  }
  const stripped = stripTypewriterAccent(got);
  if (stripped !== got) {
    const strippedPlain = withoutAccents(stripped);
    const hasAccentTarget = accepted.some((a, idx) => plainAccepted[idx] === strippedPlain && a !== plainAccepted[idx]);
    if (hasAccentTarget) {
      return {
        right: true,
        hard: true,
        verdict: "✓ Richtig – Tipp: Nutze die Akzent-Leiste (à, è, é …):",
        showDiff: true,
      };
    }
  }

  const nounOnly = plainAccepted.map((a) => a.replace(ARTICLE_START, ""));
  if (item.g) {
    const typedArticle = plain.match(/^(il |lo |la |i |gli |le |l')(.+)$/);
    if (typedArticle && nounOnly.includes(typedArticle[2])) {
      const bare = item.it.replace(ARTICLE_START, "");
      const genderWord = item.g === "f" ? "weiblich" : item.g === "m" ? "männlich" : "";
      const verdict = genderWord
        ? "✗ Falscher Artikel – " + bare + " ist " + genderWord + ":"
        : "✗ Falscher Artikel – richtig wäre:";
      return { right: false, verdict: verdict, showDiff: true };
    }
    if (nounOnly.includes(plain)) {
      return { right: false, verdict: "✗ Fast – der Artikel fehlt:", showDiff: true };
    }
  }
  if (plainAccepted.some((a) => editDistance(plain, a) === 1)) {
    return { right: false, verdict: "✗ Fast – ein Buchstabe stimmt nicht:", showDiff: true };
  }
  return { right: false, verdict: "✗ Richtig wäre:", showDiff: true };
}

function answerTyping() {
  const card = quizTask.card;
  const input = $("quiz-input");
  const typed = input.value;
  const dictation = quizTask.type === "diktat";
  const result = dictation
    ? checkDictation(typed, card.item, card.itemKind)
    : checkTyped(typed, card.item);
  input.disabled = true;
  input.blur();  // so Enter now means "Weiter"
  input.classList.add(result.right ? "ok" : "bad");
  review(card.key, !result.right ? GRADE.again : result.hard ? GRADE.hard : GRADE.good);
  if (!result.right) {
    if (!quizTask.retry) missedCards.push(card);
    relearnLater(card, quizTask);
  }

  const answer = document.createElement("span");
  setItalian(answer, card.item);
  // Dictation: show what it means; typing: show the plural of nouns
  const note = dictation ? card.item.de : card.item.pl ? "Mehrzahl: " + card.item.pl : "";
  const diffEl = result.showDiff ? renderCharDiff(typed, card.item.it) : null;
  showQuizFeedback(result.right, answer, note, card.item.it, result.verdict, diffEl);
}

// ---------- Answering ----------

// Colour the options: the right one green, a wrongly picked one red.
function markOptions(picked) {
  for (const button of $("quiz-options").children) {
    button.disabled = true;
    if (button.dataset.right) button.classList.add("ok");
  }
  if (!picked.dataset.right) picked.classList.add("bad");
}

function answerChoice(right, picked) {
  const card = quizTask.card;
  markOptions(picked);
  recordAnswer(card.key, right);
  if (!right) {
    if (!quizTask.retry) missedCards.push(card);
    relearnLater(card, quizTask);
  }

  const answer = document.createElement("span");
  if (quizTask.type === "hoeren") {
    // Listening: now show what was said, and what it means
    setItalian(answer, card.item);
    showQuizFeedback(right, answer, card.item.de, card.item.it);
    return;
  }
  if (card.dir === "de-it") setItalian(answer, card.item);
  else answer.textContent = card.item.de;
  showQuizFeedback(right, answer, card.item.pl ? "Mehrzahl: " + card.item.pl : "", card.item.it);
}

function answerGap(right, picked) {
  const gap = quizTask.card.item;
  markOptions(picked);
  $("quiz-blank").textContent = gap.answer;
  $("quiz-blank").classList.add(right ? "ok" : "bad");
  if (gap.answer.endsWith("'") && $("quiz-after")) {
    $("quiz-after").textContent = $("quiz-after").textContent.replace(/^\s+/, "");
  }
  recordAnswer(quizTask.card.key, right);
  recordRule(gap.rule, right);
  if (!right) missedGaps.push(gap);
  showQuizFeedback(right, gapSolved(gap), gap.why, gapSolved(gap));
}

// The box under the options: verdict, the right answer, optional char diff, a note, and 🔊/🐢.
function showQuizFeedback(right, answer, note, italianToSpeak, verdictText, extraNode) {
  quizAnswered = true;
  quizRight = right;
  quizLastAudio = italianToSpeak || "";
  const box = $("quiz-feedback");
  box.innerHTML = "";
  box.classList.remove("hidden");
  box.classList.toggle("ok", right);
  box.classList.toggle("bad", !right);

  const head = document.createElement("div");
  head.className = "quiz-feedback-head";
  const verdict = document.createElement("span");
  verdict.className = "quiz-verdict";
  verdict.textContent = verdictText || (right ? "✓ Richtig" : "✗ Richtig wäre:");
  const audioBtns = element("div", "quiz-audio-btns");
  audioBtns.append(makeSpeakButton(() => italianToSpeak, 0.65), makeSpeakButton(() => italianToSpeak));
  head.append(verdict, audioBtns);
  box.append(head);

  const answerLine = document.createElement("div");
  answerLine.className = "quiz-answer";
  answerLine.append(answer);
  box.append(answerLine);

  if (extraNode) box.append(extraNode);

  if (note) {
    const noteLine = document.createElement("div");
    noteLine.className = "quiz-note";
    noteLine.textContent = note;
    box.append(noteLine);
  }

  $("btn-quiz").textContent = "Weiter";
  $("btn-quiz").disabled = false;
  $("btn-quiz").classList.remove("hidden");
}

// On to the next task – guarded, so a double tap cannot skip a task.
function quizNext() {
  if (!quizAnswered) return;
  quizAnswered = false;
  finishTask(quizRight);
}

// Insert an accented vowel at the current caret position without blurring #quiz-input.
function insertAccentChar(ch) {
  const input = $("quiz-input");
  if (!input || input.disabled) return;
  const start = input.selectionStart != null ? input.selectionStart : input.value.length;
  const end = input.selectionEnd != null ? input.selectionEnd : input.value.length;
  input.value = input.value.slice(0, start) + ch + input.value.slice(end);
  const pos = start + ch.length;
  input.focus();
  try {
    input.setSelectionRange(pos, pos);
  } catch (err) {
    // ignore
  }
}

if (typeof document !== "undefined" && $("btn-quiz")) {
  // Touch-friendly Italian accent bar
  const accentBar = $("accent-bar");
  if (accentBar) {
    for (const btn of accentBar.querySelectorAll(".accent-key")) {
      // Prevent focus loss on both desktop mouse and mobile touch
      btn.addEventListener("pointerdown", (e) => e.preventDefault());
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () => insertAccentChar(btn.dataset.char));
    }
  }

  // The main button: "Prüfen" for an unanswered typing / Satzbau task, otherwise "Weiter".
  $("btn-quiz").addEventListener("click", () => {
    if (!quizTask) return;
    if (!quizAnswered && (quizTask.type === "tippen" || quizTask.type === "diktat")) answerTyping();
    else if (!quizAnswered && quizTask.type === "satzbau") answerSatzbau();
    else quizNext();
  });

  // Enter in the text field checks the answer – but ignores empty input so accidental Enter never fails a card.
  $("quiz-type-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!quizAnswered && $("quiz-input").value.trim()) answerTyping();
  });

  // Keyboard (desktop): 1–4 pick an option, R/S replay audio, Enter/Space continue.
  document.addEventListener("keydown", (e) => {
    if (isModifiedKey(e)) return;
    if ($("screen-quiz").classList.contains("hidden") || !quizTask) return;
    const inInput = document.activeElement === $("quiz-input");
    if (inInput) return;  // typing tasks handle their own keys inside #quiz-input

    const options = $("quiz-options").querySelectorAll(".quiz-option");
    if (!quizAnswered && e.key >= "1" && e.key <= String(options.length)) {
      options[Number(e.key) - 1].click();
    } else if ((e.key === "r" || e.key === "R") && quizLastAudio) {
      e.preventDefault();
      speak(quizLastAudio);
    } else if ((e.key === "s" || e.key === "S") && quizLastAudio) {
      e.preventDefault();
      speak(quizLastAudio, 0.65);
    } else if (!isInteractiveControl(document.activeElement) && (e.key === "Enter" || (e.key === " " && quizAnswered))) {
      e.preventDefault();
      // Never submit an empty or unfocused typing/dictation input via Enter
      if (!quizAnswered && (quizTask.type === "tippen" || quizTask.type === "diktat")) {
        $("quiz-input").focus();
        return;
      }
      if (!$("btn-quiz").classList.contains("hidden") && !$("btn-quiz").disabled) {
        $("btn-quiz").click();
      }
    }
  });
}
