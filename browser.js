// Talk-IT – vocabulary browser & search (#screen-vocab), opened from Fortschritt.
// Search across all ~1,500 words (Italian or German, accent-insensitive), filter by topic or
// learning state, listen normal/slow, see plural + example sentence + SRS interval, and edit Eselsbrücken.

const VOCAB_PAGE_SIZE = 60;

let vocabFilter = "alle";   // "alle" | "faellig" | "sicher" | "schwierig" | "neu"
let vocabTopic = "alle";
let vocabQuery = "";
let vocabLimit = VOCAB_PAGE_SIZE;

function wordStateInfo(word) {
  const keyIt = cardKey("wort", word, "it-de");
  const keyDe = cardKey("wort", word, "de-it");
  const eIt = progress[keyIt];
  const eDe = progress[keyDe];
  const leech = isLeech(keyIt) || isLeech(keyDe);
  const due = cardStatus(keyIt) === "faellig" || cardStatus(keyDe) === "faellig";
  const learned = itemLearned("wort", word);
  const started = Boolean(eIt || eDe);
  const maxIvl = Math.max(eIt ? eIt.ivl : 0, eDe ? eDe.ivl : 0);

  let state = "neu";
  let label = "Neu";
  if (leech) {
    state = "schwierig";
    label = "Schwierig";
  } else if (due) {
    state = "faellig";
    label = "Fällig";
  } else if (learned) {
    state = "sicher";
    label = "Sicher · " + intervalLabel(maxIvl);
  } else if (started) {
    state = "gelernt";
    label = maxIvl > 0 ? intervalLabel(maxIvl) : "In Übung";
  }
  return { state, label, leech, due, learned, started };
}

function matchesVocabFilter(word, filter) {
  if (filter === "alle") return true;
  const info = wordStateInfo(word);
  if (filter === "faellig") return info.due;
  if (filter === "sicher") return info.learned;
  if (filter === "schwierig") return info.leech;
  if (filter === "neu") return !info.started;
  return true;
}

function showVocabBrowser() {
  vocabLimit = VOCAB_PAGE_SIZE;
  populateVocabTopics();
  updateVocabFilterChips();
  renderVocabList();
  showScreen("vocab");
}

function populateVocabTopics() {
  const select = $("vocab-topic");
  if (!select) return;
  select.innerHTML = "";
  const allOpt = document.createElement("option");
  allOpt.value = "alle";
  allOpt.textContent = "Alle Themen";
  select.append(allOpt);
  for (const topic of topicNames) {
    const opt = document.createElement("option");
    opt.value = topic;
    opt.textContent = topic;
    select.append(opt);
  }
  select.value = vocabTopic;
}

function updateVocabFilterChips() {
  const bar = $("vocab-filters");
  if (!bar) return;
  for (const btn of bar.querySelectorAll(".vocab-chip")) {
    const active = btn.dataset.filter === vocabFilter;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

function renderVocabList() {
  const listEl = $("vocab-list");
  const countEl = $("vocab-count");
  const moreBtn = $("btn-vocab-more");
  if (!listEl || !countEl) return;

  const pool = vocabTopic === "alle"
    ? words
    : ((typeof wordsByCat !== "undefined" && wordsByCat.get(vocabTopic)) || words.filter((w) => w.cat === vocabTopic));
  const needle = withoutAccents(vocabQuery.trim().toLowerCase());

  const matches = [];
  for (const w of pool) {
    if (!matchesVocabFilter(w, vocabFilter)) continue;
    if (needle) {
      const hayIt = withoutAccents(w.it.toLowerCase());
      const hayDe = withoutAccents(w.de.toLowerCase());
      if (!hayIt.includes(needle) && !hayDe.includes(needle)) continue;
    }
    matches.push(w);
  }

  countEl.textContent = matches.length === 1 ? "1 Wort" : matches.length + " Wörter";
  listEl.innerHTML = "";

  if (!matches.length) {
    listEl.append(element("p", "stats-note vocab-empty", "Keine passenden Wörter gefunden."));
    if (moreBtn) moreBtn.classList.add("hidden");
    return;
  }

  const slice = matches.slice(0, vocabLimit);
  const frag = document.createDocumentFragment();
  for (const word of slice) {
    frag.append(buildVocabRow(word));
  }
  listEl.append(frag);

  if (moreBtn) {
    const remaining = matches.length - slice.length;
    moreBtn.classList.toggle("hidden", remaining <= 0);
    if (remaining > 0) moreBtn.textContent = "Mehr anzeigen (noch " + remaining + ")";
  }
}

function buildVocabRow(word) {
  const row = element("article", "vocab-item");
  const info = wordStateInfo(word);

  const head = element("div", "vocab-item-head");
  const textCol = element("div", "vocab-item-words");
  const itEl = element("div", "vocab-it");
  setItalian(itEl, word);
  itEl.lang = "it";
  const deEl = element("div", "vocab-de", word.de);
  textCol.append(itEl, deEl);

  const audioCol = element("div", "vocab-item-audio");
  audioCol.append(makeSpeakButton(() => word.it, 0.65), makeSpeakButton(() => word.it));
  head.append(textCol, audioCol);
  row.append(head);

  const meta = element("div", "vocab-meta");
  meta.append(
    element("span", "vocab-badge state-" + info.state, info.label),
    element("span", "vocab-cat", word.cat)
  );
  if (word.pl) meta.append(element("span", "vocab-pl", "Pl.: " + word.pl));
  row.append(meta);

  if (typeof exampleForWord === "function") {
    const ex = exampleForWord(word);
    if (ex) {
      const exEl = element("div", "vocab-example");
      const exIt = element("span", "vocab-example-it", "„" + ex.it + "“");
      exIt.lang = "it";
      const exDe = element("span", "vocab-example-de", ex.de);
      exEl.append(exIt, exDe);
      row.append(exEl);
    }
  }

  // Personal mnemonic ("Eselsbrücke") inline view & edit
  const noteRow = element("div", "leech-note-row");
  const saved = noteOf(word.it);
  const noteText = element("span", "leech-note", saved ? "Eselsbrücke: " + saved : "");
  const editBtn = element("button", "link-btn leech-note-btn", saved ? "Bearbeiten" : "+ Eselsbrücke");
  editBtn.type = "button";
  const form = element("form", "note-editor hidden");
  const input = document.createElement("input");
  input.type = "text";
  input.className = "note-input";
  input.maxLength = 180;
  input.placeholder = "Kurze Eselsbrücke …";
  const saveBtn = element("button", "btn btn-ghost note-save", "OK");
  saveBtn.type = "submit";
  form.append(input, saveBtn);

  editBtn.addEventListener("click", () => {
    const open = form.classList.contains("hidden");
    form.classList.toggle("hidden", !open);
    if (open) {
      input.value = noteOf(word.it);
      input.focus();
    }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    setNote(word.it, input.value);
    const updated = noteOf(word.it);
    noteText.textContent = updated ? "Eselsbrücke: " + updated : "";
    editBtn.textContent = updated ? "Bearbeiten" : "+ Eselsbrücke";
    form.classList.add("hidden");
  });

  noteRow.append(noteText, editBtn);
  row.append(noteRow, form);
  return row;
}

if (typeof document !== "undefined" && $("screen-vocab")) {
  if ($("btn-vocab-back")) $("btn-vocab-back").addEventListener("click", showStats);
  if ($("vocab-search")) {
    $("vocab-search").addEventListener("input", (e) => {
      vocabQuery = e.target.value;
      vocabLimit = VOCAB_PAGE_SIZE;
      renderVocabList();
    });
  }
  if ($("vocab-topic")) {
    $("vocab-topic").addEventListener("change", (e) => {
      vocabTopic = e.target.value;
      vocabLimit = VOCAB_PAGE_SIZE;
      renderVocabList();
    });
  }
  if ($("vocab-filters")) {
    for (const btn of $("vocab-filters").querySelectorAll(".vocab-chip")) {
      btn.addEventListener("click", () => {
        vocabFilter = btn.dataset.filter;
        vocabLimit = VOCAB_PAGE_SIZE;
        updateVocabFilterChips();
        renderVocabList();
      });
    }
  }
  if ($("btn-vocab-more")) {
    $("btn-vocab-more").addEventListener("click", () => {
      vocabLimit += VOCAB_PAGE_SIZE;
      renderVocabList();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (isModifiedKey(e) || isTypingTarget(document.activeElement)) return;
    if (e.key === "Escape" && !$("screen-vocab").classList.contains("hidden")) {
      showStats();
    }
  });
}
