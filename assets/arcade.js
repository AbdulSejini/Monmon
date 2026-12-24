/* The arcade's ledger (arcade/index.html): games are a reward for mastering parts of the study pages.
   - Each part mastered gives 5 minutes of play, once. The first game is open from the start with 5 minutes,
     and each part mastered opens the next game.
   - Play time is a balance spent second by second while a game runs (arcade/index.html calls spend()), so going
     back, reloading, a second window or a changed clock never brings it back. At most 20 minutes a day.
   - A part counts when a page saves it as newly mastered on this device (the monmon-saved event of assets/sync.js:
     before → after). What was mastered before the arcade existed, or is mastered again, gives nothing, and each
     part id is earned once in all.
   Saved in monmon-arcade-v1 (synced): {earned: {part: {t, n}}, used: {day: {device: ms}}, best: {game: score}}.
   Each device adds only its own play time, so devices never undo each other's.
   Include after rewards.js on the pages with parts:  <script src="../../assets/arcade.js" data-root="../../"></script> */
(function () {
  "use strict";
  var KEY = "monmon-arcade-v1", TZ = "Asia/Riyadh", PER_PART = 5, DAILY = 20, GIFT = 5, MIN = 60000;
  var me = document.currentScript || document.querySelector('script[src*="arcade.js"]');
  var root = (me && me.getAttribute("data-root")) || "";
  var store;
  try { store = window.localStorage; store.getItem(KEY); } catch (e) { return; }

  /* ---------- the games, in the order they open ---------- */
  var GAMES = [
    {id: "drop", name: "هبوط المظلة", en: "Sky Drop", rarity: 1},
    {id: "stack", name: "برج البناء", en: "Build Rush", rarity: 2},
    {id: "storm", name: "هروب العاصفة", en: "Storm Run", rarity: 3},
    {id: "target", name: "صيد الأهداف", en: "Target Rush", rarity: 4},
    {id: "slice", name: "مطر الفواكه", en: "Fruit Rain", rarity: 5}
  ];

  /* ---------- where the parts come from: a saved key, and the parts its value has mastered ---------- */
  function keys(o) { return o && typeof o === "object" ? Object.keys(o).filter(function (k) { return o[k]; }) : []; }
  function lab(pre, title, zones, fin) {
    return function (v) {
      var out = [];
      Object.keys(zones).forEach(function (z) { var Z = v && v.zones && v.zones[z]; if (Z && Z.stars >= 3) out.push([pre + "-" + z, title + ": " + zones[z]]); });
      if (v && Array.isArray(v.attempts) && v.attempts.some(function (a) { return a && a.kind === "final" && a.pct >= 80; })) out.push([pre + "-final", title + ": " + (fin || "التحدي النهائي")]);
      return out;
    };
  }
  var ISL = {mc: "اختيار من متعدد", tf: "صح أو خطأ", match: "صِل", fill: "أكمل", mock: "الاختبار التجريبي"};
  var ENG = {read: "Reading", idea: "Main idea", vocab: "Vocabulary", gram: "Grammar", write: "Letter", test: "Practice test"};
  var ENF = {vocab: "Vocabulary, Unit 6", jump: "Everybody Jump", pyr: "The Puzzle of the Pyramids", struct: "Text structure", verb: "Verbs 8.2–8.4", test: "Practice test"};   /* english/finals-t1 */
  var AR = {a1: "همزتا الوصل والقطع", a2: "الهمزة المتوسطة", a3: "الهمزة المتطرفة", a4: "كان وأخواتها", dict: "قطعة الإملاء", mock: "الاختبار التجريبي"};
  var SCI = {l2: "Structure and Support", l3: "Energy and Waste", l4: "Moving Materials", l5: "Control and Information", test: "Practice test"};
  var SCF = {c2: "Cell Structure", r1: "Inheritance", r2: "Types of Reproduction", r3: "Animals", r4: "Plants", test: "Practice test"};   /* science/finals-t1 */
  var VLB = {l81: "8.1 Verbs", l82: "8.2 Regular verbs", l83: "8.3 Irregular verbs", l84: "8.4 Tenses", lvb: "Verbals", ltest: "Best replacement", test: "Final check"};   /* english/verbs-lab */
  var PLB = {la: "Particles on the move", lb: "Kinetic energy", lc: "Expansion and temperature", ld: "Solids, liquids and gases", le: "How much energy?", lf: "Real life", test: "Final check"};   /* science/particles-lab */
  var ARF = {a1: "المدح والذم", a2: "الإغراء والتحذير", a5: "إنّ وأخواتها", a6: "اسم الفاعل واسم المفعول", a7: "اسم الآلة", a8: "اختبار الوحدة الأولى", mock: "الاختبار التجريبي"};   /* arabic/finals-t1 */
  var WHZ = {c: "Cells & Life", d: "Digestion, Energy & Waste", r: "Blood & Breathing", m: "Support, Movement & Control", g: "Reproduction & Genetics",
             p: "Plants", e: "Energy & Heat", w: "Weather, Climate & Oceans", n: "Environment & Resources", final: "Grand Final test"};   /* science/whizz */
  var WSP = {sim: "Simulator 17/20", blitz: "Lightning 60: 18", buzz: "Buzz In 10/12", spell: "Speed Spelling 10/12", map: "120 terms fast"};   /* science/whizz/speed */
  var SOC = {so1: "قبل الدولة السعودية الأولى", so2: "تأسيس الدولة", so3: "أئمة الدولة", mock: "الاختبار التجريبي"};
  var TUT = {read: "Reading", idea: "Main idea", vocab: "Vocabulary", gram: "Grammar", write: "Letter", test: "Practice test"};   /* english/tutor: units understood, a test at 80% */
  var WQ4 = ["Courtroom", "Fan Stage", "Storm Coast", "Castle of Kings", "Explorer Lab"];   /* the lands of vocabulary/unit-04, saved by index */
  function wq4(v) {
    var out = [];
    WQ4.forEach(function (n, i) { var L = v && v.lands && v.lands[i]; if (L && L.stars >= 3) out.push(["wq4-c" + (i + 1), "كلمات الوحدة 4: " + n]); });
    if (v && Array.isArray(v.attempts) && v.attempts.some(function (a) { return a && a.kind === "final" && a.pct >= 80; })) out.push(["wq4-final", "كلمات الوحدة 4: التحدي النهائي"]);
    return out;
  }
  var VQ4 = {m1: "Meanings", m2: "Right Word", m3: "Synonyms & Antonyms", m4: "Completing the Sentence", boss: "Final Boss"};   /* vocabulary/unit-04-missions */
  var SP6 = {d1: "Day 1 (words 1–7)", d2: "Day 2 (words 8–14)", d3: "Day 3 (words 15–20)", test: "Full dictation 18/20"};   /* vocabulary/unit-06-spelling */
  function vq4(v) {   /* nothing counts until missions 1, 2 and 3 are all passed; then each passed mission is a part */
    var m = v && v.missions, ok = function (id) { return !!(m && m[id] && m[id].passed); };
    if (!(ok("m1") && ok("m2") && ok("m3"))) return [];
    return Object.keys(VQ4).filter(ok).map(function (id) { return ["vq4-" + id, "مهمات الوحدة 4: " + VQ4[id]]; });
  }
  var EMQ2 = {g: {m1: "Nouns", m2: "Pronouns", m3: "Subject & Object Pronouns", m4: "Fix the Errors", boss: "Final Boss"},
              r: {m1: "Key Details", m2: "Words from the Text", m3: "Central & Main Idea", m4: "Main Idea Practice", boss: "Final Boss"},
              w: {m1: "Parts of a Letter", m2: "Commas & Capitals", m3: "Friendly Language & Details", m4: "Plan & Organize", boss: "Letter Workshop"}};   /* english/missions */
  var EMQ2_T = {g: "مهمات القواعد: ", r: "مهمات القراءة: ", w: "مهمات الرسالة: "};
  function emq2(v) {   /* per track: nothing counts until its missions 1, 2 and 3 are all passed; then each passed mission is a part */
    var out = [];
    ["g", "r", "w"].forEach(function (t) {
      var m = v && v.missions && v.missions[t], ok = function (id) { return !!(m && m[id] && m[id].passed); };
      if (!(ok("m1") && ok("m2") && ok("m3"))) return;
      Object.keys(EMQ2[t]).filter(ok).forEach(function (id) { out.push(["em-" + t + "-" + id, EMQ2_T[t] + EMQ2[t][id]]); });
    });
    return out;
  }
  var SCQ2 = {m1: "Lesson 2: Structure and Support", m2: "Lesson 3: Energy and Waste", m3: "Lesson 4: Moving Materials", m4: "Lesson 5: Control and Information", boss: "Final Boss"};   /* science/missions */
  function scq2(v) {   /* nothing counts until missions 1, 2 and 3 are all passed; then each passed mission is a part */
    var m = v && v.missions && v.missions.s, ok = function (id) { return !!(m && m[id] && m[id].passed); };
    if (!(ok("m1") && ok("m2") && ok("m3"))) return [];
    return Object.keys(SCQ2).filter(ok).map(function (id) { return ["scm-" + id, "مهمات العلوم: " + SCQ2[id]]; });
  }
  var SOURCES = [
    {key: "islamic-g6-quiz2-v1", page: "islamic/quiz-2/index.html", title: "الإسلامية: الاختبار القصير 2", rule: "80% أو أكثر في جولة كاملة، أو 12 من 15 في الاختبار التجريبي",
     all: Object.keys(ISL).map(function (m) { return ["isl-" + m, "الإسلامية: " + ISL[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return ISL[m]; }).map(function (m) { return ["isl-" + m, "الإسلامية: " + ISL[m]]; }); }},
    {key: "english-g6-quiz2-v1", page: "english/quiz-2/index.html", title: "الإنجليزي: الاختبار القصير 2", rule: "80% أو أكثر في جولة كاملة، أو 24 من 30 في الاختبار التجريبي",
     all: Object.keys(ENG).map(function (m) { return ["eng-" + m, "الإنجليزي: " + ENG[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return ENG[m]; }).map(function (m) { return ["eng-" + m, "الإنجليزي: " + ENG[m]]; }); }},
    {key: "english-g6-finals-t1-v1", page: "english/finals-t1/index.html", title: "الإنجليزي: مراجعة الاختبار النهائي", rule: "80% أو أكثر في جولة كاملة، أو 24 من 30 في الاختبار التجريبي",
     all: Object.keys(ENF).map(function (m) { return ["enf-" + m, "نهائي الإنجليزي: " + ENF[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return ENF[m]; }).map(function (m) { return ["enf-" + m, "نهائي الإنجليزي: " + ENF[m]]; }); }},
    {key: "english-g6-verbs-lab-v1", page: "english/verbs-lab/index.html", title: "الإنجليزي: مختبر الأفعال", rule: "80% أو أكثر في جولة الدرس، أو 20 من 25 في الاختبار الشامل",
     all: Object.keys(VLB).map(function (m) { return ["vlb-" + m, "مختبر الأفعال: " + VLB[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return VLB[m]; }).map(function (m) { return ["vlb-" + m, "مختبر الأفعال: " + VLB[m]]; }); }},
    {key: "english-g6-tutor-v1", page: "english/tutor/index.html", title: "معلّم الإنجليزي", rule: "كل مهارات الجزء مفهومة (5 صح ورا بعض)، أو 80% في الاختبار التجريبي",
     all: Object.keys(TUT).map(function (m) { return ["tut-" + m, "معلّم الإنجليزي: " + TUT[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return TUT[m]; }).map(function (m) { return ["tut-" + m, "معلّم الإنجليزي: " + TUT[m]]; }); }},
    {key: "wordquest-sadlier-unit4-v1", page: "vocabulary/unit-04/index.html", title: "الإنجليزي: كلمات الوحدة 4", rule: "3 نجوم في تحدي الأرض، أو 80% في التحدي النهائي",
     all: WQ4.map(function (n, i) { return ["wq4-c" + (i + 1), "كلمات الوحدة 4: " + n]; }).concat([["wq4-final", "كلمات الوحدة 4: التحدي النهائي"]]),
     parts: wq4},
    {key: "vocabquest-sadlier-unit4-v1", page: "vocabulary/unit-04-missions/index.html", title: "الإنجليزي: مهمات كلمات الوحدة 4", rule: "ما يُحسب شيء قبل اجتياز المهمات 1 و2 و3 (80%)، بعدها كل مهمة مجتازة جزء (والزعيم الأخير 85%)",
     all: Object.keys(VQ4).map(function (id) { return ["vq4-" + id, "مهمات الوحدة 4: " + VQ4[id]]; }),
     parts: vq4},
    {key: "spelling-sadlier-unit6-v1", page: "vocabulary/unit-06-spelling/index.html", title: "الإنجليزي: إملاء كلمات الوحدة 6", rule: "كل يوم يخلّص خطواته الأربع (التعلّم والمعاني والإملاء والكتابة على الورق) جزء، والإملاء الكامل 18 من 20 أو أكثر صح من أول مرة جزء",
     all: Object.keys(SP6).map(function (id) { return ["sp6-" + id, "إملاء الوحدة 6: " + SP6[id]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return SP6[m]; }).map(function (m) { return ["sp6-" + m, "إملاء الوحدة 6: " + SP6[m]]; }); }},
    {key: "english-missions-quiz2-v1", page: "english/missions/index.html", title: "الإنجليزي: مهمات القواعد والقراءة والرسالة", rule: "لكل قسم: ما يُحسب شيء قبل اجتياز المهمات 1 و2 و3 (80%)، بعدها كل مهمة مجتازة جزء (والزعيم الأخير 85%)",
     all: ["g", "r", "w"].reduce(function (a, t) { return a.concat(Object.keys(EMQ2[t]).map(function (id) { return ["em-" + t + "-" + id, EMQ2_T[t] + EMQ2[t][id]]; })); }, []),
     parts: emq2},
    {key: "science-missions-quiz2-v1", page: "science/missions/index.html", title: "العلوم: مهمات الاختبار القصير 2", rule: "ما يُحسب شيء قبل اجتياز المهمات 1 و2 و3 (80%)، بعدها كل مهمة مجتازة جزء (والزعيم الأخير 85%)",
     all: Object.keys(SCQ2).map(function (id) { return ["scm-" + id, "مهمات العلوم: " + SCQ2[id]]; }),
     parts: scq2},
    {key: "arabic-g6-quiz2-v1", page: "arabic/quiz-2/index.html", title: "لغتي: الاختبار القصير 2", rule: "80% أو أكثر في جولة كاملة، أو 16 من 20 في الاختبار التجريبي، أو قطعة الإملاء بلا خطأ",
     all: Object.keys(AR).map(function (m) { return ["ar-" + m, "لغتي: " + AR[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return AR[m]; }).map(function (m) { return ["ar-" + m, "لغتي: " + AR[m]]; }); }},
    {key: "arabic-g6-finals-t1-v1", page: "arabic/finals-t1/index.html", title: "لغتي: مراجعة الاختبار النهائي", rule: "80% أو أكثر في جولة كاملة، أو 24 من 30 في الاختبار التجريبي",
     all: Object.keys(ARF).map(function (m) { return ["arf-" + m, "نهائي لغتي: " + ARF[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return ARF[m]; }).map(function (m) { return ["arf-" + m, "نهائي لغتي: " + ARF[m]]; }); }},
    {key: "science-g6-quiz2-v1", page: "science/quiz-2/index.html", title: "العلوم: الاختبار القصير 2", rule: "80% أو أكثر في جولة كاملة، أو 24 من 30 في الاختبار التجريبي",
     all: Object.keys(SCI).map(function (m) { return ["sci-" + m, "العلوم: " + SCI[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return SCI[m]; }).map(function (m) { return ["sci-" + m, "العلوم: " + SCI[m]]; }); }},
    {key: "science-g6-finals-t1-v1", page: "science/finals-t1/index.html", title: "العلوم: مراجعة الاختبار النهائي", rule: "80% أو أكثر في جولة كاملة، أو 24 من 30 في الاختبار التجريبي",
     all: Object.keys(SCF).map(function (m) { return ["scf-" + m, "نهائي العلوم: " + SCF[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return SCF[m]; }).map(function (m) { return ["scf-" + m, "نهائي العلوم: " + SCF[m]]; }); }},
    {key: "science-g6-particles-lab-v1", page: "science/particles-lab/index.html", title: "العلوم: مختبر الجسيمات", rule: "80% أو أكثر في جولة الجزء، أو 16 من 20 في الاختبار الشامل",
     all: Object.keys(PLB).map(function (m) { return ["plb-" + m, "مختبر الجسيمات: " + PLB[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return PLB[m]; }).map(function (m) { return ["plb-" + m, "مختبر الجسيمات: " + PLB[m]]; }); }},
    {key: "science-g6-whizz-v1", page: "science/whizz/index.html", title: "العلوم: مسابقة Science Whizz", rule: "80% أو أكثر في اختبار الموضوع، أو في اختبار Grand Final",
     all: Object.keys(WHZ).map(function (m) { return ["whz-" + m, "Science Whizz: " + WHZ[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return WHZ[m]; }).map(function (m) { return ["whz-" + m, "Science Whizz: " + WHZ[m]]; }); }},
    {key: "science-g6-whizz-speed-v1", page: "science/whizz/speed/index.html", title: "العلوم: تدريب السرعة للجولة 2 (Science Whizz)", rule: "17 من 20 في المحاكي، أو 18 في Lightning 60، أو 10 من 12 في Buzz In أو في التهجئة، أو 120 مصطلحًا سريعًا في الخريطة",
     all: Object.keys(WSP).map(function (m) { return ["wsp-" + m, "سرعة Whizz: " + WSP[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return WSP[m]; }).map(function (m) { return ["wsp-" + m, "سرعة Whizz: " + WSP[m]]; }); }},
    {key: "social-g6-quiz2-v1", page: "social/quiz-2/index.html", title: "الاجتماعيات: الاختبار القصير 2", rule: "80% أو أكثر في جولة كاملة أو في الاختبار التجريبي",
     all: Object.keys(SOC).map(function (m) { return ["soc-" + m, "الاجتماعيات: " + SOC[m]]; }),
     parts: function (v) { return keys(v && v.mastered).filter(function (m) { return SOC[m]; }).map(function (m) { return ["soc-" + m, "الاجتماعيات: " + SOC[m]]; }); }},
    {key: "numberline-envision-2-1-2-3-v1", page: "math/integers-rational/index.html", title: "رياضيات: الأعداد الصحيحة", rule: "3 نجوم في المنطقة، أو 80% في التحدي النهائي",
     zones: {z1: "Integer Island", z2: "Rational Road", z3: "Absolute Value Bridge"}, pre: "nll"},
    {key: "eqlab-envision-topic-4-v1", page: "math/equations/index.html", title: "رياضيات: المعادلات", rule: "3 نجوم في المنطقة، أو 80% في التحدي النهائي",
     zones: {z1: "Equal Signs", z2: "Solution Checker", z3: "Mental Math Solver", z4: "Story Equations", z5: "Balance Rules", z6: "Undo & Solve", z7: "Divide & Conquer"}, pre: "eq"},
    {key: "bebras-camp-g6-v1", page: "ict/bebras/index.html", title: "بيبراس: التفكير الحاسوبي", rule: "3 نجوم في المعسكر، أو 108 من 135 (80%) في الاختبار التجريبي",
     zones: {alg: "Robot Routes", pat: "Pattern Pond", log: "Logic Lodge", code: "Code Cabin", net: "River Network", sort: "Sorting Dam", plan: "Planning Port"}, pre: "bb", fin: "الاختبار التجريبي"},
    {key: "exprlab-envision-3-4-3-6-v1", page: "math/algebraic-expressions/index.html", title: "رياضيات: التعابير الجبرية", rule: "3 نجوم في المنطقة، أو 80% في التحدي النهائي",
     zones: {z1: "Word Workshop", z2: "Story Studio", z3: "Plug-In Station", z4: "Decimal Dock", z5: "Equivalence Engine", z6: "Like Terms Lab"}, pre: "xl"},
    {key: "factorlab-envision-3-2-3-3-v1", page: "math/factors-expressions/index.html", title: "رياضيات: العوامل والمضاعفات", rule: "3 نجوم في المنطقة، أو 80% في التحدي النهائي",
     zones: {z1: "Factor Finder", z2: "Multiple Mountain", z3: "Party Planner", z4: "Order Station", z5: "Expression Builder"}, pre: "fl"},
    {key: "powerlab-envision-3-1-v1", page: "math/exponents/index.html", title: "رياضيات: الأسس", rule: "3 نجوم في المنطقة، أو 80% في التحدي النهائي",
     zones: {z1: "Factor Factory", z2: "Power Plant", z3: "Fraction Falls", z4: "Ten Tower", z5: "Puzzle Peak"}, pre: "pl"},
    {key: "gridquest-envision-2-4-2-5-v1", page: "math/coordinate-plane/index.html", title: "رياضيات: المستوى الإحداثي", rule: "3 نجوم في المنطقة، أو 80% في التحدي النهائي",
     zones: {z1: "Grid City", z2: "Fraction Forest", z3: "Mirror Lake", z4: "Distance Dunes", z5: "Town Map"}, pre: "gq"},
    {key: "math-g6-finals-t1-v1", page: "math/finals-t1/index.html", title: "رياضيات: مراجعة الاختبار النهائي", rule: "3 نجوم في المنطقة، أو 80% في الاختبار التجريبي",
     zones: {z1: "Fraction Times", z2: "Fraction Flip", z3: "Inequality Writer", z4: "Inequality Solver", z5: "Decimal Divider"}, pre: "mf", fin: "الاختبار التجريبي"},
    {key: "monmon-ixl-coach-v1", page: "ixl/coach/index.html", title: "عيادة IXL", rule: "تنجح في اختبار الجاهزية",
     all: ["b54", "42p", "cqj", "pqq", "pf8"].map(function (s) { return ["coach-" + s, "عيادة IXL: " + s.toUpperCase()]; }),
     parts: function (v) { return keys(v && v.passed).map(function (s) { return ["coach-" + s, "عيادة IXL: " + s.toUpperCase()]; }); }}
  ];
  SOURCES.forEach(function (s) {
    if (!s.zones) return;
    s.parts = lab(s.pre, s.title, s.zones, s.fin);
    s.all = Object.keys(s.zones).map(function (z) { return [s.pre + "-" + z, s.title + ": " + s.zones[z]]; }).concat([[s.pre + "-final", s.title + ": " + (s.fin || "التحدي النهائي")]]);
  });
  var BY_KEY = {};
  SOURCES.forEach(function (s) { BY_KEY[s.key] = s; });

  /* ---------- the ledger ---------- */
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function num(v) { return typeof v === "number" && isFinite(v) && v > 0 ? v : 0; }
  function read() {
    var v = null;
    try { v = JSON.parse(store.getItem(KEY) || "null"); } catch (e) {}
    if (!isObj(v)) v = {};
    if (!isObj(v.earned)) v.earned = {};
    if (!isObj(v.used)) v.used = {};
    if (!isObj(v.best)) v.best = {};
    return v;
  }
  function write(v) { try { store.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function day() {
    try { return new Intl.DateTimeFormat("en-CA", {timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  var DEV = (function () {
    try {
      var f = JSON.parse(store.getItem("monmon-fx-v1") || "null");
      if (f && typeof f.dev === "string" && /^[a-z0-9]{6,12}$/.test(f.dev)) return f.dev;
      var d = store.getItem("monmon-arcade-dev");
      if (!d || !/^[a-z0-9]{6,12}$/.test(d)) { d = ("a" + Math.random().toString(36).slice(2) + "00000").slice(0, 9); store.setItem("monmon-arcade-dev", d); }
      return d;
    } catch (e) { return "anon00"; }
  })();
  function totals(L) {
    L = L || read();
    var parts = Object.keys(L.earned).length, bank = (GIFT + PER_PART * parts) * MIN, usedAll = 0, usedToday = 0, today = day();
    Object.keys(L.used).forEach(function (d) {
      var m = L.used[d];
      if (!isObj(m)) return;
      Object.keys(m).forEach(function (k) { var v = num(m[k]); usedAll += v; if (d === today) usedToday += v; });
    });
    var left = Math.max(0, bank - usedAll), todayLeft = Math.max(0, DAILY * MIN - usedToday);
    return {parts: parts, bank: bank, usedAll: usedAll, usedToday: usedToday, left: left, todayLeft: todayLeft,
      can: Math.min(left, todayLeft), open: Math.min(GAMES.length, 1 + parts), next: parts + 1 < GAMES.length ? GAMES[parts + 1] : null};
  }
  /* spend play time; returns what is left to play */
  function spend(ms) {
    ms = num(ms);
    var L = read(), d = day();
    if (ms) {
      if (!isObj(L.used[d])) L.used[d] = {};
      L.used[d][DEV] = num(L.used[d][DEV]) + Math.round(ms);
      write(L);
    }
    return totals(L).can;
  }
  function best(game, score) {
    var L = read();
    if (typeof score === "number" && isFinite(score) && score > num(L.best[game])) { L.best[game] = Math.round(score); write(L); }
    return num(L.best[game]);
  }
  /* what is mastered right now, from the saved progress, and whether it gave time */
  function catalog() {
    var L = read();
    return SOURCES.map(function (s) {
      var v = null;
      try { v = JSON.parse(store.getItem(s.key) || "null"); } catch (e) {}
      var done = {};
      s.parts(v).forEach(function (p) { done[p[0]] = 1; });
      return {key: s.key, page: s.page, title: s.title, rule: s.rule, parts: s.all.map(function (p) {
        return {id: p[0], name: p[1], earned: L.earned[p[0]] ? L.earned[p[0]].t : 0, mastered: !!done[p[0]]};
      })};
    });
  }

  /* ---------- a part newly mastered on this device ---------- */
  function earn(list) {
    var L = read(), before = totals(L).open, added = [];
    list.forEach(function (p) { if (!L.earned[p[0]]) { L.earned[p[0]] = {t: Date.now(), n: p[1]}; added.push(p); } });
    if (!added.length) return [];
    write(L);
    var t = totals(L);
    toast(added, t, t.open > before ? GAMES[t.open - 1] : null);
    try { window.dispatchEvent(new CustomEvent("monmon-arcade", {detail: {added: added, totals: t}})); } catch (e) {}
    return added;
  }
  window.addEventListener("monmon-saved", function (e) {
    var d = e.detail || {}, s = BY_KEY[d.key];
    if (!s) return;
    var had = {};
    s.parts(d.before).forEach(function (p) { had[p[0]] = 1; });
    var fresh = s.parts(d.after).filter(function (p) { return !had[p[0]]; });
    if (fresh.length) earn(fresh);
  });

  /* ---------- the note that time was earned ---------- */
  var styled = false;
  function sound() {
    try {
      if (window.MonmonRewards && MonmonRewards.sound && !MonmonRewards.sound()) return;
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      var ac = sound.ac || (sound.ac = new A()), t = ac.currentTime;
      [523, 659, 784, 1047].forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = "square"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.07); g.gain.exponentialRampToValueAtTime(0.06, t + i * 0.07 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.18);
        o.connect(g); g.connect(ac.destination); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.2);
      });
    } catch (e) {}
  }
  function toast(added, t, opened) {
    if (!document.body) return;
    if (!styled) {
      styled = true;
      var css = document.createElement("style");
      css.textContent = '.ar-toast{position:fixed;z-index:67;inset-inline:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:480px;margin-inline:auto;display:grid;gap:4px;padding:12px 14px;' +
        'background:linear-gradient(135deg,#2A1B6E,#5B2BB5);color:#fff;border:3px solid #14163A;border-radius:14px;box-shadow:4px 4px 0 #14163A;font:700 15px/1.45 "Tajawal","Segoe UI",system-ui,sans-serif;direction:rtl;' +
        'transform:translateY(140%) skewY(-2deg);transition:transform .45s cubic-bezier(.3,1.6,.5,1)}' +
        '.ar-toast.in{transform:none}.ar-toast b{font-size:18px;color:#FFD23F}.ar-toast a{color:#7CF0FF;font-weight:800}' +
        '.ar-toast button{position:absolute;inset-inline-end:8px;top:6px;border:0;background:none;color:#fff;font-size:20px;cursor:pointer;line-height:1}' +
        '@media (prefers-reduced-motion:reduce){.ar-toast{transition:none}}@media print{.ar-toast{display:none!important}}';
      document.head.appendChild(css);
    }
    var old = document.querySelector(".ar-toast"); if (old) old.remove();
    var el = document.createElement("div");
    el.className = "ar-toast"; el.setAttribute("role", "status"); el.lang = "ar";
    var mins = Math.floor(t.can / MIN);
    el.innerHTML = '<button type="button" aria-label="إغلاق">×</button><b>🎮 +' + (PER_PART * added.length) + ' دقائق لعب</b>' +
      '<span>أتقنت ' + added.map(function (p) { return "«" + p[1] + "»"; }).join(" و") + '.' + (opened ? ' وانفتحت لعبة جديدة: <b>' + opened.name + '</b>!' : "") + '</span>' +
      '<span>رصيدك الآن ' + Math.floor(t.left / MIN) + ' دقيقة' + (t.todayLeft < t.left ? ' (المسموح اليوم ' + mins + ')' : "") + '. <a href="' + root + 'arcade/index.html">افتح صالة الألعاب ←</a></span>';
    document.body.appendChild(el);
    el.querySelector("button").addEventListener("click", function () { el.remove(); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("in"); }); });
    sound();
    setTimeout(function () { if (el.isConnected) { el.classList.remove("in"); setTimeout(function () { el.remove(); }, 600); } }, 9000);
  }

  window.MonmonArcade = {
    key: KEY, games: GAMES, perPart: PER_PART, daily: DAILY, gift: GIFT, device: DEV,
    totals: function () { return totals(); }, spend: spend, best: best, catalog: catalog, day: day,
    sources: SOURCES.map(function (s) { return s.key; })
  };
})();
