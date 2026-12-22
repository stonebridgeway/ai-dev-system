export const UI_UX_PRO_MAX_DOMAINS = Object.freeze([
  "style",
  "color",
  "chart",
  "landing",
  "product",
  "ux",
  "typography",
  "icons",
  "gsap",
  "react",
  "web",
  "google-fonts"
]);

export const UI_UX_PRO_MAX_STACKS = Object.freeze([
  "react",
  "nextjs",
  "vue",
  "svelte",
  "astro",
  "swiftui",
  "react-native",
  "flutter",
  "nuxtjs",
  "nuxt-ui",
  "html-tailwind",
  "shadcn",
  "jetpack-compose",
  "threejs",
  "angular",
  "laravel",
  "javafx",
  "wpf",
  "winui",
  "avalonia",
  "uno",
  "uwp"
]);

const domainSet = new Set(UI_UX_PRO_MAX_DOMAINS);
const stackSet = new Set(UI_UX_PRO_MAX_STACKS);
const FOOD_DELIVERY = /ресторан|доставк[а-яё]*\s+(?:готовой\s+)?ед(?:а|ы|у|ой|е)(?![а-яё])/iu;
const RUSSIAN_QUERY_HINTS = Object.freeze([
  [/доступн/iu, "accessibility"],
  [/фокус/iu, "focus"],
  [/клавиат/iu, "keyboard"],
  [/контраст/iu, "contrast"],
  [/(?:^|[^а-яё])форм(?:а|ы|у|е|ой|ам|ами|ах)?(?![а-яё])/iu, "form"],
  [/навигац/iu, "navigation"],
  [/кноп/iu, "button"],
  [/типограф/iu, "typography"],
  [/шрифт/iu, "font"],
  [/цвет/iu, "color"],
  [/палитр/iu, "palette"],
  [/график|диаграм/iu, "chart"],
  [/икон/iu, "icon"],
  [/анимац|движен/iu, "motion animation"],
  [/адаптив|отзывчив/iu, "responsive"],
  [/мобильн/iu, "mobile"],
  [/настольн|десктоп/iu, "desktop"],
  [/таблиц/iu, "table"],
  [/загрузк/iu, "loading"],
  [/пуст.*состоян/iu, "empty state"],
  [/ошибк/iu, "error state"],
  [/лендинг/iu, "landing page"],
  [/интернет.*магазин|электронн.*торгов/iu, "ecommerce"],
  [/маркетплейс/iu, "marketplace"],
  [/дашборд|панел.*аналит/iu, "analytics dashboard"],
  [/админ/iu, "admin dashboard"],
  [/портфолио/iu, "portfolio"],
  [/мобильн.*приложен/iu, "mobile app"],
  [/саас/iu, "SaaS"],
  [/финтех|финанс/iu, "fintech finance"],
  [/медицин|здоров/iu, "healthcare"],
  [/образован/iu, "education"],
  [/недвижим/iu, "real estate"],
  [FOOD_DELIVERY, "food restaurant"],
  [/аналитик/iu, "analytics"],
  [/безопасн/iu, "security"],
  [/корпоратив|предприяти/iu, "enterprise"],
  [/профессион/iu, "professional"],
  [/минимал/iu, "minimal"],
  [/премиум|премиаль|дорог|люкс/iu, "premium luxury"],
  [/современн/iu, "modern"],
  [/сдержан|спокойн/iu, "restrained"],
  [/ярк/iu, "vibrant"],
  [/темн/iu, "dark"],
  [/светл/iu, "light"],
  [/брутал/iu, "brutalist"],
  [/плотн/iu, "dense"],
  [/просторн/iu, "spacious"],
  [/конверси/iu, "conversion"]
]);

/**
 * Append English keyword hints to a Russian UI/UX query (accessibility, colour,
 * typography, motion, industry, aesthetic, …) so the downstream English-only
 * knowledge base retrieves. Non-Cyrillic queries pass through unchanged.
 *
 * @param {string} query - Raw query.
 * @returns {string} Possibly hint-expanded query.
 */
export function expandUiUxQuery(query) {
  if (!/[а-яё]/iu.test(query)) return query;
  const hints = [];
  for (const [pattern, keywords] of RUSSIAN_QUERY_HINTS) {
    if (pattern.test(query)) hints.push(keywords);
  }
  if (/логистик|доставк/iu.test(query) && !FOOD_DELIVERY.test(query)) hints.push("logistics delivery");
  return hints.length ? `${query} ${[...new Set(hints)].join(" ")}` : query;
}

// The catalogue indexes "form" and "feedback" as products in their own
// right. Only focus a transactional brief when *both* the physical shipment
// and a handoff action are present. Keep the original text in request.query.
function isDeliveryConfirmation(query) {
  const shipment = /\b(?:deliver(?:y|ies)|shipments?|parcels?|freight|cargo|couriers?|logistics)\b|(?:^|[^а-яё])(?:доставк|доставлен|груз|посылк|отправлени|курьер|логистик)/iu;
  const action = /\b(?:confirm(?:ation|ing|ed)?|hand[ -]?off|proof of delivery|assign(?:ment|ing)?|acceptance)\b|подтвер[дж]|передач|при[её]мк|назнач/iu;
  if (!shipment.test(query) || !action.test(query)) return false;
  if (FOOD_DELIVERY.test(query) || /\b(?:food|meals?|takeout|restaurant|pizza|newsletter|subscribe|survey|landing|software|continuous delivery)\b|рассылк|подписк|опрос|лендинг/iu.test(query)) return false;
  return !/\b(?:e-?mail|message|content)\s+delivery\b|доставк[а-яё]*\s+(?:электронн[а-яё]*\s+)?(?:письм|писем|сообщени|уведомлени)/iu.test(query);
}

function productSearchQuery(query) {
  return isDeliveryConfirmation(query) ? "logistics delivery status updates" : expandUiUxQuery(query);
}

/**
 * The helper only has marketing landing pages. For a delivery handoff, keep
 * its palette, typography, styles and dials, but give both representations
 * the same task-specific pattern and identify the local adaptation.
 */
export function adaptUiUxDesign(query, design, markdown) {
  if (!isDeliveryConfirmation(query) || design.category !== "Logistics/Delivery") return { design, markdown };
  const owner = /\b(?:owner|assignee|assign\w*)\b|ответствен|назнач/iu.test(query);
  const pattern = {
    name: owner ? "Delivery owner confirmation" : "Delivery handoff confirmation",
    sections: owner
      ? "Shipment and current status → Select responsible owner → Confirm assignment → Updated status"
      : "Shipment and current status → Review handoff details → Confirm delivery → Updated status",
    cta_placement: "One primary confirmation button after the required fields, in keyboard order.",
    color_strategy: "Pair status colors with text labels and keep the keyboard focus visible.",
    conversion: "Prevent duplicate submissions. Announce success or explain the error and preserve input for retry."
  };
  const avoid = ["Ambiguous shipment identity", "Duplicate confirmation", "Color-only feedback"];
  const section = [
    "### Pattern",
    "> AI Dev adaptation for a logistics workflow.",
    "- **Name:** " + pattern.name,
    "- **Sections:** " + pattern.sections,
    "- **CTA Placement:** " + pattern.cta_placement,
    "- **Color Strategy:** " + pattern.color_strategy,
    "- **Completion:** " + pattern.conversion
  ].join("\n");
  return {
    design: { ...design, pattern, anti_patterns: avoid.join(" + "), pattern_source: "AI Dev" },
    markdown: markdown
      .replace(/^### Pattern\r?\n(?:[^\n]*\n)*?(?=^### )/mu, section + "\n\n")
      .replace(/^### Avoid \(Anti-patterns\)\r?\n(?:- [^\n]*\n)+/mu, "### Avoid (Anti-patterns)\n- " + avoid.join("\n- ") + "\n")
  };
}

function boundedText(value, label, { required = true, maxLength } = {}) {
  if (value === undefined || value === null) {
    if (!required) return "";
    throw new Error(`${label} is required.`);
  }
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const normalized = value.replace(/\s+/gu, " ").trim();
  if (!normalized && required) {
    throw new Error(`${label} is required.`);
  }
  if (normalized.includes("\0")) {
    throw new Error(`${label} cannot contain a null byte.`);
  }
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be at most ${maxLength} characters.`);
  }
  return normalized;
}

function optionalEnum(value, label, allowed) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const normalized = value.trim().toLowerCase();
  if (!allowed.has(normalized)) {
    throw new Error(`Unsupported ${label}: ${value}`);
  }
  return normalized;
}

function clampedInteger(value, { fallback, min, max, label }) {
  if (value === undefined || value === null || value === "") return fallback;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    throw new Error(`${label} must be a number.`);
  }
  return Math.max(min, Math.min(Math.round(numeric), max));
}

/**
 * Validate and normalise arguments for a UI/UX knowledge query: bounded query
 * text, an optional `domain` **or** `stack` enum (not both), and `max_results`
 * clamped to 1–10. Throws on invalid input.
 *
 * @param {{ query: string, domain?: string, stack?: string, max_results?: number }} [input]
 * @returns {{ query: string, search_query: string, domain: string, stack: string, max_results: number }}
 */
export function normalizeUiUxKnowledgeInput({
  query,
  domain = "",
  stack = "",
  max_results = 3
} = {}) {
  const normalizedDomain = optionalEnum(domain, "domain", domainSet);
  const normalizedStack = optionalEnum(stack, "stack", stackSet);
  if (normalizedDomain && normalizedStack) {
    throw new Error("Choose either domain or stack, not both.");
  }
  const normalizedQuery = boundedText(query, "query", { maxLength: 500 });
  return {
    query: normalizedQuery,
    search_query: normalizedStack || (normalizedDomain && normalizedDomain !== "product")
      ? expandUiUxQuery(normalizedQuery)
      : productSearchQuery(normalizedQuery),
    domain: normalizedDomain,
    stack: normalizedStack,
    max_results: clampedInteger(max_results, {
      fallback: 3,
      min: 1,
      max: 10,
      label: "max_results"
    })
  };
}

/**
 * Validate and normalise arguments for a UI/UX design-system generation call:
 * bounded query and optional project name, plus `variance` / `motion` /
 * `density` clamped to 1–10 (or `null` when omitted). Throws on invalid input.
 *
 * @param {{ query: string, project_name?: string, variance?: number, motion?: number, density?: number }} [input]
 * @returns {{ query: string, search_query: string, project_name: string, variance: number | null, motion: number | null, density: number | null }}
 */
export function normalizeUiUxDesignInput({
  query,
  project_name = "",
  variance,
  motion,
  density
} = {}) {
  const normalizedQuery = boundedText(query, "query", { maxLength: 500 });
  return {
    query: normalizedQuery,
    search_query: isDeliveryConfirmation(normalizedQuery)
      ? productSearchQuery(normalizedQuery) + " accessible keyboard focus navigation"
      : expandUiUxQuery(normalizedQuery),
    project_name: boundedText(project_name, "project_name", {
      required: false,
      maxLength: 120
    }),
    variance: clampedInteger(variance, {
      fallback: null,
      min: 1,
      max: 10,
      label: "variance"
    }),
    motion: clampedInteger(motion, {
      fallback: null,
      min: 1,
      max: 10,
      label: "motion"
    }),
    density: clampedInteger(density, {
      fallback: null,
      min: 1,
      max: 10,
      label: "density"
    })
  };
}

/**
 * Build the CLI argv for a UI/UX knowledge query from raw input.
 *
 * @param {object} [input] - Raw knowledge-query input (see {@link normalizeUiUxKnowledgeInput}).
 * @returns {{ normalized: object, args: string[] }}
 */
export function buildUiUxKnowledgeArgs(input = {}) {
  const normalized = normalizeUiUxKnowledgeInput(input);
  const args = ["--json", "--max-results", String(normalized.max_results)];
  if (normalized.domain) args.push("--domain", normalized.domain);
  if (normalized.stack) args.push("--stack", normalized.stack);
  args.push("--", normalized.search_query);
  return { normalized, args };
}

function buildDesignArgs(input, format) {
  const normalized = normalizeUiUxDesignInput(input);
  const args = ["--design-system"];
  if (format === "json") args.push("--json");
  else args.push("--format", "markdown");
  if (normalized.project_name) {
    args.push("--project-name", normalized.project_name);
  }
  for (const name of ["variance", "motion", "density"]) {
    if (normalized[name] !== null) args.push(`--${name}`, String(normalized[name]));
  }
  args.push("--", normalized.search_query);
  return { normalized, args };
}

/**
 * Build the CLI argv for JSON design-system generation.
 *
 * @param {object} [input] - Raw design input (see {@link normalizeUiUxDesignInput}).
 * @returns {{ normalized: object, args: string[] }}
 */
export function buildUiUxDesignJsonArgs(input = {}) {
  return buildDesignArgs(input, "json");
}

/**
 * Build the CLI argv for Markdown design-system generation.
 *
 * @param {object} [input] - Raw design input (see {@link normalizeUiUxDesignInput}).
 * @returns {{ normalized: object, args: string[] }}
 */
export function buildUiUxDesignMarkdownArgs(input = {}) {
  return buildDesignArgs(input, "markdown");
}
