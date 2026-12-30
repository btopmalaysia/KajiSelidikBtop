(() => {
  "use strict";

  // Tampal URL Web App Google Apps Script (/exec) di sini apabila sedia deploy.
  // Biarkan kosong ("") untuk mod KIV / simpanan setempat dalam pelayar.
  const LPPKN_WEB_APP_URL = "";

  const PROGRAMS_KEY = "lppkn_programs_v2";
  const SURVEYS_KEY = "lppkn_surveys_v2";
  const RESPONSES_KEY = "lppkn_responses_v1";
  const ADMIN_PASS_KEY = "lppkn_admin_pass_v1";
  const ADMIN_SESSION_KEY = "lppkn_admin_unlocked_v1";
  const ADMIN_SESSION_PASS_KEY = "lppkn_admin_session_pass_v1";
  const DEFAULT_ADMIN_PASS = "LPPKN2026";

  function getBackendUrl() {
    const winUrl = typeof window !== "undefined" ? window.LPPKN_WEB_APP_URL : "";
    return String(winUrl || LPPKN_WEB_APP_URL || "").trim();
  }

  function isCloudEnabled() {
    return Boolean(getBackendUrl());
  }

  function getSessionPasscode() {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_PASS_KEY) || "";
    } catch (err) {
      return "";
    }
  }

  function setSessionPasscode(val) {
    try {
      if (val) sessionStorage.setItem(ADMIN_SESSION_PASS_KEY, String(val));
      else sessionStorage.removeItem(ADMIN_SESSION_PASS_KEY);
    } catch (err) {
      // ignore storage errors
    }
  }

  const QUESTION_TYPE_LABELS = {
    likert: "Skala Likert",
    single_choice: "Pilihan Tunggal",
    multiple_choice: "Pelbagai Pilihan",
    short_text: "Teks Pendek",
    long_text: "Teks Panjang",
  };

  const STATUS_LABELS = {
    active: "Aktif",
    coming_soon: "Akan Datang",
    draft: "Draf",
  };

  const LIKERT_PRESETS = {
    agree5: {
      label: "1-5 Setuju",
      options: [
        { label: "Sangat Tidak Setuju", value: 1 },
        { label: "Tidak Setuju", value: 2 },
        { label: "Tidak Pasti", value: 3 },
        { label: "Setuju", value: 4 },
        { label: "Sangat Setuju", value: 5 },
      ],
    },
    freq4: {
      label: "0-3 Kekerapan",
      options: [
        { label: "Tiada langsung", value: 0 },
        { label: "Beberapa hari", value: 1 },
        { label: "Lebih 7 hari", value: 2 },
        { label: "Hampir setiap hari", value: 3 },
      ],
    },
    stress5: {
      label: "0-4 Tekanan",
      options: [
        { label: "Tidak Pernah", value: 0 },
        { label: "Hampir Tidak Pernah", value: 1 },
        { label: "Kadangkala", value: 2 },
        { label: "Agak Kerap", value: 3 },
        { label: "Sangat Kerap", value: 4 },
      ],
    },
    likely4: {
      label: "1-4 Kemungkinan",
      options: [
        { label: "Sangat tidak mungkin", value: 1 },
        { label: "Tidak mungkin", value: 2 },
        { label: "Mungkin", value: 3 },
        { label: "Sangat mungkin", value: 4 },
      ],
    },
    helpful4: {
      label: "1-4 Membantu",
      options: [
        { label: "Sangat tidak membantu", value: 1 },
        { label: "Tidak membantu", value: 2 },
        { label: "Membantu", value: 3 },
        { label: "Sangat membantu", value: 4 },
      ],
    },
    willing5: {
      label: "1-5 Kesanggupan",
      options: [
        { label: "Sangat tidak sanggup", value: 1 },
        { label: "Tidak sanggup", value: 2 },
        { label: "Tidak pasti", value: 3 },
        { label: "Sanggup", value: 4 },
        { label: "Sangat sanggup", value: 5 },
      ],
    },
  };

  const state = {
    page: "portal", // portal | admin
    mode: "choose", // choose | portal | taker | builder
    programs: [],
    surveys: [],
    responses: [],
    activeSurveyId: null,
    portalProgramFilter: "all", // all | programId
    portalSearchQuery: "",
    selectedBuilderProgramId: null,
    selectedBuilderSurveyId: null,
    adminProgramFilter: null, // active programId partition
    adminStatusFilter: "all", // all | active | draft | coming_soon
    builderViewMode: "board", // board | survey | program
    builderBoardSearchQuery: "",
    draggedSurveyId: null,
    takerReturnView: "portal", // portal | builder
    surveyEditorScope: "edit", // edit (questions only) | view (responses + scoring)
    builderTab: "questions", // questions | scoring | responses
    confirmCallback: null,
    lastFocusedElement: null,
    cloudSyncTimer: null,
    isSubmitting: false,
    isSyncing: false,
  };

  const dom = {};

  function cacheDom() {
    const ids = [
      "brandHomeBtn",
      "adminBrandBtn",
      "modePortalBtn",
      "modeBuilderBtn",
      "changePasscodeBtn",
      "adminLockBtn",
      "adminGateView",
      "adminGateForm",
      "adminPasscodeInput",
      "adminGateError",
      "adminUnlockBtn",
      "passcodeModal",
      "passcodeForm",
      "curPassInput",
      "newPassInput",
      "confirmPassInput",
      "passModalError",
      "savePasscodeBtn",
      "cancelPasscodeBtn",
      "globalAlert",
      "chooseView",
      "chooserGrid",
      "chooserEmpty",
      "chooserEmptyBuilderBtn",
      "portalView",
      "changeProgramBtn",
      "portalTitle",
      "portalCountLabel",
      "portalTotalSurveysLabel",
      "portalBoardSearch",
      "clearPortalSearchBtn",
      "portalFilterBar",
      "portalGrid",
      "portalSearchEmpty",
      "resetPortalSearchBtn",
      "portalEmpty",
      "emptyOpenBuilderBtn",
      "takerView",
      "backToPortalBtn",
      "takerProgressText",
      "takerProgressTrack",
      "takerProgressBar",
      "takerCode",
      "takerTitle",
      "takerDescription",
      "takerStarterNotice",
      "takerForm",
      "takerRespondentBlock",
      "respName",
      "respEmail",
      "respPhone",
      "respConsent",
      "respConsentText",
      "errRespName",
      "errRespEmail",
      "errRespPhone",
      "errRespConsent",
      "takerQuestions",
      "takerErrorSummary",
      "takerSubmitBtn",
      "takerResetBtn",
      "builderView",
      "adminKpiPrograms",
      "adminKpiSurveys",
      "adminKpiResponses",
      "adminProgramNav",
      "adminPartitionPanel",
      "adminToolsMenu",
      "adminStageTitle",
      "adminStageStatusPill",
      "adminStageDesc",
      "openQuickGenBtn",
      "adminEditActiveProgBtn",
      "adminStatusFilterBar",
      "syncCloudBtn",
      "newProgramBtn",
      "importJsonBtn",
      "importFileInput",
      "exportAllBtn",
      "resetDefaultsBtn",
      "newSurveyBtn",
      "builderBoardView",
      "builderBoardSearch",
      "builderKanbanBoard",
      "builderBoardEmpty",
      "builderEmptyNewProgBtn",
      "builderEditorView",
      "backToBuilderBoardBtn",
      "editorBreadcrumb",
      "programEditorInner",
      "progEditorHeadCode",
      "progEditorHeadTitle",
      "progSaveStatus",
      "saveProgramBtn",
      "closeProgramEditorBtn",
      "exportProgramBtn",
      "deleteProgramBtn",
      "progTitle",
      "progCode",
      "progStatus",
      "progDescription",
      "builderEditorInner",
      "editorHeadCode",
      "editorHeadTitle",
      "saveStatus",
      "switchToEditSurveyBtn",
      "saveSurveyBtn",
      "previewSurveyBtn",
      "exportOneBtn",
      "deleteSurveyBtn",
      "builderTabBar",
      "tabQuestions",
      "tabScoring",
      "tabResponses",
      "tabResponseCount",
      "panelQuestions",
      "panelScoring",
      "panelResponses",
      "settingTitle",
      "settingCode",
      "settingProgram",
      "settingStatus",
      "settingDescription",
      "settingCollectInfo",
      "settingScoringEnabled",
      "settingStarterTemplate",
      "builderQuestionCount",
      "builderQuestionsList",
      "builderQuestionsEmpty",
      "scoringDisabledState",
      "enableScoringNowBtn",
      "scoringEnabledContent",
      "scoringBoundsSummary",
      "scoringSubscalesCard",
      "scoringSubscalesList",
      "scoringWarningBanner",
      "addScoreBandBtn",
      "scoreBandsList",
      "scoreBandsEmpty",
      "responsesSummaryText",
      "exportRespCsvBtn",
      "exportRespJsonBtn",
      "clearRespBtn",
      "responsesList",
      "responsesEmpty",
      "testFromResponsesBtn",
      "resultModal",
      "resultModalCode",
      "resultModalTitle",
      "resultScorePanel",
      "resultTotalScore",
      "resultScoreRange",
      "resultBandLabel",
      "resultBandText",
      "resultSubscalesPanel",
      "resultSavedNote",
      "resultAnswerList",
      "resultBackBtn",
      "resultRefillBtn",
      "confirmModal",
      "confirmModalTitle",
      "confirmModalMessage",
      "confirmProceedBtn",
      "confirmCancelBtn",
      "saveModal",
      "saveModalMessage",
      "saveModalOkBtn",
      "quickGenModal",
      "quickGenForm",
      "qgenProgram",
      "qgenScale",
      "qgenTitle",
      "qgenCode",
      "qgenInput",
      "qgenSampleBtn",
      "qgenScoring",
      "qgenStatus",
      "qgenPreviewBox",
      "qgenPreviewSummary",
      "qgenPreviewList",
      "qgenError",
      "qgenSubmitBtn",
      "qgenCancelBtn",
    ];
    ids.forEach((id) => {
      dom[id] = document.getElementById(id);
    });
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getDefaultPrograms() {
    return [
      {
        id: "hope",
        code: "HOPE",
        title: "HOPE",
        status: "active",
        description: "Kumpulan kaji selidik program HOPE.",
      },
      {
        id: "best",
        code: "BEST",
        title: "BEST",
        status: "active",
        description: "Kumpulan kaji selidik program BEST.",
      },
      {
        id: "akan-datang",
        code: "AKAN DATANG",
        title: "Akan Datang",
        status: "coming_soon",
        description: "Ruang untuk kaji selidik baharu yang bakal dibuka.",
      },
    ];
  }

  function buildMhlqQuestions() {
    const items = [
      // 1. Self-Help Strategies (Item 1 - 4 | Julat Skor: 4 - 20)
      {
        id: "mhlq_prs_q1",
        component: "Self-Help Strategies",
        text: "Senaman fizikal menyumbang kepada kesihatan mental yang baik.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q2",
        component: "Self-Help Strategies",
        text: "Tidur yang mencukupi menyumbang kepada kesihatan yang baik.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q3",
        component: "Self-Help Strategies",
        text: "Pemakanan yang seimbang menyumbang kepada kesihatan mental yang baik.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q4",
        component: "Self-Help Strategies",
        text: "Melakukan sesuatu yang menyeronokkan menyumbang kepada kesihatan mental yang baik.",
        reverseScored: false,
      },
      // 2. Erroneous Beliefs / Stereotypes (Item 5 - 7 | Julat Skor: 3 - 15 | Reverse Score: 6 - x)
      {
        id: "mhlq_prs_q5",
        component: "Erroneous Beliefs / Stereotypes",
        text: "Gangguan mental tidak mempengaruhi tingkah laku seseorang.",
        reverseScored: true,
      },
      {
        id: "mhlq_prs_q6",
        component: "Erroneous Beliefs / Stereotypes",
        text: "Gangguan mental tidak mempengaruhi perasaan seseorang.",
        reverseScored: true,
      },
      {
        id: "mhlq_prs_q7",
        component: "Erroneous Beliefs / Stereotypes",
        text: "Hanya orang dewasa mengalami gangguan mental.",
        reverseScored: true,
      },
      // 3. Help-Seeking & First Aid Skills (Item 8 - 10 | Julat Skor: 3 - 15)
      {
        id: "mhlq_prs_q8",
        component: "Help-Seeking & First Aid Skills",
        text: "Jika saya mengalami gangguan mental, saya akan mendapatkan bantuan ahli psikologi.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q9",
        component: "Help-Seeking & First Aid Skills",
        text: "Jika seseorang yang rapat dengan saya mengalami gangguan mental, saya akan menggalakkannya untuk berjumpa dengan pakar psikiatri.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q10",
        component: "Help-Seeking & First Aid Skills",
        text: "Jika saya mengalami gangguan mental, saya akan mendapatkan bantuan pakar psikiatri.",
        reverseScored: false,
      },
      // 4. Knowledge of Mental Health Problems (Item 11 - 16 | Julat Skor: 6 - 30)
      {
        id: "mhlq_prs_q11",
        component: "Knowledge of Mental Health Problems",
        text: "Perubahan dalam fungsi otak boleh menyebabkan permulaan gangguan mental.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q12",
        component: "Knowledge of Mental Health Problems",
        text: "Salah satu simptom kemurungan ialah kehilangan minat atau keseronokan dalam kebanyakan perkara.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q13",
        component: "Knowledge of Mental Health Problems",
        text: "Tempoh simptom merupakan salah satu kriteria penting dalam diagnosis gangguan mental.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q14",
        component: "Knowledge of Mental Health Problems",
        text: "Gangguan mental mempengaruhi pemikiran seseorang.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q15",
        component: "Knowledge of Mental Health Problems",
        text: "Seseorang yang mengidap skizofrenia mungkin melihat dan mendengar perkara yang tidak dilihat dan didengar oleh orang lain.",
        reverseScored: false,
      },
      {
        id: "mhlq_prs_q16",
        component: "Knowledge of Mental Health Problems",
        text: "Situasi yang sangat tertekan boleh menyebabkan gangguan mental.",
        reverseScored: false,
      },
    ];

    return items.map((item) => ({
      id: item.id,
      type: "likert",
      component: item.component,
      text: item.text,
      helpText: "",
      required: true,
      reverseScored: item.reverseScored,
      options: LIKERT_PRESETS.agree5.options.map((o, idx) => ({
        id: `${item.id}_o${idx + 1}`,
        label: o.label,
        value: o.value,
      })),
    }));
  }

  function buildMhlqSubscales() {
    return [
      {
        id: "sub_self_help",
        name: "Self-Help Strategies",
        bands: [
          { min: 4, max: 9, label: "Rendah (Low)" },
          { min: 10, max: 14, label: "Sederhana (Moderate)" },
          { min: 15, max: 20, label: "Tinggi (High)" },
        ],
      },
      {
        id: "sub_erroneous",
        name: "Erroneous Beliefs / Stereotypes",
        bands: [
          { min: 3, max: 6, label: "Rendah (Low)" },
          { min: 7, max: 11, label: "Sederhana (Moderate)" },
          { min: 12, max: 15, label: "Tinggi (High)" },
        ],
      },
      {
        id: "sub_help_seeking",
        name: "Help-Seeking & First Aid Skills",
        bands: [
          { min: 3, max: 6, label: "Rendah (Low)" },
          { min: 7, max: 11, label: "Sederhana (Moderate)" },
          { min: 12, max: 15, label: "Tinggi (High)" },
        ],
      },
      {
        id: "sub_knowledge",
        name: "Knowledge of Mental Health Problems",
        bands: [
          { min: 6, max: 13, label: "Rendah (Low)" },
          { min: 14, max: 22, label: "Sederhana (Moderate)" },
          { min: 23, max: 30, label: "Tinggi (High)" },
        ],
      },
    ];
  }

  function getDefaultSurveys() {
    return [
      {
        id: "hope_s1",
        programId: "hope",
        code: "MHLq-SVa",
        title: "MHLq-SVa (Mental Health Literacy Questionnaire - Short Version)",
        status: "active",
        isStarterTemplate: false,
        collectRespondentInfo: true,
        scoringEnabled: true,
        description:
          "Sasaran: Pelajar PRS. 16 item skala Likert 1 hingga 5 (1 = Sangat Tidak Setuju hingga 5 = Sangat Setuju) mengikut 4 komponen literasi kesihatan mental.",
        questions: buildMhlqQuestions(),
        subscales: buildMhlqSubscales(),
        scoreBands: [
          {
            id: "mhlq_b1",
            min: 16,
            max: 36,
            label: "Rendah (Low)",
            description:
              "Tahap literasi kesihatan mental berada pada paras rendah (16 hingga 36). Disarankan memperkukuh pengetahuan asas, mengurangkan stereotaip, serta membina kesedaran mendapatkan bantuan profesional.",
          },
          {
            id: "mhlq_b2",
            min: 37,
            max: 58,
            label: "Sederhana (Moderate)",
            description:
              "Tahap literasi kesihatan mental berada pada paras sederhana (37 hingga 58). Pemahaman asas adalah memadai dan boleh dipertingkat melalui bimbingan lanjut serta amalan bantu diri.",
          },
          {
            id: "mhlq_b3",
            min: 59,
            max: 80,
            label: "Tinggi (High)",
            description:
              "Tahap literasi kesihatan mental berada pada paras tinggi (59 hingga 80). Mempunyai kefahaman yang baik, kurang stereotaip, serta bersedia membantu diri dan mendapatkan bantuan profesional.",
          },
        ],
      },
      {
        id: "hope_s2",
        programId: "hope",
        code: "HOPE 2",
        title: "Kaji Selidik HOPE 2",
        status: "active",
        isStarterTemplate: true,
        collectRespondentInfo: true,
        scoringEnabled: false,
        description:
          "Templat permulaan kedua untuk program HOPE (tanpa pemarkahan).",
        questions: [
          {
            id: "hope2_q1",
            type: "single_choice",
            text: "Contoh soalan pilihan tunggal untuk HOPE 2 (sila gantikan dengan soalan rasmi anda).",
            helpText: "Pilih satu jawapan sahaja.",
            required: true,
            reverseScored: false,
            options: [
              { id: "hope2_q1_o1", label: "Pilihan contoh A", value: 1 },
              { id: "hope2_q1_o2", label: "Pilihan contoh B", value: 2 },
              { id: "hope2_q1_o3", label: "Pilihan contoh C", value: 3 },
            ],
          },
          {
            id: "hope2_q2",
            type: "long_text",
            text: "Ulasan atau cadangan responden (contoh soalan teks panjang).",
            helpText: "Tidak wajib diisi.",
            required: false,
            reverseScored: false,
            options: [],
          },
        ],
        scoreBands: [],
      },
      {
        id: "best_s1",
        programId: "best",
        code: "BEST 1",
        title: "Kaji Selidik BEST 1",
        status: "active",
        isStarterTemplate: true,
        collectRespondentInfo: true,
        scoringEnabled: true,
        description:
          "Templat permulaan pertama untuk program BEST. Ubah suai melalui Mod Pembina.",
        questions: [
          {
            id: "best_q1",
            type: "single_choice",
            text: "Contoh soalan pilihan tunggal untuk BEST 1 (sila gantikan dengan soalan rasmi anda).",
            helpText: "Pilih satu jawapan sahaja.",
            required: true,
            reverseScored: false,
            options: [
              { id: "best_q1_o1", label: "Pilihan contoh A (skor 1)", value: 1 },
              { id: "best_q1_o2", label: "Pilihan contoh B (skor 2)", value: 2 },
              { id: "best_q1_o3", label: "Pilihan contoh C (skor 3)", value: 3 },
            ],
          },
          {
            id: "best_q2",
            type: "likert",
            text: "Contoh soalan skala penilaian untuk BEST 1 (sila gantikan dengan soalan rasmi anda).",
            helpText: "Skala 1 hingga 5.",
            required: true,
            reverseScored: false,
            options: LIKERT_PRESETS.agree5.options.map((o, idx) => ({
              id: `best_q2_o${idx + 1}`,
              label: o.label,
              value: o.value,
            })),
          },
        ],
        scoreBands: [
          {
            id: "best_b1",
            min: 2,
            max: 3,
            label: "Rendah",
            description: "Julat permulaan contoh. Kemas kini tafsiran rasmi di Mod Pembina.",
          },
          {
            id: "best_b2",
            min: 4,
            max: 6,
            label: "Sederhana",
            description: "Julat permulaan contoh. Kemas kini tafsiran rasmi di Mod Pembina.",
          },
          {
            id: "best_b3",
            min: 7,
            max: 8,
            label: "Tinggi",
            description: "Julat permulaan contoh. Kemas kini tafsiran rasmi di Mod Pembina.",
          },
        ],
      },
      {
        id: "best_s2",
        programId: "best",
        code: "BEST 2",
        title: "Kaji Selidik BEST 2",
        status: "active",
        isStarterTemplate: true,
        collectRespondentInfo: true,
        scoringEnabled: true,
        description:
          "Templat permulaan kedua untuk program BEST. Ubah suai melalui Mod Pembina.",
        questions: [
          {
            id: "best2_q1",
            type: "multiple_choice",
            text: "Contoh soalan pelbagai pilihan untuk BEST 2 (sila gantikan dengan soalan rasmi anda).",
            helpText: "Boleh pilih lebih daripada satu jawapan.",
            required: true,
            reverseScored: false,
            options: [
              { id: "best2_q1_o1", label: "Item contoh 1 (skor 1)", value: 1 },
              { id: "best2_q1_o2", label: "Item contoh 2 (skor 1)", value: 1 },
              { id: "best2_q1_o3", label: "Item contoh 3 (skor 1)", value: 1 },
            ],
          },
          {
            id: "best2_q2",
            type: "likert",
            text: "Contoh soalan skala 1 hingga 5 untuk BEST 2 (sila gantikan dengan soalan rasmi anda).",
            helpText: "Skala 1 hingga 5.",
            required: true,
            reverseScored: false,
            options: LIKERT_PRESETS.agree5.options.map((o, idx) => ({
              id: `best2_q2_o${idx + 1}`,
              label: o.label,
              value: o.value,
            })),
          },
        ],
        scoreBands: [
          {
            id: "best2_b1",
            min: 2,
            max: 3,
            label: "Rendah",
            description: "Julat permulaan contoh. Kemas kini tafsiran rasmi di Mod Pembina.",
          },
          {
            id: "best2_b2",
            min: 4,
            max: 6,
            label: "Sederhana",
            description: "Julat permulaan contoh. Kemas kini tafsiran rasmi di Mod Pembina.",
          },
          {
            id: "best2_b3",
            min: 7,
            max: 8,
            label: "Tinggi",
            description: "Julat permulaan contoh. Kemas kini tafsiran rasmi di Mod Pembina.",
          },
        ],
      },
    ];
  }

  function showGlobalAlert(message, tone = "info") {
    if (!message) {
      dom.globalAlert.textContent = "";
      dom.globalAlert.className = "global-alert hidden";
      return;
    }
    const toneClass =
      tone === "error"
        ? "global-alert alert-error"
        : tone === "ochre"
          ? "global-alert alert-ochre"
          : "global-alert";
    dom.globalAlert.className = toneClass;
    dom.globalAlert.textContent = message;
  }

  function normalizeProgram(p) {
    const validStatuses = ["active", "coming_soon", "draft"];
    return {
      id: typeof p?.id === "string" && p.id ? p.id : makeId("prog"),
      code: String(p?.code ?? "PROG").trim() || "PROG",
      title: String(p?.title ?? "Program Tanpa Nama"),
      description: String(p?.description ?? ""),
      status: validStatuses.includes(p?.status) ? p.status : "draft",
    };
  }

  function normalizeOption(opt) {
    return {
      id: typeof opt?.id === "string" && opt.id ? opt.id : makeId("opt"),
      label: String(opt?.label ?? "Pilihan"),
      value: Number.isFinite(Number(opt?.value)) ? Number(opt.value) : 0,
    };
  }

  function normalizeQuestion(q) {
    const validTypes = Object.keys(QUESTION_TYPE_LABELS);
    const type = validTypes.includes(q?.type) ? q.type : "short_text";
    const options =
      type === "short_text" || type === "long_text"
        ? []
        : Array.isArray(q?.options)
          ? q.options.map(normalizeOption)
          : [];
    return {
      id: typeof q?.id === "string" && q.id ? q.id : makeId("q"),
      type,
      component: String(q?.component ?? "").trim(),
      text: String(q?.text ?? ""),
      helpText: String(q?.helpText ?? ""),
      required: Boolean(q?.required),
      reverseScored: type === "likert" && Boolean(q?.reverseScored),
      options,
    };
  }

  function normalizeSubscale(sub) {
    return {
      id: typeof sub?.id === "string" && sub.id ? sub.id : makeId("sub"),
      name: String(sub?.name ?? "").trim(),
      bands: Array.isArray(sub?.bands) ? sub.bands.map(normalizeBand) : [],
    };
  }

  function normalizeBand(b) {
    return {
      id: typeof b?.id === "string" && b.id ? b.id : makeId("band"),
      min: Number.isFinite(Number(b?.min)) ? Number(b.min) : 0,
      max: Number.isFinite(Number(b?.max)) ? Number(b.max) : 0,
      label: String(b?.label ?? ""),
      description: String(b?.description ?? ""),
    };
  }

  function normalizeSurvey(s, fallbackProgramId = "hope") {
    const validStatuses = ["active", "coming_soon", "draft"];
    return {
      id: typeof s?.id === "string" && s.id ? s.id : makeId("survey"),
      programId:
        typeof s?.programId === "string" && s.programId
          ? s.programId
          : fallbackProgramId,
      code: String(s?.code ?? "BARU").trim() || "BARU",
      title: String(s?.title ?? "Kaji Selidik Tanpa Tajuk"),
      description: String(s?.description ?? ""),
      status: validStatuses.includes(s?.status) ? s.status : "draft",
      isStarterTemplate: Boolean(s?.isStarterTemplate),
      collectRespondentInfo: s?.collectRespondentInfo !== false,
      scoringEnabled: Boolean(s?.scoringEnabled),
      questions: Array.isArray(s?.questions) ? s.questions.map(normalizeQuestion) : [],
      subscales: Array.isArray(s?.subscales)
        ? s.subscales.map(normalizeSubscale).filter((sub) => sub.name)
        : [],
      scoreBands: Array.isArray(s?.scoreBands) ? s.scoreBands.map(normalizeBand) : [],
    };
  }

  function loadFromStorage() {
    let loadedPrograms = null;
    try {
      const rawPrograms = localStorage.getItem(PROGRAMS_KEY);
      if (rawPrograms) {
        const parsed = JSON.parse(rawPrograms);
        if (Array.isArray(parsed)) loadedPrograms = parsed.map(normalizeProgram);
      }
    } catch (err) {
      showGlobalAlert(
        "Gagal membaca data program daripada storan pelayar.",
        "ochre"
      );
    }

    if (loadedPrograms) {
      state.programs = loadedPrograms;
    } else {
      state.programs = getDefaultPrograms();
      savePrograms(false, "none");
    }

    const defaultProgramId = state.programs[0]?.id || "hope";
    let loadedSurveys = null;
    try {
      const rawSurveys = localStorage.getItem(SURVEYS_KEY);
      if (rawSurveys) {
        const parsed = JSON.parse(rawSurveys);
        if (Array.isArray(parsed)) {
          loadedSurveys = parsed.map((s) => normalizeSurvey(s, defaultProgramId));
        }
      }
    } catch (err) {
      showGlobalAlert(
        "Gagal membaca data kaji selidik daripada storan pelayar.",
        "ochre"
      );
    }

    if (loadedSurveys) {
      state.surveys = loadedSurveys;
      const defaultMhlq = getDefaultSurveys().find((s) => s.id === "hope_s1");
      if (defaultMhlq) {
        const legacyIdx = state.surveys.findIndex((s) => {
          if (s.id !== "hope_s1") return false;
          const isOldPlaceholder =
            s.isStarterTemplate &&
            s.questions.length === 2 &&
            s.questions[0]?.id === "hope_q1";
          const isPriorDraftMhlq =
            s.questions.length === 16 &&
            s.questions[0]?.id === "mhlq_q1" &&
            (!Array.isArray(s.subscales) || s.subscales.length === 0);
          return isOldPlaceholder || isPriorDraftMhlq;
        });
        if (legacyIdx !== -1) {
          state.surveys[legacyIdx] = defaultMhlq;
          saveSurveys(false, "none");
        }
      }
    } else {
      state.surveys = getDefaultSurveys();
      saveSurveys(false, "none");
    }

    try {
      const rawResponses = localStorage.getItem(RESPONSES_KEY);
      if (rawResponses) {
        const parsed = JSON.parse(rawResponses);
        state.responses = Array.isArray(parsed) ? parsed : [];
      } else {
        state.responses = [];
      }
    } catch (err) {
      state.responses = [];
      showGlobalAlert("Gagal membaca rekod jawapan daripada storan pelayar.", "error");
    }

    if (state.programs.length > 0) {
      state.selectedBuilderProgramId = state.programs[0].id;
      state.selectedBuilderSurveyId = getSurveysForProgram(state.programs[0].id)[0]?.id || null;
    }
  }

  function applyStorageModeCopy() {
    const cloud = isCloudEnabled();
    if (dom.respConsentText) {
      dom.respConsentText.textContent =
        "Saya bersetuju maklumat dan jawapan ini akan direkodkan.";
    }
    if (dom.syncCloudBtn) {
      dom.syncCloudBtn.classList.toggle("hidden", !(cloud && isAdminUnlocked()));
    }
  }

  async function apiGetPublic() {
    const url = getBackendUrl();
    const sep = url.includes("?") ? "&" : "?";
    const resp = await fetch(`${url}${sep}action=public`, { method: "GET" });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = await resp.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || "Ralat membaca data awan.");
    }
    return data;
  }

  async function apiPost(payload) {
    const resp = await fetch(getBackendUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return resp.json();
  }

  function setCloudSaveStatus(text) {
    if (dom.saveStatus) dom.saveStatus.textContent = text;
    if (dom.progSaveStatus) dom.progSaveStatus.textContent = text;
  }

  function clearPendingCloudSync() {
    if (state.cloudSyncTimer) {
      clearTimeout(state.cloudSyncTimer);
      state.cloudSyncTimer = null;
    }
  }

  async function syncConfigToCloudNow() {
    if (!isCloudEnabled()) return true;
    const passcode = getSessionPasscode();
    if (!passcode) return false;

    clearPendingCloudSync();
    setCloudSaveStatus("Menyimpan ke awan...");
    state.isSyncing = true;

    try {
      const res = await apiPost({
        action: "save_config",
        passcode,
        programs: state.programs,
        surveys: state.surveys,
      });
      if (!res || !res.ok) {
        setCloudSaveStatus("Ralat simpan awan. Tekan Simpan untuk cuba semula.");
        showGlobalAlert(
          (res && res.error) || "Gagal menyimpan perubahan ke Google Sheets.",
          "error"
        );
        return false;
      }
      const timeStr = new Date().toLocaleTimeString("ms-MY", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setCloudSaveStatus(`Disimpan ke awan ${timeStr}.`);
      return true;
    } catch (err) {
      setCloudSaveStatus("Ralat simpan awan. Tekan Simpan untuk cuba semula.");
      showGlobalAlert(
        "Gagal menyambung ke Google Sheets. Semak sambungan internet dan tekan Simpan semula.",
        "error"
      );
      return false;
    } finally {
      state.isSyncing = false;
    }
  }

  function scheduleCloudConfigSync() {
    if (!isCloudEnabled() || !isAdminUnlocked() || !getSessionPasscode()) return;
    clearPendingCloudSync();
    state.cloudSyncTimer = setTimeout(() => {
      state.cloudSyncTimer = null;
      syncConfigToCloudNow();
    }, 1500);
  }

  async function loadPublicFromCloud() {
    if (!isCloudEnabled()) return;
    showGlobalAlert("Memuatkan senarai program terkini...", "info");
    try {
      const res = await apiGetPublic();
      if (!res.empty) {
        const defaultPid =
          Array.isArray(res.programs) && res.programs[0] ? res.programs[0].id : "hope";
        state.programs = Array.isArray(res.programs)
          ? res.programs.map(normalizeProgram)
          : [];
        state.surveys = Array.isArray(res.surveys)
          ? res.surveys.map((s) => normalizeSurvey(s, defaultPid))
          : [];
        savePrograms(false, "none");
        saveSurveys(false, "none");
      }
      showGlobalAlert("");
      if (state.mode === "choose") renderChooser();
      else if (state.mode === "portal") renderPortal();
    } catch (err) {
      showGlobalAlert(
        "Gagal memuatkan data terkini daripada pelayan. Memaparkan data simpanan sementara.",
        "ochre"
      );
    }
  }

  async function loadAdminFromCloud(passcode) {
    const res = await apiPost({ action: "admin_load", passcode });
    if (res && res.ok && !res.empty) {
      const nextPrograms = Array.isArray(res.programs)
        ? res.programs.map(normalizeProgram)
        : [];
      const fallbackPid = nextPrograms[0] ? nextPrograms[0].id : "hope";
      const nextSurveys = Array.isArray(res.surveys)
        ? res.surveys.map((s) => normalizeSurvey(s, fallbackPid))
        : [];
      state.programs = nextPrograms;
      state.surveys = nextSurveys;
      state.responses = Array.isArray(res.responses) ? res.responses : [];
      if (
        !state.selectedBuilderProgramId ||
        !getProgramById(state.selectedBuilderProgramId)
      ) {
        state.selectedBuilderProgramId = state.programs[0]?.id || null;
      }
      if (
        !state.selectedBuilderSurveyId ||
        !getSurveyById(state.selectedBuilderSurveyId)
      ) {
        state.selectedBuilderSurveyId = state.selectedBuilderProgramId
          ? getSurveysForProgram(state.selectedBuilderProgramId)[0]?.id || null
          : null;
      }
      savePrograms(false, "none");
      saveSurveys(false, "none");
      saveResponses();
    }
    return res;
  }

  function savePrograms(updateLabel = true, syncMode = "debounced") {
    try {
      localStorage.setItem(PROGRAMS_KEY, JSON.stringify(state.programs));
      if (updateLabel && dom.progSaveStatus) {
        const timeStr = new Date().toLocaleTimeString("ms-MY", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        dom.progSaveStatus.textContent = isCloudEnabled()
          ? `Disimpan setempat ${timeStr} (menyelaras awan...).`
          : `Disimpan ${timeStr}.`;
      }
      if (syncMode === "debounced" && isCloudEnabled() && isAdminUnlocked()) {
        scheduleCloudConfigSync();
      }
      return true;
    } catch (err) {
      showGlobalAlert("Gagal menyimpan perubahan program ke storan pelayar.", "error");
      return false;
    }
  }

  function saveSurveys(updateLabel = true, syncMode = "debounced") {
    try {
      localStorage.setItem(SURVEYS_KEY, JSON.stringify(state.surveys));
      if (updateLabel && dom.saveStatus) {
        const timeStr = new Date().toLocaleTimeString("ms-MY", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        dom.saveStatus.textContent = isCloudEnabled()
          ? `Disimpan setempat ${timeStr} (menyelaras awan...).`
          : `Disimpan ${timeStr}.`;
      }
      if (syncMode === "debounced" && isCloudEnabled() && isAdminUnlocked()) {
        scheduleCloudConfigSync();
      }
      return true;
    } catch (err) {
      showGlobalAlert("Gagal menyimpan perubahan ke storan pelayar.", "error");
      return false;
    }
  }

  function saveResponses() {
    try {
      localStorage.setItem(RESPONSES_KEY, JSON.stringify(state.responses));
      return true;
    } catch (err) {
      showGlobalAlert("Gagal menyimpan jawapan ke storan pelayar.", "error");
      return false;
    }
  }

  function getProgramById(id) {
    return state.programs.find((p) => p.id === id) || null;
  }

  function getSurveyById(id) {
    return state.surveys.find((s) => s.id === id) || null;
  }

  function getSurveysForProgram(programId) {
    return state.surveys.filter((s) => s.programId === programId);
  }

  function getSelectedBuilderProgram() {
    return getProgramById(state.selectedBuilderProgramId);
  }

  function getSelectedBuilderSurvey() {
    const s = getSurveyById(state.selectedBuilderSurveyId);
    if (!s) return null;
    if (state.selectedBuilderProgramId && s.programId !== state.selectedBuilderProgramId) {
      return null;
    }
    return s;
  }

  function getResponsesForSurvey(surveyId) {
    return state.responses.filter((r) => r.surveyId === surveyId);
  }

  function isScoredQuestion(q) {
    return (
      (q.type === "likert" || q.type === "single_choice" || q.type === "multiple_choice") &&
      Array.isArray(q.options) &&
      q.options.length > 0
    );
  }

  function getEffectiveOptionValue(question, rawValue) {
    const val = Number(rawValue);
    if (!Number.isFinite(val)) return 0;
    if (question.type === "likert" && question.reverseScored && question.options.length > 0) {
      const nums = question.options.map((o) => Number(o.value)).filter(Number.isFinite);
      if (nums.length > 0) {
        return Math.min(...nums) + Math.max(...nums) - val;
      }
    }
    return val;
  }

  function computeSurveyScoreBounds(survey) {
    let min = 0;
    let max = 0;
    let scoredCount = 0;

    survey.questions.forEach((q) => {
      if (!isScoredQuestion(q)) return;
      scoredCount += 1;
      const values = q.options.map((o) => getEffectiveOptionValue(q, o.value));
      if (q.type === "multiple_choice") {
        const positiveSum = values.filter((v) => v > 0).reduce((a, b) => a + b, 0);
        const negativeSum = values.filter((v) => v < 0).reduce((a, b) => a + b, 0);
        min += q.required ? Math.min(negativeSum, Math.min(...values)) : negativeSum;
        max += positiveSum;
      } else {
        const qMin = Math.min(...values);
        const qMax = Math.max(...values);
        min += q.required ? qMin : Math.min(0, qMin);
        max += qMax;
      }
    });

    return { min, max, scoredCount };
  }

  function findScoreBand(survey, score) {
    return (
      survey.scoreBands.find(
        (b) => Number.isFinite(b.min) && Number.isFinite(b.max) && score >= b.min && score <= b.max
      ) || null
    );
  }

  function formatPercent(score, max) {
    if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return null;
    return Number(((score / max) * 100).toFixed(1));
  }

  function getSubscaleToneClass(label) {
    const low = String(label || "").toLowerCase();
    if (low.includes("tinggi") || low.includes("high")) return "subscale-band subscale-band-high";
    if (low.includes("sederhana") || low.includes("moderate")) return "subscale-band subscale-band-mod";
    if (low.includes("rendah") || low.includes("low")) return "subscale-band subscale-band-low";
    return "subscale-band";
  }

  function computeSubscaleResults(survey, answerRecords) {
    if (!survey || !survey.scoringEnabled) return [];
    const definedSubs = Array.isArray(survey.subscales) ? survey.subscales : [];
    const questionCompNames = [];
    survey.questions.forEach((q) => {
      if (q.component && isScoredQuestion(q) && !questionCompNames.includes(q.component)) {
        questionCompNames.push(q.component);
      }
    });
    if (definedSubs.length === 0 && questionCompNames.length === 0) return [];

    const orderedNames = [];
    definedSubs.forEach((s) => {
      if (s.name && !orderedNames.includes(s.name)) orderedNames.push(s.name);
    });
    questionCompNames.forEach((name) => {
      if (!orderedNames.includes(name)) orderedNames.push(name);
    });

    const ansByQid = new Map((answerRecords || []).map((a) => [a.questionId, a]));
    const results = [];

    orderedNames.forEach((compName) => {
      const compQuestions = survey.questions.filter(
        (q) => q.component === compName && isScoredQuestion(q)
      );
      if (compQuestions.length === 0) return;

      const bounds = computeSurveyScoreBounds({ questions: compQuestions });
      let score = 0;
      compQuestions.forEach((q) => {
        const ans = ansByQid.get(q.id);
        score += ans && Number.isFinite(Number(ans.score)) ? Number(ans.score) : 0;
      });

      const subDef = definedSubs.find((s) => s.name === compName);
      const band = subDef
        ? subDef.bands.find(
            (b) => Number.isFinite(b.min) && Number.isFinite(b.max) && score >= b.min && score <= b.max
          ) || null
        : null;

      results.push({
        name: compName,
        itemCount: compQuestions.length,
        score,
        min: bounds.min,
        max: bounds.max,
        percent: formatPercent(score, bounds.max),
        bandLabel: band ? band.label : "",
        bands: subDef ? subDef.bands.map((b) => ({ min: b.min, max: b.max, label: b.label })) : [],
      });
    });

    return results;
  }

  function renderCutoffReferenceTableHtml(survey, activeScoresByComp = null, totalScore = null) {
    if (!survey || !survey.scoringEnabled) return "";
    const bounds = computeSurveyScoreBounds(survey);
    if (bounds.scoredCount === 0) return "";

    const subs = Array.isArray(survey.subscales) ? survey.subscales : [];
    const compNames = [];
    subs.forEach((s) => {
      if (s.name && !compNames.includes(s.name)) compNames.push(s.name);
    });
    survey.questions.forEach((q) => {
      if (q.component && isScoredQuestion(q) && !compNames.includes(q.component)) {
        compNames.push(q.component);
      }
    });

    const totalBands = Array.isArray(survey.scoreBands) ? survey.scoreBands : [];
    const sampleBands =
      (subs.find((s) => Array.isArray(s.bands) && s.bands.length > 0)?.bands) ||
      totalBands;
    const bandCount = sampleBands.length;

    if (compNames.length === 0 && totalBands.length === 0) return "";

    const bandHeadCols =
      bandCount > 0
        ? sampleBands
            .map((b, idx) => `<th>${escapeHtml(b.label || `Tahap ${idx + 1}`)}</th>`)
            .join("")
        : "";

    const bodyRows = compNames
      .map((name) => {
        const compQs = survey.questions.filter((q) => q.component === name && isScoredQuestion(q));
        const cb = computeSurveyScoreBounds({ questions: compQs });
        const subDef = subs.find((s) => s.name === name);
        const rowBands = subDef && Array.isArray(subDef.bands) ? subDef.bands : [];
        const userScore = activeScoresByComp && activeScoresByComp.has(name)
          ? activeScoresByComp.get(name)
          : null;

        const bandCells =
          bandCount > 0
            ? Array.from({ length: bandCount }, (_, idx) => {
                const b = rowBands[idx];
                if (!b) return `<td class="score-cell-num">-</td>`;
                const hit =
                  userScore !== null && userScore >= b.min && userScore <= b.max;
                return `<td class="${hit ? "score-cell-hit" : "score-cell-num"}">${escapeHtml(b.min)} - ${escapeHtml(b.max)}</td>`;
              }).join("")
            : "";

        return `
          <tr>
            <td>${escapeHtml(name)} (${compQs.length} item)</td>
            <td class="score-cell-num">${escapeHtml(cb.min)} - ${escapeHtml(cb.max)}</td>
            ${bandCells}
          </tr>
        `;
      })
      .join("");

    const totalBandCells =
      bandCount > 0
        ? Array.from({ length: bandCount }, (_, idx) => {
            const b = totalBands[idx];
            if (!b) return `<td class="score-cell-num">-</td>`;
            const hit =
              totalScore !== null && totalScore >= b.min && totalScore <= b.max;
            return `<td class="${hit ? "score-cell-hit" : "score-cell-strong"}">${escapeHtml(b.min)} - ${escapeHtml(b.max)}</td>`;
          }).join("")
        : "";

    const totalLabel = `JUMLAH ${String(survey.code || "SKOR").toUpperCase()} (${bounds.scoredCount} item)`;

    return `
      <div class="score-table-wrap">
        <table class="score-table">
          <thead>
            <tr>
              <th>Komponen</th>
              <th>Julat Min-Max</th>
              ${bandHeadCols}
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
            <tr class="score-table-total">
              <td>${escapeHtml(totalLabel)}</td>
              <td class="score-cell-strong">${escapeHtml(bounds.min)} - ${escapeHtml(bounds.max)}</td>
              ${totalBandCells}
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderSubscaleRowsHtml(subscaleResults, record = null, survey = null) {
    if (!Array.isArray(subscaleResults) || subscaleResults.length === 0) return "";
    const hasAnyBand =
      subscaleResults.some((s) => Boolean(s.bandLabel)) || Boolean(record && record.bandLabel);

    const rowsHtml = subscaleResults
      .map((sub) => {
        const itemTag = sub.itemCount ? ` (${sub.itemCount} item)` : "";
        const pctText =
          sub.percent !== null && sub.percent !== undefined ? ` (${sub.percent}%)` : "";
        const bandCell = hasAnyBand
          ? `<td>${
              sub.bandLabel
                ? `<span class="${getSubscaleToneClass(sub.bandLabel)}">${escapeHtml(sub.bandLabel)}</span>`
                : `<span class="score-cell-num">-</span>`
            }</td>`
          : "";

        return `
          <tr>
            <td><strong>${escapeHtml(sub.name)}</strong>${escapeHtml(itemTag)}</td>
            <td class="score-cell-num">${escapeHtml(sub.min)} - ${escapeHtml(sub.max)}</td>
            <td class="score-cell-strong">${escapeHtml(sub.score)} / ${escapeHtml(sub.max)}${escapeHtml(pctText)}</td>
            ${bandCell}
          </tr>
        `;
      })
      .join("");

    let totalRowHtml = "";
    if (record && record.scoringEnabled && Number.isFinite(record.totalScore)) {
      const totalItems = subscaleResults.reduce((sum, s) => sum + (s.itemCount || 0), 0);
      const totalPct =
        record.scorePercent !== null && record.scorePercent !== undefined
          ? ` (${record.scorePercent}%)`
          : "";
      const totalBandCell = hasAnyBand
        ? `<td>${
            record.bandLabel
              ? `<span class="${getSubscaleToneClass(record.bandLabel)}">${escapeHtml(record.bandLabel)}</span>`
              : `<span class="score-cell-num">-</span>`
          }</td>`
        : "";
      totalRowHtml = `
        <tr class="score-table-total">
          <td>JUMLAH ${escapeHtml(String(record.surveyCode || "SKOR").toUpperCase())}${totalItems ? ` (${totalItems} item)` : ""}</td>
          <td class="score-cell-strong">${escapeHtml(record.scoreMin)} - ${escapeHtml(record.scoreMax)}</td>
          <td class="score-cell-strong">${escapeHtml(record.totalScore)} / ${escapeHtml(record.scoreMax)}${escapeHtml(totalPct)}</td>
          ${totalBandCell}
        </tr>
      `;
    }

    let refDetailsHtml = "";
    if (survey && (hasAnyBand || (Array.isArray(survey.subscales) && survey.subscales.length > 0))) {
      const scoreMap = new Map(subscaleResults.map((s) => [s.name, s.score]));
      const refTable = renderCutoffReferenceTableHtml(
        survey,
        scoreMap,
        record ? record.totalScore : null
      );
      if (refTable) {
        refDetailsHtml = `
          <details class="score-ref-details">
            <summary>Lihat jadual rujukan julat skor (Cut-Off)</summary>
            ${refTable}
          </details>
        `;
      }
    }

    return `
      <p class="result-subscales-title">Jadual Keputusan Mengikut Komponen</p>
      <div class="score-table-wrap">
        <table class="score-table">
          <thead>
            <tr>
              <th>Komponen</th>
              <th>Julat</th>
              <th>Skor Anda</th>
              ${hasAnyBand ? "<th>Tahap</th>" : ""}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            ${totalRowHtml}
          </tbody>
        </table>
      </div>
      ${refDetailsHtml}
    `;
  }

  function switchMode(mode, targetId = null) {
    state.mode = mode;
    showGlobalAlert("");

    if (dom.chooseView) dom.chooseView.classList.toggle("hidden", mode !== "choose");
    if (dom.portalView) dom.portalView.classList.toggle("hidden", mode !== "portal");
    if (dom.takerView) dom.takerView.classList.toggle("hidden", mode !== "taker");
    if (dom.builderView) dom.builderView.classList.toggle("hidden", mode !== "builder");
    if (dom.adminGateView && mode !== "gate") dom.adminGateView.classList.add("hidden");

    const inPortal = mode === "choose" || mode === "portal" || mode === "taker";
    if (dom.modePortalBtn) dom.modePortalBtn.setAttribute("aria-pressed", inPortal ? "true" : "false");
    if (dom.modeBuilderBtn) dom.modeBuilderBtn.setAttribute("aria-pressed", mode === "builder" ? "true" : "false");

    if (mode === "choose" && dom.chooseView) {
      if (dom.modePortalBtn) dom.modePortalBtn.setAttribute("aria-current", "page");
      if (dom.modeBuilderBtn) dom.modeBuilderBtn.removeAttribute("aria-current");
      renderChooser();
    } else if (mode === "portal" && dom.portalView) {
      if (dom.modePortalBtn) dom.modePortalBtn.setAttribute("aria-current", "page");
      if (dom.modeBuilderBtn) dom.modeBuilderBtn.removeAttribute("aria-current");
      if (targetId) {
        state.portalProgramFilter = targetId;
        state.portalSearchQuery = "";
        if (dom.portalBoardSearch) dom.portalBoardSearch.value = "";
      }
      renderPortal();
    } else if (mode === "taker" && targetId && dom.takerView) {
      if (dom.modePortalBtn) dom.modePortalBtn.removeAttribute("aria-current");
      if (dom.modeBuilderBtn) dom.modeBuilderBtn.removeAttribute("aria-current");
      state.activeSurveyId = targetId;
      renderTaker(targetId);
    } else if (mode === "builder" && dom.builderView) {
      if (dom.modeBuilderBtn) dom.modeBuilderBtn.setAttribute("aria-current", "page");
      if (dom.modePortalBtn) dom.modePortalBtn.removeAttribute("aria-current");
      if (targetId) {
        const s = getSurveyById(targetId);
        if (s) {
          state.selectedBuilderProgramId = s.programId;
          state.adminProgramFilter = s.programId;
          state.selectedBuilderSurveyId = s.id;
          state.builderViewMode = "survey";
        } else {
          state.builderViewMode = "board";
        }
      } else {
        if (!getSelectedBuilderProgram() && state.programs.length > 0) {
          state.selectedBuilderProgramId = state.programs[0].id;
        }
        state.builderViewMode = "board";
      }
      renderBuilder();
    }

    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function getAdminPasscode() {
    try {
      return localStorage.getItem(ADMIN_PASS_KEY) || DEFAULT_ADMIN_PASS;
    } catch (err) {
      return DEFAULT_ADMIN_PASS;
    }
  }

  function isAdminUnlocked() {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function setAdminUnlocked(unlocked) {
    try {
      if (unlocked) sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
      else sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch (err) {
      // ignore storage errors
    }
  }

  function renderAdminGateState() {
    if (!dom.adminGateView) return;
    if (isAdminUnlocked()) {
      dom.adminGateView.classList.add("hidden");
      if (dom.adminLockBtn) dom.adminLockBtn.classList.remove("hidden");
      if (dom.changePasscodeBtn) dom.changePasscodeBtn.classList.remove("hidden");
      if (dom.syncCloudBtn) dom.syncCloudBtn.classList.toggle("hidden", !isCloudEnabled());
      switchMode("builder");
    } else {
      dom.adminGateView.classList.remove("hidden");
      if (dom.builderView) dom.builderView.classList.add("hidden");
      if (dom.takerView) dom.takerView.classList.add("hidden");
      if (dom.adminLockBtn) dom.adminLockBtn.classList.add("hidden");
      if (dom.changePasscodeBtn) dom.changePasscodeBtn.classList.add("hidden");
      if (dom.syncCloudBtn) dom.syncCloudBtn.classList.add("hidden");
      if (dom.adminPasscodeInput) {
        dom.adminPasscodeInput.value = "";
        dom.adminPasscodeInput.removeAttribute("aria-invalid");
      }
      if (dom.adminGateError) {
        dom.adminGateError.textContent = "";
        dom.adminGateError.classList.add("hidden");
      }
      if (dom.adminPasscodeInput && typeof dom.adminPasscodeInput.focus === "function") {
        dom.adminPasscodeInput.focus();
      }
    }
  }

  function getProgramTheme(program, index = 0) {
    if (!program) return "teal";
    const code = String(program.code || "").toUpperCase();
    if (program.status === "coming_soon" || program.id === "akan-datang") return "amber";
    if (program.id === "best" || code.startsWith("BEST")) return "indigo";
    if (program.id === "hope" || code.startsWith("HOPE")) return "teal";
    return index % 2 === 1 ? "indigo" : "teal";
  }

  /* ==================== VIEW 0: PROGRAM CHOOSER ==================== */

  function renderChooser() {
    const visiblePrograms = state.programs.filter((p) => p.status !== "draft");
    dom.chooserGrid.innerHTML = "";

    if (visiblePrograms.length === 0) {
      dom.chooserEmpty.classList.remove("hidden");
      return;
    }

    dom.chooserEmpty.classList.add("hidden");

    visiblePrograms.forEach((program, idx) => {
      const card = document.createElement("article");
      const isComingSoon = program.status === "coming_soon";
      const theme = getProgramTheme(program, idx);
      card.className = isComingSoon ? "chooser-card chooser-card-soon" : "chooser-card";
      card.dataset.theme = theme;

      const pillClass = isComingSoon ? "pill pill-warm" : "pill pill-active";
      const pillText = STATUS_LABELS[program.status] || program.status;
      const activeSurveyCount = getSurveysForProgram(program.id).filter(
        (s) => s.status === "active"
      ).length;
      const metaText = isComingSoon
        ? "Belum dibuka"
        : activeSurveyCount === 1
          ? "1 kaji selidik aktif"
          : `${activeSurveyCount} kaji selidik aktif`;

      const actionHtml = isComingSoon
        ? `<button type="button" class="btn btn-secondary chooser-card-btn" disabled>Belum dibuka</button>`
        : `<button type="button" class="btn btn-theme-primary chooser-card-btn" data-choose-program="${escapeHtml(program.id)}">${escapeHtml(program.code)}</button>`;

      card.innerHTML = `
        <div class="chooser-card-top">
          <span class="card-kicker">${escapeHtml(program.code)}</span>
          <span class="${pillClass}">${escapeHtml(pillText)}</span>
        </div>
        <h2 class="chooser-card-title">${escapeHtml(program.title)}</h2>
        <p class="chooser-card-desc">${escapeHtml(program.description || "Tiada penerangan.")}</p>
        <div class="chooser-card-meta">${escapeHtml(metaText)}</div>
        ${actionHtml}
      `;

      dom.chooserGrid.appendChild(card);
    });
  }

  /* ==================== VIEW A: SOFT LIGHT KANBAN PORTAL ==================== */

  function renderPortalFilterBar(visiblePrograms) {
    if (!dom.portalFilterBar) return;
    dom.portalFilterBar.innerHTML = "";

    if (
      state.portalProgramFilter !== "all" &&
      !visiblePrograms.some((p) => p.id === state.portalProgramFilter)
    ) {
      state.portalProgramFilter = "all";
    }

    const totalPublished = visiblePrograms.reduce(
      (sum, p) =>
        sum + getSurveysForProgram(p.id).filter((s) => s.status !== "draft").length,
      0
    );

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "filter-chip";
    allBtn.dataset.filterProgram = "all";
    allBtn.setAttribute("aria-pressed", state.portalProgramFilter === "all" ? "true" : "false");
    allBtn.innerHTML = `<span>Semua</span><span class="chip-count">${totalPublished}</span>`;
    dom.portalFilterBar.appendChild(allBtn);

    visiblePrograms.forEach((p, idx) => {
      const count = getSurveysForProgram(p.id).filter((s) => s.status !== "draft").length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-chip";
      btn.dataset.filterProgram = p.id;
      btn.dataset.theme = getProgramTheme(p, idx);
      btn.setAttribute("aria-pressed", state.portalProgramFilter === p.id ? "true" : "false");
      btn.innerHTML = `<span>${escapeHtml(p.title)}</span><span class="chip-count">${count}</span>`;
      dom.portalFilterBar.appendChild(btn);
    });
  }

  function renderPortal() {
    const visiblePrograms = state.programs.filter((p) => p.status !== "draft");
    const activeCount = visiblePrograms.filter((p) => p.status === "active").length;
    const comingCount = visiblePrograms.filter((p) => p.status === "coming_soon").length;
    const query = state.portalSearchQuery.trim().toLowerCase();

    if (dom.clearPortalSearchBtn) {
      dom.clearPortalSearchBtn.classList.toggle("hidden", !query);
    }

    renderPortalFilterBar(visiblePrograms);
    dom.portalGrid.innerHTML = "";

    if (visiblePrograms.length === 0) {
      dom.portalCountLabel.textContent = "0 program aktif";
      if (dom.portalTotalSurveysLabel) {
        dom.portalTotalSurveysLabel.textContent = "0 kaji selidik";
      }
      dom.portalEmpty.classList.remove("hidden");
      dom.portalSearchEmpty.classList.add("hidden");
      dom.portalFilterBar.classList.add("hidden");
      return;
    }

    dom.portalEmpty.classList.add("hidden");
    dom.portalFilterBar.classList.remove("hidden");

    const parts = [`${activeCount} program aktif`];
    if (comingCount > 0) parts.push(`${comingCount} akan datang`);
    dom.portalCountLabel.textContent = parts.join(", ");

    const totalActiveSurveys = visiblePrograms
      .filter((p) => p.status === "active")
      .reduce(
        (sum, p) =>
          sum + getSurveysForProgram(p.id).filter((s) => s.status === "active").length,
        0
      );
    if (dom.portalTotalSurveysLabel) {
      dom.portalTotalSurveysLabel.textContent = `${totalActiveSurveys} kaji selidik sedia dijawab`;
    }

    if (dom.portalTitle) {
      if (state.portalProgramFilter === "all") {
        dom.portalTitle.textContent = "Semua Program LPPKN";
      } else {
        const selectedProg = getProgramById(state.portalProgramFilter);
        dom.portalTitle.textContent = selectedProg
          ? `Program ${selectedProg.title}`
          : "Portal Kaji Selidik LPPKN";
      }
    }

    const columnsToRender =
      state.portalProgramFilter === "all"
        ? visiblePrograms
        : visiblePrograms.filter((p) => p.id === state.portalProgramFilter);

    dom.portalGrid.classList.toggle("is-single-col", columnsToRender.length === 1);

    let totalMatchedCards = 0;

    columnsToRender.forEach((program, idx) => {
      const col = document.createElement("section");
      const isComingSoon = program.status === "coming_soon";
      const theme = getProgramTheme(program, idx);
      col.className = isComingSoon ? "kanban-col kanban-col-soon" : "kanban-col";
      col.dataset.theme = theme;
      col.setAttribute("aria-label", `Lajur ${program.title}`);

      const progSurveys = getSurveysForProgram(program.id).filter((s) => s.status !== "draft");
      const filtered = query
        ? progSurveys.filter(
            (s) =>
              s.title.toLowerCase().includes(query) ||
              s.code.toLowerCase().includes(query) ||
              s.description.toLowerCase().includes(query) ||
              program.title.toLowerCase().includes(query)
          )
        : progSurveys;

      totalMatchedCards += filtered.length;

      const cardsHtml =
        filtered.length === 0
          ? `<div class="kanban-col-empty">${
              isComingSoon
                ? "Program belum dibuka."
                : query
                  ? "Tiada kad sepadan."
                  : "Tiada kaji selidik aktif."
            }</div>`
          : filtered
              .map((survey) => {
                const sComing = isComingSoon || survey.status === "coming_soon";
                const pillClass = sComing ? "pill pill-muted" : "pill pill-active";
                const pillText = sComing
                  ? "Akan Datang"
                  : STATUS_LABELS[survey.status] || survey.status;
                const starterHtml =
                  survey.isStarterTemplate && !sComing
                    ? `<p class="starter-note">Templat permulaan</p>`
                    : "";
                const metaText = sComing
                  ? "Belum dibuka"
                  : `${survey.questions.length} soalan · ${survey.scoringEnabled ? "Ada skor" : "Tiada skor"}`;
                const btnHtml = sComing
                  ? `<button type="button" class="btn btn-secondary btn-sm" disabled>Nanti</button>`
                  : `<button type="button" class="btn btn-card-soft btn-sm" data-open-survey="${escapeHtml(survey.id)}">Jawab</button>`;

                return `
                  <article class="kanban-card">
                    <div class="kanban-card-top">
                      <span class="card-kicker">${escapeHtml(survey.code)}</span>
                      <span class="${pillClass}">${escapeHtml(pillText)}</span>
                    </div>
                    <h3 class="kanban-card-title">${escapeHtml(survey.title)}</h3>
                    <p class="kanban-card-desc">${escapeHtml(survey.description || "Tiada penerangan.")}</p>
                    ${starterHtml}
                    <div class="kanban-card-footer">
                      <span class="card-meta">${escapeHtml(metaText)}</span>
                      ${btnHtml}
                    </div>
                  </article>
                `;
              })
              .join("");

      const descHtml = program.description
        ? `<p class="kanban-col-desc">${escapeHtml(program.description)}</p>`
        : "";

      col.innerHTML = `
        <div class="kanban-col-head">
          <div class="kanban-col-title-group">
            <h2 class="kanban-col-title">${escapeHtml(program.title)}</h2>
            <span class="kanban-col-count">${filtered.length}</span>
          </div>
        </div>
        ${descHtml}
        <div class="kanban-col-cards">${cardsHtml}</div>
      `;

      dom.portalGrid.appendChild(col);
    });

    dom.portalSearchEmpty.classList.toggle("hidden", !(query && totalMatchedCards === 0));
  }

  /* ==================== VIEW B: SURVEY TAKER ==================== */

  function renderTaker(surveyId) {
    const survey = getSurveyById(surveyId);
    if (!survey) {
      switchMode("portal");
      showGlobalAlert("Kaji selidik tidak ditemui.", "error");
      return;
    }

    const program = getProgramById(survey.programId);
    dom.takerView.dataset.theme = getProgramTheme(program);
    const backLabel =
      state.takerReturnView === "builder"
        ? "Kembali ke Mod Pembina"
        : state.portalProgramFilter !== "all" && program
          ? `Kembali ke ${program.code}`
          : "Kembali ke Papan Kanban";
    dom.backToPortalBtn.textContent = backLabel;
    dom.resultBackBtn.textContent = backLabel;

    dom.takerCode.textContent = program ? `${program.code} / ${survey.code}` : survey.code;
    dom.takerTitle.textContent = survey.title;
    dom.takerDescription.textContent = survey.description || "";
    dom.takerStarterNotice.classList.toggle("hidden", !survey.isStarterTemplate);

    dom.takerRespondentBlock.classList.toggle("hidden", !survey.collectRespondentInfo);
    dom.takerForm.reset();
    clearTakerErrors();

    dom.takerQuestions.innerHTML = "";

    if (survey.questions.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = `
        <h3>Tiada soalan buat masa ini</h3>
        <p>Tambah soalan di Mod Pembina untuk menguji borang ini.</p>
      `;
      dom.takerQuestions.appendChild(empty);
      dom.takerSubmitBtn.disabled = true;
    } else {
      dom.takerSubmitBtn.disabled = false;
      survey.questions.forEach((q, index) => {
        const fs = document.createElement("fieldset");
        fs.className = "form-card";
        fs.dataset.questionId = q.id;

        const reqHtml = q.required ? `<span class="q-req" aria-hidden="true">*</span><span class="sr-only">(wajib)</span>` : "";
        const helpHtml = q.helpText ? `<p class="q-help">${escapeHtml(q.helpText)}</p>` : "";

        let controlHtml = "";
        if (q.type === "likert" || q.type === "single_choice") {
          const opts = q.options
            .map(
              (opt) => `
              <label class="option-label" for="ans_${escapeHtml(q.id)}_${escapeHtml(opt.id)}">
                <input
                  type="radio"
                  id="ans_${escapeHtml(q.id)}_${escapeHtml(opt.id)}"
                  name="q_${escapeHtml(q.id)}"
                  value="${escapeHtml(opt.id)}"
                  ${q.required ? "required" : ""}
                />
                <span class="option-text">${escapeHtml(opt.label)}</span>
                ${survey.scoringEnabled && q.type === "likert" ? `<span class="option-score-tag">(${escapeHtml(opt.value)})</span>` : ""}
              </label>
            `
            )
            .join("");
          controlHtml = `<div class="options-stack">${opts}</div>`;
        } else if (q.type === "multiple_choice") {
          const opts = q.options
            .map(
              (opt) => `
              <label class="option-label" for="ans_${escapeHtml(q.id)}_${escapeHtml(opt.id)}">
                <input
                  type="checkbox"
                  id="ans_${escapeHtml(q.id)}_${escapeHtml(opt.id)}"
                  name="q_${escapeHtml(q.id)}"
                  value="${escapeHtml(opt.id)}"
                />
                <span class="option-text">${escapeHtml(opt.label)}</span>
              </label>
            `
            )
            .join("");
          controlHtml = `<div class="options-stack">${opts}</div>`;
        } else if (q.type === "short_text") {
          controlHtml = `
            <div class="field-group">
              <label for="ans_${escapeHtml(q.id)}" class="sr-only">${escapeHtml(q.text)}</label>
              <input
                type="text"
                id="ans_${escapeHtml(q.id)}"
                name="q_${escapeHtml(q.id)}"
                placeholder="Taip jawapan anda di sini"
                ${q.required ? "required" : ""}
              />
            </div>
          `;
        } else {
          controlHtml = `
            <div class="field-group">
              <label for="ans_${escapeHtml(q.id)}" class="sr-only">${escapeHtml(q.text)}</label>
              <textarea
                id="ans_${escapeHtml(q.id)}"
                name="q_${escapeHtml(q.id)}"
                rows="3"
                placeholder="Taip jawapan anda di sini"
                ${q.required ? "required" : ""}
              ></textarea>
            </div>
          `;
        }

        fs.innerHTML = `
          <legend class="question-legend">
            <span class="q-index">${index + 1}</span>
            <span>${escapeHtml(q.text || "Soalan tanpa teks")}${reqHtml}</span>
          </legend>
          ${helpHtml}
          ${controlHtml}
          <span class="field-error hidden" id="err_q_${escapeHtml(q.id)}"></span>
        `;

        dom.takerQuestions.appendChild(fs);
      });
    }

    updateTakerProgress();
  }

  function clearTakerErrors() {
    [dom.errRespName, dom.errRespEmail, dom.errRespPhone, dom.errRespConsent].forEach((el) => {
      el.textContent = "";
      el.classList.add("hidden");
    });
    [dom.respName, dom.respEmail, dom.respPhone, dom.respConsent].forEach((el) => {
      el.removeAttribute("aria-invalid");
    });
    dom.takerQuestions.querySelectorAll(".form-card").forEach((card) => {
      card.classList.remove("has-error");
    });
    dom.takerQuestions.querySelectorAll(".field-error").forEach((el) => {
      el.textContent = "";
      el.classList.add("hidden");
    });
    dom.takerQuestions.querySelectorAll("[aria-invalid]").forEach((el) => {
      el.removeAttribute("aria-invalid");
    });
    dom.takerErrorSummary.textContent = "";
    dom.takerErrorSummary.classList.add("hidden");
  }

  function updateTakerProgress() {
    const survey = getSurveyById(state.activeSurveyId);
    if (!survey) return;

    const total = survey.questions.length;
    let answered = 0;

    survey.questions.forEach((q) => {
      if (q.type === "likert" || q.type === "single_choice") {
        if (dom.takerForm.querySelector(`input[name="q_${CSS.escape(q.id)}"]:checked`)) {
          answered += 1;
        }
      } else if (q.type === "multiple_choice") {
        if (dom.takerForm.querySelectorAll(`input[name="q_${CSS.escape(q.id)}"]:checked`).length > 0) {
          answered += 1;
        }
      } else {
        const input = dom.takerForm.querySelector(`[name="q_${CSS.escape(q.id)}"]`);
        if (input && input.value.trim().length > 0) answered += 1;
      }
    });

    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    dom.takerProgressText.textContent = `${answered} / ${total} dijawab`;
    dom.takerProgressBar.style.width = `${pct}%`;
    dom.takerProgressBar.classList.toggle("is-complete", total > 0 && answered === total);
    dom.takerProgressTrack.setAttribute("aria-valuenow", String(pct));
  }

  function handleTakerSubmit(event) {
    event.preventDefault();
    const survey = getSurveyById(state.activeSurveyId);
    if (!survey || survey.questions.length === 0) return;

    clearTakerErrors();
    let errorCount = 0;
    let firstInvalidEl = null;

    function flagField(inputEl, errorEl, message) {
      errorEl.textContent = message;
      errorEl.classList.remove("hidden");
      if (inputEl) {
        inputEl.setAttribute("aria-invalid", "true");
        if (!firstInvalidEl) firstInvalidEl = inputEl;
      }
      errorCount += 1;
    }

    let respondent = null;
    if (survey.collectRespondentInfo) {
      const nameVal = dom.respName.value.trim();
      const emailVal = dom.respEmail.value.trim();
      const phoneVal = dom.respPhone.value.trim();
      const consentVal = dom.respConsent.checked;

      if (!nameVal) flagField(dom.respName, dom.errRespName, "Sila masukkan nama anda.");
      if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        flagField(dom.respEmail, dom.errRespEmail, "Sila masukkan alamat email yang sah.");
      }
      if (!phoneVal) flagField(dom.respPhone, dom.errRespPhone, "Sila masukkan nombor telefon anda.");
      if (!consentVal) {
        flagField(
          dom.respConsent,
          dom.errRespConsent,
          "Sila tandakan kotak persetujuan sebelum menghantar."
        );
      }
      respondent = { name: nameVal, email: emailVal, phone: phoneVal, consent: consentVal };
    }

    const answerRecords = [];
    let totalScore = 0;

    survey.questions.forEach((q, idx) => {
      const card = dom.takerQuestions.querySelector(`[data-question-id="${CSS.escape(q.id)}"]`);
      const errEl = document.getElementById(`err_q_${q.id}`);

      if (q.type === "likert" || q.type === "single_choice") {
        const checked = dom.takerForm.querySelector(`input[name="q_${CSS.escape(q.id)}"]:checked`);
        if (!checked) {
          if (q.required) {
            card.classList.add("has-error");
            flagField(
              dom.takerForm.querySelector(`input[name="q_${CSS.escape(q.id)}"]`),
              errEl,
              `Soalan ${idx + 1} wajib dijawab.`
            );
          }
          answerRecords.push({
            questionId: q.id,
            questionText: q.text,
            type: q.type,
            displayValue: "(Tiada jawapan)",
            score: 0,
          });
        } else {
          const opt = q.options.find((o) => o.id === checked.value);
          const pts = opt ? getEffectiveOptionValue(q, opt.value) : 0;
          totalScore += pts;
          answerRecords.push({
            questionId: q.id,
            questionText: q.text,
            type: q.type,
            displayValue: opt ? opt.label : checked.value,
            score: pts,
          });
        }
      } else if (q.type === "multiple_choice") {
        const checkedEls = [
          ...dom.takerForm.querySelectorAll(`input[name="q_${CSS.escape(q.id)}"]:checked`),
        ];
        if (checkedEls.length === 0) {
          if (q.required) {
            card.classList.add("has-error");
            flagField(
              dom.takerForm.querySelector(`input[name="q_${CSS.escape(q.id)}"]`),
              errEl,
              `Pilih sekurang-kurangnya satu jawapan untuk soalan ${idx + 1}.`
            );
          }
          answerRecords.push({
            questionId: q.id,
            questionText: q.text,
            type: q.type,
            displayValue: "(Tiada jawapan)",
            score: 0,
          });
        } else {
          const pickedLabels = [];
          let qScore = 0;
          checkedEls.forEach((el) => {
            const opt = q.options.find((o) => o.id === el.value);
            if (opt) {
              pickedLabels.push(opt.label);
              qScore += Number(opt.value) || 0;
            }
          });
          totalScore += qScore;
          answerRecords.push({
            questionId: q.id,
            questionText: q.text,
            type: q.type,
            displayValue: pickedLabels.join(", "),
            score: qScore,
          });
        }
      } else {
        const input = dom.takerForm.querySelector(`[name="q_${CSS.escape(q.id)}"]`);
        const val = input ? input.value.trim() : "";
        if (!val && q.required) {
          card.classList.add("has-error");
          flagField(input, errEl, `Soalan ${idx + 1} wajib diisi.`);
        }
        answerRecords.push({
          questionId: q.id,
          questionText: q.text,
          type: q.type,
          displayValue: val || "(Tiada jawapan)",
          score: 0,
        });
      }
    });

    if (errorCount > 0) {
      dom.takerErrorSummary.textContent = `Terdapat ${errorCount} medan belum lengkap atau tidak sah. Sila semak semula.`;
      dom.takerErrorSummary.classList.remove("hidden");
      if (firstInvalidEl) firstInvalidEl.focus();
      return;
    }

    const program = getProgramById(survey.programId);
    const bounds = computeSurveyScoreBounds(survey);
    const band = survey.scoringEnabled ? findScoreBand(survey, totalScore) : null;
    const scorePercent = survey.scoringEnabled ? formatPercent(totalScore, bounds.max) : null;
    const subscaleResults = survey.scoringEnabled
      ? computeSubscaleResults(survey, answerRecords)
      : [];

    const record = {
      id: makeId("resp"),
      programId: survey.programId,
      programCode: program ? program.code : survey.programId,
      surveyId: survey.id,
      surveyCode: survey.code,
      surveyTitle: survey.title,
      submittedAt: new Date().toISOString(),
      respondent,
      scoringEnabled: survey.scoringEnabled,
      totalScore: survey.scoringEnabled ? totalScore : null,
      scoreMin: survey.scoringEnabled ? bounds.min : null,
      scoreMax: survey.scoringEnabled ? bounds.max : null,
      scorePercent,
      bandLabel:
        survey.scoringEnabled && survey.scoreBands.length > 0
          ? band
            ? band.label
            : "Tiada julat sepadan"
          : null,
      bandDescription: survey.scoringEnabled && band ? band.description : "",
      subscaleResults,
      answers: answerRecords,
    };

    if (!isCloudEnabled()) {
      state.responses.push(record);
      const saved = saveResponses();
      openResultModal(record, saved, false);
      return;
    }

    if (state.isSubmitting) return;
    state.isSubmitting = true;
    const origLabel = dom.takerSubmitBtn ? dom.takerSubmitBtn.textContent : "Hantar Jawapan";
    if (dom.takerSubmitBtn) {
      dom.takerSubmitBtn.disabled = true;
      dom.takerSubmitBtn.textContent = "Menghantar...";
    }

    apiPost({ action: "submit_response", record })
      .then((res) => {
        if (!res || !res.ok) {
          throw new Error((res && res.error) || "Ralat pelayan.");
        }
        state.responses.push(record);
        saveResponses();
        openResultModal(record, true, true);
      })
      .catch(() => {
        dom.takerErrorSummary.textContent =
          "Gagal menghantar jawapan ke pelayan. Sila semak sambungan internet dan cuba semula.";
        dom.takerErrorSummary.classList.remove("hidden");
      })
      .finally(() => {
        state.isSubmitting = false;
        if (dom.takerSubmitBtn) {
          dom.takerSubmitBtn.disabled = false;
          dom.takerSubmitBtn.textContent = origLabel;
        }
      });
  }

  /* ==================== MODALS ==================== */

  function openResultModal(record, saved, isCloud = false) {
    state.lastFocusedElement = document.activeElement;
    dom.resultModalCode.textContent = record.programCode
      ? `${record.programCode} / ${record.surveyCode}`
      : record.surveyCode;
    dom.resultModalTitle.textContent = saved
      ? "Jawapan berjaya direkodkan"
      : "Jawapan diproses (gagal disimpan)";

    if (record.scoringEnabled) {
      dom.resultScorePanel.classList.remove("hidden");
      dom.resultTotalScore.textContent = String(record.totalScore);
      const pctStr =
        record.scorePercent !== null && record.scorePercent !== undefined
          ? ` / ${record.scoreMax} (${record.scorePercent}%)`
          : ` (Julat: ${record.scoreMin} hingga ${record.scoreMax})`;
      dom.resultScoreRange.textContent = pctStr;
      if (record.bandLabel) {
        dom.resultBandLabel.classList.remove("hidden");
        dom.resultBandLabel.textContent = record.bandLabel;
        dom.resultBandText.classList.remove("hidden");
        dom.resultBandText.textContent =
          record.bandDescription ||
          "Tiada tafsiran ditetapkan bagi julat skor ini.";
      } else {
        dom.resultBandLabel.classList.add("hidden");
        dom.resultBandLabel.textContent = "";
        dom.resultBandText.classList.add("hidden");
        dom.resultBandText.textContent = "";
      }
      if (dom.resultSubscalesPanel) {
        const activeSurvey = getSurveyById(record.surveyId);
        const subHtml = renderSubscaleRowsHtml(record.subscaleResults, record, activeSurvey);
        dom.resultSubscalesPanel.innerHTML = subHtml;
        dom.resultSubscalesPanel.classList.toggle("hidden", !subHtml);
      }
    } else {
      dom.resultScorePanel.classList.add("hidden");
      if (dom.resultSubscalesPanel) {
        dom.resultSubscalesPanel.innerHTML = "";
        dom.resultSubscalesPanel.classList.add("hidden");
      }
    }

    dom.resultSavedNote.textContent = saved
      ? "Jawapan anda telah disimpan!"
      : "Ralat: jawapan tidak dapat disimpan.";

    dom.resultAnswerList.innerHTML = record.answers
      .map(
        (ans, idx) => `
        <div class="response-answer-item">
          <p class="response-answer-q">${idx + 1}. ${escapeHtml(ans.questionText)}</p>
          <p class="response-answer-a">${escapeHtml(ans.displayValue)}${record.scoringEnabled && (ans.type === "likert" || ans.type === "single_choice" || ans.type === "multiple_choice") ? ` (Skor: ${escapeHtml(ans.score)})` : ""}</p>
        </div>
      `
      )
      .join("");

    dom.resultModal.classList.remove("hidden");
    dom.resultBackBtn.focus();
  }

  function closeResultModal() {
    dom.resultModal.classList.add("hidden");
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
  }

  function openConfirmModal(title, message, onConfirm) {
    state.lastFocusedElement = document.activeElement;
    dom.confirmModalTitle.textContent = title;
    dom.confirmModalMessage.textContent = message;
    state.confirmCallback = onConfirm;
    dom.confirmModal.classList.remove("hidden");
    dom.confirmCancelBtn.focus();
  }

  function closeConfirmModal() {
    dom.confirmModal.classList.add("hidden");
    state.confirmCallback = null;
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
  }

  function openSaveModal(message) {
    state.lastFocusedElement = document.activeElement;
    dom.saveModalMessage.textContent = message;
    dom.saveModal.classList.remove("hidden");
    dom.saveModalOkBtn.focus();
  }

  function closeSaveModal() {
    dom.saveModal.classList.add("hidden");
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
  }

  function openPasscodeModal() {
    if (!dom.passcodeModal) return;
    state.lastFocusedElement = document.activeElement;
    if (dom.passcodeForm) dom.passcodeForm.reset();
    if (dom.passModalError) {
      dom.passModalError.textContent = "";
      dom.passModalError.classList.add("hidden");
    }
    dom.passcodeModal.classList.remove("hidden");
    if (dom.curPassInput && typeof dom.curPassInput.focus === "function") {
      dom.curPassInput.focus();
    }
  }

  function closePasscodeModal() {
    if (!dom.passcodeModal) return;
    dom.passcodeModal.classList.add("hidden");
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
  }

  /* ==================== QUICK PASTE & GENERATE PARSER ==================== */

  function cleanDashes(text) {
    return String(text ?? "").replace(/[\u2013\u2014]/g, "-").trim();
  }

  function makeShortCode(title, fallback = "BARU") {
    const cleaned = cleanDashes(title);
    if (!cleaned) return fallback;
    const parenIdx = cleaned.indexOf("(");
    if (parenIdx > 1 && parenIdx <= 20) {
      return cleaned.slice(0, parenIdx).trim().slice(0, 24);
    }
    const words = cleaned.replace(/[^A-Za-z0-9\s-]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return fallback;
    if (words[0].length >= 2 && words[0].length <= 14) {
      return words.slice(0, 2).join(" ").slice(0, 24);
    }
    return words.map((w) => w[0]).join("").toUpperCase().slice(0, 12) || fallback;
  }

  function buildOptionsForScale(scaleKey, qId) {
    const preset = LIKERT_PRESETS[scaleKey];
    if (!preset) return [];
    return preset.options.map((o, idx) => ({
      id: `${qId}_o${idx + 1}`,
      label: o.label,
      value: o.value,
    }));
  }

  function capFirst(str) {
    const s = String(str || "").trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }

  function stripIntensityPrefix(label) {
    return capFirst(String(label || "").replace(/^(?:sangat|amat|strongly|very)\s+/i, ""));
  }

  function buildScaleTemplateFromSpec(text) {
    const s = String(text || "");
    const anchorMatch = s.match(
      /(\d+)\s*=\s*([^=]+?)\s+(?:hingga|to|until)\s+(\d+)\s*=\s*([^)\u2013\u2014|;]+)/i
    );
    if (anchorMatch) {
      const minV = Number(anchorMatch[1]);
      const lowLbl = cleanDashes(anchorMatch[2]);
      const maxV = Number(anchorMatch[3]);
      const highLbl = cleanDashes(anchorMatch[4]);
      const span = maxV - minV;
      if (Number.isFinite(minV) && Number.isFinite(maxV) && span >= 1 && span <= 10) {
        if (span === 3) {
          return [
            { label: capFirst(lowLbl), value: minV },
            { label: stripIntensityPrefix(lowLbl), value: minV + 1 },
            { label: stripIntensityPrefix(highLbl), value: minV + 2 },
            { label: capFirst(highLbl), value: maxV },
          ];
        }
        if (span === 4) {
          return [
            { label: capFirst(lowLbl), value: minV },
            { label: stripIntensityPrefix(lowLbl), value: minV + 1 },
            { label: "Tidak pasti", value: minV + 2 },
            { label: stripIntensityPrefix(highLbl), value: minV + 3 },
            { label: capFirst(highLbl), value: maxV },
          ];
        }
        const opts = [];
        for (let v = minV; v <= maxV; v += 1) {
          const lbl = v === minV ? capFirst(lowLbl) : v === maxV ? capFirst(highLbl) : String(v);
          opts.push({ label: lbl, value: v });
        }
        return opts;
      }
    }
    if (/skala\s*1\s*[-\u2013\u2014]\s*4/i.test(s)) return LIKERT_PRESETS.likely4.options;
    if (/skala\s*0\s*[-\u2013\u2014]\s*3/i.test(s)) return LIKERT_PRESETS.freq4.options;
    if (/skala\s*0\s*[-\u2013\u2014]\s*4/i.test(s)) return LIKERT_PRESETS.stress5.options;
    if (/skala\s*1\s*[-\u2013\u2014]\s*5/i.test(s)) return LIKERT_PRESETS.agree5.options;
    return null;
  }

  function cloneOptionsFromTemplate(template, qId) {
    return template.map((o, idx) => ({
      id: `${qId}_o${idx + 1}`,
      label: o.label,
      value: o.value,
    }));
  }

  function unescapeJsString(raw) {
    return String(raw || "")
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "")
      .replace(/\\t/g, " ")
      .replace(/\\(['"\\])/g, "$1");
  }

  function extractQuotedStrings(str) {
    const out = [];
    const re = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g;
    let m = re.exec(str);
    while (m) {
      out.push(unescapeJsString(m[1] !== undefined ? m[1] : m[2]));
      m = re.exec(str);
    }
    return out;
  }

  function extractJsObjectBodies(code) {
    const bodies = [];
    let inSingle = false;
    let inDouble = false;
    let escaped = false;
    let start = -1;
    let depth = 0;

    for (let i = 0; i < code.length; i += 1) {
      const ch = code[i];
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
        depth += 1;
        start = i + 1;
      } else if (ch === "}") {
        if (start !== -1) {
          bodies.push(code.slice(start, i));
          start = -1;
        }
        depth = Math.max(0, depth - 1);
      }
    }
    return bodies;
  }

  function extractObjectProp(objBody, propNames) {
    const namesPattern = propNames.join("|");
    const strRe = new RegExp(
      `(?:^|[,{\\s])(?:${namesPattern})\\s*:\\s*(?:'((?:\\\\.|[^'\\\\])*)'|"((?:\\\\.|[^"\\\\])*)")`,
      "i"
    );
    const sm = objBody.match(strRe);
    if (sm) return unescapeJsString(sm[1] !== undefined ? sm[1] : sm[2]);
    const numRe = new RegExp(`(?:^|[,{\\s])(?:${namesPattern})\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`, "i");
    const nm = objBody.match(numRe);
    if (nm) return Number(nm[1]);
    const boolRe = new RegExp(`(?:^|[,{\\s])(?:${namesPattern})\\s*:\\s*(true|false)`, "i");
    const bm = objBody.match(boolRe);
    if (bm) return bm[1].toLowerCase() === "true";
    return undefined;
  }

  function parseAppsScriptForm(input, opts = {}) {
    const programId = opts.programId || state.programs[0]?.id || "hope";
    const defaultStatus = opts.status || "active";
    const scoringOpt = opts.scoringEnabled !== false;

    const createMatch = input.match(
      /FormApp\.create\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/
    );
    const descMatch = input.match(
      /\.setDescription\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/
    );
    const rawTitle = createMatch
      ? unescapeJsString(createMatch[1] !== undefined ? createMatch[1] : createMatch[2])
      : "";
    const rawDesc = descMatch
      ? unescapeJsString(descMatch[1] !== undefined ? descMatch[1] : descMatch[2])
      : "";

    // Detect reverse-scored item numbers from reverseScale / reverseItems maps or arrays
    const reverseNumbers = new Set();
    const revObjRe = /(?:var|let|const)\s+\w*reverse\w*\s*=\s*\{([^}]*)\}/gi;
    let rm = revObjRe.exec(input);
    while (rm) {
      const pairRe = /(\d+)\s*:\s*true/gi;
      let pm = pairRe.exec(rm[1]);
      while (pm) {
        reverseNumbers.add(Number(pm[1]));
        pm = pairRe.exec(rm[1]);
      }
      rm = revObjRe.exec(input);
    }
    const revArrRe = /(?:var|let|const)\s+\w*reverse\w*\s*=\s*\[([^\]]*)\]/gi;
    let am = revArrRe.exec(input);
    while (am) {
      const numRe = /\d+/g;
      let nm = numRe.exec(am[1]);
      while (nm) {
        reverseNumbers.add(Number(nm[0]));
        nm = numRe.exec(am[1]);
      }
      am = revArrRe.exec(input);
    }

    // Detect component item ranges from scorer vars + output header mapping
    const varItemNums = new Map();
    const sumRe = /(?:var|let|const)\s+(\w+)\s*=\s*((?:s\[\d+\]\s*\+?\s*)+);/g;
    let sm = sumRe.exec(input);
    while (sm) {
      const nums = [...sm[2].matchAll(/s\[(\d+)\]/g)].map((x) => Number(x[1]));
      if (nums.length > 0) varItemNums.set(sm[1], nums);
      sm = sumRe.exec(input);
    }
    const loopRe =
      /for\s*\([^;]*=\s*(\d+)\s*;[^;]*<=\s*(\d+)\s*;[^)]*\)\s*\{?\s*(\w+)\s*\+=\s*s\[/g;
    let lm = loopRe.exec(input);
    while (lm) {
      const startN = Number(lm[1]);
      const endN = Number(lm[2]);
      const nums = [];
      for (let n = startN; n <= endN; n += 1) nums.push(n);
      varItemNums.set(lm[3], nums);
      lm = loopRe.exec(input);
    }

    const itemComponentByNum = new Map();
    const headerBlock = input.match(/output\s*=\s*\[\s*\[([\s\S]*?)\]\s*\]/);
    const pushBlock = input.match(/output\.push\(\s*\[([\s\S]*?)\]\s*\)/);
    if (headerBlock && pushBlock) {
      const headerCols = extractQuotedStrings(headerBlock[1]);
      const pushCols = pushBlock[1].split(",").map((c) => c.trim());
      pushCols.forEach((varName, idx) => {
        if (!varItemNums.has(varName)) return;
        const rawLabel = headerCols[idx] || varName;
        const cleanLabel = cleanDashes(rawLabel.replace(/\([^)]*\)\s*$/, ""));
        varItemNums.get(varName).forEach((n) => itemComponentByNum.set(n, cleanLabel));
      });
    }

    const questions = [];
    let hasRespondentFields = false;

    // 1. Direct FormApp item builder calls (addTextItem, addParagraphTextItem, addMultipleChoiceItem, addCheckboxItem, addScaleItem)
    const directItemRe =
      /\b\w+\.(addTextItem|addParagraphTextItem|addMultipleChoiceItem|addCheckboxItem|addScaleItem)\(\)([\s\S]*?);/g;
    let dm = directItemRe.exec(input);
    let directScaleCounter = 0;
    while (dm) {
      const method = dm[1];
      const chain = dm[2];
      // Skip loop template calls like .setTitle(item.q)
      const titleMatch = chain.match(
        /\.setTitle\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/
      );
      if (titleMatch) {
        const qText = cleanDashes(
          unescapeJsString(titleMatch[1] !== undefined ? titleMatch[1] : titleMatch[2])
        );
        const isReq = !/\.setRequired\(\s*false\s*\)/i.test(chain);
        if (/(?:nama\s+penuh|nama\s+sekolah|jantina|email|telefon)/i.test(qText)) {
          hasRespondentFields = true;
        }
        const qId = makeId("q");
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
          const choicesMatch = chain.match(/\.setChoiceValues\(\s*\[([\s\S]*?)\]\s*\)/);
          const labels = choicesMatch ? extractQuotedStrings(choicesMatch[1]) : [];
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
              id: `${qId}_o${idx + 1}`,
              label: cleanDashes(lbl),
              value: hasScaleLater ? 0 : idx + 1,
            })),
          });
        } else if (method === "addScaleItem") {
          directScaleCounter += 1;
          const bMatch = chain.match(/\.setBounds\(\s*(\d+)\s*,\s*(\d+)\s*\)/);
          const lMatch = chain.match(
            /\.setLabels\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*,\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")\s*\)/
          );
          const minV = bMatch ? Number(bMatch[1]) : 1;
          const maxV = bMatch ? Number(bMatch[2]) : 5;
          const lowLbl = lMatch
            ? unescapeJsString(lMatch[1] !== undefined ? lMatch[1] : lMatch[2])
            : String(minV);
          const highLbl = lMatch
            ? unescapeJsString(lMatch[3] !== undefined ? lMatch[3] : lMatch[4])
            : String(maxV);
          const numMatch = qText.match(/^(\d{1,2})\.\s*/);
          const itemNum = numMatch ? Number(numMatch[1]) : directScaleCounter;
          const tpl =
            buildScaleTemplateFromSpec(`${minV} = ${lowLbl} hingga ${maxV} = ${highLbl}`) ||
            LIKERT_PRESETS.agree5.options;
          questions.push({
            id: qId,
            type: "likert",
            component: itemComponentByNum.get(itemNum) || "",
            text: qText.replace(/^\d{1,2}\.\s*/, "").trim(),
            helpText: "",
            required: isReq,
            reverseScored: reverseNumbers.has(itemNum),
            options: cloneOptionsFromTemplate(tpl, qId),
          });
        }
      }
      dm = directItemRe.exec(input);
    }

    // 2. Structured JS item array objects: { q: '...', min: 1, max: 4, low: '...', high: '...' }
    const objBodies = extractJsObjectBodies(input);
    let arrayScaleIdx = 0;
    objBodies.forEach((body) => {
      const rawQ = extractObjectProp(body, ["q", "question", "title", "text"]);
      if (typeof rawQ === "string" && rawQ.trim().length >= 3) {
        const minV = extractObjectProp(body, ["min", "minValue", "lower"]);
        const maxV = extractObjectProp(body, ["max", "maxValue", "upper"]);
        const lowLbl = extractObjectProp(body, ["low", "lowLabel", "minLabel"]);
        const highLbl = extractObjectProp(body, ["high", "highLabel", "maxLabel"]);
        const explicitRev = extractObjectProp(body, ["reverse", "reverseScored"]);
        const explicitComp = extractObjectProp(body, ["component", "subscale", "dimension"]);

        if (typeof minV === "number" && typeof maxV === "number" && maxV > minV) {
          arrayScaleIdx += 1;
          const cleanedQ = cleanDashes(rawQ);
          const numMatch = cleanedQ.match(/^(\d{1,2})\.\s*/);
          const itemNum = numMatch ? Number(numMatch[1]) : arrayScaleIdx;
          const qText = cleanedQ.replace(/^\d{1,2}\.\s*/, "").trim();
          const spec = `${minV} = ${lowLbl || minV} hingga ${maxV} = ${highLbl || maxV}`;
          const tpl = buildScaleTemplateFromSpec(spec) || LIKERT_PRESETS.agree5.options;
          const qId = makeId("q");
          questions.push({
            id: qId,
            type: "likert",
            component:
              (typeof explicitComp === "string" && cleanDashes(explicitComp)) ||
              itemComponentByNum.get(itemNum) ||
              "",
            text: qText,
            helpText: "",
            required: true,
            reverseScored: Boolean(explicitRev) || reverseNumbers.has(itemNum),
            options: cloneOptionsFromTemplate(tpl, qId),
          });
        }
      }
    });

    if (questions.length === 0) {
      return {
        ok: false,
        error: "Kod Apps Script dikesan tetapi tiada soalan FormApp ditemui.",
      };
    }

    const finalTitle = cleanDashes(opts.title) || cleanDashes(rawTitle) || "Kaji Selidik Apps Script";
    const parenCodeMatch = finalTitle.match(/\(([A-Za-z0-9\s-]{2,16})\)/);
    const derivedCode = parenCodeMatch
      ? parenCodeMatch[1].trim()
      : makeShortCode(finalTitle, "SKRIP");
    const finalCode = cleanDashes(opts.code) || derivedCode;
    const hasScored = questions.some((q) => q.type === "likert");

    const survey = normalizeSurvey(
      {
        id: makeId("survey"),
        programId,
        code: finalCode,
        title: finalTitle,
        status: defaultStatus,
        isStarterTemplate: false,
        collectRespondentInfo: !hasRespondentFields,
        scoringEnabled: hasScored ? scoringOpt : false,
        description: cleanDashes(rawDesc),
        questions,
        subscales: [],
        scoreBands: [],
      },
      programId
    );

    return { ok: true, survey };
  }

  function parseQuickSurveyInput(rawText, opts = {}) {
    const input = String(rawText ?? "").trim();
    if (!input) return { ok: false, error: "Sila tampal teks soalan, kod Apps Script, atau JSON dahulu." };

    // 0. Google Apps Script FormApp builder detection (safe static parse, no eval)
    if (/(?:FormApp\.create|\.addScaleItem\s*\(|\.addTextItem\s*\()/i.test(input)) {
      return parseAppsScriptForm(input, opts);
    }

    const programId = opts.programId || state.programs[0]?.id || "hope";
    const defaultScale = opts.scaleKey || "agree5";
    const defaultStatus = opts.status || "active";
    const scoringOpt = opts.scoringEnabled !== false;

    // 1. Direct JSON support
    if (input.startsWith("{") || input.startsWith("[")) {
      try {
        const parsed = JSON.parse(input);
        let rawSurvey = null;
        if (Array.isArray(parsed)) {
          if (parsed.length > 0 && parsed[0] && Array.isArray(parsed[0].questions)) {
            rawSurvey = parsed[0];
          } else {
            rawSurvey = {
              title: cleanDashes(opts.title) || "Kaji Selidik Import",
              code: cleanDashes(opts.code) || "IMPORT",
              status: defaultStatus,
              scoringEnabled: scoringOpt,
              questions: parsed,
            };
          }
        } else if (parsed && Array.isArray(parsed.surveys) && parsed.surveys[0]) {
          rawSurvey = parsed.surveys[0];
        } else if (parsed && typeof parsed === "object") {
          rawSurvey = parsed;
        }
        if (!rawSurvey) {
          return { ok: false, error: "Struktur JSON tidak dikenali." };
        }
        const normalized = normalizeSurvey(
          {
            ...rawSurvey,
            id: makeId("survey"),
            programId,
            title: cleanDashes(opts.title) || cleanDashes(rawSurvey.title) || "Kaji Selidik Baharu",
            code: cleanDashes(opts.code) || cleanDashes(rawSurvey.code) || makeShortCode(rawSurvey.title),
            status: rawSurvey.status || defaultStatus,
            isStarterTemplate: false,
          },
          programId
        );
        if (normalized.questions.length === 0) {
          return { ok: false, error: "Tiada soalan ditemui dalam JSON." };
        }
        return { ok: true, survey: normalized };
      } catch (err) {
        return { ok: false, error: "Format JSON tidak sah. Semak tanda koma dan kurungan." };
      }
    }

    // 2. Smart structured / plain text parser
    const rawLines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (rawLines.length === 0) {
      return { ok: false, error: "Tiada soalan ditemui." };
    }

    let detectedTitle = "";
    let detectedCode = "";
    let detectedDesc = "";
    let detectedScale = defaultScale;
    let currentOptionsTemplate =
      defaultScale === "short_text" || defaultScale === "long_text"
        ? null
        : (LIKERT_PRESETS[defaultScale] || LIKERT_PRESETS.agree5).options;
    let currentComponent = "";
    let sectionReverse = false;
    let mode = "questions"; // questions | cutoffs
    let bandHeaders = ["Rendah (Low)", "Sederhana (Moderate)", "Tinggi (High)"];

    const questions = [];
    const subscales = [];
    const scoreBands = [];

    const isComponentHeading = (line) => {
      if (/^#{1,3}\s+/.test(line)) return true;
      if (/^(?:komponen|subskala|bahagian|dimensi|section)\s*[:\-]/i.test(line)) return true;
      if (/^\d{1,2}\.\s+.+\((?:item|julat|skor|skala|\d+\s*item)/i.test(line)) return true;
      return false;
    };

    const extractComponentName = (line) => {
      let name = line
        .replace(/^#{1,3}\s+/, "")
        .replace(/^(?:komponen|subskala|bahagian|dimensi|section)\s*[:\-]\s*/i, "")
        .replace(/^\d{1,2}\.\s+/, "")
        .replace(/\([^)]*\)\s*$/, "");
      return cleanDashes(name);
    };

    const isFormulaOrCutoffStart = (line) =>
      /^(?:[A-Z]\.\s*)?(?:Formula|Cut[\s\u2013\u2014-]?Off|Julat\s+Skor|Pemarkahan|Scoring\b)/i.test(line);

    const hasMetadataBelow = rawLines
      .slice(1, 5)
      .some(
        (l) =>
          /^(?:sasaran|penerangan|skala|jumlah\s+soalan|kod)\s*[:\-]/i.test(l) ||
          /^[A-Z]\.\s+Senarai/i.test(l) ||
          isComponentHeading(l)
      );

    let startIdx = 0;
    const firstLine = rawLines[0];
    if (/^(?:tajuk|title)\s*[:\-]/i.test(firstLine)) {
      detectedTitle = cleanDashes(firstLine.replace(/^(?:tajuk|title)\s*[:\-]\s*/i, ""));
      startIdx = 1;
    } else if (/^#\s+/.test(firstLine)) {
      detectedTitle = cleanDashes(firstLine.replace(/^#\s+/, ""));
      startIdx = 1;
    } else if (hasMetadataBelow && !/^##/.test(firstLine)) {
      detectedTitle = cleanDashes(firstLine.replace(/^\d{1,2}\.\s+/, ""));
      startIdx = 1;
    }

    const pushQuestion = (rawQ, forceReverse = false) => {
      let text = String(rawQ || "").trim();
      if (!text) return;
      const revRegex =
        /\[(?:reverse[^\]]*|r|songsang[^\]]*)\]|\((?:reverse[^\)]*|songsang[^\)]*)\)/gi;
      const hasInlineReverse = revRegex.test(text);
      text = text.replace(revRegex, "").trim();
      text = text.replace(/^(?:[-*\u2022]\s+|\d{1,2}[.)]\s+)/, "").trim();
      text = cleanDashes(text);
      if (text.length < 3) return;

      const isTextType = detectedScale === "short_text" || detectedScale === "long_text";
      const qId = makeId("q");
      const optsList = isTextType
        ? []
        : currentOptionsTemplate
          ? cloneOptionsFromTemplate(currentOptionsTemplate, qId)
          : buildOptionsForScale(detectedScale, qId);
      questions.push({
        id: qId,
        type: isTextType ? detectedScale : "likert",
        component: currentComponent,
        text,
        helpText: "",
        required: true,
        reverseScored: !isTextType && (forceReverse || hasInlineReverse),
        options: optsList,
      });
    };

    for (let i = startIdx; i < rawLines.length; i += 1) {
      const line = rawLines[i];

      if (/^(?:tajuk|title)\s*[:\-]/i.test(line)) {
        detectedTitle = cleanDashes(line.replace(/^(?:tajuk|title)\s*[:\-]\s*/i, ""));
        continue;
      }
      if (/^(?:kod|code)\s*[:\-]/i.test(line)) {
        detectedCode = cleanDashes(line.replace(/^(?:kod|code)\s*[:\-]\s*/i, "")).slice(0, 24);
        continue;
      }
      if (/^(?:sasaran|penerangan|description)\s*[:\-]/i.test(line)) {
        const cleanMeta = cleanDashes(line);
        detectedDesc = detectedDesc ? `${detectedDesc} ${cleanMeta}` : cleanMeta;
        if (detectedScale !== "short_text" && detectedScale !== "long_text" && !/gabungan/i.test(line)) {
          const parsedTpl = buildScaleTemplateFromSpec(line);
          if (parsedTpl) {
            currentOptionsTemplate = parsedTpl;
          } else if (/0\s*[-\u2013\u2014]\s*3|0\s+hingga\s+3/i.test(line)) {
            detectedScale = "freq4";
            currentOptionsTemplate = LIKERT_PRESETS.freq4.options;
          } else if (/0\s*[-\u2013\u2014]\s*4|0\s+hingga\s+4/i.test(line)) {
            detectedScale = "stress5";
            currentOptionsTemplate = LIKERT_PRESETS.stress5.options;
          } else if (/1\s*[-\u2013\u2014]\s*5|1\s+hingga\s+5/i.test(line)) {
            detectedScale = "agree5";
            currentOptionsTemplate = LIKERT_PRESETS.agree5.options;
          }
        }
        continue;
      }
      if (/^[A-Z]\.\s+Senarai/i.test(line)) {
        continue;
      }
      if (isFormulaOrCutoffStart(line)) {
        mode = "cutoffs";
        continue;
      }

      // Header row for cut-off table
      if (
        /(?:low|rendah)/i.test(line) &&
        /(?:moderate|sederhana)/i.test(line) &&
        /(?:high|tinggi)/i.test(line) &&
        (/\t|\|/.test(line) || /komponen/i.test(line))
      ) {
        mode = "cutoffs";
        const cols = line.split(/\t|\|/).map((c) => cleanDashes(c)).filter(Boolean);
        const foundLabels = cols.filter((c) =>
          /(?:low|rendah|moderate|sederhana|high|tinggi)/i.test(c)
        );
        if (foundLabels.length >= 2) bandHeaders = foundLabels;
        continue;
      }

      if (mode === "cutoffs") {
        const rangeMatches = [...line.matchAll(/(\d+)\s*[-\u2013\u2014]\s*(\d+)/g)].map((m) => ({
          min: Number(m[1]),
          max: Number(m[2]),
          index: m.index,
        }));

        if (rangeMatches.length >= 2) {
          const cols = line.split(/\t|\|/).map((c) => cleanDashes(c)).filter(Boolean);
          let rowName = cols.length > 1
            ? cols[0]
            : cleanDashes(line.slice(0, rangeMatches[0].index));
          rowName = rowName.replace(/\([^)]*item[^)]*\)/gi, "").trim();

          let ranges = rangeMatches;
          if (
            ranges.length >= 3 &&
            ranges[0].min <= ranges[1].min &&
            ranges[0].max >= ranges[ranges.length - 1].max
          ) {
            ranges = ranges.slice(1);
          }

          const bands = ranges.map((r, idx) => ({
            id: makeId("band"),
            min: r.min,
            max: r.max,
            label: bandHeaders[idx] || `Tahap ${idx + 1}`,
            description: "",
          }));

          if (/^(?:total|jumlah|keseluruhan)/i.test(rowName)) {
            scoreBands.length = 0;
            bands.forEach((b) => scoreBands.push(b));
          } else if (rowName) {
            subscales.push({
              id: makeId("sub"),
              name: rowName,
              bands,
            });
          }
          continue;
        }

        // Single-band line: e.g. "16-36: Rendah (Low)"
        const singleBand = line.match(/^(\d+)\s*[-\u2013\u2014]\s*(\d+)\s*[:=]\s*(.+)$/);
        if (singleBand) {
          scoreBands.push({
            id: makeId("band"),
            min: Number(singleBand[1]),
            max: Number(singleBand[2]),
            label: cleanDashes(singleBand[3]),
            description: "",
          });
        }
        continue;
      }

      // Questions mode
      if (isComponentHeading(line)) {
        currentComponent = extractComponentName(line);
        sectionReverse = false;
        if (detectedScale !== "short_text" && detectedScale !== "long_text") {
          const compScale = buildScaleTemplateFromSpec(line);
          if (compScale && (!currentOptionsTemplate || currentOptionsTemplate.length !== compScale.length)) {
            currentOptionsTemplate = compScale;
          }
        }
        continue;
      }

      let workingLine = line;

      // Sub-section directive line: e.g. "Sub-bahagian A: Skala 1-5 (...) - SEMUA REVERSE (6 - x): 20. ..."
      const subMatch = workingLine.match(
        /^((?:sub[\s-]?bahagian|sub[\s-]?section|bahagian)\b[^:]*:(?:[^:]|\([^)]*\))*?)(?::\s*(\d{1,2}\.\s+.*)|\s+(\d{1,2}\.\s+.*)|$)/i
      );
      if (subMatch) {
        const directive = subMatch[1];
        if (detectedScale !== "short_text" && detectedScale !== "long_text") {
          const subTpl = buildScaleTemplateFromSpec(directive);
          if (subTpl) currentOptionsTemplate = subTpl;
        }
        if (/(?:semua\s+reverse|all\s+reverse|semua\s+songsang)/i.test(directive)) {
          sectionReverse = true;
        } else if (/(?:skor\s+biasa|normal\s+scor|bukan\s+reverse)/i.test(directive)) {
          sectionReverse = false;
        }
        workingLine = (subMatch[2] || subMatch[3] || "").trim();
        if (!workingLine) continue;
      }

      // Leading parenthetical scale / reverse directive: e.g. "(Skala 1-4: 1 = ... hingga 4 = ...) 11. ..."
      let safety = 0;
      while (workingLine.startsWith("(") && safety < 3) {
        safety += 1;
        const parenMatch = workingLine.match(/^\(([^)]+)\)\s*(.*)$/);
        if (!parenMatch) break;
        const note = parenMatch[1];
        const isScaleOrRevNote =
          /(?:skala|scale|\d+\s*=\s*.+\s+(?:hingga|to)\s+\d+\s*=|reverse|songsang|skor\s+biasa)/i.test(
            note
          );
        if (!isScaleOrRevNote) break;

        if (detectedScale !== "short_text" && detectedScale !== "long_text") {
          const noteTpl = buildScaleTemplateFromSpec(note);
          if (noteTpl) currentOptionsTemplate = noteTpl;
        }
        if (/(?:semua|all).*(?:reverse|songsang)/i.test(note)) {
          sectionReverse = true;
        } else if (/(?:skor\s+biasa|normal\s+scor)/i.test(note)) {
          sectionReverse = false;
        }
        workingLine = parenMatch[2].trim();
      }
      if (!workingLine) continue;

      // Split multiple inline numbered questions on one line (e.g. "11. ... 12. ... [REVERSE]")
      const numberedStarts = [...workingLine.matchAll(/(?:^|\s)(\d{1,2}\.\s+)/g)];
      if (numberedStarts.length >= 2) {
        const chunks = workingLine.split(/\s+(?=\d{1,2}\.\s+)/);
        chunks.forEach((chunk) => pushQuestion(chunk, sectionReverse));
      } else {
        pushQuestion(workingLine, sectionReverse);
      }
    }

    if (questions.length === 0) {
      return {
        ok: false,
        error: "Tiada soalan dapat dikesan. Pastikan setiap soalan ditulis dengan jelas.",
      };
    }

    const finalTitle =
      cleanDashes(opts.title) || detectedTitle || "Kaji Selidik Baharu";
    const finalCode =
      cleanDashes(opts.code) || detectedCode || makeShortCode(finalTitle, "BARU");
    const isTextOnly = detectedScale === "short_text" || detectedScale === "long_text";

    const survey = normalizeSurvey(
      {
        id: makeId("survey"),
        programId,
        code: finalCode,
        title: finalTitle,
        status: defaultStatus,
        isStarterTemplate: false,
        collectRespondentInfo: true,
        scoringEnabled: isTextOnly ? false : scoringOpt,
        description: detectedDesc,
        questions,
        subscales,
        scoreBands,
      },
      programId
    );

    return { ok: true, survey };
  }

  function openQuickGenModal() {
    if (!dom.quickGenModal) return;
    state.lastFocusedElement = document.activeElement;
    const activeProg = getActiveAdminProgram();
    if (dom.qgenProgram) {
      dom.qgenProgram.innerHTML = state.programs
        .map(
          (p) =>
            `<option value="${escapeHtml(p.id)}" ${activeProg && p.id === activeProg.id ? "selected" : ""}>${escapeHtml(p.title)} (${escapeHtml(p.code)})</option>`
        )
        .join("");
      if (activeProg) dom.qgenProgram.value = activeProg.id;
    }
    if (dom.qgenTitle) dom.qgenTitle.value = "";
    if (dom.qgenCode) dom.qgenCode.value = "";
    if (dom.qgenInput) dom.qgenInput.value = "";
    if (dom.qgenScale) dom.qgenScale.value = "agree5";
    if (dom.qgenStatus) dom.qgenStatus.value = "active";
    if (dom.qgenScoring) dom.qgenScoring.checked = true;
    if (dom.qgenPreviewBox) dom.qgenPreviewBox.classList.add("hidden");
    if (dom.qgenError) {
      dom.qgenError.textContent = "";
      dom.qgenError.classList.add("hidden");
    }
    dom.quickGenModal.classList.remove("hidden");
    if (dom.qgenInput && typeof dom.qgenInput.focus === "function") {
      dom.qgenInput.focus();
    }
  }

  function closeQuickGenModal() {
    if (!dom.quickGenModal) return;
    dom.quickGenModal.classList.add("hidden");
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
      state.lastFocusedElement.focus();
    }
  }

  function updateQuickGenPreview() {
    if (!dom.qgenInput || !dom.qgenPreviewBox) return;
    const raw = dom.qgenInput.value.trim();
    if (!raw) {
      dom.qgenPreviewBox.classList.add("hidden");
      if (dom.qgenError) dom.qgenError.classList.add("hidden");
      return;
    }

    const res = parseQuickSurveyInput(raw, {
      programId: dom.qgenProgram ? dom.qgenProgram.value : undefined,
      scaleKey: dom.qgenScale ? dom.qgenScale.value : "agree5",
      status: dom.qgenStatus ? dom.qgenStatus.value : "active",
      scoringEnabled: dom.qgenScoring ? dom.qgenScoring.checked : true,
      title: dom.qgenTitle ? dom.qgenTitle.value : "",
      code: dom.qgenCode ? dom.qgenCode.value : "",
    });

    if (!res.ok) {
      dom.qgenPreviewBox.classList.add("hidden");
      if (dom.qgenError) {
        dom.qgenError.textContent = res.error;
        dom.qgenError.classList.remove("hidden");
      }
      return;
    }

    if (dom.qgenError) {
      dom.qgenError.textContent = "";
      dom.qgenError.classList.add("hidden");
    }

    const s = res.survey;
    const revCount = s.questions.filter((q) => q.reverseScored).length;
    const compSet = new Set(s.questions.map((q) => q.component).filter(Boolean));
    const bounds = computeSurveyScoreBounds(s);
    const parts = [`${s.questions.length} soalan`];
    if (compSet.size > 0) parts.push(`${compSet.size} komponen`);
    if (revCount > 0) parts.push(`${revCount} skor songsang`);
    if (s.scoringEnabled && bounds.scoredCount > 0) parts.push(`julat ${bounds.min}-${bounds.max}`);
    if (s.subscales.length > 0) parts.push(`${s.subscales.length} cut-off komponen`);
    if (s.scoreBands.length > 0) parts.push(`${s.scoreBands.length} julat skor`);

    dom.qgenPreviewSummary.textContent = `Dikesan: ${s.title} (${s.code}) | ${parts.join(" · ")}`;
    const sampleItems = s.questions.slice(0, 4).map((q, idx) => {
      const tags = [];
      if (q.component) tags.push(q.component);
      if (q.reverseScored) tags.push("Skor songsang");
      const suffix = tags.length > 0 ? ` [${tags.join(", ")}]` : "";
      return `<li>${idx + 1}. ${escapeHtml(q.text)}${escapeHtml(suffix)}</li>`;
    });
    if (s.questions.length > 4) {
      sampleItems.push(`<li>... dan ${s.questions.length - 4} lagi soalan</li>`);
    }
    dom.qgenPreviewList.innerHTML = sampleItems.join("");
    dom.qgenPreviewBox.classList.remove("hidden");
  }

  /* ==================== VIEW C: BUILDER (KANBAN + EDITOR) ==================== */

  function moveSurveyToProgram(surveyId, targetProgramId) {
    const survey = getSurveyById(surveyId);
    const targetProg = getProgramById(targetProgramId);
    if (!survey || !targetProg || survey.programId === targetProgramId) return false;
    survey.programId = targetProgramId;
    state.selectedBuilderProgramId = targetProgramId;
    saveSurveys();
    renderBuilder();
    showGlobalAlert(`"${survey.title}" dipindahkan ke program ${targetProg.code}.`, "info");
    return true;
  }

  function getActiveAdminProgram() {
    if (state.programs.length === 0) {
      state.adminProgramFilter = null;
      return null;
    }
    let prog = state.adminProgramFilter ? getProgramById(state.adminProgramFilter) : null;
    if (!prog) {
      prog = state.programs[0];
      state.adminProgramFilter = prog.id;
    }
    return prog;
  }

  function renderAdminSidebar() {
    if (dom.adminKpiPrograms) dom.adminKpiPrograms.textContent = String(state.programs.length);
    if (dom.adminKpiSurveys) dom.adminKpiSurveys.textContent = String(state.surveys.length);
    if (dom.adminKpiResponses) dom.adminKpiResponses.textContent = String(state.responses.length);

    const activeProg = getActiveAdminProgram();
    if (!dom.adminProgramNav) return;
    dom.adminProgramNav.innerHTML = "";

    if (!activeProg) {
      dom.adminProgramNav.classList.add("hidden");
      return;
    }

    dom.adminProgramNav.classList.remove("hidden");

    state.programs.forEach((program, idx) => {
      const count = getSurveysForProgram(program.id).length;
      const theme = getProgramTheme(program, idx);
      const isSelected = program.id === activeProg.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "admin-partition-tab";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
      btn.setAttribute("aria-controls", "adminPartitionPanel");
      btn.setAttribute("tabindex", isSelected ? "0" : "-1");
      btn.dataset.selectProgram = program.id;
      btn.dataset.dropProgram = program.id;
      btn.dataset.theme = theme;
      btn.innerHTML = `
        <span class="admin-prog-dot" aria-hidden="true"></span>
        <span>${escapeHtml(program.title)}</span>
        <span class="admin-tab-count">${count}</span>
      `;
      dom.adminProgramNav.appendChild(btn);
    });
  }

  function renderBuilder() {
    renderAdminSidebar();
    dom.newSurveyBtn.disabled = state.programs.length === 0;

    if (state.builderViewMode === "board") {
      dom.builderBoardView.classList.remove("hidden");
      dom.builderEditorView.classList.add("hidden");
      renderBuilderKanbanBoard();
      return;
    }

    dom.builderBoardView.classList.add("hidden");
    dom.builderEditorView.classList.remove("hidden");

    const program = getSelectedBuilderProgram();
    if (!program) {
      state.builderViewMode = "board";
      renderBuilder();
      return;
    }

    if (state.builderViewMode === "program") {
      dom.programEditorInner.classList.remove("hidden");
      dom.builderEditorInner.classList.add("hidden");
      dom.editorBreadcrumb.textContent = `Edit Program / ${program.code}`;
      populateProgramForm(program);
      return;
    }

    const survey = getSelectedBuilderSurvey();
    if (!survey) {
      state.builderViewMode = "board";
      renderBuilder();
      return;
    }

    dom.programEditorInner.classList.add("hidden");
    dom.builderEditorInner.classList.remove("hidden");
    const isViewScope = state.surveyEditorScope === "view";
    const scopeTag = isViewScope ? "Lihat & Pemarkahan" : "Edit Soalan";
    dom.editorBreadcrumb.textContent = `${program.code} / ${survey.code} · ${scopeTag}`;
    dom.editorHeadCode.textContent = `${program.code} / ${survey.code}`;
    dom.editorHeadTitle.textContent = survey.title;
    dom.previewSurveyBtn.disabled = survey.questions.length === 0;

    if (dom.switchToEditSurveyBtn) {
      dom.switchToEditSurveyBtn.classList.toggle("hidden", !isViewScope);
    }
    if (dom.previewSurveyBtn) dom.previewSurveyBtn.classList.toggle("hidden", isViewScope);
    if (dom.exportOneBtn) dom.exportOneBtn.classList.toggle("hidden", isViewScope);
    if (dom.deleteSurveyBtn) dom.deleteSurveyBtn.classList.toggle("hidden", isViewScope);
    if (dom.builderTabBar) dom.builderTabBar.classList.toggle("hidden", !isViewScope);
    if (dom.tabQuestions) dom.tabQuestions.classList.toggle("hidden", isViewScope);

    const respCount = getResponsesForSurvey(survey.id).length;
    dom.tabResponseCount.textContent = String(respCount);

    if (isViewScope) {
      const viewTab = state.builderTab === "scoring" ? "scoring" : "responses";
      setBuilderTab(viewTab, false);
    } else {
      setBuilderTab("questions", false);
    }
    populateSettingsForm(survey);
    renderBuilderQuestions(survey);
    renderScoringTab(survey);
    renderResponsesTab(survey);
  }

  function renderBuilderKanbanBoard() {
    dom.builderKanbanBoard.innerHTML = "";

    const activeProg = getActiveAdminProgram();
    if (!activeProg) {
      if (dom.adminPartitionPanel) dom.adminPartitionPanel.classList.add("hidden");
      dom.builderBoardEmpty.classList.remove("hidden");
      return;
    }

    if (dom.adminPartitionPanel) dom.adminPartitionPanel.classList.remove("hidden");
    dom.builderBoardEmpty.classList.add("hidden");

    const progIdx = state.programs.indexOf(activeProg);
    const theme = getProgramTheme(activeProg, progIdx);

    if (dom.adminPartitionPanel) {
      dom.adminPartitionPanel.dataset.theme = theme;
      dom.adminPartitionPanel.dataset.dropProgram = activeProg.id;
    }

    if (dom.adminStageTitle) dom.adminStageTitle.textContent = activeProg.title;
    if (dom.adminStageDesc) {
      dom.adminStageDesc.textContent =
        activeProg.description || "Tiada penerangan program.";
    }
    if (dom.adminStageStatusPill) {
      const pillCls =
        activeProg.status === "active"
          ? "pill pill-active"
          : activeProg.status === "coming_soon"
            ? "pill pill-warm"
            : "pill pill-muted";
      dom.adminStageStatusPill.className = pillCls;
      dom.adminStageStatusPill.textContent =
        STATUS_LABELS[activeProg.status] || activeProg.status;
    }
    if (dom.adminEditActiveProgBtn) {
      dom.adminEditActiveProgBtn.classList.remove("hidden");
      dom.adminEditActiveProgBtn.dataset.editProgram = activeProg.id;
    }
    if (dom.builderBoardSearch) {
      dom.builderBoardSearch.placeholder = `Cari kaji selidik dalam ${activeProg.title}...`;
    }

    if (dom.adminStatusFilterBar) {
      dom.adminStatusFilterBar
        .querySelectorAll("[data-admin-status]")
        .forEach((chip) => {
          chip.setAttribute(
            "aria-pressed",
            chip.dataset.adminStatus === state.adminStatusFilter ? "true" : "false"
          );
        });
    }

    const q = state.builderBoardSearchQuery.trim().toLowerCase();
    const statusFilter = state.adminStatusFilter;
    const allInProg = getSurveysForProgram(activeProg.id);
    const filtered = allInProg.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "admin-partition-empty";

      if (allInProg.length === 0) {
        empty.innerHTML = `
          <p>Belum ada kaji selidik dalam ${escapeHtml(activeProg.title)}.</p>
          <button type="button" class="btn btn-secondary" data-add-survey-program="${escapeHtml(activeProg.id)}">
            + Tambah Kaji Selidik
          </button>
        `;
      } else {
        const otherMatches = q
          ? state.programs
              .filter((p) => p.id !== activeProg.id)
              .map((p) => ({
                program: p,
                count: getSurveysForProgram(p.id).filter((s) => {
                  if (statusFilter !== "all" && s.status !== statusFilter) return false;
                  return (
                    s.title.toLowerCase().includes(q) ||
                    s.code.toLowerCase().includes(q) ||
                    s.description.toLowerCase().includes(q)
                  );
                }).length,
              }))
              .filter((x) => x.count > 0)
          : [];

        const jumpHtml =
          otherMatches.length > 0
            ? `<div class="admin-other-matches">${otherMatches
                .map(
                  (m) =>
                    `<button type="button" class="btn btn-secondary" data-jump-program="${escapeHtml(m.program.id)}">Lihat dalam ${escapeHtml(m.program.title)} (${m.count})</button>`
                )
                .join("")}</div>`
            : "";

        empty.innerHTML = `
          <p>Tiada kaji selidik sepadan dalam ${escapeHtml(activeProg.title)}.</p>
          ${jumpHtml}
        `;
      }

      dom.builderKanbanBoard.appendChild(empty);
      return;
    }

    filtered.forEach((survey) => {
      const row = document.createElement("article");
      row.className = "admin-survey-row";
      row.setAttribute("draggable", "true");
      row.dataset.dragSurvey = survey.id;

      const pillClass =
        survey.status === "active"
          ? "pill pill-active"
          : survey.status === "coming_soon"
            ? "pill pill-warm"
            : "pill pill-muted";
      const respCount = getResponsesForSurvey(survey.id).length;
      const metaParts = [
        `${survey.questions.length} soalan`,
        `${respCount} jawapan`,
        survey.scoringEnabled ? "Ada skor" : "Tiada skor",
      ];
      if (survey.isStarterTemplate) metaParts.push("Templat");

      const moveOptions = state.programs
        .map(
          (p) =>
            `<option value="${escapeHtml(p.id)}" ${p.id === survey.programId ? "selected" : ""}>${escapeHtml(p.title)}</option>`
        )
        .join("");

      row.innerHTML = `
        <div class="admin-survey-row-info">
          <div class="admin-survey-row-top">
            <h4 class="admin-survey-row-title">${escapeHtml(survey.title)}</h4>
            <span class="admin-survey-code">${escapeHtml(survey.code)}</span>
            <span class="${pillClass}">${escapeHtml(STATUS_LABELS[survey.status] || survey.status)}</span>
          </div>
          <p class="admin-survey-meta-line">${escapeHtml(metaParts.join(" · "))}</p>
        </div>
        <div class="admin-survey-row-actions">
          <button type="button" class="admin-row-btn admin-row-btn-edit" data-builder-edit-survey="${escapeHtml(survey.id)}">Edit Soalan</button>
          <button type="button" class="admin-row-btn admin-row-btn-view" data-builder-view-survey="${escapeHtml(survey.id)}">Lihat</button>
          <select class="admin-row-move" data-move-survey="${escapeHtml(survey.id)}" aria-label="Pindah ${escapeHtml(survey.title)} ke program">
            ${moveOptions}
          </select>
        </div>
      `;

      dom.builderKanbanBoard.appendChild(row);
    });
  }

  function populateProgramForm(program) {
    dom.progEditorHeadCode.textContent = program.code;
    dom.progEditorHeadTitle.textContent = program.title;
    dom.progTitle.value = program.title;
    dom.progCode.value = program.code;
    dom.progStatus.value = program.status;
    dom.progDescription.value = program.description;
  }

  function setBuilderTab(tabName, focusTab = false) {
    state.builderTab = tabName;
    const map = [
      { key: "questions", btn: dom.tabQuestions, panel: dom.panelQuestions },
      { key: "scoring", btn: dom.tabScoring, panel: dom.panelScoring },
      { key: "responses", btn: dom.tabResponses, panel: dom.panelResponses },
    ];
    map.forEach(({ key, btn, panel }) => {
      const active = key === tabName;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.setAttribute("tabindex", active ? "0" : "-1");
      panel.classList.toggle("hidden", !active);
      if (active && focusTab) btn.focus();
    });

    const survey = getSelectedBuilderSurvey();
    if (survey && tabName === "scoring") renderScoringTab(survey);
    else if (survey && tabName === "responses") renderResponsesTab(survey);
  }

  function populateSettingsForm(survey) {
    dom.settingTitle.value = survey.title;
    dom.settingCode.value = survey.code;
    dom.settingStatus.value = survey.status;
    dom.settingDescription.value = survey.description;
    dom.settingCollectInfo.checked = survey.collectRespondentInfo;
    dom.settingScoringEnabled.checked = survey.scoringEnabled;
    dom.settingStarterTemplate.checked = survey.isStarterTemplate;

    dom.settingProgram.innerHTML = state.programs
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.id === survey.programId ? "selected" : ""}>${escapeHtml(p.title)} (${escapeHtml(p.code)})</option>`
      )
      .join("");
    dom.settingProgram.value = survey.programId;
  }

  function clearStarterTemplate(survey) {
    if (!survey || !survey.isStarterTemplate) return;
    survey.isStarterTemplate = false;
    if (dom.settingStarterTemplate) dom.settingStarterTemplate.checked = false;
  }

  function renderBuilderQuestions(survey) {
    dom.builderQuestionCount.textContent = String(survey.questions.length);
    dom.previewSurveyBtn.disabled = survey.questions.length === 0;
    dom.builderQuestionsList.innerHTML = "";

    if (survey.questions.length === 0) {
      dom.builderQuestionsEmpty.classList.remove("hidden");
      return;
    }

    dom.builderQuestionsEmpty.classList.add("hidden");

    survey.questions.forEach((q, idx) => {
      const card = document.createElement("article");
      card.className = "q-editor-card";
      card.dataset.qIndex = String(idx);

      const hasOptions =
        q.type === "likert" || q.type === "single_choice" || q.type === "multiple_choice";

      let optionsHtml = "";
      if (hasOptions) {
        const presetHtml =
          q.type === "likert"
            ? `
              <div class="preset-row">
                <label for="preset_${escapeHtml(q.id)}" class="sr-only">Templat skala</label>
                <select id="preset_${escapeHtml(q.id)}" class="preset-select" data-q-preset="${idx}">
                  <option value="">Pilih templat skala...</option>
                  <option value="agree5">1-5 Setuju</option>
                  <option value="willing5">1-5 Kesanggupan</option>
                  <option value="likely4">1-4 Kemungkinan</option>
                  <option value="helpful4">1-4 Membantu</option>
                  <option value="freq4">0-3 Kekerapan</option>
                  <option value="stress5">0-4 Tekanan</option>
                </select>
                <label class="checkbox-row" for="rev_${escapeHtml(q.id)}">
                  <input type="checkbox" id="rev_${escapeHtml(q.id)}" data-q-reverse="${idx}" ${q.reverseScored ? "checked" : ""} />
                  <span>Skor songsang</span>
                </label>
              </div>
            `
            : "";

        const optRows = q.options
          .map(
            (opt, oIdx) => `
            <div class="opt-row">
              <label>
                <span>Label pilihan ${oIdx + 1}</span>
                <input
                  type="text"
                  value="${escapeHtml(opt.label)}"
                  data-opt-label="${idx}:${oIdx}"
                  placeholder="Teks pilihan"
                />
              </label>
              <label>
                <span>Skor</span>
                <input
                  type="number"
                  value="${escapeHtml(opt.value)}"
                  data-opt-value="${idx}:${oIdx}"
                />
              </label>
              <button
                type="button"
                class="btn btn-ghost-danger btn-sm"
                data-opt-remove="${idx}:${oIdx}"
                ${q.options.length <= 1 ? "disabled" : ""}
                aria-label="Buang pilihan ${oIdx + 1}"
              >
                Buang
              </button>
            </div>
          `
          )
          .join("");

        optionsHtml = `
          <div class="q-options-box">
            <div class="q-options-head">
              <p class="q-options-title">Pilihan &amp; Nilai Skor</p>
              ${presetHtml}
            </div>
            ${optRows}
            <div>
              <button type="button" class="btn btn-secondary btn-sm" data-opt-add="${idx}">
                + Tambah Pilihan
              </button>
            </div>
          </div>
        `;
      }

      card.innerHTML = `
        <div class="q-editor-head">
          <div class="q-editor-meta">
            <span class="q-index">${idx + 1}</span>
            <span class="q-type-label">${escapeHtml(QUESTION_TYPE_LABELS[q.type])}</span>
          </div>
          <div class="q-editor-controls">
            <button type="button" class="btn btn-ghost btn-sm" data-q-move="${idx}:up" ${idx === 0 ? "disabled" : ""} aria-label="Naikkan soalan ${idx + 1}">Naik</button>
            <button type="button" class="btn btn-ghost btn-sm" data-q-move="${idx}:down" ${idx === survey.questions.length - 1 ? "disabled" : ""} aria-label="Turunkan soalan ${idx + 1}">Turun</button>
            <button type="button" class="btn btn-ghost btn-sm" data-q-dup="${idx}" aria-label="Salin soalan ${idx + 1}">Salin</button>
            <button type="button" class="btn btn-ghost-danger btn-sm" data-q-del="${idx}" aria-label="Padam soalan ${idx + 1}">Padam</button>
          </div>
        </div>

        <div class="q-editor-grid">
          <div class="field-group">
            <label for="qtext_${escapeHtml(q.id)}">Teks Soalan</label>
            <input
              type="text"
              id="qtext_${escapeHtml(q.id)}"
              value="${escapeHtml(q.text)}"
              data-q-text="${idx}"
              placeholder="Taip soalan di sini"
            />
          </div>
          <div class="field-group">
            <label for="qtype_${escapeHtml(q.id)}">Jenis Soalan</label>
            <select id="qtype_${escapeHtml(q.id)}" data-q-type="${idx}">
              ${Object.entries(QUESTION_TYPE_LABELS)
                .map(
                  ([key, label]) =>
                    `<option value="${key}" ${q.type === key ? "selected" : ""}>${escapeHtml(label)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="field-group">
            <label for="qhelp_${escapeHtml(q.id)}">Nota Bantuan (pilihan)</label>
            <input
              type="text"
              id="qhelp_${escapeHtml(q.id)}"
              value="${escapeHtml(q.helpText)}"
              data-q-help="${idx}"
              placeholder="Arahan tambahan ringkas untuk responden"
            />
          </div>
          <div class="field-group">
            <label for="qcomp_${escapeHtml(q.id)}">Komponen / Subskala (pilihan)</label>
            <input
              type="text"
              id="qcomp_${escapeHtml(q.id)}"
              value="${escapeHtml(q.component || "")}"
              data-q-component="${idx}"
              placeholder="Contoh: Self-Help Strategies"
            />
          </div>
        </div>

        <label class="checkbox-row" for="qreq_${escapeHtml(q.id)}">
          <input type="checkbox" id="qreq_${escapeHtml(q.id)}" data-q-req="${idx}" ${q.required ? "checked" : ""} />
          <span>Wajib dijawab</span>
        </label>

        ${optionsHtml}
      `;

      dom.builderQuestionsList.appendChild(card);
    });
  }

  function renderScoringTab(survey) {
    if (!survey.scoringEnabled) {
      dom.scoringDisabledState.classList.remove("hidden");
      dom.scoringEnabledContent.classList.add("hidden");
      return;
    }

    dom.scoringDisabledState.classList.add("hidden");
    dom.scoringEnabledContent.classList.remove("hidden");
    updateScoringBoundsDisplay(survey);
    validateScoreBands(survey);

    if (dom.scoringSubscalesCard && dom.scoringSubscalesList) {
      const refHtml = renderCutoffReferenceTableHtml(survey);
      if (!refHtml) {
        dom.scoringSubscalesCard.classList.add("hidden");
        dom.scoringSubscalesList.innerHTML = "";
      } else {
        dom.scoringSubscalesCard.classList.remove("hidden");
        dom.scoringSubscalesList.innerHTML = refHtml;
      }
    }

    dom.scoreBandsList.innerHTML = "";
    if (survey.scoreBands.length === 0) {
      dom.scoreBandsEmpty.classList.remove("hidden");
      return;
    }

    dom.scoreBandsEmpty.classList.add("hidden");

    survey.scoreBands.forEach((band, idx) => {
      const card = document.createElement("div");
      card.className = "band-card";
      card.innerHTML = `
        <div class="band-grid">
          <div class="field-group">
            <label for="bmin_${escapeHtml(band.id)}">Skor Min</label>
            <input type="number" id="bmin_${escapeHtml(band.id)}" value="${escapeHtml(band.min)}" data-band-min="${idx}" />
          </div>
          <div class="field-group">
            <label for="bmax_${escapeHtml(band.id)}">Skor Maks</label>
            <input type="number" id="bmax_${escapeHtml(band.id)}" value="${escapeHtml(band.max)}" data-band-max="${idx}" />
          </div>
          <div class="field-group">
            <label for="blabel_${escapeHtml(band.id)}">Nama Kategori</label>
            <input type="text" id="blabel_${escapeHtml(band.id)}" value="${escapeHtml(band.label)}" data-band-label="${idx}" placeholder="Contoh: Rendah / Sederhana / Tinggi" />
          </div>
        </div>
        <div class="field-group">
          <label for="bdesc_${escapeHtml(band.id)}">Tafsiran / Cadangan</label>
          <textarea id="bdesc_${escapeHtml(band.id)}" rows="2" data-band-desc="${idx}" placeholder="Penerangan ringkas bagi julat ini.">${escapeHtml(band.description)}</textarea>
        </div>
        <div class="band-actions">
          <button type="button" class="btn btn-ghost-danger btn-sm" data-band-del="${idx}">Buang Julat</button>
        </div>
      `;
      dom.scoreBandsList.appendChild(card);
    });
  }

  function updateScoringBoundsDisplay(survey) {
    const bounds = computeSurveyScoreBounds(survey);
    if (bounds.scoredCount === 0) {
      dom.scoringBoundsSummary.textContent =
        "Tiada soalan berskor lagi. Tambah soalan Skala Likert, Pilihan Tunggal, atau Pelbagai Pilihan.";
    } else {
      dom.scoringBoundsSummary.textContent = `Julat teori: ${bounds.min} hingga ${bounds.max} (${bounds.scoredCount} soalan berskor).`;
    }
  }

  function validateScoreBands(survey) {
    const warnings = [];
    const sorted = [...survey.scoreBands].sort((a, b) => a.min - b.min);
    survey.scoreBands.forEach((b, idx) => {
      if (b.min > b.max) {
        warnings.push(`Julat ${idx + 1} (${b.label || "tanpa nama"}) mempunyai skor min melebihi skor maks.`);
      }
    });
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].min <= sorted[i - 1].max) {
        warnings.push(
          `Julat "${sorted[i - 1].label || "tanpa nama"}" bertindih dengan "${sorted[i].label || "tanpa nama"}".`
        );
      }
    }
    if (warnings.length > 0) {
      dom.scoringWarningBanner.textContent = warnings.join(" ");
      dom.scoringWarningBanner.classList.remove("hidden");
    } else {
      dom.scoringWarningBanner.textContent = "";
      dom.scoringWarningBanner.classList.add("hidden");
    }
  }

  function renderResponsesTab(survey) {
    const list = getResponsesForSurvey(survey.id).slice().reverse();
    dom.tabResponseCount.textContent = String(list.length);
    dom.responsesSummaryText.textContent =
      list.length === 1 ? "1 jawapan direkodkan." : `${list.length} jawapan direkodkan.`;

    dom.exportRespCsvBtn.disabled = list.length === 0;
    dom.exportRespJsonBtn.disabled = list.length === 0;
    dom.clearRespBtn.disabled = list.length === 0;

    dom.responsesList.innerHTML = "";
    if (list.length === 0) {
      dom.responsesEmpty.classList.remove("hidden");
    } else {
      dom.responsesEmpty.classList.add("hidden");
    }

    list.forEach((rec, recIdx) => {
      const details = document.createElement("details");
      details.className = "response-card";
      if (recIdx === 0) details.open = true;

      const name =
        rec.respondent?.name ||
        (rec.answers?.[0]?.type === "short_text" && rec.answers[0].displayValue !== "(Tiada jawapan)"
          ? rec.answers[0].displayValue
          : "Responden tanpa nama");
      const dt = new Date(rec.submittedAt);
      const dateText = Number.isNaN(dt.getTime())
        ? rec.submittedAt
        : dt.toLocaleString("ms-MY");

      const pctPiece =
        rec.scorePercent !== null && rec.scorePercent !== undefined
          ? `/${rec.scoreMax} (${rec.scorePercent}%)`
          : "";
      const scoreBadge = rec.scoringEnabled
        ? `<span class="response-score-pill">Skor: ${escapeHtml(rec.totalScore)}${escapeHtml(pctPiece)}${rec.bandLabel ? ` · ${escapeHtml(rec.bandLabel)}` : ""}</span>`
        : `<span class="pill pill-muted">Tiada skor</span>`;

      const metaHtml = rec.respondent
        ? `
          <div class="response-meta-grid">
            <div><strong>Nama:</strong> ${escapeHtml(rec.respondent.name)}</div>
            <div><strong>Email:</strong> ${escapeHtml(rec.respondent.email)}</div>
            <div><strong>Telefon:</strong> ${escapeHtml(rec.respondent.phone)}</div>
          </div>
        `
        : "";

      const subscalesHtml =
        rec.scoringEnabled && Array.isArray(rec.subscaleResults) && rec.subscaleResults.length > 0
          ? `<div class="result-subscales">${renderSubscaleRowsHtml(rec.subscaleResults, rec, survey)}</div>`
          : "";

      const answersHtml = (rec.answers || [])
        .map(
          (a, idx) => `
          <div class="response-answer-item">
            <p class="response-answer-q">${idx + 1}. ${escapeHtml(a.questionText)}</p>
            <p class="response-answer-a">${escapeHtml(a.displayValue)}${rec.scoringEnabled && (a.type === "likert" || a.type === "single_choice" || a.type === "multiple_choice") ? ` (Skor: ${escapeHtml(a.score)})` : ""}</p>
          </div>
        `
        )
        .join("");

      details.innerHTML = `
        <summary class="response-summary-row">
          <span class="response-main">
            <span class="response-name">${escapeHtml(name)}</span>
            <span class="response-date">${escapeHtml(dateText)}</span>
          </span>
          <span class="response-summary-right">
            ${scoreBadge}
            <span class="response-view-cue" aria-hidden="true"></span>
          </span>
        </summary>
        <div class="response-body">
          ${metaHtml}
          ${subscalesHtml}
          ${answersHtml}
        </div>
      `;

      dom.responsesList.appendChild(details);
    });

    if (survey.questions.length > 0) {
      const qRef = document.createElement("details");
      qRef.className = "response-questions-ref";
      if (list.length === 0) qRef.open = true;
      const qItemsHtml = survey.questions
        .map((q, idx) => {
          const tags = [QUESTION_TYPE_LABELS[q.type] || q.type];
          if (q.component) tags.push(q.component);
          if (q.reverseScored) tags.push("Skor songsang");
          return `
            <div class="response-answer-item">
              <p class="response-answer-q">${idx + 1}. ${escapeHtml(q.text || "Soalan tanpa teks")}</p>
              <p class="response-answer-a">${escapeHtml(tags.join(" · "))}</p>
            </div>
          `;
        })
        .join("");
      qRef.innerHTML = `
        <summary>
          <span>Senarai Soalan Kaji Selidik (${survey.questions.length} soalan)</span>
          <span class="meta-text">Rujukan</span>
        </summary>
        <div class="response-questions-ref-body">${qItemsHtml}</div>
      `;
      dom.responsesList.appendChild(qRef);
    }
  }

  /* ==================== CREATE HELPERS ==================== */

  function createSurveyInSelectedProgram(explicitProgramId = null) {
    const program = getProgramById(explicitProgramId) || getSelectedBuilderProgram() || state.programs[0];
    if (!program) return;
    state.selectedBuilderProgramId = program.id;
    const count = getSurveysForProgram(program.id).length + 1;
    const newSurvey = {
      id: makeId("survey"),
      programId: program.id,
      code: `${program.code} ${count}`,
      title: `Kaji Selidik ${program.title} ${count}`,
      status: "draft",
      isStarterTemplate: false,
      collectRespondentInfo: true,
      scoringEnabled: false,
      description: "",
      questions: [],
      scoreBands: [],
    };
    state.surveys.push(newSurvey);
    state.selectedBuilderSurveyId = newSurvey.id;
    state.surveyEditorScope = "edit";
    state.builderViewMode = "survey";
    state.builderTab = "questions";
    saveSurveys();
    renderBuilder();
    dom.settingTitle.focus();
    showGlobalAlert(`"${newSurvey.title}" dicipta di bawah ${program.code}.`, "info");
  }

  /* ==================== EXPORT / IMPORT ==================== */

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function csvEscape(value) {
    const str = String(value ?? "");
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportSurveyResponsesCsv(survey) {
    const list = getResponsesForSurvey(survey.id);
    if (list.length === 0) return;

    const program = getProgramById(survey.programId);
    const subs = Array.isArray(survey.subscales) ? survey.subscales : [];
    const headers = [
      "Tarikh Hantar",
      "Program",
      "Kod Kaji Selidik",
      "Nama",
      "Email",
      "Telefon",
      "Jumlah Skor",
      "Peratus (%)",
      "Kategori",
    ];
    subs.forEach((sub) => {
      headers.push(`${sub.name} (Skor)`);
      headers.push(`${sub.name} (Tahap)`);
    });
    survey.questions.forEach((q, idx) => {
      headers.push(`S${idx + 1}: ${q.text}`);
    });

    const rows = [headers.map(csvEscape).join(",")];
    list.forEach((rec) => {
      const base = [
        rec.submittedAt,
        rec.programCode || program?.code || "",
        rec.surveyCode,
        rec.respondent?.name || "",
        rec.respondent?.email || "",
        rec.respondent?.phone || "",
        rec.scoringEnabled ? rec.totalScore : "",
        rec.scoringEnabled && rec.scorePercent !== null && rec.scorePercent !== undefined
          ? `${rec.scorePercent}%`
          : "",
        rec.scoringEnabled ? rec.bandLabel : "",
      ];
      subs.forEach((sub) => {
        const subMatch = (rec.subscaleResults || []).find((sr) => sr.name === sub.name);
        base.push(subMatch ? subMatch.score : "");
        base.push(subMatch ? subMatch.bandLabel : "");
      });
      survey.questions.forEach((q) => {
        const match = (rec.answers || []).find((a) => a.questionId === q.id);
        base.push(match ? match.displayValue : "");
      });
      rows.push(base.map(csvEscape).join(","));
    });

    const bom = "\uFEFF";
    const slug = survey.code.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "kaji-selidik";
    downloadFile(bom + rows.join("\r\n"), `jawapan-${slug}.csv`, "text/csv;charset=utf-8");
    showGlobalAlert(`Fail CSV untuk ${survey.code} telah dimuat turun.`, "info");
  }

  function handleImportFile(file) {
    if (!file) return;
    showGlobalAlert(`Membaca fail "${file.name}"...`, "info");

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const existingProgramIds = new Set(state.programs.map((p) => p.id));
        const existingSurveyIds = new Set(state.surveys.map((s) => s.id));
        const fallbackProgramId = state.selectedBuilderProgramId || state.programs[0]?.id || "hope";

        let addedPrograms = 0;
        let addedSurveys = 0;

        if (parsed && Array.isArray(parsed.programs) && Array.isArray(parsed.surveys)) {
          const idMap = new Map();
          const newProgs = parsed.programs.map((raw) => {
            const p = normalizeProgram(raw);
            const origId = p.id;
            if (existingProgramIds.has(p.id)) p.id = makeId("prog");
            idMap.set(origId, p.id);
            existingProgramIds.add(p.id);
            return p;
          });
          const newSurveys = parsed.surveys.map((raw) => {
            const mappedPid = idMap.get(raw?.programId) || fallbackProgramId;
            const s = normalizeSurvey(raw, mappedPid);
            s.programId = idMap.get(raw?.programId) || (existingProgramIds.has(s.programId) ? s.programId : mappedPid);
            if (existingSurveyIds.has(s.id)) s.id = makeId("survey");
            existingSurveyIds.add(s.id);
            return s;
          });
          state.programs.push(...newProgs);
          state.surveys.push(...newSurveys);
          if (newProgs[0]) state.selectedBuilderProgramId = newProgs[0].id;
          if (newSurveys[0]) state.selectedBuilderSurveyId = newSurveys[0].id;
          addedPrograms = newProgs.length;
          addedSurveys = newSurveys.length;
        } else if (parsed && parsed.program && Array.isArray(parsed.surveys)) {
          const p = normalizeProgram(parsed.program);
          if (existingProgramIds.has(p.id)) p.id = makeId("prog");
          existingProgramIds.add(p.id);
          const newSurveys = parsed.surveys.map((raw) => {
            const s = normalizeSurvey(raw, p.id);
            s.programId = p.id;
            if (existingSurveyIds.has(s.id)) s.id = makeId("survey");
            existingSurveyIds.add(s.id);
            return s;
          });
          state.programs.push(p);
          state.surveys.push(...newSurveys);
          state.selectedBuilderProgramId = p.id;
          state.selectedBuilderSurveyId = newSurveys[0]?.id || null;
          addedPrograms = 1;
          addedSurveys = newSurveys.length;
        } else {
          let incoming = [];
          if (Array.isArray(parsed)) {
            incoming = parsed;
          } else if (parsed && Array.isArray(parsed.surveys)) {
            incoming = parsed.surveys;
          } else if (parsed && typeof parsed === "object" && (parsed.title || parsed.questions)) {
            incoming = [parsed];
          } else {
            throw new Error("Format JSON tidak dikenali.");
          }

          if (incoming.length === 0) {
            throw new Error("Tiada kaji selidik ditemui dalam fail JSON.");
          }

          const newSurveys = incoming.map((raw) => {
            const targetPid = existingProgramIds.has(raw?.programId)
              ? raw.programId
              : fallbackProgramId;
            const s = normalizeSurvey(raw, targetPid);
            s.programId = targetPid;
            if (existingSurveyIds.has(s.id)) s.id = makeId("survey");
            existingSurveyIds.add(s.id);
            return s;
          });

          state.surveys.push(...newSurveys);
          if (newSurveys[0]) {
            state.selectedBuilderProgramId = newSurveys[0].programId;
            state.selectedBuilderSurveyId = newSurveys[0].id;
          }
          addedSurveys = newSurveys.length;
        }

        state.builderViewMode = "board";
        savePrograms();
        saveSurveys();
        renderBuilder();

        const msg = addedPrograms > 0
          ? `${addedPrograms} program dan ${addedSurveys} kaji selidik berjaya diimport.`
          : `${addedSurveys} kaji selidik berjaya diimport.`;
        showGlobalAlert(msg, "info");
      } catch (err) {
        showGlobalAlert(
          `Import gagal: ${err.message || "Pastikan fail adalah JSON yang sah."}`,
          "error"
        );
      } finally {
        dom.importFileInput.value = "";
      }
    };
    reader.onerror = () => {
      showGlobalAlert("Gagal membaca fail JSON. Sila cuba semula.", "error");
      dom.importFileInput.value = "";
    };
    reader.readAsText(file);
  }

  /* ==================== EVENT BINDINGS ==================== */

  function bindEvents() {
    if (dom.brandHomeBtn) dom.brandHomeBtn.addEventListener("click", () => switchMode("choose"));
    if (dom.modePortalBtn) dom.modePortalBtn.addEventListener("click", () => switchMode("choose"));
    if (dom.modeBuilderBtn) dom.modeBuilderBtn.addEventListener("click", () => switchMode("builder"));
    if (dom.chooserEmptyBuilderBtn) dom.chooserEmptyBuilderBtn.addEventListener("click", () => switchMode("builder"));
    if (dom.emptyOpenBuilderBtn) dom.emptyOpenBuilderBtn.addEventListener("click", () => switchMode("builder"));
    if (dom.changeProgramBtn) dom.changeProgramBtn.addEventListener("click", () => switchMode("choose"));

    // Program Chooser card selection (portal page only)
    if (dom.chooserGrid) {
      dom.chooserGrid.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-choose-program]");
        if (!btn) return;
        switchMode("portal", btn.dataset.chooseProgram);
      });
    }

    // Portal program filter chips & search (portal page only)
    if (dom.portalFilterBar) {
      dom.portalFilterBar.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-filter-program]");
        if (!btn) return;
        state.portalProgramFilter = btn.dataset.filterProgram;
        renderPortal();
      });
    }

    if (dom.portalBoardSearch) {
      dom.portalBoardSearch.addEventListener("input", () => {
        state.portalSearchQuery = dom.portalBoardSearch.value;
        renderPortal();
      });
      const clearPortalSearch = () => {
        state.portalSearchQuery = "";
        dom.portalBoardSearch.value = "";
        renderPortal();
        dom.portalBoardSearch.focus();
      };
      if (dom.clearPortalSearchBtn) dom.clearPortalSearchBtn.addEventListener("click", clearPortalSearch);
      if (dom.resetPortalSearchBtn) dom.resetPortalSearchBtn.addEventListener("click", clearPortalSearch);
    }

    if (dom.portalGrid) {
      dom.portalGrid.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-open-survey]");
        if (!btn) return;
        state.takerReturnView = "portal";
        switchMode("taker", btn.dataset.openSurvey);
      });
    }

    // Admin gate & passcode controls (admin page only)
    if (dom.adminBrandBtn) {
      dom.adminBrandBtn.addEventListener("click", () => {
        if (isAdminUnlocked()) {
          switchMode("builder");
        }
      });
    }

    if (dom.adminGateForm) {
      dom.adminGateForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const entered = dom.adminPasscodeInput ? dom.adminPasscodeInput.value.trim() : "";

        const showGateErr = (msg) => {
          if (dom.adminGateError) {
            dom.adminGateError.textContent = msg;
            dom.adminGateError.classList.remove("hidden");
          }
          if (dom.adminPasscodeInput) {
            dom.adminPasscodeInput.setAttribute("aria-invalid", "true");
            dom.adminPasscodeInput.value = "";
            dom.adminPasscodeInput.focus();
          }
        };

        if (!isCloudEnabled()) {
          if (entered === getAdminPasscode()) {
            setAdminUnlocked(true);
            renderAdminGateState();
          } else {
            showGateErr("Kod laluan tidak sah. Sila cuba semula.");
          }
          return;
        }

        if (!entered) {
          showGateErr("Sila masukkan kod laluan pentadbir.");
          return;
        }

        const btn = dom.adminUnlockBtn;
        const origLabel = btn ? btn.textContent : "Buka Mod Pembina";
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Mengesahkan...";
        }
        if (dom.adminGateError) {
          dom.adminGateError.textContent = "";
          dom.adminGateError.classList.add("hidden");
        }

        loadAdminFromCloud(entered)
          .then((res) => {
            if (res && res.ok) {
              setSessionPasscode(entered);
              setAdminUnlocked(true);
              renderAdminGateState();
              if (res.empty) {
                showGlobalAlert(
                  "Google Sheets masih kosong. Tekan Simpan untuk memuat naik templat awal.",
                  "info"
                );
              }
            } else {
              showGateErr((res && res.error) || "Kod laluan tidak sah. Sila cuba semula.");
            }
          })
          .catch(() => {
            showGateErr("Gagal menyambung ke pelayan. Sila semak sambungan internet.");
          })
          .finally(() => {
            if (btn) {
              btn.disabled = false;
              btn.textContent = origLabel;
            }
          });
      });
    }

    if (dom.adminLockBtn) {
      dom.adminLockBtn.addEventListener("click", () => {
        clearPendingCloudSync();
        setSessionPasscode("");
        setAdminUnlocked(false);
        if (dom.saveModal) dom.saveModal.classList.add("hidden");
        if (dom.confirmModal) dom.confirmModal.classList.add("hidden");
        if (dom.passcodeModal) dom.passcodeModal.classList.add("hidden");
        if (dom.resultModal) dom.resultModal.classList.add("hidden");
        renderAdminGateState();
        showGlobalAlert("Mod Pembina telah dikunci.", "info");
      });
    }

    if (dom.changePasscodeBtn) {
      dom.changePasscodeBtn.addEventListener("click", openPasscodeModal);
    }
    if (dom.cancelPasscodeBtn) {
      dom.cancelPasscodeBtn.addEventListener("click", closePasscodeModal);
    }
    if (dom.passcodeModal) {
      dom.passcodeModal.addEventListener("click", (e) => {
        if (e.target === dom.passcodeModal) closePasscodeModal();
      });
    }
    if (dom.passcodeForm) {
      dom.passcodeForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const cur = dom.curPassInput.value.trim();
        const next = dom.newPassInput.value.trim();
        const conf = dom.confirmPassInput.value.trim();
        const showErr = (msg) => {
          dom.passModalError.textContent = msg;
          dom.passModalError.classList.remove("hidden");
        };
        if (!isCloudEnabled()) {
          if (cur !== getAdminPasscode()) {
            showErr("Kod laluan semasa tidak sepadan.");
            dom.curPassInput.focus();
            return;
          }
          if (next.length < 4) {
            showErr("Kod laluan baharu mesti sekurang-kurangnya 4 aksara.");
            dom.newPassInput.focus();
            return;
          }
          if (next !== conf) {
            showErr("Pengesahan kod laluan baharu tidak sepadan.");
            dom.confirmPassInput.focus();
            return;
          }
          try {
            localStorage.setItem(ADMIN_PASS_KEY, next);
            closePasscodeModal();
            openSaveModal("Kod laluan pentadbir telah dikemas kini.");
          } catch (err) {
            showErr("Gagal menyimpan kod laluan baharu.");
          }
          return;
        }

        if (next.length < 4) {
          showErr("Kod laluan baharu mesti sekurang-kurangnya 4 aksara.");
          dom.newPassInput.focus();
          return;
        }
        if (next !== conf) {
          showErr("Pengesahan kod laluan baharu tidak sepadan.");
          dom.confirmPassInput.focus();
          return;
        }

        const btn = dom.savePasscodeBtn;
        const origLabel = btn ? btn.textContent : "Simpan Kod";
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Menyimpan...";
        }
        dom.passModalError.textContent = "";
        dom.passModalError.classList.add("hidden");

        apiPost({ action: "change_passcode", passcode: cur, newPasscode: next })
          .then((res) => {
            if (!res || !res.ok) {
              showErr((res && res.error) || "Kod laluan semasa tidak sepadan.");
              dom.curPassInput.focus();
              return;
            }
            setSessionPasscode(next);
            closePasscodeModal();
            openSaveModal("Kod laluan pentadbir telah dikemas kini di pelayan.");
          })
          .catch(() => {
            showErr("Gagal menyambung ke pelayan. Sila cuba semula.");
          })
          .finally(() => {
            if (btn) {
              btn.disabled = false;
              btn.textContent = origLabel;
            }
          });
      });
    }

    // Taker controls
    const returnFromTaker = () => {
      if (state.takerReturnView === "builder" || state.page === "admin") {
        switchMode("builder", state.activeSurveyId);
      } else {
        switchMode("portal");
      }
    };
    if (dom.backToPortalBtn) dom.backToPortalBtn.addEventListener("click", returnFromTaker);
    if (dom.takerForm) {
      dom.takerForm.addEventListener("input", updateTakerProgress);
      dom.takerForm.addEventListener("change", updateTakerProgress);
      dom.takerForm.addEventListener("submit", handleTakerSubmit);
    }
    if (dom.takerResetBtn) {
      dom.takerResetBtn.addEventListener("click", () => {
        dom.takerForm.reset();
        clearTakerErrors();
        updateTakerProgress();
      });
    }

    // Modals
    if (dom.resultBackBtn) {
      dom.resultBackBtn.addEventListener("click", () => {
        closeResultModal();
        returnFromTaker();
      });
    }
    if (dom.resultRefillBtn) {
      dom.resultRefillBtn.addEventListener("click", () => {
        closeResultModal();
        dom.takerForm.reset();
        clearTakerErrors();
        updateTakerProgress();
        window.scrollTo({ top: 0, behavior: "auto" });
      });
    }
    if (dom.resultModal) {
      dom.resultModal.addEventListener("click", (e) => {
        if (e.target === dom.resultModal) closeResultModal();
      });
    }

    if (dom.confirmCancelBtn) dom.confirmCancelBtn.addEventListener("click", closeConfirmModal);
    if (dom.confirmProceedBtn) {
      dom.confirmProceedBtn.addEventListener("click", () => {
        const cb = state.confirmCallback;
        closeConfirmModal();
        if (typeof cb === "function") cb();
      });
    }
    if (dom.confirmModal) {
      dom.confirmModal.addEventListener("click", (e) => {
        if (e.target === dom.confirmModal) closeConfirmModal();
      });
    }

    if (dom.saveModalOkBtn) dom.saveModalOkBtn.addEventListener("click", closeSaveModal);
    if (dom.saveModal) {
      dom.saveModal.addEventListener("click", (e) => {
        if (e.target === dom.saveModal) closeSaveModal();
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (dom.quickGenModal && !dom.quickGenModal.classList.contains("hidden")) closeQuickGenModal();
      else if (dom.passcodeModal && !dom.passcodeModal.classList.contains("hidden")) closePasscodeModal();
      else if (dom.saveModal && !dom.saveModal.classList.contains("hidden")) closeSaveModal();
      else if (dom.confirmModal && !dom.confirmModal.classList.contains("hidden")) closeConfirmModal();
      else if (dom.resultModal && !dom.resultModal.classList.contains("hidden")) closeResultModal();
      else if (dom.adminToolsMenu && dom.adminToolsMenu.open) dom.adminToolsMenu.open = false;
    });

    if (dom.adminToolsMenu) {
      document.addEventListener("click", (e) => {
        if (dom.adminToolsMenu.open && !dom.adminToolsMenu.contains(e.target)) {
          dom.adminToolsMenu.open = false;
        }
      });
    }

    if (!dom.builderView) return;

    // Builder topbar
    const createNewProgram = () => {
      const count = state.programs.length + 1;
      const newProg = {
        id: makeId("prog"),
        code: `PROG ${count}`,
        title: `Program Baharu ${count}`,
        status: "draft",
        description: "",
      };
      state.programs.push(newProg);
      state.selectedBuilderProgramId = newProg.id;
      state.adminProgramFilter = newProg.id;
      state.selectedBuilderSurveyId = null;
      state.builderViewMode = "program";
      savePrograms();
      renderBuilder();
      dom.progTitle.focus();
      showGlobalAlert(`"${newProg.title}" dicipta sebagai Draf.`, "info");
    };
    if (dom.syncCloudBtn) {
      dom.syncCloudBtn.addEventListener("click", () => {
        if (!isCloudEnabled()) return;
        if (dom.adminToolsMenu) dom.adminToolsMenu.open = false;
        const btn = dom.syncCloudBtn;
        const origLabel = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Memuat...";
        showGlobalAlert("Memuat semula data terkini daripada pelayan...", "info");

        loadAdminFromCloud(getSessionPasscode())
          .then((res) => {
            if (!res || !res.ok) {
              showGlobalAlert(
                (res && res.error) || "Gagal memuat semula data daripada pelayan.",
                "error"
              );
              return;
            }
            renderBuilder();
            showGlobalAlert("Data terkini daripada pelayan dimuat semula.", "info");
          })
          .catch(() => {
            showGlobalAlert(
              "Gagal menyambung ke pelayan. Sila semak sambungan internet.",
              "error"
            );
          })
          .finally(() => {
            btn.disabled = false;
            btn.textContent = origLabel;
          });
      });
    }

    dom.newProgramBtn.addEventListener("click", createNewProgram);
    dom.builderEmptyNewProgBtn.addEventListener("click", createNewProgram);
    dom.newSurveyBtn.addEventListener("click", () => {
      const activeProg = getActiveAdminProgram();
      createSurveyInSelectedProgram(activeProg ? activeProg.id : null);
    });
    dom.backToBuilderBoardBtn.addEventListener("click", () => {
      state.builderViewMode = "board";
      renderBuilder();
    });

    if (dom.adminProgramNav) {
      dom.adminProgramNav.addEventListener("click", (e) => {
        const btn = e.target.closest ? e.target.closest("[data-select-program]") : null;
        if (!btn) return;
        const pid = btn.dataset.selectProgram;
        state.adminProgramFilter = pid;
        state.selectedBuilderProgramId = pid;
        state.builderViewMode = "board";
        renderBuilder();
      });

      dom.adminProgramNav.addEventListener("keydown", (e) => {
        const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
        if (!keys.includes(e.key) || state.programs.length < 2) return;
        e.preventDefault();
        const curIdx = Math.max(
          0,
          state.programs.findIndex((p) => p.id === state.adminProgramFilter)
        );
        let nextIdx = curIdx;
        if (e.key === "ArrowRight") nextIdx = (curIdx + 1) % state.programs.length;
        else if (e.key === "ArrowLeft") nextIdx = (curIdx - 1 + state.programs.length) % state.programs.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = state.programs.length - 1;
        const nextProg = state.programs[nextIdx];
        if (!nextProg) return;
        state.adminProgramFilter = nextProg.id;
        state.selectedBuilderProgramId = nextProg.id;
        state.builderViewMode = "board";
        renderBuilder();
        const activeTab = dom.adminProgramNav.querySelector(`[data-select-program="${CSS.escape(nextProg.id)}"]`);
        if (activeTab && typeof activeTab.focus === "function") activeTab.focus();
      });

      dom.adminProgramNav.addEventListener("dragover", (e) => {
        const btn = e.target.closest ? e.target.closest("[data-drop-program]") : null;
        if (!btn) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        btn.classList.add("is-drag-over");
      });

      dom.adminProgramNav.addEventListener("dragleave", (e) => {
        const btn = e.target.closest ? e.target.closest("[data-drop-program]") : null;
        if (!btn) return;
        if (!btn.contains(e.relatedTarget)) btn.classList.remove("is-drag-over");
      });

      dom.adminProgramNav.addEventListener("drop", (e) => {
        const btn = e.target.closest ? e.target.closest("[data-drop-program]") : null;
        if (!btn) return;
        e.preventDefault();
        btn.classList.remove("is-drag-over");
        const draggedId =
          (e.dataTransfer && e.dataTransfer.getData("text/plain")) ||
          state.draggedSurveyId;
        state.draggedSurveyId = null;
        if (draggedId) moveSurveyToProgram(draggedId, btn.dataset.dropProgram);
      });
    }

    if (dom.adminEditActiveProgBtn) {
      dom.adminEditActiveProgBtn.addEventListener("click", () => {
        const activeProg = getActiveAdminProgram();
        const pid = dom.adminEditActiveProgBtn.dataset.editProgram || (activeProg ? activeProg.id : null);
        if (!pid) return;
        state.selectedBuilderProgramId = pid;
        state.builderViewMode = "program";
        renderBuilder();
        dom.progTitle.focus();
      });
    }

    if (dom.openQuickGenBtn) {
      dom.openQuickGenBtn.addEventListener("click", openQuickGenModal);
    }
    if (dom.qgenCancelBtn) {
      dom.qgenCancelBtn.addEventListener("click", closeQuickGenModal);
    }
    if (dom.quickGenModal) {
      dom.quickGenModal.addEventListener("click", (e) => {
        if (e.target === dom.quickGenModal) closeQuickGenModal();
      });
    }
    if (dom.qgenSampleBtn) {
      dom.qgenSampleBtn.addEventListener("click", () => {
        if (!dom.qgenInput) return;
        dom.qgenInput.value = [
          "1. Skala Kesejahteraan Diri (SKD-5)",
          "Sasaran: Peserta Program | Skala: Likert 1 - 5",
          "",
          "## Ketenangan Emosi",
          "1. Saya dapat mengawal perasaan walaupun menghadapi tekanan.",
          "2. Saya mudah berasa gelisah tanpa sebab yang jelas. [REVERSE]",
          "",
          "## Sokongan Sosial",
          "3. Saya tahu kepada siapa perlu dirujuk jika menghadapi masalah.",
          "4. Saya bersedia mendengar masalah rakan dengan tenang.",
          "5. Saya selesa berkongsi perasaan dengan keluarga atau kaunselor.",
          "",
          "Cut-Off",
          "5-11: Rendah (Low)",
          "12-18: Sederhana (Moderate)",
          "19-25: Tinggi (High)",
        ].join("\n");
        updateQuickGenPreview();
        dom.qgenInput.focus();
      });
    }
    [dom.qgenInput, dom.qgenScale, dom.qgenTitle, dom.qgenCode, dom.qgenScoring].forEach((el) => {
      if (!el) return;
      el.addEventListener("input", updateQuickGenPreview);
      el.addEventListener("change", updateQuickGenPreview);
    });
    if (dom.quickGenForm) {
      dom.quickGenForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const res = parseQuickSurveyInput(dom.qgenInput ? dom.qgenInput.value : "", {
          programId: dom.qgenProgram ? dom.qgenProgram.value : undefined,
          scaleKey: dom.qgenScale ? dom.qgenScale.value : "agree5",
          status: dom.qgenStatus ? dom.qgenStatus.value : "active",
          scoringEnabled: dom.qgenScoring ? dom.qgenScoring.checked : true,
          title: dom.qgenTitle ? dom.qgenTitle.value : "",
          code: dom.qgenCode ? dom.qgenCode.value : "",
        });
        if (!res.ok) {
          if (dom.qgenError) {
            dom.qgenError.textContent = res.error;
            dom.qgenError.classList.remove("hidden");
          }
          return;
        }
        const created = res.survey;
        state.surveys.push(created);
        state.selectedBuilderProgramId = created.programId;
        state.adminProgramFilter = created.programId;
        state.selectedBuilderSurveyId = created.id;
        state.surveyEditorScope = "edit";
        state.builderViewMode = "survey";
        state.builderTab = "questions";
        saveSurveys();
        closeQuickGenModal();
        renderBuilder();
        openSaveModal(
          `Kaji selidik "${created.title}" (${created.questions.length} soalan) berjaya dijana.`
        );
      });
    }

    if (dom.adminStatusFilterBar) {
      dom.adminStatusFilterBar.addEventListener("click", (e) => {
        const chip = e.target.closest ? e.target.closest("[data-admin-status]") : null;
        if (!chip) return;
        state.adminStatusFilter = chip.dataset.adminStatus;
        renderBuilderKanbanBoard();
      });
    }

    dom.importJsonBtn.addEventListener("click", () => {
      if (dom.adminToolsMenu) dom.adminToolsMenu.open = false;
      dom.importFileInput.click();
    });
    dom.importFileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) handleImportFile(file);
    });

    dom.exportAllBtn.addEventListener("click", () => {
      if (dom.adminToolsMenu) dom.adminToolsMenu.open = false;
      const payload = {
        exportedAt: new Date().toISOString(),
        programs: state.programs,
        surveys: state.surveys,
      };
      downloadFile(
        JSON.stringify(payload, null, 2),
        "lppkn-semua-program-dan-kaji-selidik.json",
        "application/json"
      );
      showGlobalAlert("Semua program dan kaji selidik dieksport.", "info");
    });

    dom.resetDefaultsBtn.addEventListener("click", () => {
      if (dom.adminToolsMenu) dom.adminToolsMenu.open = false;
      openConfirmModal(
        "Tetap semula templat?",
        "Senarai program dan kaji selidik akan digantikan dengan templat asal HOPE, BEST, dan Akan Datang. Rekod jawapan sedia ada kekal.",
        () => {
          state.programs = getDefaultPrograms();
          state.surveys = getDefaultSurveys();
          state.selectedBuilderProgramId = state.programs[0].id;
          state.selectedBuilderSurveyId = getSurveysForProgram(state.programs[0].id)[0]?.id || null;
          state.adminProgramFilter = state.programs[0].id;
          state.adminStatusFilter = "all";
          state.builderViewMode = "board";
          state.builderBoardSearchQuery = "";
          dom.builderBoardSearch.value = "";
          state.builderTab = "questions";
          savePrograms();
          saveSurveys();
          renderBuilder();
          showGlobalAlert("Templat asal dipulihkan.", "info");
        }
      );
    });

    // Builder Kanban board interactions
    dom.builderBoardSearch.addEventListener("input", () => {
      state.builderBoardSearchQuery = dom.builderBoardSearch.value;
      renderBuilderKanbanBoard();
    });

    dom.builderKanbanBoard.addEventListener("click", (e) => {
      const editSurveyBtn = e.target.closest("[data-builder-edit-survey]");
      const viewSurveyBtn = e.target.closest("[data-builder-view-survey]");
      const previewBtn = e.target.closest("[data-builder-preview-survey]");
      const editProgBtn = e.target.closest("[data-edit-program]");
      const addInProgBtn = e.target.closest("[data-add-survey-program]");
      const jumpProgBtn = e.target.closest("[data-jump-program]");

      if (editSurveyBtn) {
        const s = getSurveyById(editSurveyBtn.dataset.builderEditSurvey);
        if (!s) return;
        state.selectedBuilderProgramId = s.programId;
        state.adminProgramFilter = s.programId;
        state.selectedBuilderSurveyId = s.id;
        state.surveyEditorScope = "edit";
        state.builderTab = "questions";
        state.builderViewMode = "survey";
        renderBuilder();
      } else if (viewSurveyBtn) {
        const s = getSurveyById(viewSurveyBtn.dataset.builderViewSurvey);
        if (!s) return;
        state.selectedBuilderProgramId = s.programId;
        state.adminProgramFilter = s.programId;
        state.selectedBuilderSurveyId = s.id;
        state.surveyEditorScope = "view";
        state.builderTab = "responses";
        state.builderViewMode = "survey";
        renderBuilder();
      } else if (previewBtn) {
        const s = getSurveyById(previewBtn.dataset.builderPreviewSurvey);
        if (!s || s.questions.length === 0) return;
        state.takerReturnView = "builder";
        switchMode("taker", s.id);
      } else if (editProgBtn) {
        state.selectedBuilderProgramId = editProgBtn.dataset.editProgram;
        state.builderViewMode = "program";
        renderBuilder();
        dom.progTitle.focus();
      } else if (addInProgBtn) {
        createSurveyInSelectedProgram(addInProgBtn.dataset.addSurveyProgram);
      } else if (jumpProgBtn) {
        const pid = jumpProgBtn.dataset.jumpProgram;
        state.adminProgramFilter = pid;
        state.selectedBuilderProgramId = pid;
        renderBuilder();
      }
    });

    dom.builderKanbanBoard.addEventListener("change", (e) => {
      const sel = e.target.closest ? e.target.closest("[data-move-survey]") : null;
      const moveTarget = sel || (e.target?.dataset?.moveSurvey ? e.target : null);
      if (!moveTarget) return;
      moveSurveyToProgram(moveTarget.dataset.moveSurvey, moveTarget.value);
    });

    dom.builderKanbanBoard.addEventListener("dragstart", (e) => {
      const card = e.target.closest ? e.target.closest("[data-drag-survey]") : null;
      if (!card) return;
      state.draggedSurveyId = card.dataset.dragSurvey;
      card.classList.add("is-dragging");
      if (e.dataTransfer) {
        e.dataTransfer.setData("text/plain", state.draggedSurveyId);
        e.dataTransfer.effectAllowed = "move";
      }
    });

    dom.builderKanbanBoard.addEventListener("dragend", () => {
      state.draggedSurveyId = null;
      dom.builderKanbanBoard
        .querySelectorAll(".is-dragging, .is-drag-over")
        .forEach((el) => el.classList.remove("is-dragging", "is-drag-over"));
      if (dom.adminProgramNav) {
        dom.adminProgramNav
          .querySelectorAll(".is-drag-over")
          .forEach((el) => el.classList.remove("is-drag-over"));
      }
    });

    dom.builderKanbanBoard.addEventListener("dragover", (e) => {
      const col = e.target.closest ? e.target.closest("[data-drop-program]") : null;
      if (!col) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      col.classList.add("is-drag-over");
    });

    dom.builderKanbanBoard.addEventListener("dragleave", (e) => {
      const col = e.target.closest ? e.target.closest("[data-drop-program]") : null;
      if (!col) return;
      if (!col.contains(e.relatedTarget)) col.classList.remove("is-drag-over");
    });

    dom.builderKanbanBoard.addEventListener("drop", (e) => {
      const col = e.target.closest ? e.target.closest("[data-drop-program]") : null;
      if (!col) return;
      e.preventDefault();
      col.classList.remove("is-drag-over");
      const draggedId =
        (e.dataTransfer && e.dataTransfer.getData("text/plain")) ||
        state.draggedSurveyId;
      state.draggedSurveyId = null;
      if (draggedId) moveSurveyToProgram(draggedId, col.dataset.dropProgram);
    });

    // Program editor
    dom.saveProgramBtn.addEventListener("click", () => {
      const p = getSelectedBuilderProgram();
      if (!p) return;
      p.title = dom.progTitle.value.trim() || p.title;
      p.code = dom.progCode.value.trim() || "PROG";
      p.status = dom.progStatus.value;
      p.description = dom.progDescription.value;
      dom.progTitle.value = p.title;
      dom.progCode.value = p.code;
      dom.progEditorHeadTitle.textContent = p.title;
      dom.progEditorHeadCode.textContent = p.code;
      dom.editorBreadcrumb.textContent = `Edit Program / ${p.code}`;
      if (!isCloudEnabled()) {
        if (savePrograms(true, "none")) {
          openSaveModal(`Tetapan program "${p.title}" telah disimpan.`);
        }
        return;
      }

      savePrograms(false, "none");
      const btn = dom.saveProgramBtn;
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      syncConfigToCloudNow()
        .then((ok) => {
          if (ok) openSaveModal(`Tetapan program "${p.title}" telah disimpan.`);
        })
        .finally(() => {
          btn.disabled = false;
          btn.textContent = origLabel;
        });
    });

    dom.closeProgramEditorBtn.addEventListener("click", () => {
      state.builderViewMode = "board";
      renderBuilder();
    });

    dom.exportProgramBtn.addEventListener("click", () => {
      const program = getSelectedBuilderProgram();
      if (!program) return;
      const payload = {
        exportedAt: new Date().toISOString(),
        program,
        surveys: getSurveysForProgram(program.id),
      };
      const slug = program.code.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "program";
      downloadFile(
        JSON.stringify(payload, null, 2),
        `program-${slug}.json`,
        "application/json"
      );
      showGlobalAlert(`Program "${program.title}" dieksport.`, "info");
    });

    dom.deleteProgramBtn.addEventListener("click", () => {
      const program = getSelectedBuilderProgram();
      if (!program) return;
      const count = getSurveysForProgram(program.id).length;
      openConfirmModal(
        `Padam program "${program.title}"?`,
        `Semua ${count} kaji selidik dan rekod jawapan di dalamnya akan turut dipadam.`,
        () => {
          const surveyIdsToDelete = new Set(getSurveysForProgram(program.id).map((s) => s.id));
          state.programs = state.programs.filter((p) => p.id !== program.id);
          state.surveys = state.surveys.filter((s) => s.programId !== program.id);
          state.responses = state.responses.filter((r) => !surveyIdsToDelete.has(r.surveyId));
          state.selectedBuilderProgramId = state.programs[0]?.id || null;
          state.selectedBuilderSurveyId = state.selectedBuilderProgramId
            ? getSurveysForProgram(state.selectedBuilderProgramId)[0]?.id || null
            : null;
          if (state.adminProgramFilter === program.id) {
            state.adminProgramFilter = state.programs[0]?.id || null;
          }
          state.builderViewMode = "board";
          savePrograms();
          saveSurveys();
          saveResponses();
          renderBuilder();
          showGlobalAlert(`Program "${program.title}" dipadam.`, "info");
        }
      );
    });

    dom.progTitle.addEventListener("input", () => {
      const p = getSelectedBuilderProgram();
      if (!p) return;
      p.title = dom.progTitle.value;
      dom.progEditorHeadTitle.textContent = p.title;
      renderAdminSidebar();
      savePrograms();
    });

    dom.progCode.addEventListener("input", () => {
      const p = getSelectedBuilderProgram();
      if (!p) return;
      p.code = dom.progCode.value.trim() || "PROG";
      dom.progEditorHeadCode.textContent = p.code;
      dom.editorBreadcrumb.textContent = `Edit Program / ${p.code}`;
      savePrograms();
    });

    dom.progStatus.addEventListener("change", () => {
      const p = getSelectedBuilderProgram();
      if (!p) return;
      p.status = dom.progStatus.value;
      savePrograms();
    });

    dom.progDescription.addEventListener("input", () => {
      const p = getSelectedBuilderProgram();
      if (!p) return;
      p.description = dom.progDescription.value;
      savePrograms();
    });

    // Survey editor header
    if (dom.switchToEditSurveyBtn) {
      dom.switchToEditSurveyBtn.addEventListener("click", () => {
        state.surveyEditorScope = "edit";
        state.builderTab = "questions";
        renderBuilder();
      });
    }

    dom.saveSurveyBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.title = dom.settingTitle.value.trim() || s.title;
      s.code = dom.settingCode.value.trim() || "BARU";
      s.status = dom.settingStatus.value;
      s.description = dom.settingDescription.value;
      s.collectRespondentInfo = dom.settingCollectInfo.checked;
      s.scoringEnabled = dom.settingScoringEnabled.checked;
      s.isStarterTemplate = dom.settingStarterTemplate.checked;
      const targetPid = dom.settingProgram.value;
      if (getProgramById(targetPid)) {
        s.programId = targetPid;
        state.selectedBuilderProgramId = targetPid;
      }
      dom.settingTitle.value = s.title;
      dom.settingCode.value = s.code;
      const prog = getProgramById(s.programId);
      const label = prog ? `${prog.code} / ${s.code}` : s.code;
      dom.editorHeadTitle.textContent = s.title;
      dom.editorHeadCode.textContent = label;
      dom.editorBreadcrumb.textContent = label;
      if (!isCloudEnabled()) {
        if (saveSurveys(true, "none")) {
          openSaveModal(`Kaji selidik "${s.title}" telah disimpan.`);
        }
        return;
      }

      saveSurveys(false, "none");
      const btn = dom.saveSurveyBtn;
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      syncConfigToCloudNow()
        .then((ok) => {
          if (ok) openSaveModal(`Kaji selidik "${s.title}" telah disimpan.`);
        })
        .finally(() => {
          btn.disabled = false;
          btn.textContent = origLabel;
        });
    });

    dom.previewSurveyBtn.addEventListener("click", () => {
      const survey = getSelectedBuilderSurvey();
      if (!survey || survey.questions.length === 0) return;
      state.takerReturnView = "builder";
      switchMode("taker", survey.id);
    });

    dom.exportOneBtn.addEventListener("click", () => {
      const survey = getSelectedBuilderSurvey();
      if (!survey) return;
      const slug = survey.code.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "kaji-selidik";
      downloadFile(
        JSON.stringify(survey, null, 2),
        `templat-${slug}.json`,
        "application/json"
      );
      showGlobalAlert(`Templat "${survey.title}" dieksport.`, "info");
    });

    dom.deleteSurveyBtn.addEventListener("click", () => {
      const survey = getSelectedBuilderSurvey();
      if (!survey) return;
      openConfirmModal(
        `Padam "${survey.title}"?`,
        "Kaji selidik dan rekod jawapan berkaitan akan dipadam.",
        () => {
          const pid = survey.programId;
          state.surveys = state.surveys.filter((s) => s.id !== survey.id);
          state.responses = state.responses.filter((r) => r.surveyId !== survey.id);
          state.selectedBuilderSurveyId = getSurveysForProgram(pid)[0]?.id || null;
          state.builderViewMode = "board";
          saveSurveys();
          saveResponses();
          renderBuilder();
          showGlobalAlert(`"${survey.title}" dipadam.`, "info");
        }
      );
    });

    // Tabs + keyboard nav (respects visible tabs in current scope)
    const tabEntries = [
      { key: "questions", btn: dom.tabQuestions },
      { key: "responses", btn: dom.tabResponses },
      { key: "scoring", btn: dom.tabScoring },
    ];
    tabEntries.forEach(({ key, btn }) => {
      btn.addEventListener("click", () => setBuilderTab(key, false));
      btn.addEventListener("keydown", (e) => {
        const visible = tabEntries.filter((t) => !t.btn.classList.contains("hidden"));
        const curIdx = visible.findIndex((t) => t.key === key);
        if (curIdx === -1 || visible.length < 2) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setBuilderTab(visible[(curIdx + 1) % visible.length].key, true);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          setBuilderTab(visible[(curIdx - 1 + visible.length) % visible.length].key, true);
        } else if (e.key === "Home") {
          e.preventDefault();
          setBuilderTab(visible[0].key, true);
        } else if (e.key === "End") {
          e.preventDefault();
          setBuilderTab(visible[visible.length - 1].key, true);
        }
      });
    });

    // Survey settings
    dom.settingTitle.addEventListener("input", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.title = dom.settingTitle.value;
      dom.editorHeadTitle.textContent = s.title;
      saveSurveys();
    });

    dom.settingCode.addEventListener("input", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.code = dom.settingCode.value.trim() || "BARU";
      const prog = getProgramById(s.programId);
      const label = prog ? `${prog.code} / ${s.code}` : s.code;
      dom.editorHeadCode.textContent = label;
      dom.editorBreadcrumb.textContent = label;
      saveSurveys();
    });

    dom.settingProgram.addEventListener("change", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      const targetPid = dom.settingProgram.value;
      if (!getProgramById(targetPid) || targetPid === s.programId) return;
      s.programId = targetPid;
      state.selectedBuilderProgramId = targetPid;
      state.adminProgramFilter = targetPid;
      saveSurveys();
      renderBuilder();
      const destProg = getProgramById(targetPid);
      showGlobalAlert(`"${s.title}" dipindahkan ke program ${destProg.code}.`, "info");
    });

    dom.settingStatus.addEventListener("change", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.status = dom.settingStatus.value;
      saveSurveys();
    });

    dom.settingDescription.addEventListener("input", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.description = dom.settingDescription.value;
      saveSurveys();
    });

    dom.settingCollectInfo.addEventListener("change", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.collectRespondentInfo = dom.settingCollectInfo.checked;
      saveSurveys();
    });

    dom.settingScoringEnabled.addEventListener("change", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.scoringEnabled = dom.settingScoringEnabled.checked;
      saveSurveys();
      renderScoringTab(s);
    });

    dom.settingStarterTemplate.addEventListener("change", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.isStarterTemplate = dom.settingStarterTemplate.checked;
      saveSurveys();
    });

    dom.enableScoringNowBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.scoringEnabled = true;
      dom.settingScoringEnabled.checked = true;
      saveSurveys();
      renderScoringTab(s);
    });

    // Add question buttons
    document.querySelectorAll("[data-add-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = getSelectedBuilderSurvey();
        if (!s) return;
        const type = btn.dataset.addType;
        const newQ = {
          id: makeId("q"),
          type,
          text: "",
          helpText: "",
          required: true,
          reverseScored: false,
          options:
            type === "likert"
              ? LIKERT_PRESETS.agree5.options.map((o) => ({
                  id: makeId("opt"),
                  label: o.label,
                  value: o.value,
                }))
              : type === "single_choice" || type === "multiple_choice"
                ? [
                    { id: makeId("opt"), label: "Pilihan 1", value: 1 },
                    { id: makeId("opt"), label: "Pilihan 2", value: 2 },
                  ]
                : [],
        };
        s.questions.push(newQ);
        clearStarterTemplate(s);
        saveSurveys();
        renderBuilderQuestions(s);
        updateScoringBoundsDisplay(s);
        const newInput = document.getElementById(`qtext_${newQ.id}`);
        if (newInput) newInput.focus();
      });
    });

    dom.builderQuestionsList.addEventListener("input", (e) => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      const t = e.target;

      if (t.dataset.qText !== undefined) {
        s.questions[Number(t.dataset.qText)].text = t.value;
        clearStarterTemplate(s);
        saveSurveys();
      } else if (t.dataset.qHelp !== undefined) {
        s.questions[Number(t.dataset.qHelp)].helpText = t.value;
        saveSurveys();
      } else if (t.dataset.qComponent !== undefined) {
        s.questions[Number(t.dataset.qComponent)].component = t.value.trim();
        saveSurveys();
      } else if (t.dataset.optLabel !== undefined) {
        const [qi, oi] = t.dataset.optLabel.split(":").map(Number);
        s.questions[qi].options[oi].label = t.value;
        saveSurveys();
      } else if (t.dataset.optValue !== undefined) {
        const [qi, oi] = t.dataset.optValue.split(":").map(Number);
        s.questions[qi].options[oi].value = Number(t.value) || 0;
        saveSurveys();
        updateScoringBoundsDisplay(s);
      }
    });

    dom.builderQuestionsList.addEventListener("change", (e) => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      const t = e.target;

      if (t.dataset.qReq !== undefined) {
        s.questions[Number(t.dataset.qReq)].required = t.checked;
        saveSurveys();
        updateScoringBoundsDisplay(s);
      } else if (t.dataset.qReverse !== undefined) {
        s.questions[Number(t.dataset.qReverse)].reverseScored = t.checked;
        saveSurveys();
        updateScoringBoundsDisplay(s);
      } else if (t.dataset.qType !== undefined) {
        const qi = Number(t.dataset.qType);
        const q = s.questions[qi];
        const newType = t.value;
        q.type = newType;
        q.reverseScored = false;
        if (newType === "short_text" || newType === "long_text") {
          q.options = [];
        } else if (newType === "likert" && q.options.length === 0) {
          q.options = LIKERT_PRESETS.agree5.options.map((o) => ({
            id: makeId("opt"),
            label: o.label,
            value: o.value,
          }));
        } else if (q.options.length === 0) {
          q.options = [
            { id: makeId("opt"), label: "Pilihan 1", value: 1 },
            { id: makeId("opt"), label: "Pilihan 2", value: 2 },
          ];
        }
        saveSurveys();
        renderBuilderQuestions(s);
        updateScoringBoundsDisplay(s);
      } else if (t.dataset.qPreset !== undefined && t.value) {
        const qi = Number(t.dataset.qPreset);
        const preset = LIKERT_PRESETS[t.value];
        if (preset) {
          s.questions[qi].options = preset.options.map((o) => ({
            id: makeId("opt"),
            label: o.label,
            value: o.value,
          }));
          saveSurveys();
          renderBuilderQuestions(s);
          updateScoringBoundsDisplay(s);
        }
      }
    });

    dom.builderQuestionsList.addEventListener("click", (e) => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;

      const moveBtn = e.target.closest("[data-q-move]");
      const dupBtn = e.target.closest("[data-q-dup]");
      const delBtn = e.target.closest("[data-q-del]");
      const addOptBtn = e.target.closest("[data-opt-add]");
      const remOptBtn = e.target.closest("[data-opt-remove]");

      if (moveBtn) {
        const [qiStr, dir] = moveBtn.dataset.qMove.split(":");
        const qi = Number(qiStr);
        const targetIdx = dir === "up" ? qi - 1 : qi + 1;
        if (targetIdx >= 0 && targetIdx < s.questions.length) {
          const [item] = s.questions.splice(qi, 1);
          s.questions.splice(targetIdx, 0, item);
          saveSurveys();
          renderBuilderQuestions(s);
        }
      } else if (dupBtn) {
        const qi = Number(dupBtn.dataset.qDup);
        const orig = s.questions[qi];
        const copy = {
          ...orig,
          id: makeId("q"),
          options: orig.options.map((o) => ({ ...o, id: makeId("opt") })),
        };
        s.questions.splice(qi + 1, 0, copy);
        saveSurveys();
        renderBuilderQuestions(s);
        updateScoringBoundsDisplay(s);
      } else if (delBtn) {
        const qi = Number(delBtn.dataset.qDel);
        s.questions.splice(qi, 1);
        clearStarterTemplate(s);
        saveSurveys();
        renderBuilderQuestions(s);
        updateScoringBoundsDisplay(s);
      } else if (addOptBtn) {
        const qi = Number(addOptBtn.dataset.optAdd);
        const nextNum = s.questions[qi].options.length + 1;
        s.questions[qi].options.push({
          id: makeId("opt"),
          label: `Pilihan ${nextNum}`,
          value: nextNum,
        });
        saveSurveys();
        renderBuilderQuestions(s);
        updateScoringBoundsDisplay(s);
      } else if (remOptBtn) {
        const [qi, oi] = remOptBtn.dataset.optRemove.split(":").map(Number);
        if (s.questions[qi].options.length > 1) {
          s.questions[qi].options.splice(oi, 1);
          saveSurveys();
          renderBuilderQuestions(s);
          updateScoringBoundsDisplay(s);
        }
      }
    });

    // Score bands
    dom.addScoreBandBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      const bounds = computeSurveyScoreBounds(s);
      const last = s.scoreBands[s.scoreBands.length - 1];
      const nextMin = last ? last.max + 1 : bounds.min;
      const nextMax = Math.max(nextMin, bounds.max);
      s.scoreBands.push({
        id: makeId("band"),
        min: nextMin,
        max: nextMax,
        label: "Kategori Baharu",
        description: "",
      });
      saveSurveys();
      renderScoringTab(s);
    });

    dom.scoreBandsList.addEventListener("input", (e) => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      const t = e.target;
      if (t.dataset.bandMin !== undefined) {
        s.scoreBands[Number(t.dataset.bandMin)].min = Number(t.value);
        saveSurveys();
        validateScoreBands(s);
      } else if (t.dataset.bandMax !== undefined) {
        s.scoreBands[Number(t.dataset.bandMax)].max = Number(t.value);
        saveSurveys();
        validateScoreBands(s);
      } else if (t.dataset.bandLabel !== undefined) {
        s.scoreBands[Number(t.dataset.bandLabel)].label = t.value;
        saveSurveys();
        validateScoreBands(s);
      } else if (t.dataset.bandDesc !== undefined) {
        s.scoreBands[Number(t.dataset.bandDesc)].description = t.value;
        saveSurveys();
      }
    });

    dom.scoreBandsList.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-band-del]");
      if (!delBtn) return;
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      s.scoreBands.splice(Number(delBtn.dataset.bandDel), 1);
      saveSurveys();
      renderScoringTab(s);
    });

    // Responses tab actions
    dom.testFromResponsesBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      if (s.questions.length === 0) {
        state.surveyEditorScope = "edit";
        state.builderTab = "questions";
        renderBuilder();
        showGlobalAlert("Tambah sekurang-kurangnya satu soalan dahulu.", "ochre");
        return;
      }
      state.takerReturnView = "builder";
      switchMode("taker", s.id);
    });

    dom.exportRespCsvBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (s) exportSurveyResponsesCsv(s);
    });

    dom.exportRespJsonBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      const list = getResponsesForSurvey(s.id);
      if (list.length === 0) return;
      const slug = s.code.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "kaji-selidik";
      downloadFile(
        JSON.stringify(list, null, 2),
        `jawapan-${slug}.json`,
        "application/json"
      );
      showGlobalAlert(`Rekod jawapan ${s.code} dieksport.`, "info");
    });

    dom.clearRespBtn.addEventListener("click", () => {
      const s = getSelectedBuilderSurvey();
      if (!s) return;
      openConfirmModal(
        `Padam semua jawapan ${s.code}?`,
        "Semua rekod jawapan bagi kaji selidik ini akan dipadam secara kekal.",
        () => {
          if (!isCloudEnabled()) {
            state.responses = state.responses.filter((r) => r.surveyId !== s.id);
            saveResponses();
            renderAdminSidebar();
            renderResponsesTab(s);
            showGlobalAlert(`Semua jawapan ${s.code} dipadam.`, "info");
            return;
          }

          showGlobalAlert(`Memadam rekod jawapan ${s.code} di pelayan...`, "info");
          apiPost({
            action: "clear_responses",
            passcode: getSessionPasscode(),
            surveyId: s.id,
          })
            .then((res) => {
              if (!res || !res.ok) {
                showGlobalAlert(
                  (res && res.error) || "Gagal memadam jawapan di pelayan.",
                  "error"
                );
                return;
              }
              state.responses = state.responses.filter((r) => r.surveyId !== s.id);
              saveResponses();
              renderAdminSidebar();
              renderResponsesTab(s);
              showGlobalAlert(`Semua jawapan ${s.code} dipadam.`, "info");
            })
            .catch(() => {
              showGlobalAlert(
                "Gagal menyambung ke pelayan untuk memadam jawapan.",
                "error"
              );
            });
        }
      );
    });
  }

  function init() {
    state.page = document.body?.dataset?.page === "admin" ? "admin" : "portal";
    cacheDom();
    loadFromStorage();
    applyStorageModeCopy();
    bindEvents();
    if (state.page === "admin") {
      if (isCloudEnabled() && isAdminUnlocked() && !getSessionPasscode()) {
        setAdminUnlocked(false);
      }
      renderAdminGateState();
      if (isCloudEnabled() && isAdminUnlocked() && getSessionPasscode()) {
        loadAdminFromCloud(getSessionPasscode())
          .then((res) => {
            if (!res || !res.ok) {
              setSessionPasscode("");
              setAdminUnlocked(false);
              renderAdminGateState();
              showGlobalAlert(
                (res && res.error) || "Sesi pentadbir tamat. Sila log masuk semula.",
                "ochre"
              );
              return;
            }
            renderBuilder();
          })
          .catch(() => {
            showGlobalAlert(
              "Gagal memuatkan data terkini daripada pelayan. Memaparkan data simpanan sementara.",
              "ochre"
            );
          });
      }
    } else {
      switchMode("choose");
      if (isCloudEnabled()) {
        loadPublicFromCloud();
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
