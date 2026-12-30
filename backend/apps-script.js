const CONFIG_SHEET_NAME = "Config";
const RESPONSES_SHEET_NAME = "Responses";
const BUILDER_SHEET_NAME = "SurveyBuilder";
const CUTOFFS_SHEET_NAME = "SurveyCutoffs";
const PASTE_SHEET_NAME = "PasteSurvey";
const CONFIG_HEADERS = ["Key", "ChunkIndex", "Value", "UpdatedAt"];
const BUILDER_HEADERS = [
  "Program",
  "Kod Kaji Selidik",
  "Tajuk",
  "Penerangan",
  "Status",
  "Komponen",
  "Teks Soalan",
  "Jenis",
  "Skala",
  "Skor Songsang",
  "Wajib",
];
const CUTOFFS_HEADERS = [
  "Kod Kaji Selidik",
  "Komponen",
  "Min",
  "Maks",
  "Tahap",
  "Tafsiran",
];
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

/* ==================== GOOGLE SHEETS SURVEY GENERATOR MENU ==================== */

const GAS_LIKERT_PRESETS = {
  "1-5": [
    { label: "Sangat Tidak Setuju", value: 1 },
    { label: "Tidak Setuju", value: 2 },
    { label: "Tidak Pasti", value: 3 },
    { label: "Setuju", value: 4 },
    { label: "Sangat Setuju", value: 5 },
  ],
  "1-4": [
    { label: "Sangat tidak mungkin", value: 1 },
    { label: "Tidak mungkin", value: 2 },
    { label: "Mungkin", value: 3 },
    { label: "Sangat mungkin", value: 4 },
  ],
  "0-3": [
    { label: "Tiada langsung", value: 0 },
    { label: "Beberapa hari", value: 1 },
    { label: "Lebih 7 hari", value: 2 },
    { label: "Hampir setiap hari", value: 3 },
  ],
  "0-4": [
    { label: "Tidak Pernah", value: 0 },
    { label: "Hampir Tidak Pernah", value: 1 },
    { label: "Kadangkala", value: 2 },
    { label: "Agak Kerap", value: 3 },
    { label: "Sangat Kerap", value: 4 },
  ],
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("LPPKN Portal")
    .addItem("1. Sedia Tab SurveyBuilder & PasteSurvey", "setupSurveyBuilderSheet")
    .addItem("2. Jana & Terbit daripada Tab PasteSurvey", "publishFromPasteSurveySheet")
    .addItem("3. Jana & Terbit daripada Tab SurveyBuilder", "publishSurveysFromBuilderSheet")
    .addToUi();
}

function gasAlert(title, message) {
  try {
    SpreadsheetApp.getUi().alert(title, message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (err) {
    // Allow headless execution in automated tests
  }
}

function gasMakeId(prefix, idx) {
  return prefix + "_" + Date.now().toString(36) + "_" + String(idx || 0);
}

function gasCleanDashes(text) {
  return String(text === null || text === undefined ? "" : text)
    .replace(/[\u2013\u2014]/g, "-")
    .trim();
}

function gasSlugId(text) {
  const s = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || gasMakeId("prog", 1);
}

function gasResolveScaleKey(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "1-4" || s === "likely4") return "1-4";
  if (s === "0-3" || s === "freq4") return "0-3";
  if (s === "0-4" || s === "stress5") return "0-4";
  if (s === "short_text" || s === "teks pendek") return "short_text";
  if (s === "long_text" || s === "teks panjang") return "long_text";
  return "1-5";
}

function gasCapFirst(str) {
  const s = String(str || "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

function gasStripIntensity(label) {
  return gasCapFirst(String(label || "").replace(/^(?:sangat|amat|strongly|very)\s+/i, ""));
}

function gasBuildScaleTemplateFromSpec(text) {
  const s = String(text || "");
  const anchor = s.match(/(\d+)\s*=\s*([^=]+?)\s+(?:hingga|to|until)\s+(\d+)\s*=\s*([^)\u2013\u2014|;]+)/i);
  if (anchor) {
    const minV = Number(anchor[1]);
    const lowLbl = gasCleanDashes(anchor[2]);
    const maxV = Number(anchor[3]);
    const highLbl = gasCleanDashes(anchor[4]);
    const span = maxV - minV;
    if (Number.isFinite(minV) && Number.isFinite(maxV) && span >= 1 && span <= 10) {
      if (span === 3) {
        return [
          { label: gasCapFirst(lowLbl), value: minV },
          { label: gasStripIntensity(lowLbl), value: minV + 1 },
          { label: gasStripIntensity(highLbl), value: minV + 2 },
          { label: gasCapFirst(highLbl), value: maxV },
        ];
      }
      if (span === 4) {
        return [
          { label: gasCapFirst(lowLbl), value: minV },
          { label: gasStripIntensity(lowLbl), value: minV + 1 },
          { label: "Tidak pasti", value: minV + 2 },
          { label: gasStripIntensity(highLbl), value: minV + 3 },
          { label: gasCapFirst(highLbl), value: maxV },
        ];
      }
      const opts = [];
      for (let v = minV; v <= maxV; v += 1) {
        opts.push({ label: v === minV ? gasCapFirst(lowLbl) : v === maxV ? gasCapFirst(highLbl) : String(v), value: v });
      }
      return opts;
    }
  }
  if (/skala\s*1\s*[-\u2013\u2014]\s*4/i.test(s)) return GAS_LIKERT_PRESETS["1-4"];
  if (/skala\s*0\s*[-\u2013\u2014]\s*3/i.test(s)) return GAS_LIKERT_PRESETS["0-3"];
  if (/skala\s*0\s*[-\u2013\u2014]\s*4/i.test(s)) return GAS_LIKERT_PRESETS["0-4"];
  if (/skala\s*1\s*[-\u2013\u2014]\s*5/i.test(s)) return GAS_LIKERT_PRESETS["1-5"];
  return null;
}

function gasCloneOptions(tpl, qId) {
  return tpl.map((o, idx) => ({ id: qId + "_o" + (idx + 1), label: o.label, value: o.value }));
}

function gasBuildOptions(scaleKey, qId) {
  const preset = GAS_LIKERT_PRESETS[scaleKey];
  if (!preset) return [];
  return preset.map((o, idx) => ({
    id: qId + "_o" + (idx + 1),
    label: o.label,
    value: o.value,
  }));
}

function setupSurveyBuilderSheet() {
  const builder = getOrCreateSheet(BUILDER_SHEET_NAME, BUILDER_HEADERS);
  if (builder.getLastRow() < 2) {
    builder.appendRow([
      "HOPE",
      "CONTOH 1",
      "Contoh Kaji Selidik Baharu",
      "Isi setiap baris sebagai satu soalan, kemudian klik menu LPPKN Portal.",
      "active",
      "Komponen A",
      "Contoh soalan skala 1 hingga 5.",
      "likert",
      "1-5",
      "Tidak",
      "Ya",
    ]);
  }

  const cutoffs = getOrCreateSheet(CUTOFFS_SHEET_NAME, CUTOFFS_HEADERS);
  if (cutoffs.getLastRow() < 2) {
    cutoffs.appendRow([
      "CONTOH 1",
      "",
      1,
      2,
      "Rendah (Low)",
      "Contoh julat jumlah skor (biarkan kolum Komponen kosong untuk jumlah keseluruhan).",
    ]);
    cutoffs.appendRow(["CONTOH 1", "", 3, 5, "Tinggi (High)", "Contoh julat tinggi."]);
  }

  const pasteSheet = getOrCreateSheet(PASTE_SHEET_NAME, ["Medan", "Nilai"]);
  if (pasteSheet.getLastRow() < 2) {
    const templateRows = [
      ["Program", "HOPE"],
      ["Skala Lalai (1-5 / 0-3 / 0-4 / short_text / long_text)", "1-5"],
      ["Status (active / draft)", "active"],
      ["Pemarkahan (Ya / Tidak)", "Ya"],
      ["Tampal Teks Soalan atau JSON di sel B6", ""],
    ];
    pasteSheet.getRange(2, 1, templateRows.length, 2).setValues(templateRows);
  }

  gasAlert(
    "Templat Sedia",
    "Tab SurveyBuilder, SurveyCutoffs, dan PasteSurvey telah disediakan. Tampal soalan anda di PasteSurvey (sel B6) atau isi jadual SurveyBuilder, kemudian klik menu LPPKN Portal untuk jana ke portal."
  );
  return { ok: true };
}

function gasUpsertSurveysIntoConfig(newSurveys, programNamesById) {
  const lock = LockService.getScriptLock();
  lock.waitLock(LOCK_TIMEOUT_MS);
  try {
    const configSheet = getOrCreateSheet(CONFIG_SHEET_NAME, CONFIG_HEADERS);
    let programs = readConfigJson(configSheet, "programs");
    let surveys = readConfigJson(configSheet, "surveys");
    if (!Array.isArray(programs)) {
      programs = [
        { id: "hope", code: "HOPE", title: "HOPE", status: "active", description: "Kumpulan kaji selidik program HOPE." },
        { id: "best", code: "BEST", title: "BEST", status: "active", description: "Kumpulan kaji selidik program BEST." },
        { id: "akan-datang", code: "AKAN DATANG", title: "Akan Datang", status: "coming_soon", description: "Ruang untuk kaji selidik baharu yang bakal dibuka." },
      ];
    }
    if (!Array.isArray(surveys)) surveys = [];

    Object.keys(programNamesById).forEach((pid) => {
      if (!programs.some((p) => p.id === pid)) {
        const label = programNamesById[pid];
        programs.push({
          id: pid,
          code: label.toUpperCase().slice(0, 24),
          title: label,
          status: "active",
          description: "Kumpulan kaji selidik program " + label + ".",
        });
      }
    });

    newSurveys.forEach((incoming) => {
      const existingIdx = surveys.findIndex(
        (s) =>
          s.programId === incoming.programId &&
          String(s.code || "").trim().toLowerCase() === String(incoming.code || "").trim().toLowerCase()
      );
      if (existingIdx !== -1) {
        incoming.id = surveys[existingIdx].id;
        surveys[existingIdx] = incoming;
      } else {
        surveys.push(incoming);
      }
    });

    const savedAt = writeAllConfig(configSheet, programs, surveys);
    return { ok: true, savedAt, count: newSurveys.length };
  } finally {
    lock.releaseLock();
  }
}

function gasUnescapeJs(raw) {
  return String(raw || "")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "")
    .replace(/\\t/g, " ")
    .replace(/\\(['"\\])/g, "$1");
}

function gasExtractQuoted(str) {
  const out = [];
  const re = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g;
  let m = re.exec(str);
  while (m) {
    out.push(gasUnescapeJs(m[1] !== undefined ? m[1] : m[2]));
    m = re.exec(str);
  }
  return out;
}

function gasExtractJsObjectBodies(code) {
  const bodies = [];
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let start = -1;

  for (let i = 0; i < code.length; i += 1) {
    const ch = code.charAt(i);
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inSingle) {
      if (ch === "\\") escaped = true;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === "\\") escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "{") {
      start = i + 1;
    } else if (ch === "}" && start !== -1) {
      bodies.push(code.slice(start, i));
      start = -1;
    }
  }
  return bodies;
}

function gasExtractObjProp(objBody, propNames) {
  const pat = propNames.join("|");
  const strRe = new RegExp(
    "(?:^|[,{\\s])(?:" + pat + ")\\s*:\\s*(?:'((?:\\\\.|[^'\\\\])*)'|\"((?:\\\\.|[^\"\\\\])*)\")",
    "i"
  );
  const sm = objBody.match(strRe);
  if (sm) return gasUnescapeJs(sm[1] !== undefined ? sm[1] : sm[2]);
  const numRe = new RegExp("(?:^|[,{\\s])(?:" + pat + ")\\s*:\\s*(-?\\d+(?:\\.\\d+)?)", "i");
  const nm = objBody.match(numRe);
  if (nm) return Number(nm[1]);
  const boolRe = new RegExp("(?:^|[,{\\s])(?:" + pat + ")\\s*:\\s*(true|false)", "i");
  const bm = objBody.match(boolRe);
  if (bm) return bm[1].toLowerCase() === "true";
  return undefined;
}

function parseAppsScriptFormGas(input, programId, programName, status, scoringEnabled) {
  const createMatch = input.match(/FormApp\.create\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/);
  const descMatch = input.match(/\.setDescription\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/);
  const rawTitle = createMatch ? gasUnescapeJs(createMatch[1] !== undefined ? createMatch[1] : createMatch[2]) : "";
  const rawDesc = descMatch ? gasUnescapeJs(descMatch[1] !== undefined ? descMatch[1] : descMatch[2]) : "";

  const reverseNums = {};
  const revObjRe = /(?:var|let|const)\s+\w*reverse\w*\s*=\s*\{([^}]*)\}/gi;
  let rm = revObjRe.exec(input);
  while (rm) {
    const pRe = /(\d+)\s*:\s*true/gi;
    let pm = pRe.exec(rm[1]);
    while (pm) {
      reverseNums[Number(pm[1])] = true;
      pm = pRe.exec(rm[1]);
    }
    rm = revObjRe.exec(input);
  }
  const revArrRe = /(?:var|let|const)\s+\w*reverse\w*\s*=\s*\[([^\]]*)\]/gi;
  let am = revArrRe.exec(input);
  while (am) {
    const nRe = /\d+/g;
    let nm = nRe.exec(am[1]);
    while (nm) {
      reverseNums[Number(nm[0])] = true;
      nm = nRe.exec(am[1]);
    }
    am = revArrRe.exec(input);
  }

  const varNums = {};
  const sumRe = /(?:var|let|const)\s+(\w+)\s*=\s*((?:s\[\d+\]\s*\+?\s*)+);/g;
  let sm = sumRe.exec(input);
  while (sm) {
    const list = [];
    const idxRe = /s\[(\d+)\]/g;
    let im = idxRe.exec(sm[2]);
    while (im) {
      list.push(Number(im[1]));
      im = idxRe.exec(sm[2]);
    }
    if (list.length > 0) varNums[sm[1]] = list;
    sm = sumRe.exec(input);
  }
  const loopRe = /for\s*\([^;]*=\s*(\d+)\s*;[^;]*<=\s*(\d+)\s*;[^)]*\)\s*\{?\s*(\w+)\s*\+=\s*s\[/g;
  let lm = loopRe.exec(input);
  while (lm) {
    const list = [];
    for (let n = Number(lm[1]); n <= Number(lm[2]); n += 1) list.push(n);
    varNums[lm[3]] = list;
    lm = loopRe.exec(input);
  }

  const compByNum = {};
  const hBlock = input.match(/output\s*=\s*\[\s*\[([\s\S]*?)\]\s*\]/);
  const pBlock = input.match(/output\.push\(\s*\[([\s\S]*?)\]\s*\)/);
  if (hBlock && pBlock) {
    const hCols = gasExtractQuoted(hBlock[1]);
    const pCols = pBlock[1].split(",").map((c) => c.trim());
    pCols.forEach((vName, idx) => {
      if (!varNums[vName]) return;
      const lbl = gasCleanDashes((hCols[idx] || vName).replace(/\([^)]*\)\s*$/, ""));
      varNums[vName].forEach((n) => {
        compByNum[n] = lbl;
      });
    });
  }

  const questions = [];
  let hasRespFields = false;

  const directRe = /\b\w+\.(addTextItem|addParagraphTextItem|addMultipleChoiceItem|addCheckboxItem|addScaleItem)\(\)([\s\S]*?);/g;
  let dm = directRe.exec(input);
  let scaleCount = 0;
  while (dm) {
    const method = dm[1];
    const chain = dm[2];
    const tMatch = chain.match(/\.setTitle\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/);
    if (tMatch) {
      const qText = gasCleanDashes(gasUnescapeJs(tMatch[1] !== undefined ? tMatch[1] : tMatch[2]));
      const isReq = !/\.setRequired\(\s*false\s*\)/i.test(chain);
      if (/(?:nama\s+penuh|nama\s+sekolah|jantina|email|telefon)/i.test(qText)) hasRespFields = true;
      const qId = gasMakeId("q", questions.length + 1);
      if (method === "addTextItem" || method === "addParagraphTextItem") {
        questions.push({
          id: qId,
          type: method === "addParagraphTextItem" ? "long_text" : "short_text",
          component: "",
          text: qText,
          helpText: "",
          required: isReq,
          reverseScored: false,
          options: [],
        });
      } else if (method === "addMultipleChoiceItem" || method === "addCheckboxItem") {
        const cMatch = chain.match(/\.setChoiceValues\(\s*\[([\s\S]*?)\]\s*\)/);
        const labels = cMatch ? gasExtractQuoted(cMatch[1]) : [];
        const hasScaleLater = /addScaleItem/.test(input);
        questions.push({
          id: qId,
          type: method === "addCheckboxItem" ? "multiple_choice" : "single_choice",
          component: "",
          text: qText,
          helpText: "",
          required: isReq,
          reverseScored: false,
          options: labels.map((lbl, idx) => ({
            id: qId + "_o" + (idx + 1),
            label: gasCleanDashes(lbl),
            value: hasScaleLater ? 0 : idx + 1,
          })),
        });
      } else if (method === "addScaleItem") {
        scaleCount += 1;
        const bMatch = chain.match(/\.setBounds\(\s*(\d+)\s*,\s*(\d+)\s*\)/);
        const lMatch = chain.match(/\.setLabels\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*,\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/);
        const minV = bMatch ? Number(bMatch[1]) : 1;
        const maxV = bMatch ? Number(bMatch[2]) : 5;
        const lowLbl = lMatch ? gasUnescapeJs(lMatch[1] !== undefined ? lMatch[1] : lMatch[2]) : String(minV);
        const highLbl = lMatch ? gasUnescapeJs(lMatch[3] !== undefined ? lMatch[3] : lMatch[4]) : String(maxV);
        const nMatch = qText.match(/^(\d{1,2})\.\s*/);
        const itemNum = nMatch ? Number(nMatch[1]) : scaleCount;
        const tpl = gasBuildScaleTemplateFromSpec(minV + " = " + lowLbl + " hingga " + maxV + " = " + highLbl) || GAS_LIKERT_PRESETS["1-5"];
        questions.push({
          id: qId,
          type: "likert",
          component: compByNum[itemNum] || "",
          text: qText.replace(/^\d{1,2}\.\s*/, "").trim(),
          helpText: "",
          required: isReq,
          reverseScored: Boolean(reverseNums[itemNum]),
          options: gasCloneOptions(tpl, qId),
        });
      }
    }
    dm = directRe.exec(input);
  }

  const objBodies = gasExtractJsObjectBodies(input);
  let arrIdx = 0;
  objBodies.forEach((body) => {
    const rawQ = gasExtractObjProp(body, ["q", "question", "title", "text"]);
    if (typeof rawQ === "string" && rawQ.trim().length >= 3) {
      const minV = gasExtractObjProp(body, ["min", "minValue", "lower"]);
      const maxV = gasExtractObjProp(body, ["max", "maxValue", "upper"]);
      const lowLbl = gasExtractObjProp(body, ["low", "lowLabel", "minLabel"]);
      const highLbl = gasExtractObjProp(body, ["high", "highLabel", "maxLabel"]);
      const expRev = gasExtractObjProp(body, ["reverse", "reverseScored"]);
      const expComp = gasExtractObjProp(body, ["component", "subscale", "dimension"]);
      if (typeof minV === "number" && typeof maxV === "number" && maxV > minV) {
        arrIdx += 1;
        const cleanedQ = gasCleanDashes(rawQ);
        const nMatch = cleanedQ.match(/^(\d{1,2})\.\s*/);
        const itemNum = nMatch ? Number(nMatch[1]) : arrIdx;
        const tpl = gasBuildScaleTemplateFromSpec(minV + " = " + (lowLbl || minV) + " hingga " + maxV + " = " + (highLbl || maxV)) || GAS_LIKERT_PRESETS["1-5"];
        const qId = gasMakeId("q", questions.length + 1);
        questions.push({
          id: qId,
          type: "likert",
          component: (typeof expComp === "string" && gasCleanDashes(expComp)) || compByNum[itemNum] || "",
          text: cleanedQ.replace(/^\d{1,2}\.\s*/, "").trim(),
          helpText: "",
          required: true,
          reverseScored: Boolean(expRev) || Boolean(reverseNums[itemNum]),
          options: gasCloneOptions(tpl, qId),
        });
      }
    }
  });

  if (questions.length === 0) {
    return { ok: false, error: "Kod Apps Script dikesan tetapi tiada soalan ditemui." };
  }

  const title = gasCleanDashes(rawTitle) || "Kaji Selidik Apps Script";
  const pCode = title.match(/\(([A-Za-z0-9\s-]{2,16})\)/);
  const code = (pCode ? pCode[1].trim() : title.slice(0, 16).trim()) || "SKRIP";
  const hasScored = questions.some((q) => q.type === "likert");

  return {
    ok: true,
    programId,
    programName,
    survey: {
      id: gasMakeId("survey", 1),
      programId,
      code,
      title,
      status,
      isStarterTemplate: false,
      collectRespondentInfo: !hasRespFields,
      scoringEnabled: hasScored ? scoringEnabled : false,
      description: gasCleanDashes(rawDesc),
      questions,
      subscales: [],
      scoreBands: [],
    },
  };
}

function parseQuickSurveyTextGas(rawText, opts) {
  const input = String(rawText || "").trim();
  if (!input) return { ok: false, error: "Sel teks soalan kosong." };

  const programName = String((opts && opts.programName) || "HOPE").trim() || "HOPE";
  const programId = gasSlugId(programName);
  let detectedScale = gasResolveScaleKey(opts && opts.scale);
  const statusRaw = String((opts && opts.status) || "active").trim().toLowerCase();
  const status = ["active", "draft", "coming_soon"].indexOf(statusRaw) !== -1 ? statusRaw : "active";
  const scoringEnabled = opts && opts.scoringEnabled === false ? false : true;

  if (/(?:FormApp\.create|\.addScaleItem\s*\(|\.addTextItem\s*\()/i.test(input)) {
    return parseAppsScriptFormGas(input, programId, programName, status, scoringEnabled);
  }

  if (input.charAt(0) === "{" || input.charAt(0) === "[") {
    try {
      const parsed = JSON.parse(input);
      const rawSurvey = Array.isArray(parsed)
        ? parsed[0]
        : parsed && Array.isArray(parsed.surveys)
          ? parsed.surveys[0]
          : parsed;
      if (!rawSurvey || !Array.isArray(rawSurvey.questions) || rawSurvey.questions.length === 0) {
        return { ok: false, error: "JSON mesti mempunyai senarai soalan (questions)." };
      }
      rawSurvey.id = rawSurvey.id || gasMakeId("survey", 1);
      rawSurvey.programId = programId;
      rawSurvey.status = rawSurvey.status || status;
      return { ok: true, survey: rawSurvey, programId, programName };
    } catch (err) {
      return { ok: false, error: "Format JSON tidak sah." };
    }
  }

  const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let detectedTitle = "";
  let detectedCode = "";
  let detectedDesc = "";
  let currentOptionsTemplate =
    detectedScale === "short_text" || detectedScale === "long_text"
      ? null
      : GAS_LIKERT_PRESETS[detectedScale] || GAS_LIKERT_PRESETS["1-5"];
  let currentComponent = "";
  let sectionReverse = false;
  let mode = "questions";
  let bandHeaders = ["Rendah (Low)", "Sederhana (Moderate)", "Tinggi (High)"];

  const questions = [];
  const subscales = [];
  const scoreBands = [];

  const isComp = (line) =>
    /^#{1,3}\s+/.test(line) ||
    /^(?:komponen|subskala|bahagian|dimensi|section)\s*[:\-]/i.test(line) ||
    /^\d{1,2}\.\s+.+\((?:item|julat|skor|skala|\d+\s*item)/i.test(line);

  const hasMetaBelow = lines
    .slice(1, 5)
    .some(
      (l) =>
        /^(?:sasaran|penerangan|skala|jumlah\s+soalan|kod)\s*[:\-]/i.test(l) ||
        /^[A-Z]\.\s+Senarai/i.test(l) ||
        isComp(l)
    );

  let startIdx = 0;
  if (/^(?:tajuk|title)\s*[:\-]/i.test(lines[0])) {
    detectedTitle = gasCleanDashes(lines[0].replace(/^(?:tajuk|title)\s*[:\-]\s*/i, ""));
    startIdx = 1;
  } else if (/^#\s+/.test(lines[0])) {
    detectedTitle = gasCleanDashes(lines[0].replace(/^#\s+/, ""));
    startIdx = 1;
  } else if (hasMetaBelow && !/^##/.test(lines[0])) {
    detectedTitle = gasCleanDashes(lines[0].replace(/^\d{1,2}\.\s+/, ""));
    startIdx = 1;
  }

  const pushQ = (rawQ, forceRev) => {
    let txt = String(rawQ || "").trim();
    if (!txt) return;
    const revRe = /\[(?:reverse[^\]]*|r|songsang[^\]]*)\]|\((?:reverse[^\)]*|songsang[^\)]*)\)/gi;
    const hasRev = revRe.test(txt);
    txt = txt.replace(revRe, "").trim();
    txt = txt.replace(/^(?:[-*\u2022]\s+|\d{1,2}[.)]\s+)/, "").trim();
    txt = gasCleanDashes(txt);
    if (txt.length < 3) return;
    const isText = detectedScale === "short_text" || detectedScale === "long_text";
    const qId = gasMakeId("q", questions.length + 1);
    const optsList = isText
      ? []
      : currentOptionsTemplate
        ? gasCloneOptions(currentOptionsTemplate, qId)
        : gasBuildOptions(detectedScale, qId);
    questions.push({
      id: qId,
      type: isText ? detectedScale : "likert",
      component: currentComponent,
      text: txt,
      helpText: "",
      required: true,
      reverseScored: !isText && (forceRev || hasRev),
      options: optsList,
    });
  };

  for (let i = startIdx; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^(?:tajuk|title)\s*[:\-]/i.test(line)) {
      detectedTitle = gasCleanDashes(line.replace(/^(?:tajuk|title)\s*[:\-]\s*/i, ""));
      continue;
    }
    if (/^(?:kod|code)\s*[:\-]/i.test(line)) {
      detectedCode = gasCleanDashes(line.replace(/^(?:kod|code)\s*[:\-]\s*/i, "")).slice(0, 24);
      continue;
    }
    if (/^(?:sasaran|penerangan|description)\s*[:\-]/i.test(line)) {
      const m = gasCleanDashes(line);
      detectedDesc = detectedDesc ? detectedDesc + " " + m : m;
      if (detectedScale !== "short_text" && detectedScale !== "long_text" && !/gabungan/i.test(line)) {
        const parsedTpl = gasBuildScaleTemplateFromSpec(line);
        if (parsedTpl) {
          currentOptionsTemplate = parsedTpl;
        } else if (/0\s*[-\u2013\u2014]\s*3|0\s+hingga\s+3/i.test(line)) {
          detectedScale = "0-3";
          currentOptionsTemplate = GAS_LIKERT_PRESETS["0-3"];
        } else if (/0\s*[-\u2013\u2014]\s*4|0\s+hingga\s+4/i.test(line)) {
          detectedScale = "0-4";
          currentOptionsTemplate = GAS_LIKERT_PRESETS["0-4"];
        } else if (/1\s*[-\u2013\u2014]\s*5|1\s+hingga\s+5/i.test(line)) {
          detectedScale = "1-5";
          currentOptionsTemplate = GAS_LIKERT_PRESETS["1-5"];
        }
      }
      continue;
    }
    if (/^[A-Z]\.\s+Senarai/i.test(line)) continue;
    if (/^(?:[A-Z]\.\s*)?(?:Formula|Cut[\s\u2013\u2014-]?Off|Julat\s+Skor|Pemarkahan|Scoring\b)/i.test(line)) {
      mode = "cutoffs";
      continue;
    }
    if (
      /(?:low|rendah)/i.test(line) &&
      /(?:moderate|sederhana)/i.test(line) &&
      /(?:high|tinggi)/i.test(line) &&
      (/\t|\|/.test(line) || /komponen/i.test(line))
    ) {
      mode = "cutoffs";
      const cols = line.split(/\t|\|/).map(gasCleanDashes).filter(Boolean);
      const labels = cols.filter((c) => /(?:low|rendah|moderate|sederhana|high|tinggi)/i.test(c));
      if (labels.length >= 2) bandHeaders = labels;
      continue;
    }

    if (mode === "cutoffs") {
      const ranges = [];
      const re = /(\d+)\s*[-\u2013\u2014]\s*(\d+)/g;
      let match = re.exec(line);
      while (match) {
        ranges.push({ min: Number(match[1]), max: Number(match[2]), index: match.index });
        match = re.exec(line);
      }
      if (ranges.length >= 2) {
        const cols = line.split(/\t|\|/).map(gasCleanDashes).filter(Boolean);
        let rowName = cols.length > 1 ? cols[0] : gasCleanDashes(line.slice(0, ranges[0].index));
        rowName = rowName.replace(/\([^)]*item[^)]*\)/gi, "").trim();
        let used = ranges;
        if (used.length >= 3 && used[0].min <= used[1].min && used[0].max >= used[used.length - 1].max) {
          used = used.slice(1);
        }
        const bands = used.map((r, idx) => ({
          id: gasMakeId("band", idx + 1),
          min: r.min,
          max: r.max,
          label: bandHeaders[idx] || "Tahap " + (idx + 1),
          description: "",
        }));
        if (/^(?:total|jumlah|keseluruhan)/i.test(rowName)) {
          scoreBands.length = 0;
          bands.forEach((b) => scoreBands.push(b));
        } else if (rowName) {
          subscales.push({ id: gasMakeId("sub", subscales.length + 1), name: rowName, bands });
        }
        continue;
      }
      const single = line.match(/^(\d+)\s*[-\u2013\u2014]\s*(\d+)\s*[:=]\s*(.+)$/);
      if (single) {
        scoreBands.push({
          id: gasMakeId("band", scoreBands.length + 1),
          min: Number(single[1]),
          max: Number(single[2]),
          label: gasCleanDashes(single[3]),
          description: "",
        });
      }
      continue;
    }

    if (isComp(line)) {
      currentComponent = gasCleanDashes(
        line
          .replace(/^#{1,3}\s+/, "")
          .replace(/^(?:komponen|subskala|bahagian|dimensi|section)\s*[:\-]\s*/i, "")
          .replace(/^\d{1,2}\.\s+/, "")
          .replace(/\([^)]*\)\s*$/, "")
      );
      sectionReverse = false;
      if (detectedScale !== "short_text" && detectedScale !== "long_text") {
        const compScale = gasBuildScaleTemplateFromSpec(line);
        if (compScale && (!currentOptionsTemplate || currentOptionsTemplate.length !== compScale.length)) {
          currentOptionsTemplate = compScale;
        }
      }
      continue;
    }

    let work = line;

    const subMatch = work.match(
      /^((?:sub[\s-]?bahagian|sub[\s-]?section|bahagian)\b[^:]*:(?:[^:]|\([^)]*\))*?)(?::\s*(\d{1,2}\.\s+.*)|\s+(\d{1,2}\.\s+.*)|$)/i
    );
    if (subMatch) {
      const directive = subMatch[1];
      if (detectedScale !== "short_text" && detectedScale !== "long_text") {
        const subTpl = gasBuildScaleTemplateFromSpec(directive);
        if (subTpl) currentOptionsTemplate = subTpl;
      }
      if (/(?:semua\s+reverse|all\s+reverse|semua\s+songsang)/i.test(directive)) {
        sectionReverse = true;
      } else if (/(?:skor\s+biasa|normal\s+scor|bukan\s+reverse)/i.test(directive)) {
        sectionReverse = false;
      }
      work = (subMatch[2] || subMatch[3] || "").trim();
      if (!work) continue;
    }

    let safety = 0;
    while (work.charAt(0) === "(" && safety < 3) {
      safety += 1;
      const parenMatch = work.match(/^\(([^)]+)\)\s*(.*)$/);
      if (!parenMatch) break;
      const note = parenMatch[1];
      if (!/(?:skala|scale|\d+\s*=\s*.+\s+(?:hingga|to)\s+\d+\s*=|reverse|songsang|skor\s+biasa)/i.test(note)) {
        break;
      }
      if (detectedScale !== "short_text" && detectedScale !== "long_text") {
        const noteTpl = gasBuildScaleTemplateFromSpec(note);
        if (noteTpl) currentOptionsTemplate = noteTpl;
      }
      if (/(?:semua|all).*(?:reverse|songsang)/i.test(note)) {
        sectionReverse = true;
      } else if (/(?:skor\s+biasa|normal\s+scor)/i.test(note)) {
        sectionReverse = false;
      }
      work = parenMatch[2].trim();
    }
    if (!work) continue;

    const numStarts = work.match(/(?:^|\s)\d{1,2}\.\s+/g);
    if (numStarts && numStarts.length >= 2) {
      work.split(/\s+(?=\d{1,2}\.\s+)/).forEach((chunk) => pushQ(chunk, sectionReverse));
    } else {
      pushQ(work, sectionReverse);
    }
  }

  if (questions.length === 0) {
    return { ok: false, error: "Tiada soalan dapat dikesan daripada teks di B6." };
  }

  const title = detectedTitle || "Kaji Selidik Baharu";
  const parenIdx = title.indexOf("(");
  const code =
    detectedCode ||
    (parenIdx > 1 && parenIdx <= 20 ? title.slice(0, parenIdx).trim() : title.slice(0, 16).trim()) ||
    "BARU";
  const isTextOnly = detectedScale === "short_text" || detectedScale === "long_text";

  return {
    ok: true,
    programId,
    programName,
    survey: {
      id: gasMakeId("survey", 1),
      programId,
      code,
      title,
      status,
      isStarterTemplate: false,
      collectRespondentInfo: true,
      scoringEnabled: isTextOnly ? false : scoringEnabled,
      description: detectedDesc,
      questions,
      subscales,
      scoreBands,
    },
  };
}

function publishFromPasteSurveySheet() {
  const sheet = getOrCreateSheet(PASTE_SHEET_NAME, ["Medan", "Nilai"]);
  if (sheet.getLastRow() < 6) {
    setupSurveyBuilderSheet();
    return { ok: false, error: "Tab PasteSurvey baru disediakan. Tampal soalan di sel B6 dahulu." };
  }
  const vals = sheet.getRange(2, 2, 5, 1).getValues();
  const programName = String(vals[0][0] || "HOPE").trim();
  const scale = String(vals[1][0] || "1-5").trim();
  const status = String(vals[2][0] || "active").trim();
  const scoringStr = String(vals[3][0] || "Ya").trim().toLowerCase();
  const scoringEnabled = !(scoringStr === "tidak" || scoringStr === "no" || scoringStr === "false");
  const rawText = String(vals[4][0] || "");

  const parsed = parseQuickSurveyTextGas(rawText, {
    programName,
    scale,
    status,
    scoringEnabled,
  });
  if (!parsed.ok) {
    gasAlert("Gagal Jana Kaji Selidik", parsed.error);
    return parsed;
  }

  const progMap = {};
  progMap[parsed.programId] = parsed.programName;
  const saved = gasUpsertSurveysIntoConfig([parsed.survey], progMap);
  const msg =
    'Berjaya jana "' +
    parsed.survey.title +
    '" (' +
    parsed.survey.questions.length +
    " soalan, " +
    parsed.survey.subscales.length +
    " komponen) ke program " +
    parsed.programName +
    ".";
  gasAlert("Berjaya Diterbitkan", msg);
  return { ok: true, survey: parsed.survey, savedAt: saved.savedAt };
}

function publishSurveysFromBuilderSheet() {
  const builder = getOrCreateSheet(BUILDER_SHEET_NAME, BUILDER_HEADERS);
  const lastRow = builder.getLastRow();
  if (lastRow < 2) {
    gasAlert("Tiada Data", "Isi sekurang-kurangnya satu baris soalan dalam tab SurveyBuilder dahulu.");
    return { ok: false, error: "Tiada baris dalam SurveyBuilder." };
  }

  const rows = builder.getRange(2, 1, lastRow - 1, BUILDER_HEADERS.length).getValues();
  const surveysByKey = {};
  const orderedKeys = [];
  const progNames = {};

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const progName = String(r[0] || "").trim();
    const code = gasCleanDashes(r[1]);
    const qText = gasCleanDashes(r[6]);
    if (!progName || !code || !qText) continue;

    const pid = gasSlugId(progName);
    progNames[pid] = progName;
    const key = pid + "::" + code.toLowerCase();

    if (!surveysByKey[key]) {
      const statusRaw = String(r[4] || "active").trim().toLowerCase();
      const status = ["active", "draft", "coming_soon"].indexOf(statusRaw) !== -1 ? statusRaw : "active";
      surveysByKey[key] = {
        id: gasMakeId("survey", orderedKeys.length + 1),
        programId: pid,
        code,
        title: gasCleanDashes(r[2]) || code,
        description: gasCleanDashes(r[3]),
        status,
        isStarterTemplate: false,
        collectRespondentInfo: true,
        scoringEnabled: false,
        questions: [],
        subscales: [],
        scoreBands: [],
      };
      orderedKeys.push(key);
    }

    const s = surveysByKey[key];
    const rawType = String(r[7] || "likert").trim().toLowerCase();
    const validTypes = ["likert", "single_choice", "multiple_choice", "short_text", "long_text"];
    const qType = validTypes.indexOf(rawType) !== -1 ? rawType : "likert";
    const scaleKey = gasResolveScaleKey(r[8]);
    const revStr = String(r[9] || "").trim().toLowerCase();
    const reverseScored =
      qType === "likert" && (revStr === "ya" || revStr === "yes" || revStr === "true" || revStr === "1");
    const reqStr = String(r[10] || "ya").trim().toLowerCase();
    const required = !(reqStr === "tidak" || reqStr === "no" || reqStr === "false" || reqStr === "0");
    const qId = gasMakeId("q", s.questions.length + 1);
    const isText = qType === "short_text" || qType === "long_text";
    if (!isText) s.scoringEnabled = true;

    s.questions.push({
      id: qId,
      type: qType,
      component: gasCleanDashes(r[5]),
      text: qText,
      helpText: "",
      required,
      reverseScored,
      options: isText ? [] : gasBuildOptions(scaleKey === "short_text" || scaleKey === "long_text" ? "1-5" : scaleKey, qId),
    });
  }

  if (orderedKeys.length === 0) {
    gasAlert("Tiada Soalan Sah", "Pastikan kolum Program, Kod Kaji Selidik, dan Teks Soalan diisi.");
    return { ok: false, error: "Tiada soalan sah ditemui." };
  }

  // Attach cut-offs from SurveyCutoffs sheet if present
  const cutoffsSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CUTOFFS_SHEET_NAME);
  if (cutoffsSheet && cutoffsSheet.getLastRow() >= 2) {
    const cRows = cutoffsSheet.getRange(2, 1, cutoffsSheet.getLastRow() - 1, CUTOFFS_HEADERS.length).getValues();
    cRows.forEach((cr, idx) => {
      const codeKey = gasCleanDashes(cr[0]).toLowerCase();
      if (!codeKey) return;
      const compName = gasCleanDashes(cr[1]);
      const band = {
        id: gasMakeId("band", idx + 1),
        min: Number(cr[2]) || 0,
        max: Number(cr[3]) || 0,
        label: gasCleanDashes(cr[4]),
        description: gasCleanDashes(cr[5]),
      };
      orderedKeys.forEach((k) => {
        const s = surveysByKey[k];
        if (s.code.toLowerCase() !== codeKey) return;
        if (!compName) {
          s.scoreBands.push(band);
        } else {
          let sub = s.subscales.find((x) => x.name.toLowerCase() === compName.toLowerCase());
          if (!sub) {
            sub = { id: gasMakeId("sub", s.subscales.length + 1), name: compName, bands: [] };
            s.subscales.push(sub);
          }
          sub.bands.push(band);
        }
      });
    });
  }

  const list = orderedKeys.map((k) => surveysByKey[k]);
  const saved = gasUpsertSurveysIntoConfig(list, progNames);
  gasAlert(
    "Berjaya Diterbitkan",
    "Berjaya jana " + list.length + " kaji selidik daripada SurveyBuilder ke tab Config."
  );
  return { ok: true, count: list.length, savedAt: saved.savedAt };
}
