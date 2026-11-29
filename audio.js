// Talk-IT – pronunciation.
// Uses the voice that is built into the device/browser (Web Speech API):
// no internet, no extra files. On iPhone and Mac an Italian voice is preinstalled.

const CAN_SPEAK = typeof window !== "undefined" && "speechSynthesis" in window;
const NATURAL_IT_VOICES = ["federica", "alice", "luca", "paola", "elsa", "cosimo"];

let cachedItalianVoices = [];
let voicesLoaded = false;
let voiceListeners = [];
let speakTimer = null;

function scoreItalianVoice(v) {
  let score = 0;
  const lang = (v.lang || "").toLowerCase().replace("_", "-");
  const name = (v.name || "").toLowerCase();
  if (lang === "it-it") score += 40;
  else if (lang.startsWith("it")) score += 20;
  if (v.localService) score += 30;
  if (name.includes("premium")) score += 28;
  else if (name.includes("enhanced") || name.includes("erweitert") || name.includes("neural") || name.includes("natural")) score += 22;
  const idx = NATURAL_IT_VOICES.findIndex((n) => name.includes(n));
  if (idx >= 0) score += 25 - idx * 2;
  if (name.includes("compact")) score -= 8;
  return score;
}

function refreshItalianVoices() {
  if (!CAN_SPEAK) return [];
  const all = speechSynthesis.getVoices() || [];
  if (all.length > 0) voicesLoaded = true;
  cachedItalianVoices = all
    .filter((v) => v.lang && v.lang.toLowerCase().startsWith("it"))
    .sort((a, b) => scoreItalianVoice(b) - scoreItalianVoice(a) || a.name.localeCompare(b.name));
  return cachedItalianVoices;
}

function italianVoices() {
  if (!cachedItalianVoices.length && CAN_SPEAK) refreshItalianVoices();
  return cachedItalianVoices;
}

function hasVoicesLoaded() {
  return voicesLoaded;
}

function onVoicesReady(cb) {
  if (typeof cb === "function") voiceListeners.push(cb);
}

if (CAN_SPEAK) {
  refreshItalianVoices();
  const handleVoicesChanged = () => {
    refreshItalianVoices();
    for (const cb of voiceListeners) cb(cachedItalianVoices);
  };
  if (typeof speechSynthesis.addEventListener === "function") {
    speechSynthesis.addEventListener("voiceschanged", handleVoicesChanged);
  } else {
    speechSynthesis.onvoiceschanged = handleVoicesChanged;
  }
}

// The preferred Italian voice (from settings, or highest-ranked built-in Italian voice).
function italianVoice() {
  const list = italianVoices();
  if (!list.length) return null;
  const preferred = typeof settings !== "undefined" && settings.voice;
  if (preferred) {
    const exact = list.find((v) => v.voiceURI === preferred || v.name === preferred);
    if (exact) return exact;
  }
  return list[0];
}

// Stop anything currently speaking and cancel any queued utterance.
function stopSpeaking() {
  if (speakTimer) {
    clearTimeout(speakTimer);
    speakTimer = null;
  }
  if (!CAN_SPEAK) return;
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  } catch (err) {
    // ignore
  }
}

// Read an Italian text out loud. Stops anything that is still speaking first.
// rate: 0.9 = a little slower than normal (default), 0.65 = slow for listening / flashcards.
function speak(text, rate) {
  if (!CAN_SPEAK || !text) return;
  if (speakTimer) {
    clearTimeout(speakTimer);
    speakTimer = null;
  }
  const clean = String(text).replace(/…/g, "").trim();
  if (!clean) return;

  const start = () => {
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "it-IT";
    const voice = italianVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = rate || 0.9;
    utterance.onerror = () => {};
    try {
      speechSynthesis.speak(utterance);
    } catch (err) {
      // ignore iOS gesture-gated or synthesis errors without breaking future playback
    }
  };

  // WebKit / Chromium drop an utterance spoken synchronously right after cancel() while active.
  // When idle (e.g. first tap on iPhone), speak synchronously so the user gesture is preserved.
  const active = speechSynthesis.speaking || speechSynthesis.pending;
  if (active) {
    try {
      speechSynthesis.cancel();
    } catch (err) {
      // ignore
    }
    speakTimer = setTimeout(() => {
      speakTimer = null;
      start();
    }, 40);
  } else {
    start();
  }
}

// A round 🔊 (or 🐢 slow) button that reads `getText()` aloud. Taps on it never reach the
// element underneath (so tapping 🔊 on a card does not reveal or drag the card).
function makeSpeakButton(getText, rate) {
  const slow = typeof rate === "number" && rate <= 0.7;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "speak-btn" + (slow ? " speak-slow" : "");
  button.setAttribute("aria-label", slow ? "Langsam anhören" : "Aussprache anhören");
  button.textContent = slow ? "🐢" : "🔊";
  if (!CAN_SPEAK) button.classList.add("hidden");
  button.addEventListener("pointerdown", (e) => e.stopPropagation());
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    speak(getText(), rate);
  });
  return button;
}
