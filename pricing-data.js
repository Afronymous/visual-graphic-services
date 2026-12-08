// Video editing packages. Change prices here only (RM, whole ringgit).
// Source of truth: KASTUDIO/PACKAGES.md (draft v3, 1 Dec 2026).
window.KA_PRICING = {
  // "open" = rush delivery can be picked. "busy" = rush hidden, page says the queue is full this week.
  slots: "open",
  tiers: {
    basic:    { name: "Basic",    revisions: 1, days: 7, includes: ["Clean cuts & pacing", "Background music", "Simple text & titles"] },
    standard: { name: "Standard", revisions: 3, days: 5, includes: ["Everything in Basic", "Colour grading", "Styled titles & transitions", "Subtitles in 1 language"], popular: true },
    premium:  { name: "Premium",  revisions: 5, days: 3, includes: ["Everything in Standard", "Motion graphics", "Sound design", "Subtitles in BM + EN", "Vertical Reels version", "Priority in our queue"] }
  },
  // material: unit "items" = photos/clips, "hours" = raw footage. null = no material limit.
  // extraMinute: RM per extra minute, or null = longer videos are quoted on WhatsApp.
  groups: [
    { id: "montage", code: "MONTAGE", name: "Montage & event", sample: "asia-pacific",
      types: ["Montage", "Raya", "Family day", "Farewell", "Retirement", "Award ceremony", "Event recap"],
      baseMin: 5, extraMinute: 25, material: { unit: "items", limit: 150 },
      price: { basic: 120, standard: 180, premium: 280 } },
    { id: "presentation", code: "PRESENT", name: "Presentation & explainer", sample: "exco-intro",
      types: ["Presentation", "Speech / pidato", "Assignment", "Educational", "Teaching video"],
      baseMin: 5, baseMinFor: { "Speech / pidato": 10 }, extraMinute: 25, material: { unit: "items", limit: 100 },
      price: { basic: 100, standard: 150, premium: 220 } },
    { id: "gimmick", code: "GIMMICK", name: "Gimmick & intro", sample: "bersara",
      types: ["Gimmick", "Teaser", "Countdown", "Launch", "Opening intro"],
      baseMin: 1, extraMinute: null, material: null,
      price: { basic: 100, standard: 150, premium: 250 } },
    { id: "corporate", code: "CORP", name: "Corporate & project", sample: "tnb-stomp",
      types: ["Company profile", "FYP / project video", "Safety briefing", "Product video"],
      baseMin: 5, extraMinute: 25, material: { unit: "hours", limit: 1 },
      price: { basic: 180, standard: 260, premium: 380 } },
    { id: "wedding", code: "WEDDING", name: "Wedding", sample: "wedding",
      types: ["Wedding highlight", "Engagement", "Akad / sanding highlight"],
      baseMin: 5, extraMinute: 25, material: { unit: "hours", limit: 2 },
      price: { basic: 200, standard: 300, premium: 450 } },
    { id: "story", code: "STORY", name: "Story & documentary", sample: "masjid",
      types: ["Narrative", "Storytelling", "Short film", "Documentary"],
      baseMin: 5, extraMinute: 25, material: { unit: "hours", limit: 2 },
      price: { basic: 220, standard: 320, premium: 480 } },
    { id: "ai", code: "AIANIM", name: "AI animation", sample: "naqiu-ai",
      types: ["AI animated story", "AI explainer", "AI visuals"],
      baseMin: 1, extraMinute: null, material: null,
      price: { basic: 180, standard: 280, premium: 450 } }
  ],
  materialStep: { items: 100, hours: 1, price: 30 },   // +RM30 per extra 100 photos/clips or per extra hour
  addons: [
    { id: "rev",      name: "Extra revision round", price: 30, qty: true },
    { id: "sub",      name: "Extra subtitle language", price: 20, qty: true },
    { id: "voice",    name: "AI voiceover", price: 40 },
    { id: "vertical", name: "Vertical Reels version", price: 40, includedIn: ["premium"] },
    { id: "files",    name: "Project / source files", price: 50 }
  ],
  rushPct: 50,
  bundle: { minVideos: 3, pct: 10 },
  depositPct: 50,
  reels: { single: 60, bundleQty: 5, bundlePrice: 250 }
};
