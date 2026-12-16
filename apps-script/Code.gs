/**
 * MCC Victory Day Quiz 2026: entry and scoring service.
 *
 * Paste this whole file into the Google Sheet's Extensions → Apps Script,
 * run "setup" once, then Deploy → New deployment → Web app
 * (Execute as: Me, Who has access: Anyone). Give the web app URL to config.js.
 *
 * The answer key lives only here, so nobody can read it on the website.
 * If you change questions.js, update ANSWERS below to match, then
 * Deploy → Manage deployments → Edit → Version: New version → Deploy.
 */

const ANSWERS = {
  q01: [1], q02: [1], q03: [1], q04: [1], q05: [0],
  q06: [0, 1, 2], q07: [0, 1, 2], q08: [0], q09: [1], q10: [0],
  q11: [0], q12: [1], q13: [1], q14: [0], q15: [0, 1],
  q16: [1], q17: [0, 1, 2], q18: [1], q19: [1], q20: [0],
};
const DURATION_MS = 2 * 60 * 1000;
const GRACE_MS = 20 * 1000; // allows for slow connections when submitting
const OPEN = true;          // set to false to close the quiz after the deadline

const SHEET = "Entries";
const HEADERS = ["Student ID", "Name", "Started", "Submitted", "Score", "Total",
  "Time (sec)", "Status", "Answers", "Token", "Started (ms)"];
const COL = { id: 1, name: 2, started: 3, submitted: 4, score: 5, total: 6,
  time: 7, status: 8, answers: 9, token: 10, startedMs: 11 };

// Run once from the editor: creates the Entries and Leaderboard tabs.
function setup() {
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(SHEET) || book.insertSheet(SHEET);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.getRange("A:A").setNumberFormat("@"); // keep IDs as text, leading zeros included
  const board = book.getSheetByName("Leaderboard") || book.insertSheet("Leaderboard");
  board.clear();
  // Ranked by score (highest first), then completion time (fastest first).
  // Late and unfinished attempts are left out.
  board.getRange("A1").setFormula(
    "=IF(COUNTIF(Entries!H:H, \"Submitted\") = 0, \"Rank\", {\"Rank\"; SEQUENCE(COUNTIF(Entries!H:H, \"Submitted\"))})");
  board.getRange("B1").setFormula(
    "=QUERY(Entries!A:H, \"select B, A, E, G where H = 'Submitted' order by E desc, G asc label B 'Name', A 'Student ID', E 'Score', G 'Time (sec)'\", 1)");
  board.getRange("A1:E1").setFontWeight("bold");
  board.setFrozenRows(1);
}

function doGet() {
  return json({ ok: true, open: OPEN });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: "bad-request" }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (body.action === "start") return json(start(body));
    if (body.action === "submit") return json(submit(body));
    return json({ ok: false, error: "bad-request" });
  } finally {
    lock.releaseLock();
  }
}

const cleanId = (v) => String(v || "").toUpperCase().replace(/\s+/g, "");
const cleanName = (v) => String(v || "").replace(/\s+/g, " ").trim().slice(0, 60);
// A leading = + - @ would make the Sheet treat a typed name as a formula.
const safeText = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v);

function start(body) {
  if (!OPEN) return { ok: false, error: "closed" };
  const id = cleanId(body.studentId);
  const name = cleanName(body.name);
  if (!name) return { ok: false, error: "name" };
  if (!/^[A-Z0-9-]{4,20}$/.test(id)) return { ok: false, error: "id" };

  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET);
  const row = findRow(sheet, COL.id, id);
  const now = Date.now();
  if (row) {
    const rec = read(sheet, row);
    // The same ID may reopen an attempt that is still running, e.g. after a refresh.
    if (rec.status === "In progress" && now < rec.startedMs + DURATION_MS) {
      return { ok: true, token: rec.token, startedAt: rec.startedMs, duration: DURATION_MS, serverNow: now, resumed: true };
    }
    return { ok: false, error: "taken" };
  }
  const token = Utilities.getUuid();
  sheet.appendRow([safeText(id), safeText(name), new Date(now), "", "", "", "", "In progress", "", token, now]);
  return { ok: true, token, startedAt: now, duration: DURATION_MS, serverNow: now };
}

function submit(body) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET);
  const row = findRow(sheet, COL.token, String(body.token || ""));
  if (!row) return { ok: false, error: "unknown" };
  const rec = read(sheet, row);
  const total = Object.keys(ANSWERS).length;
  // A repeated submit (e.g. a retry after a dropped connection) gets the stored result.
  if (rec.status !== "In progress") {
    return { ok: true, score: rec.score, total: rec.total, timeSec: rec.time, status: rec.status };
  }
  const given = body.answers && typeof body.answers === "object" ? body.answers : {};
  let score = 0;
  Object.keys(ANSWERS).forEach((qid) => {
    const key = ANSWERS[qid];
    const picked = Array.isArray(given[qid]) ? given[qid].map(Number) : [];
    if (picked.length === key.length && key.every((x) => picked.indexOf(x) !== -1)) score++;
  });
  const now = Date.now();
  const elapsed = now - rec.startedMs;
  const status = elapsed <= DURATION_MS + GRACE_MS ? "Submitted" : "Late";
  // Time is measured on Google's clock from Start to the answers arriving, to the
  // hundredth of a second, so ties on score are broken by who finished faster.
  const timeSec = Math.round(Math.min(elapsed, DURATION_MS) / 10) / 100;
  sheet.getRange(row, COL.submitted, 1, 6).setValues([[new Date(now), score, total, timeSec, status, JSON.stringify(given).slice(0, 2000)]]);
  return { ok: true, score, total, timeSec, status };
}

function findRow(sheet, col, value) {
  const last = sheet.getLastRow();
  if (last < 2 || !value) return 0;
  const values = sheet.getRange(2, col, last - 1, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]).replace(/^'/, "") === value) return i + 2;
  }
  return 0;
}

function read(sheet, row) {
  const v = sheet.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  return { status: v[COL.status - 1], score: v[COL.score - 1], total: v[COL.total - 1],
    time: v[COL.time - 1], token: v[COL.token - 1], startedMs: Number(v[COL.startedMs - 1]) };
}

function json(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
