const CONFIG_SHEET_NAME = "Config";
const RESPONSES_SHEET_NAME = "Responses";
const CONFIG_HEADERS = ["Key", "ChunkIndex", "Value", "UpdatedAt"];
const RESPONSES_HEADERS = [
  "Tarikh Hantar",
  "ID Rekod",
  "Program",
  "Kod Kaji Selidik",
  "Tajuk Kaji Selidik",
  "Nama",
  "Email",
  "Telefon",
  "Jumlah Skor",
  "Kategori",
  "Ringkasan Jawapan",
  "JSON Rekod",
];

const PASSCODE_PROP_KEY = "LPPKN_ADMIN_PASS";
const DEFAULT_ADMIN_PASS = "LPPKN2026";
const CHUNK_SIZE = 45000;
const LOCK_TIMEOUT_MS = 15000;

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getStoredPasscode() {
  const prop = PropertiesService.getScriptProperties().getProperty(PASSCODE_PROP_KEY);
  return prop ? String(prop) : DEFAULT_ADMIN_PASS;
}

function verifyPasscode(candidate) {
  return String(candidate || "").trim() === getStoredPasscode();
}

function getOrCreateSheet(name, headers) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(name);
  }
  ensureHeaders(sheet, headers);
  return sheet;
}

function ensureHeaders(sheet, headers) {
  const width = Math.max(sheet.getLastColumn(), headers.length);
  const existing = sheet.getRange(1, 1, 1, width).getValues()[0];
  const hasAny = existing.some((value) => value !== "" && value !== null && value !== undefined);

  if (!hasAny) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    return;
  }

  headers.forEach((header, index) => {
    if (existing[index] !== header) {
      sheet.getRange(1, index + 1).setValue(header);
    }
  });
}

function sanitizeCellText(value, preserveLeadingZero) {
  const str = String(value === null || value === undefined ? "" : value);
  if (!str) return "";
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  if (preserveLeadingZero && /^0\d/.test(str)) {
    return "'" + str;
  }
  return str;
}

function truncateText(text, maxLength) {
  const str = String(text || "");
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + "...";
}

function readConfigJson(sheet, key) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const rows = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  const chunks = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (String(rows[i][0]) === key) {
      chunks.push({
        index: Number(rows[i][1]) || 0,
        value: String(rows[i][2] === null || rows[i][2] === undefined ? "" : rows[i][2]),
      });
    }
  }

  if (chunks.length === 0) return null;
  chunks.sort((a, b) => a.index - b.index);
  const raw = chunks.map((item) => item.value).join("");
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function buildConfigRows(key, data, updatedAt) {
  const serialized = JSON.stringify(data);
  const rows = [];
  if (serialized.length === 0) {
    rows.push([key, 0, "[]", updatedAt]);
    return rows;
  }

  let chunkIndex = 0;
  for (let offset = 0; offset < serialized.length; offset += CHUNK_SIZE) {
    rows.push([
      key,
      chunkIndex,
      serialized.slice(offset, offset + CHUNK_SIZE),
      updatedAt,
    ]);
    chunkIndex += 1;
  }
  return rows;
}

function writeAllConfig(sheet, programs, surveys) {
  const updatedAt = new Date().toISOString();
  const nextRows = buildConfigRows("programs", programs, updatedAt).concat(
    buildConfigRows("surveys", surveys, updatedAt)
  );

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, CONFIG_HEADERS.length).clearContent();
  }
  if (nextRows.length > 0) {
    sheet.getRange(2, 1, nextRows.length, CONFIG_HEADERS.length).setValues(nextRows);
  }
  return updatedAt;
}

function readAllResponses(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 12, lastRow - 1, 1).getValues();
  const records = [];
  for (let i = 0; i < values.length; i += 1) {
    const raw = values[i][0];
    if (!raw) continue;
    try {
      const parsed = JSON.parse(String(raw));
      if (parsed && typeof parsed === "object") {
        records.push(parsed);
      }
    } catch (err) {
      // Skip malformed row safely
    }
  }
  return records;
}

function formatAnswerSummary(answers) {
  if (!Array.isArray(answers) || answers.length === 0) return "";
  const summary = answers
    .map((ans, idx) => `S${idx + 1}: ${String(ans?.displayValue ?? "")}`)
    .join(" | ");
  return truncateText(summary, CHUNK_SIZE);
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : "public";
    if (action !== "public") {
      return jsonResponse({ ok: false, error: "Tindakan tidak dikenali." });
    }

    const configSheet = getOrCreateSheet(CONFIG_SHEET_NAME, CONFIG_HEADERS);
    const programs = readConfigJson(configSheet, "programs");
    const surveys = readConfigJson(configSheet, "surveys");

    if (!Array.isArray(programs) && !Array.isArray(surveys)) {
      return jsonResponse({
        ok: true,
        empty: true,
        programs: null,
        surveys: null,
      });
    }

    const safePrograms = Array.isArray(programs) ? programs : [];
    const safeSurveys = Array.isArray(surveys) ? surveys : [];
    const publicPrograms = safePrograms.filter((p) => p && p.status !== "draft");
    const publicProgramIds = {};
    publicPrograms.forEach((p) => {
      if (p.id) publicProgramIds[p.id] = true;
    });
    const publicSurveys = safeSurveys.filter(
      (s) => s && s.status !== "draft" && publicProgramIds[s.programId]
    );

    return jsonResponse({
      ok: true,
      empty: false,
      programs: publicPrograms,
      surveys: publicSurveys,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: "Gagal membaca data daripada pelayan.",
    });
  }
}

function doPost(e) {
  let payload = {};
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    payload = JSON.parse(rawBody);
  } catch (err) {
    return jsonResponse({ ok: false, error: "Format permintaan JSON tidak sah." });
  }

  const action = String(payload && payload.action ? payload.action : "");

  if (action === "submit_response") {
    const record = payload.record;
    if (!record || typeof record !== "object") {
      return jsonResponse({ ok: false, error: "Rekod jawapan tidak sah." });
    }

    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(LOCK_TIMEOUT_MS);
      const sheet = getOrCreateSheet(RESPONSES_SHEET_NAME, RESPONSES_HEADERS);
      const respondent = record.respondent || {};
      const summary = formatAnswerSummary(record.answers);

      sheet.appendRow([
        sanitizeCellText(record.submittedAt || new Date().toISOString(), false),
        sanitizeCellText(record.id || "", false),
        sanitizeCellText(record.programCode || record.programId || "", false),
        sanitizeCellText(record.surveyCode || "", false),
        sanitizeCellText(record.surveyTitle || "", false),
        sanitizeCellText(respondent.name || "", false),
        sanitizeCellText(respondent.email || "", false),
        sanitizeCellText(respondent.phone || "", true),
        record.scoringEnabled ? (Number(record.totalScore) || 0) : "",
        sanitizeCellText(record.scoringEnabled ? (record.bandLabel || "") : "", false),
        sanitizeCellText(summary, false),
        JSON.stringify(record),
      ]);

      return jsonResponse({ ok: true, id: record.id || "" });
    } catch (err) {
      return jsonResponse({ ok: false, error: "Gagal merekodkan jawapan ke Google Sheets." });
    } finally {
      lock.releaseLock();
    }
  }

  if (action === "admin_load") {
    if (!verifyPasscode(payload.passcode)) {
      return jsonResponse({ ok: false, error: "Kod laluan tidak sah. Sila cuba semula." });
    }

    try {
      const configSheet = getOrCreateSheet(CONFIG_SHEET_NAME, CONFIG_HEADERS);
      const responsesSheet = getOrCreateSheet(RESPONSES_SHEET_NAME, RESPONSES_HEADERS);
      const programs = readConfigJson(configSheet, "programs");
      const surveys = readConfigJson(configSheet, "surveys");
      const responses = readAllResponses(responsesSheet);

      return jsonResponse({
        ok: true,
        empty: !Array.isArray(programs) && !Array.isArray(surveys),
        programs: Array.isArray(programs) ? programs : null,
        surveys: Array.isArray(surveys) ? surveys : null,
        responses,
      });
    } catch (err) {
      return jsonResponse({ ok: false, error: "Gagal memuatkan data pentadbir." });
    }
  }

  if (action === "save_config") {
    if (!verifyPasscode(payload.passcode)) {
      return jsonResponse({ ok: false, error: "Kod laluan tidak sah. Sila log masuk semula." });
    }
    if (!Array.isArray(payload.programs) || !Array.isArray(payload.surveys)) {
      return jsonResponse({ ok: false, error: "Data program atau kaji selidik tidak sah." });
    }

    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(LOCK_TIMEOUT_MS);
      const configSheet = getOrCreateSheet(CONFIG_SHEET_NAME, CONFIG_HEADERS);
      const savedAt = writeAllConfig(configSheet, payload.programs, payload.surveys);
      return jsonResponse({ ok: true, savedAt });
    } catch (err) {
      return jsonResponse({ ok: false, error: "Gagal menyimpan tetapan ke Google Sheets." });
    } finally {
      lock.releaseLock();
    }
  }

  if (action === "change_passcode") {
    if (!verifyPasscode(payload.passcode)) {
      return jsonResponse({ ok: false, error: "Kod laluan semasa tidak sepadan." });
    }
    const nextPass = String(payload.newPasscode || "").trim();
    if (nextPass.length < 4) {
      return jsonResponse({
        ok: false,
        error: "Kod laluan baharu mesti sekurang-kurangnya 4 aksara.",
      });
    }

    try {
      PropertiesService.getScriptProperties().setProperty(PASSCODE_PROP_KEY, nextPass);
      return jsonResponse({ ok: true });
    } catch (err) {
      return jsonResponse({ ok: false, error: "Gagal mengemas kini kod laluan." });
    }
  }

  if (action === "clear_responses") {
    if (!verifyPasscode(payload.passcode)) {
      return jsonResponse({ ok: false, error: "Kod laluan tidak sah. Sila log masuk semula." });
    }
    const surveyId = String(payload.surveyId || "").trim();
    if (!surveyId) {
      return jsonResponse({ ok: false, error: "ID kaji selidik diperlukan." });
    }

    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(LOCK_TIMEOUT_MS);
      const sheet = getOrCreateSheet(RESPONSES_SHEET_NAME, RESPONSES_HEADERS);
      const lastRow = sheet.getLastRow();
      let deletedCount = 0;

      if (lastRow >= 2) {
        const jsonCells = sheet.getRange(2, 12, lastRow - 1, 1).getValues();
        for (let i = jsonCells.length - 1; i >= 0; i -= 1) {
          const raw = jsonCells[i][0];
          if (!raw) continue;
          try {
            const parsed = JSON.parse(String(raw));
            if (parsed && parsed.surveyId === surveyId) {
              sheet.deleteRow(i + 2);
              deletedCount += 1;
            }
          } catch (err) {
            // Leave unreadable row intact
          }
        }
      }

      return jsonResponse({ ok: true, deletedCount });
    } catch (err) {
      return jsonResponse({ ok: false, error: "Gagal memadam rekod jawapan di Google Sheets." });
    } finally {
      lock.releaseLock();
    }
  }

  return jsonResponse({ ok: false, error: "Tindakan tidak dikenali." });
}
