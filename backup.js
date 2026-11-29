// Talk-IT – backup & transfer of the learning progress.
// Everything the app stores lives on the device (localStorage, keys starting with "babbler-" –
// the app's old name; the keys stay so that progress and older backups keep working).
// "Sicherung speichern" puts all of it into one small file; "Sicherung laden" reads such a file
// back – e.g. to move your progress from the Mac to the iPhone (send the file via AirDrop).

const BACKUP_PREFIX = "babbler-";
const BACKUP_APPS = ["Talk-IT", "Babbler"];  // backups made before the rename say "Babbler"

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function babblerKeys() {
  return Object.keys(localStorage).filter((key) => key.startsWith(BACKUP_PREFIX));
}

function collectBackup() {
  const data = {};
  for (const key of babblerKeys()) data[key] = localStorage.getItem(key);
  return { app: "Talk-IT", format: 1, created: new Date().toISOString(), data: data };
}

// Validate the entire backup payload BEFORE touching localStorage.
// Every key must start with "babbler-" and every value must be a valid JSON string.
function validateBackupObject(backup) {
  if (!isPlainObject(backup) || !BACKUP_APPS.includes(backup.app) || !isPlainObject(backup.data)) {
    return { ok: false, error: "Diese Datei ist keine Talk-IT-Sicherung." };
  }
  const entries = Object.entries(backup.data);
  for (const [key, value] of entries) {
    if (typeof key !== "string" || !key.startsWith(BACKUP_PREFIX)) {
      return { ok: false, error: "Die Sicherung enthält ungültige Einträge und wurde nicht geladen." };
    }
    if (typeof value !== "string") {
      return { ok: false, error: "Die Sicherung ist beschädigt und wurde nicht geladen." };
    }
    try {
      JSON.parse(value);
    } catch (err) {
      return { ok: false, error: "Die Sicherung enthält fehlerhafte Daten und wurde nicht geladen." };
    }
  }
  const parsed = backup.created ? new Date(backup.created) : null;
  const dateText = parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toLocaleDateString("de-DE")
    : "unbekanntem Datum";
  return { ok: true, dateText: dateText };
}

// Atomic restore: snapshot existing keys first; if writing fails partway through, roll back.
function restoreBackupData(data) {
  const snapshot = {};
  for (const key of babblerKeys()) snapshot[key] = localStorage.getItem(key);
  try {
    for (const key of Object.keys(snapshot)) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(data)) {
      localStorage.setItem(key, value);
    }
    return { ok: true };
  } catch (err) {
    // Roll back to the exact previous state so no user progress is lost
    try {
      for (const key of babblerKeys()) localStorage.removeItem(key);
      for (const [key, value] of Object.entries(snapshot)) {
        if (value !== null) localStorage.setItem(key, value);
      }
    } catch (rollbackErr) {
      console.warn("Wiederherstellung des alten Stands fehlgeschlagen", rollbackErr);
    }
    return { ok: false, error: "Die Sicherung konnte nicht gespeichert werden. Dein alter Stand blieb erhalten." };
  }
}

// Save: on iPhone/Mac Safari the share sheet opens (AirDrop, Dateien, Mail …),
// elsewhere the file is downloaded normally.
async function saveBackup() {
  let backup;
  try {
    backup = collectBackup();
  } catch (err) {
    alert("Der Speicher dieses Geräts ist nicht erreichbar.");
    return;
  }
  const name = "talk-it-sicherung-" + dateString(0) + ".json";
  const file = new File([JSON.stringify(backup)], name, { type: "application/json" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Talk-IT-Sicherung" });
      return;
    } catch (err) {
      if (err.name === "AbortError") return;  // closed the share sheet – nothing to do
      // sharing failed for another reason → fall back to a download
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Load: validate the file completely, ask before replacing, restore atomically, then restart.
function loadBackup(file) {
  const reader = new FileReader();
  reader.onerror = () => {
    alert("Die Datei konnte nicht gelesen werden.");
  };
  reader.onload = () => {
    let backup = null;
    try {
      backup = JSON.parse(reader.result);
    } catch (err) {
      // not JSON – handled by validateBackupObject
    }
    const check = validateBackupObject(backup);
    if (!check.ok) {
      alert(check.error);
      return;
    }
    const question =
      "Sicherung vom " + check.dateText + " laden?\nDer Fortschritt auf diesem Gerät wird dadurch ersetzt.";
    if (!confirm(question)) return;
    const restored = restoreBackupData(backup.data);
    if (!restored.ok) {
      alert(restored.error);
      return;
    }
    location.reload();
  };
  reader.readAsText(file);
}

if (typeof document !== "undefined" && $("btn-backup-save")) {
  $("btn-backup-save").addEventListener("click", saveBackup);
  $("btn-backup-load").addEventListener("click", () => $("backup-file").click());
  $("backup-file").addEventListener("change", (e) => {
    if (e.target.files[0]) loadBackup(e.target.files[0]);
    e.target.value = "";  // so the same file can be chosen again later
  });
}
