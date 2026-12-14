import { generateStructuredJson } from "@/lib/llm";
import type {
  CanonicalProductSpec,
  CardType,
  ClarificationQuestion,
  SearchInput,
} from "@/types/dealsense";

const CITY_PINCODE_MAP: Record<string, { pincode: string; city: string }> = {
  vellore: { pincode: "632014", city: "Vellore" },
  chennai: { pincode: "600001", city: "Chennai" },
  bengaluru: { pincode: "560001", city: "Bengaluru" },
  bangalore: { pincode: "560001", city: "Bengaluru" },
  mumbai: { pincode: "400001", city: "Mumbai" },
  delhi: { pincode: "110001", city: "New Delhi" },
  "new delhi": { pincode: "110001", city: "New Delhi" },
  hyderabad: { pincode: "500001", city: "Hyderabad" },
  pune: { pincode: "411001", city: "Pune" },
  kolkata: { pincode: "700001", city: "Kolkata" },
  ahmedabad: { pincode: "380001", city: "Ahmedabad" },
  jaipur: { pincode: "302001", city: "Jaipur" },
  coimbatore: { pincode: "641001", city: "Coimbatore" },
  noida: { pincode: "201301", city: "Noida" },
  gurugram: { pincode: "122001", city: "Gurugram" },
  gurgaon: { pincode: "122001", city: "Gurugram" },
};

const KNOWN_BANKS = [
  "HDFC",
  "ICICI",
  "SBI",
  "Axis",
  "Kotak",
  "OneCard",
  "IDFC First",
  "Yes Bank",
  "HSBC",
  "RBL",
  "IndusInd",
  "Federal",
  "AU Bank",
  "Amex",
];

const KNOWN_COLOURS = [
  "ultramarine",
  "teal",
  "pink",
  "navy",
  "icyblue",
  "icy blue",
  "silver shadow",
  "mint",
  "titanium black",
  "titanium gray",
  "titanium grey",
  "titanium silverblue",
  "titanium whitesilver",
  "desert titanium",
  "natural titanium",
  "white titanium",
  "black titanium",
  "midnight",
  "starlight",
  "space gray",
  "space grey",
  "space black",
  "sky blue",
  "black",
  "white",
  "blue",
  "silver",
  "gold",
  "green",
  "purple",
  "red",
  "graphite",
  "obsidian",
  "hazel",
  "porcelain",
  "emerald",
];

const KNOWN_BRANDS: Array<{ pattern: RegExp; brand: string }> = [
  { pattern: /\b(apple|iphone|macbook|ipad|airpods)\b/i, brand: "Apple" },
  { pattern: /\b(samsung|galaxy)\b/i, brand: "Samsung" },
  { pattern: /\b(oneplus)\b/i, brand: "OnePlus" },
  { pattern: /\b(google|pixel)\b/i, brand: "Google" },
  { pattern: /\b(xiaomi|redmi|poco)\b/i, brand: "Xiaomi" },
  { pattern: /\b(realme)\b/i, brand: "Realme" },
  { pattern: /\b(vivo|iqoo)\b/i, brand: "Vivo" },
  { pattern: /\b(oppo)\b/i, brand: "Oppo" },
  { pattern: /\b(nothing|cmf)\b/i, brand: "Nothing" },
  { pattern: /\b(motorola|moto)\b/i, brand: "Motorola" },
  { pattern: /\b(lenovo|thinkpad|ideapad|yoga|legion)\b/i, brand: "Lenovo" },
  { pattern: /\b(asus|rog|zenbook|vivobook|tuf)\b/i, brand: "ASUS" },
  { pattern: /\b(hp|pavilion|victus|envy|spectre|omen|elitebook)\b/i, brand: "HP" },
  { pattern: /\b(dell|inspiron|xps|latitude|vostro|alienware)\b/i, brand: "Dell" },
  { pattern: /\b(acer|nitro|predator|aspire|swift)\b/i, brand: "Acer" },
  { pattern: /\b(msi)\b/i, brand: "MSI" },
  { pattern: /\b(sony)\b/i, brand: "Sony" },
];

function parseCapacityFromText(raw: string): {
  ramGb: number | null;
  storageGb: number | null;
  storageLabel: string | null;
} {
  let ramGb: number | null = null;
  let storageGb: number | null = null;
  let storageLabel: string | null = null;

  // Explicit RAM mentions: "12GB RAM", "16 GB unified memory", "8/256", "12+256"
  const comboMatch = raw.match(/\b(4|6|8|12|16|18|24|32|36|48|64)\s*(?:gb)?\s*[\/+]\s*(64|128|256|512|1024|1\s*tb|2\s*tb)\b/i);
  if (comboMatch) {
    ramGb = Number(comboMatch[1]);
    const stRaw = comboMatch[2].toLowerCase().replace(/\s+/g, "");
    if (stRaw.includes("tb")) {
      const tb = Number.parseInt(stRaw, 10);
      storageGb = tb * 1024;
      storageLabel = `${tb} TB`;
    } else {
      storageGb = Number.parseInt(stRaw, 10);
      storageLabel = `${storageGb} GB`;
    }
    return { ramGb, storageGb, storageLabel };
  }

  const ramMatch = raw.match(
    /\b(4|6|8|12|16|18|24|32|36|48|64)\s*gb\s*(?:ram|memory|unified)\b/i
  );
  if (ramMatch) {
    ramGb = Number(ramMatch[1]);
  }

  const tbMatch = raw.match(/\b([124])\s*tb\b(?:\s*(?:ssd|storage|rom))?/i);
  if (tbMatch) {
    const tb = Number(tbMatch[1]);
    storageGb = tb * 1024;
    storageLabel = `${tb} TB`;
  }

  const gbMatches = [...raw.matchAll(/\b(\d{2,4})\s*gb\b/gi)].map((m) =>
    Number(m[1])
  );
  for (const val of gbMatches) {
    if (!storageGb && [64, 128, 256, 512, 1024].includes(val)) {
      storageGb = val;
      storageLabel = val === 1024 ? "1 TB" : `${val} GB`;
    } else if (!ramGb && [4, 6, 8, 12, 16, 18, 24, 32, 36, 48, 64].includes(val)) {
      ramGb = val;
    }
  }

  return { ramGb, storageGb, storageLabel };
}

function detectCategory(
  text: string
): "smartphone" | "laptop" | "tablet" | "audio" | "other" {
  const lower = text.toLowerCase();
  if (
    /\b(macbook|laptop|thinkpad|ideapad|zenbook|vivobook|xps|inspiron|pavilion|victus|omen|legion|rog|tuf|nitro|swift|chromebook|ultrabook)\b/i.test(
      lower
    )
  ) {
    return "laptop";
  }
  if (/\b(ipad|galaxy tab|tablet|pad)\b/i.test(lower)) {
    return "tablet";
  }
  if (/\b(airpods|buds|headphone|earphone|wh-1000|sony xm)\b/i.test(lower)) {
    return "audio";
  }
  if (
    /\b(iphone|galaxy\s*[szamf]\d*|oneplus|pixel|redmi|poco|xiaomi|realme|vivo|iqoo|oppo|nothing phone|motorola|smartphone|phone|5g)\b/i.test(
      lower
    )
  ) {
    return "smartphone";
  }
  return "other";
}

function cleanModelName(rawQuery: string): string {
  let cleaned = rawQuery;
  // Strip natural-language framing phrases
  cleaned = cleaned
    .replace(
      /\b(compare|find|check|search|best price for|best deal on|lowest price for|price of|buy|across all websites|across websites|all retailers|in india|with|using|offers?|card|credit|debit|under|below|budget|around)\b/gi,
      " "
    )
    .replace(/\b(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d+)?\b/gi, " ")
    .replace(/\b\d{6}\b/g, " ")
    .replace(/\b(4|6|8|12|16|18|24|32|36|48|64)\s*gb\s*(?:ram|memory)\b/gi, " ")
    .replace(/\b(64|128|256|512)\s*gb\b/gi, " ")
    .replace(/\b[124]\s*tb\b/gi, " ")
    .replace(/\b(4|6|8|12|16|18|24|32)\s*gb\b/gi, " ");

  for (const bank of KNOWN_BANKS) {
    cleaned = cleaned.replace(new RegExp(`\\b${bank}\\b`, "gi"), " ");
  }
  for (const city of Object.keys(CITY_PINCODE_MAP)) {
    cleaned = cleaned.replace(new RegExp(`\\bin\\s+${city}\\b|\\b${city}\\b`, "gi"), " ");
  }
  for (const colour of KNOWN_COLOURS) {
    cleaned = cleaned.replace(new RegExp(`\\b${colour}\\b`, "gi"), " ");
  }

  return cleaned.replace(/\s+/g, " ").trim() || rawQuery.trim();
}

function detectAmbiguity(
  spec: Omit<
    CanonicalProductSpec,
    "needs_clarification" | "clarification_questions" | "ambiguity_reasons"
  >
): {
  needs_clarification: boolean;
  clarification_questions: ClarificationQuestion[];
  ambiguity_reasons: string[];
} {
  const questions: ClarificationQuestion[] = [];
  const reasons: string[] = [];
  const modelLower = spec.model.toLowerCase();

  // Generic model without version (e.g. "iPhone", "MacBook Air", "MacBook Pro", "Galaxy S")
  if (/^(apple\s*)?iphone$/i.test(modelLower.trim())) {
    reasons.push("iPhone generation is not specified (e.g., iPhone 16 vs iPhone 15 vs iPhone 16 Pro).");
    questions.push({
      field: "model",
      question: "Which iPhone model would you like to compare?",
      options: ["iPhone 16", "iPhone 16 Plus", "iPhone 16 Pro", "iPhone 15"],
    });
  } else if (/^(apple\s*)?macbook\s*air$/i.test(modelLower.trim()) && !spec.processor) {
    reasons.push("MacBook Air chip generation (M2 / M3 / M4) is not specified.");
    questions.push({
      field: "model",
      question: "Which MacBook Air chip generation are you looking for?",
      options: ["MacBook Air M3 13-inch", "MacBook Air M4 13-inch", "MacBook Air M2 13-inch"],
    });
  } else if (/^(apple\s*)?macbook\s*pro$/i.test(modelLower.trim()) && !spec.processor) {
    reasons.push("MacBook Pro chip (M4 / M4 Pro / M3) and screen size are not specified.");
    questions.push({
      field: "model",
      question: "Which MacBook Pro configuration do you want?",
      options: ["MacBook Pro M4 14-inch", "MacBook Pro M4 Pro 14-inch", "MacBook Pro M3 14-inch"],
    });
  } else if (/^(samsung\s*)?galaxy\s*s\d{2}$/i.test(modelLower.trim()) && !/ultra|plus|\+|fe|edge/i.test(modelLower)) {
    // e.g. "Samsung Galaxy S25" is valid as base model, ONLY ask if storage is missing
  }

  // Missing storage on smartphones or laptops
  if (
    (spec.category === "smartphone" || spec.category === "laptop" || spec.category === "tablet") &&
    !spec.storage_gb
  ) {
    reasons.push("Storage capacity is not specified — prices differ significantly across 128 GB, 256 GB, and 512 GB variants.");
    questions.push({
      field: "storage",
      question: "Which storage capacity should DealSense match?",
      options:
        spec.category === "laptop"
          ? ["256 GB", "512 GB", "1 TB"]
          : ["128 GB", "256 GB", "512 GB"],
    });
  }

  // Missing RAM on laptops
  if (spec.category === "laptop" && !spec.ram_gb) {
    reasons.push("Laptop RAM capacity is not specified (e.g., 16 GB vs 8 GB / 24 GB).");
    questions.push({
      field: "ram",
      question: "Which RAM size should we compare?",
      options: ["8 GB", "16 GB", "24 GB", "32 GB"],
    });
  }

  return {
    needs_clarification: questions.length > 0,
    clarification_questions: questions,
    ambiguity_reasons: reasons,
  };
}

/**
 * Agent 1: Query Understanding Agent
 * Parses natural language + structured overrides into a CanonicalProductSpec.
 */
export async function runQueryUnderstandingAgent(
  input: SearchInput
): Promise<CanonicalProductSpec> {
  const rawQuery = input.query.trim();

  // Optional LLM structured extraction when GEMINI_API_KEY / OPENAI_API_KEY is available
  let llmParsed: {
    brand?: string | null;
    model?: string | null;
    category?: "smartphone" | "laptop" | "tablet" | "audio" | "other";
    ram_gb?: number | null;
    storage_gb?: number | null;
    colour?: string | null;
    processor?: string | null;
    screen_size?: string | null;
    pincode?: string | null;
    city?: string | null;
    bank?: string | null;
    card_type?: CardType | null;
    budget_inr?: number | null;
  } | null = null;

  llmParsed = await generateStructuredJson({
    systemInstruction:
      "You are DealSense's Query Understanding Agent for Indian e-commerce electronics (smartphones, laptops, tablets, audio). Extract exact gadget specifications without inventing missing specs. Return null for fields not mentioned.",
    prompt: `Extract structured product specifications from this user query: "${rawQuery}"`,
    responseJsonSchema: {
      type: "OBJECT",
      properties: {
        brand: { type: "STRING", nullable: true },
        model: { type: "STRING", nullable: true },
        category: {
          type: "STRING",
          enum: ["smartphone", "laptop", "tablet", "audio", "other"],
        },
        ram_gb: { type: "INTEGER", nullable: true },
        storage_gb: { type: "INTEGER", nullable: true },
        colour: { type: "STRING", nullable: true },
        processor: { type: "STRING", nullable: true },
        screen_size: { type: "STRING", nullable: true },
        pincode: { type: "STRING", nullable: true },
        city: { type: "STRING", nullable: true },
        bank: { type: "STRING", nullable: true },
        card_type: { type: "STRING", nullable: true },
        budget_inr: { type: "NUMBER", nullable: true },
      },
      required: ["model", "category"],
    },
  });

  // Deterministic parsing (always runs as baseline + merger)
  const cap = parseCapacityFromText(rawQuery);
  const lower = rawQuery.toLowerCase();

  let detectedBrand: string | null = llmParsed?.brand ?? null;
  if (!detectedBrand) {
    for (const b of KNOWN_BRANDS) {
      if (b.pattern.test(rawQuery)) {
        detectedBrand = b.brand;
        break;
      }
    }
  }

  let detectedColour: string | null =
    input.colour?.trim() || llmParsed?.colour || null;
  if (!detectedColour) {
    for (const c of KNOWN_COLOURS) {
      if (new RegExp(`\\b${c}\\b`, "i").test(rawQuery)) {
        detectedColour = c
          .split(" ")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
        break;
      }
    }
  }

  let detectedBank: string | null =
    input.bank?.trim() || llmParsed?.bank || null;
  if (!detectedBank) {
    for (const bank of KNOWN_BANKS) {
      if (new RegExp(`\\b${bank}\\b`, "i").test(rawQuery)) {
        detectedBank = bank;
        break;
      }
    }
  }

  let detectedCardType: CardType | null =
    input.card_type === "credit" || input.card_type === "debit"
      ? input.card_type
      : llmParsed?.card_type === "credit" || llmParsed?.card_type === "debit"
        ? llmParsed.card_type
        : null;
  if (!detectedCardType) {
    if (/\bcredit\s*card\b|\bcc\b/i.test(lower)) detectedCardType = "credit";
    else if (/\bdebit\s*card\b|\bdc\b/i.test(lower)) detectedCardType = "debit";
  }

  // Pincode resolution
  let pincode: string | null = input.pincode?.trim() || llmParsed?.pincode || null;
  let pincodeInferredCity: string | null = null;
  if (!pincode) {
    const pinMatch = rawQuery.match(/\b([1-9]\d{5})\b/);
    if (pinMatch) {
      pincode = pinMatch[1];
    } else {
      for (const [cityKey, info] of Object.entries(CITY_PINCODE_MAP)) {
        if (new RegExp(`\\b${cityKey}\\b`, "i").test(lower)) {
          pincode = info.pincode;
          pincodeInferredCity = info.city;
          break;
        }
      }
    }
  }

  // Budget extraction
  let budgetInr: number | null =
    typeof input.budget === "number" && input.budget > 0
      ? input.budget
      : llmParsed?.budget_inr ?? null;
  if (!budgetInr) {
    const budgetMatch = rawQuery.match(
      /(?:budget|under|below|around|max)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)\s*(k)?/i
    );
    if (budgetMatch) {
      const base = Number(budgetMatch[1].replace(/,/g, ""));
      if (Number.isFinite(base) && base > 0) {
        budgetInr = budgetMatch[2] ? base * 1000 : base;
      }
    }
  }

  // Override RAM and Storage from explicit form selectors
  let ramGb = cap.ramGb ?? llmParsed?.ram_gb ?? null;
  if (input.ram?.trim()) {
    const m = input.ram.match(/\d+/);
    if (m) ramGb = Number(m[0]);
  }

  let storageGb = cap.storageGb ?? llmParsed?.storage_gb ?? null;
  let storageLabel =
    storageGb === 1024
      ? "1 TB"
      : storageGb === 2048
        ? "2 TB"
        : storageGb
          ? `${storageGb} GB`
          : cap.storageLabel;
  if (input.storage?.trim()) {
    const st = input.storage.trim().toUpperCase();
    if (st.includes("TB")) {
      const n = Number.parseInt(st, 10);
      if (n > 0) {
        storageGb = n * 1024;
        storageLabel = `${n} TB`;
      }
    } else {
      const n = Number.parseInt(st, 10);
      if (n > 0) {
        storageGb = n;
        storageLabel = `${n} GB`;
      }
    }
  }

  const processorMatch = rawQuery.match(
    /\b(M[1-4](?:\s*(?:Pro|Max|Ultra))?|Snapdragon\s*\d+(?:\s*Gen\s*\d+|\s*Elite)?|Core\s*(?:Ultra\s*)?i?[3579](?:-\d+\w*)?|Ryzen\s*[3579](?:\s*\d+\w*)?)\b/i
  );
  const processor = llmParsed?.processor ?? (processorMatch ? processorMatch[1] : null);

  const screenMatch = rawQuery.match(/\b(1[1-7](?:\.\d+)?)\s*(?:inch|"|-inch)\b/i);
  const screenSize = llmParsed?.screen_size ?? (screenMatch ? `${screenMatch[1]}-inch` : null);

  const model =
    (llmParsed?.model && llmParsed.model.length >= 2 ? llmParsed.model : null) ??
    cleanModelName(rawQuery);
  const category = llmParsed?.category ?? detectCategory(`${detectedBrand ?? ""} ${model} ${rawQuery}`);

  const labelParts = [
    detectedBrand && !model.toLowerCase().includes(detectedBrand.toLowerCase())
      ? detectedBrand
      : null,
    model,
    processor && !model.toLowerCase().includes(processor.toLowerCase())
      ? processor
      : null,
    ramGb ? `${ramGb} GB RAM` : null,
    storageLabel ?? null,
    detectedColour ?? null,
  ].filter(Boolean);

  const canonicalLabel = labelParts.join(" · ");

  const searchTokens = [
    detectedBrand && !model.toLowerCase().includes(detectedBrand.toLowerCase())
      ? detectedBrand
      : null,
    model,
    processor && !model.toLowerCase().includes(processor.toLowerCase())
      ? processor
      : null,
    ramGb && category === "laptop" ? `${ramGb}GB` : null,
    storageLabel ? storageLabel.replace(/\s+/g, "") : null,
    detectedColour ?? null,
  ].filter(Boolean);

  const baseSpec = {
    raw_query: rawQuery,
    brand: detectedBrand,
    model,
    category,
    ram_gb: ramGb,
    storage_gb: storageGb,
    storage_label: storageLabel,
    colour: detectedColour,
    processor,
    screen_size: screenSize,
    condition: "new" as const,
    pincode,
    pincode_inferred_city: pincodeInferredCity,
    bank: detectedBank,
    card_type: detectedCardType,
    budget_inr: budgetInr,
    canonical_label: canonicalLabel || rawQuery,
    search_query_string: searchTokens.join(" ") || rawQuery,
  };

  const ambiguity = input.skip_clarification
    ? {
        needs_clarification: false,
        clarification_questions: [],
        ambiguity_reasons: [],
      }
    : detectAmbiguity(baseSpec);

  return {
    ...baseSpec,
    ...ambiguity,
  };
}
