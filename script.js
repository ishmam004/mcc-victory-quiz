// Entries and scoring go through the Google Apps Script in apps-script/Code.gs.
// The browser never sees the correct answers, and Google's clock times each attempt.
import { QUESTIONS } from "./questions.js?v=20261216g";
import { API_URL, CLOSED } from "./config.js?v=20261216g";

const $ = (id) => document.getElementById(id);
// Change VERSION whenever you edit questions.js, so browsers load the new copy
// and nobody resumes an old attempt.
const KEY = "mccvq-contest-v1";

// Storage can be blocked (private windows); the quiz still works without it.
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } },
  set(value) { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* ignore */ } },
};

const state = { running: false, sending: false, answers: {}, index: 0, deadline: 0, token: "", tick: null, result: null, name: "", image: null };
const save = () => store.set({
  name: state.name, result: state.result,
  attempt: state.running || state.sending ? { answers: state.answers, deadline: state.deadline, token: state.token, sending: state.sending } : null,
});

// Apps Script accepts a plain-text POST without a CORS preflight and returns JSON.
async function api(payload) {
  const res = await fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function show(view) {
  document.querySelectorAll("[data-view]").forEach((s) => { s.hidden = s.dataset.view !== view; });
  window.scrollTo(0, 0);
}

// ── Quiz ─────────────────────────────────────────────────
function startQuiz(saved) {
  Object.assign(state, {
    running: true, sending: false, index: 0, result: null, image: null,
    answers: saved.answers ?? {}, deadline: saved.deadline, token: saved.token,
  });
  save();
  $("time-warning").textContent = "";
  buildPalette();
  show("quiz");
  renderQuestion();
  clearInterval(state.tick);
  state.tick = setInterval(updateTimer, 250);
  updateTimer();
}

function updateTimer() {
  const left = Math.max(0, state.deadline - Date.now());
  const secs = Math.ceil(left / 1000);
  $("timer").textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  $("timer").classList.toggle("low", secs <= 30);
  if (secs === 30) $("time-warning").textContent = "30 seconds left.";
  if (left === 0) {
    if ($("confirm").open) $("confirm").close("cancel");
    finish();
  }
}

function renderQuestion() {
  const q = QUESTIONS[state.index];
  const multi = q.type === "multi";
  const chosen = state.answers[q.id] ?? [];
  const hint = multi ? "Select all correct answers." : q.type === "truefalse" ? "True or False?" : "Select one answer.";
  const fieldset = el("fieldset", {}, el("legend", { textContent: q.text, tabIndex: -1 }), el("p", { className: "hint", textContent: hint }));
  q.options.forEach((text, i) => {
    const input = el("input", { type: multi ? "checkbox" : "radio", name: q.id, checked: chosen.includes(i), value: String(i) });
    input.addEventListener("change", () => {
      state.answers[q.id] = [...fieldset.querySelectorAll("input:checked")].map((x) => Number(x.value));
      save();
      updateProgress();
    });
    fieldset.append(el("label", { className: "option" }, input, el("span", { textContent: text })));
  });
  $("question-form").replaceChildren(fieldset);
  $("prev").disabled = state.index === 0;
  $("next").disabled = state.index === QUESTIONS.length - 1;
  updateProgress();
}

const answeredCount = () => QUESTIONS.filter((q) => state.answers[q.id]?.length).length;

function updateProgress() {
  $("progress-label").textContent = `Question ${state.index + 1} of ${QUESTIONS.length}`;
  $("progress").max = QUESTIONS.length;
  $("progress").value = answeredCount();
  [...$("palette").children].forEach((b, i) => {
    const done = Boolean(state.answers[QUESTIONS[i].id]?.length);
    b.classList.toggle("answered", done);
    b.setAttribute("aria-label", `Question ${i + 1}, ${done ? "answered" : "not answered"}`);
    i === state.index ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current");
  });
}

function goTo(i) {
  state.index = Math.min(Math.max(i, 0), QUESTIONS.length - 1);
  renderQuestion();
  window.scrollTo(0, 0);
  $("question-form").querySelector("legend").focus({ preventScroll: true });
}

function buildPalette() {
  $("palette").replaceChildren(...QUESTIONS.map((_, i) =>
    el("button", { type: "button", textContent: String(i + 1), onclick: () => goTo(i) })));
}

function finish() {
  if (!state.running) return;
  clearInterval(state.tick);
  state.running = false;
  state.sending = true;
  save();
  send();
}

// Sends the answers; Google scores them. A failed send can be retried, and a
// repeated send gets the same stored result back.
async function send() {
  $("sending").hidden = false;
  $("result-body").hidden = true;
  $("send-error").hidden = true;
  $("retry").hidden = true;
  show("results");
  $("sending-title").focus({ preventScroll: true });
  try {
    const r = await api({ action: "submit", token: state.token, answers: state.answers });
    if (!r.ok) throw new Error(r.error);
    state.sending = false;
    state.result = { score: r.score, total: r.total, timeSec: r.timeSec, status: r.status, date: Date.now() };
    save();
    showResult();
  } catch (err) {
    console.error(err);
    $("send-error").hidden = false;
    $("retry").hidden = false;
  }
}

// ── Result and score card ────────────────────────────────
const percentOf = (r) => Math.round((r.score / r.total) * 100);

function showResult() {
  const r = state.result;
  const percent = percentOf(r);
  const secs = Math.round(r.timeSec);
  $("sending").hidden = true;
  $("result-body").hidden = false;
  $("result-late").hidden = r.status !== "Late";
  $("result-score").textContent = r.score;
  $("result-total").textContent = `out of ${r.total}`;
  $("result-detail").textContent = `${percent}% in ${Math.floor(secs / 60)} min ${secs % 60} sec`;
  $("result-message").textContent =
    percent >= 90 ? "Outstanding. You know this history in detail." :
    percent >= 70 ? "Very well done. A strong grasp of 1971." :
    percent >= 50 ? "A good effort. There is more of the story to explore." :
    "Thank you for taking part. Victory Day is a good time to read more about 1971.";
  $("name").value = state.name;
  $("card-area").hidden = true;
  $("share-note").hidden = true;
  show("results");
  $("result-title").focus({ preventScroll: true });
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

const FONT = '"Anek Latin", "Hind Siliguri", system-ui, sans-serif';

async function drawCard(name, r) {
  // Web fonts are optional: if they fail to load, system fonts are used.
  await Promise.allSettled([document.fonts.load(`800 80px "Anek Latin"`), document.fonts.load(`600 80px "Hind Siliguri"`, name)]);
  const logo = await loadImage("./assets/bupmcc-logo.png");

  const canvas = el("canvas", { width: 1080, height: 1350 });
  const g = canvas.getContext("2d");
  const bg = g.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, "#1f4fbf"); bg.addColorStop(0.55, "#0b1b3f"); bg.addColorStop(1, "#003d2e");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1350);

  const logoWidth = 640; // height follows the original proportions
  g.drawImage(logo, (1080 - logoWidth) / 2, 70, logoWidth, logoWidth * logo.naturalHeight / logo.naturalWidth);

  g.textAlign = "center";
  const text = (value, y, size, weight = 600, colour = "#fff") => {
    g.fillStyle = colour;
    do { g.font = `${weight} ${size}px ${FONT}`; size -= 2; } while (g.measureText(value).width > 960 && size > 24);
    g.fillText(value, 540, y);
  };
  text("MCC Victory Day Quiz 2026", 370, 76, 800);
  text("The Liberation War of 1971", 430, 40, 500, "#b9c9f5");
  text(name, 565, 84, 700);

  g.beginPath(); g.arc(540, 850, 220, 0, Math.PI * 2);
  const disc = g.createLinearGradient(320, 630, 760, 1070);
  disc.addColorStop(0, "#e8374d"); disc.addColorStop(1, "#8f1022");
  g.fillStyle = disc; g.fill();
  const ring = g.createLinearGradient(320, 630, 760, 1070);
  ring.addColorStop(0, "#00a878"); ring.addColorStop(1, "#004d38");
  g.lineWidth = 30; g.strokeStyle = ring; g.stroke();
  text(String(r.score), 885, 210, 800);
  text(`out of ${r.total}`, 970, 48);

  text(`${percentOf(r)}% score`, 1180, 56, 700);
  const date = new Date(r.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
  text(date, 1250, 36, 500, "#b9c9f5");
  return canvas;
}

$("card-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("name").value.replace(/\s+/g, " ").trim();
  $("name-error").hidden = Boolean(name);
  $("name").setAttribute("aria-invalid", String(!name));
  if (!name) return $("name").focus();
  state.name = name;
  save();
  try {
    const canvas = await drawCard(name, state.result);
    const url = canvas.toDataURL("image/png");
    // Prepared now so that saving and sharing happen directly on the tap.
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    state.image = { url, file: new File([blob], "mcc-victory-day-quiz-score.png", { type: "image/png" }) };
    $("card").src = url;
    $("card").alt = `Score card: ${name}, ${state.result.score} out of ${state.result.total}`;
    $("card-area").hidden = false;
    $("card-area").scrollIntoView({ block: "start" });
  } catch (err) {
    console.error(err);
    $("name-error").textContent = "Could not make the picture. Take a screenshot of your score instead.";
    $("name-error").hidden = false;
  }
});
// A changed name needs a new card, so the old one is hidden.
$("name").addEventListener("input", () => { $("card-area").hidden = true; });

function download() {
  el("a", { href: state.image.url, download: state.image.file.name }).click();
}
$("save").addEventListener("click", download);

const note = (text) => { $("share-note").textContent = text; $("share-note").hidden = !text; };

// Websites cannot attach a picture to a Facebook post by link. Phones can hand the
// picture to the Facebook app through the share menu; otherwise we save it first.
$("share").addEventListener("click", async () => {
  note("");
  const files = [state.image.file];
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title: "MCC Victory Day Quiz 2026" });
      return;
    } catch (err) {
      if (err.name === "AbortError") return; // the person closed the share menu
      console.error(err);
    }
  }
  download();
  const quizUrl = location.origin + location.pathname;
  window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(quizUrl)}`, "_blank", "noopener");
  note("Your score card has been saved. In the Facebook window, add the saved picture to your post. If no window opened, open Facebook and upload it.");
});

// ── Entry form ───────────────────────────────────────────
const ENTRY_ERRORS = {
  name: "Enter your name.",
  id: "Enter your student ID: 4 to 20 letters or numbers.",
  taken: "This student ID has already taken the quiz. Each ID gets one attempt.",
  closed: "The quiz is closed. Thank you for your interest.",
  network: "Could not reach the server. Check your connection and try again.",
};
function entryError(code, field) {
  $("entry-error").textContent = ENTRY_ERRORS[code] ?? ENTRY_ERRORS.network;
  $("entry-error").hidden = false;
  $("entry-name").setAttribute("aria-invalid", String(field === "name"));
  $("entry-id").setAttribute("aria-invalid", String(field === "id"));
  (field === "id" ? $("entry-id") : field === "name" ? $("entry-name") : $("start")).focus();
}

$("entry-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("entry-name").value.replace(/\s+/g, " ").trim();
  const studentId = $("entry-id").value.replace(/\s+/g, "").toUpperCase();
  $("entry-error").hidden = true;
  if (!name) return entryError("name", "name");
  if (!/^[A-Z0-9-]{4,20}$/.test(studentId)) return entryError("id", "id");
  $("start").disabled = true;
  $("start").textContent = "Starting…";
  try {
    const r = await api({ action: "start", name, studentId });
    if (!r.ok) return entryError(r.error, r.error === "taken" || r.error === "id" ? "id" : r.error === "name" ? "name" : null);
    // Google's clock sets the deadline; the offset corrects a wrong phone clock.
    const offset = r.serverNow - Date.now();
    state.name = name;
    startQuiz({ token: r.token, deadline: r.startedAt + r.duration - offset, answers: {} });
  } catch (err) {
    console.error(err);
    entryError("network");
  } finally {
    $("start").disabled = false;
    $("start").textContent = "Start quiz";
  }
});

// ── Buttons and start-up ─────────────────────────────────
$("retry").addEventListener("click", send);
$("question-form").addEventListener("submit", (e) => e.preventDefault());
$("prev").addEventListener("click", () => goTo(state.index - 1));
$("next").addEventListener("click", () => goTo(state.index + 1));
$("submit").addEventListener("click", () => {
  const blank = QUESTIONS.length - answeredCount();
  $("confirm-text").textContent = blank
    ? `${blank} question${blank === 1 ? " is" : "s are"} still unanswered.`
    : "All questions are answered.";
  $("confirm").returnValue = "";
  $("confirm").showModal();
});
$("confirm").addEventListener("close", () => { if ($("confirm").returnValue === "submit") finish(); });

// Photographs are listed in assets/photos/photos.json. The section stays hidden if empty.
async function loadGallery() {
  try {
    const photos = await (await fetch("./assets/photos/photos.json")).json();
    if (!photos.length) return;
    $("gallery-grid").replaceChildren(...photos.map((p) =>
      el("figure", {},
        el("img", { src: `./assets/photos/${p.file}`, alt: p.alt, loading: "lazy" }),
        el("figcaption", { textContent: `${p.caption} Credit: ${p.credit}` }))));
    $("gallery").hidden = false;
  } catch (err) {
    console.warn("Gallery not loaded", err);
  }
}
loadGallery();

// A refresh resumes an unfinished quiz, or returns to the last score.
const saved = store.get();
state.name = saved.name ?? "";
if (saved.attempt?.sending) { Object.assign(state, saved.attempt); send(); }
else if (saved.attempt) {
  startQuiz(saved.attempt);
  if (Date.now() >= state.deadline) finish();
}
else if (saved.result) { state.result = saved.result; showResult(); }
else show("home");
if (!API_URL || CLOSED) {
  $("start").disabled = true;
  $("entry-name").disabled = true;
  $("entry-id").disabled = true;
  $("entry-error").textContent = CLOSED
    ? "The quiz is now closed. Thank you to everyone who took part."
    : "The quiz is not open yet.";
  $("entry-error").hidden = false;
}
$("home-link").addEventListener("click", (e) => { e.preventDefault(); if (!state.running) show("home"); });
