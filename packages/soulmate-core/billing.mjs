/**
 * Multi-vendor cost estimation for the token ledger (v1).
 *
 * Why this exists: `usage.mjs` already records *how many* tokens each call spent, but not
 * *what model* spent them and not what they cost. On a machine that switches between
 * DeepSeek / Claude / GLM / Kimi / Qwen / OpenRouter all day, "今天用了 120 万 token" says
 * nothing about whether today cost ¥3 or ¥30 — the price gap between a flash model and an
 * opus-class model is two orders of magnitude.
 *
 * Design decisions:
 *
 *  - **Pricing is data, not code.** The built-in catalog is a small, clearly-dated table of
 *    public list prices. Every entry can be overridden from config without touching code,
 *    because vendor prices move far faster than this plugin ships.
 *  - **Never invent a price.** A model with no matching rule produces `null`, the row is
 *    flagged `priced: false`, and the UI counts it as 「未定价」 instead of silently costing
 *    zero. A zero that means "unknown" is the one number a cost meter must never show.
 *  - **Currency stays per-price.** CNY vendors and USD vendors are summed separately. There
 *    is no exchange-rate guess and no network call; the card prints each currency it has.
 *  - **Pure and dependency-free.** No fs, no clock, no config reads — `usage.mjs` and the
 *    tests both call it directly.
 */

/** The month the built-in prices were last checked. Shown in the UI so users know to re-check. */
export const BILLING_AS_OF = '2026-12';

/** Currencies the built-in catalog uses. */
export const BILLING_CURRENCIES = Object.freeze(['CNY', 'USD']);

/** Tokens are priced per million. */
const PER_MILLION = 1_000_000;

/**
 * Built-in list prices, per 1M tokens.
 *
 * **Which vendor, not which model name.** The same model id can be served by several
 * vendors at different prices — `deepseek-v4.1-flash` on Alibaba Cloud Model Studio is not
 * billed at DeepSeek's own rate. A rule therefore carries an optional `vendor`, resolved
 * from the provider's baseURL (see `vendorFromBaseUrl`), and a vendor-scoped rule only
 * matches when that vendor is *known*: an unconfirmed route stays unpriced rather than
 * silently borrowing someone else's price card.
 *
 * `pattern` is matched (case-insensitive) against `<provider>/<model>` and the bare model.
 * Order matters: the first match wins, so vendor rules come before vendor-less fallbacks.
 *
 * Peak pricing: when a rule has `peakWindows` + `offPeak`, the rates on the rule are the
 * PEAK rates and `offPeak` applies outside those windows. Windows are `[startHour, endHour)`
 * in `tzOffsetMinutes`; `weekdaysOnly` excludes Saturday/Sunday. Without a timestamp the
 * peak rate is used — the conservative direction for an estimate.
 *
 * `cacheRead` is the discounted cached-input rate; absent means the whole prompt bills at
 * `input`.
 *
 * Verified 2026-12 against:
 *  - 阿里云百炼计费说明（qwen3.8-flash / qwen3.8-max / qwen4-max / deepseek-v4.1-flash）
 *  - api-docs.deepseek.com/quick_start/pricing（deepseek-flash / deepseek-v4-pro）
 */
// Beijing time. State Council notices 国办发明电〔2025〕7号 and 〔2026〕10号.
// Weekends always use off-peak. Check newly announced dates when updating the catalog.
const cnBreaks = [
  [20260101, 20260103], [20260215, 20260223], [20260404, 20260406], [20260501, 20260505],
  [20260619, 20260621], [20260925, 20260927], [20261001, 20261007],
  [20270101, 20270103], [20270205, 20270213], [20270403, 20270405], [20270501, 20270505],
  [20270609, 20270609], [20270915, 20270915], [20271001, 20271007],
];
const deepseekSchedule = {
  vendor: 'deepseek', currency: 'CNY', peakWindows: [[9, 12], [14, 18]],
  tzOffsetMinutes: 480, weekdaysOnly: true, cnHolidays: true,
};

export const DEFAULT_PRICE_CATALOG = Object.freeze([
  // ---- Alibaba Cloud Model Studio / 百炼 (CNY) -----------------------------
  // The route the desktop profile actually uses is *.maas.aliyuncs.com, so these are the
  // rates that apply to its calls.
  { id: 'aliyun-deepseek-v41-flash', vendor: 'aliyun', pattern: 'deepseek-v4\\.1-flash', currency: 'CNY', input: 2, output: 8, offPeak: { input: 1, output: 4 }, peakWindows: [[8, 22]], tzOffsetMinutes: 480, label: '百炼 DeepSeek V4.1 Flash' },
  { id: 'aliyun-qwen38-flash', vendor: 'aliyun', pattern: 'qwen3\\.8-flash', currency: 'CNY', input: 0.8, output: 2.7, label: '百炼 Qwen3.8 Flash' },
  { id: 'aliyun-qwen38-max', vendor: 'aliyun', pattern: 'qwen3\\.8-max', currency: 'CNY', input: 12, output: 36, label: '百炼 Qwen3.8 Max' },
  { id: 'aliyun-qwen4-max', vendor: 'aliyun', pattern: 'qwen4-max', currency: 'CNY', input: 10, output: 30, label: '百炼 Qwen4 Max' },

  // https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ — RMB API reference rates.
  { ...deepseekSchedule, id: 'deepseek-v41-flash', pattern: '(^|/)deepseek-(v4(\\.1)?-)?flash(-1017|-1214|-vision-exp)?$',
    input: 2, output: 8, cacheRead: 0.04, offPeak: { input: 1, output: 4, cacheRead: 0.02 }, label: 'DeepSeek V4.1 Flash（官方）' },
  { ...deepseekSchedule, id: 'deepseek-v4-pro', pattern: '(^|/)deepseek-v4-pro(-0813)?$',
    input: 9, output: 27, cacheRead: 0.30, offPeak: { input: 4.5, output: 13.5, cacheRead: 0.15 }, label: 'DeepSeek V4 Pro（官方）' },

  // ---- Anthropic (USD) -----------------------------------------------------
  { id: 'claude-opus', pattern: 'claude.*opus', currency: 'USD', input: 15, output: 75, cacheRead: 1.5, label: 'Claude Opus' },
  { id: 'claude-sonnet', pattern: 'claude.*sonnet', currency: 'USD', input: 3, output: 15, cacheRead: 0.3, label: 'Claude Sonnet' },
  { id: 'claude-haiku', pattern: 'claude.*haiku', currency: 'USD', input: 0.8, output: 4, cacheRead: 0.08, label: 'Claude Haiku' },
  { id: 'claude-any', pattern: 'claude', currency: 'USD', input: 3, output: 15, label: 'Claude（通用）' },

  // ---- OpenAI (USD) --------------------------------------------------------
  { id: 'gpt-4o-mini', pattern: 'gpt-4o-mini', currency: 'USD', input: 0.15, output: 0.6, cacheRead: 0.075, label: 'GPT-4o mini' },
  { id: 'gpt-5', pattern: 'gpt-5', currency: 'USD', input: 1.25, output: 10, cacheRead: 0.125, label: 'GPT-5' },
  { id: 'gpt-4o', pattern: 'gpt-4o', currency: 'USD', input: 2.5, output: 10, cacheRead: 1.25, label: 'GPT-4o' },
  { id: 'openai-o', pattern: '(^|[/-])o[134]([-.]|$)', currency: 'USD', input: 1.1, output: 4.4, cacheRead: 0.275, label: 'OpenAI o 系列' },

  // ---- Google (USD) --------------------------------------------------------
  { id: 'gemini-pro', pattern: 'gemini.*pro', currency: 'USD', input: 1.25, output: 10, label: 'Gemini Pro' },
  { id: 'gemini-flash', pattern: 'gemini.*flash', currency: 'USD', input: 0.3, output: 2.5, label: 'Gemini Flash' },

  // ---- Zhipu / GLM (CNY) ---------------------------------------------------
  // Scoped to Zhipu's own endpoint. A GLM model resold by another cloud is that cloud's
  // price, so leaving it unpriced is more honest than borrowing Zhipu's card.
  { id: 'glm-flash', vendor: 'zhipu', pattern: 'glm-4[-.]?flash', currency: 'CNY', input: 0, output: 0, label: 'GLM Flash（免费）' },
  { id: 'glm-5.3-flash', vendor: 'zhipu', pattern: 'glm-5\\.3-flash', currency: 'USD', input: 0.15, output: 0.5, cacheRead: 0.03, label: 'GLM-5.3 Flash（Z.ai 官方）' },
  { id: 'glm-5.3', vendor: 'zhipu', pattern: 'glm-5\\.3', currency: 'USD', input: 1.4, output: 4.4, cacheRead: 0.26, label: 'GLM-5.3（Z.ai 官方）' },
  { id: 'glm-4', vendor: 'zhipu', pattern: 'glm-4', currency: 'CNY', input: 4, output: 16, label: 'GLM-4' },
  { id: 'glm-any', vendor: 'zhipu', pattern: '\\bglm-', currency: 'CNY', input: 4, output: 16, label: 'GLM（官方通用参考价）' },

  // ---- Moonshot / Kimi (CNY) ----------------------------------------------
  { id: 'kimi-k2', vendor: 'moonshot', pattern: 'kimi-k2', currency: 'CNY', input: 4, output: 16, label: 'Kimi K2' },
  { id: 'kimi-any', vendor: 'moonshot', pattern: 'kimi|moonshot', currency: 'CNY', input: 4, output: 16, label: 'Kimi / Moonshot（官方通用参考价）' },

  // ---- Qwen, Model Studio pay-as-you-go rates (CNY) -----------------------
  // The negative lookahead keeps image / audio / ASR / embedding SKUs off the text price:
  // pricing a multimodal model at the text rate would be wrong in the user's favour and
  // silently understate spend.
  { id: 'qwen-max', vendor: 'aliyun', pattern: 'qwen[\\d.-]*max', currency: 'CNY', input: 2.4, output: 9.6, label: '通义千问 Max' },
  { id: 'qwen-plus', vendor: 'aliyun', pattern: 'qwen[\\d.-]*plus', currency: 'CNY', input: 0.8, output: 2, label: '通义千问 Plus' },
  { id: 'qwen-turbo', vendor: 'aliyun', pattern: 'qwen[\\d.-]*turbo', currency: 'CNY', input: 0.3, output: 0.6, label: '通义千问 Turbo' },
  { id: 'qwen-text', vendor: 'aliyun', pattern: 'qwen(?![^ ]*(image|audio|asr|ocr|tts|embedding|realtime|vl))', currency: 'CNY', input: 0.8, output: 2, label: '通义千问（官方通用参考价）' },

  // ---- MiniMax (CNY) -------------------------------------------------------
  { id: 'minimax-m2', vendor: 'minimax', pattern: 'minimax-m2', currency: 'CNY', input: 2, output: 8, label: 'MiniMax M2' },
  { id: 'minimax-any', vendor: 'minimax', pattern: 'minimax', currency: 'CNY', input: 2, output: 8, label: 'MiniMax（官方通用参考价）' },

  // ---- Xiaomi MiMo (CNY) ---------------------------------------------------
  { id: 'mimo', vendor: 'xiaomi', pattern: 'mimo', currency: 'CNY', input: 1, output: 2, label: '小米 MiMo' },
]);

/**
 * Map a provider baseURL to the vendor whose price card applies.
 *
 * This is the part that keeps a model NAME from being mistaken for a price source: the
 * user's `qwen-token-plan` route is `token-plan.cn-beijing.maas.aliyuncs.com`, so its
 * `deepseek-v4.1-flash` calls are Alibaba Cloud's price, not DeepSeek's.
 *
 * Host suffix wins over everything else, so regional subdomains (cn-beijing, ap-southeast)
 * and gateway prefixes (`/compatible-mode/v1`) need no special cases.
 */
export const VENDOR_HOST_RULES = Object.freeze([
  { vendor: 'aliyun', test: /(^|\.)aliyuncs\.com$/i },
  { vendor: 'aliyun', test: /(^|\.)alibaba-cloud\.com$/i },
  { vendor: 'deepseek', test: /(^|\.)deepseek\.com$/i },
  { vendor: 'zhipu', test: /(^|\.)bigmodel\.cn$/i },
  { vendor: 'moonshot', test: /(^|\.)moonshot\.(cn|ai)$/i },
  { vendor: 'minimax', test: /(^|\.)minimax(i)?\.(com|cn|io)$/i },
  { vendor: 'volcengine', test: /(^|\.)volces\.com$/i },
  { vendor: 'anthropic', test: /(^|\.)anthropic\.com$/i },
  { vendor: 'openai', test: /(^|\.)openai\.com$/i },
  { vendor: 'openrouter', test: /(^|\.)openrouter\.ai$/i },
  { vendor: 'google', test: /(^|\.)googleapis\.com$/i },
  { vendor: 'xiaomi', test: /(^|\.)xiaomimimo\.com$/i },
  { vendor: 'siliconflow', test: /(^|\.)siliconflow\.(cn|com)$/i },
]);

/**
 * Resolve a baseURL (or bare host) to a vendor key. Returns `''` when unknown — callers
 * must treat that as "no vendor", never as a default.
 */
export function vendorFromBaseUrl(baseUrl) {
  const raw = str(baseUrl).trim();
  if (!raw) return '';
  let host = raw.toLowerCase();
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    // Not a URL; fall through and test the raw string as a host-shaped value.
  }
  for (const rule of VENDOR_HOST_RULES) {
    if (rule.test.test(host)) return rule.vendor;
  }
  return '';
}

const str = (v) => (v == null ? '' : String(v));
const num = (v, fallback = null) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : fallback);

/** Round a money amount to 6 decimals so floating error does not accumulate in sums. */
export function roundMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1e6) / 1e6;
}

/** Is this a usable price row (right shape, non-negative numbers)? */
export function isPriceEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const input = num(entry.input, null);
  const output = num(entry.output, null);
  if (input === null || output === null || input < 0 || output < 0) return false;
  const cacheRead = num(entry.cacheRead, null);
  if (cacheRead !== null && cacheRead < 0) return false;
  return Boolean(str(entry.pattern || entry.match).trim());
}

/**
 * Merge user overrides in front of the built-in catalog.
 *
 * Overrides are the *whole* rule, not a patch of a built-in row: a user who edits GLM's
 * price is expressing a fact about their account (promo pricing, negotiated rate), and
 * half-merging it with a public list price would produce a number nobody published.
 *
 * @param {object[]} [overrides]
 * @returns {{id:string, pattern:string, currency:string, input:number, output:number, cacheRead:number|null, label:string, source:'custom'|'builtin'}[]}
 */
export function buildCatalog(overrides = [], official) {
  const custom = (Array.isArray(overrides) ? overrides : [])
    .filter(isPriceEntry)
    .map((entry, index) => ({
      id: str(entry.id) || `custom-${index + 1}`,
      // An override without a vendor applies to any route that reaches its pattern.
      vendor: str(entry.vendor).toLowerCase(),
      pattern: str(entry.pattern || entry.match),
      currency: (str(entry.currency).toUpperCase() || 'CNY'),
      input: num(entry.input, 0),
      output: num(entry.output, 0),
      cacheRead: num(entry.cacheRead, null),
      offPeak: entry.offPeak && typeof entry.offPeak === 'object'
        ? {
            input: num(entry.offPeak.input, num(entry.input, 0)),
            output: num(entry.offPeak.output, num(entry.output, 0)),
            cacheRead: num(entry.offPeak.cacheRead, num(entry.cacheRead, null)),
          }
        : null,
      peakWindows: normalizePeakWindows(entry.peakWindows),
      tzOffsetMinutes: num(entry.tzOffsetMinutes, 480),
      weekdaysOnly: entry.weekdaysOnly === true,
      cnHolidays: entry.cnHolidays===true, holidays:official?.holidays,
      label: str(entry.label) || str(entry.pattern || entry.match),
      source: 'custom',
    }));
  const builtin = DEFAULT_PRICE_CATALOG.map((entry) => ({
    ...entry,
    vendor: entry.vendor ?? '',
    cacheRead: entry.cacheRead ?? null,
    offPeak: entry.offPeak ?? null,
    peakWindows: normalizePeakWindows(entry.peakWindows),
    tzOffsetMinutes: entry.tzOffsetMinutes ?? 480,
    weekdaysOnly: entry.weekdaysOnly === true,
    source: 'builtin',
  }));
  for (const rule of builtin) {
    if (!rule.cnHolidays || !official) continue;
    rule.holidays = official.holidays;
    rule.history = official.history;
    const rates = official.rates;
    if (!rates) continue;
    const model = rule.id === 'deepseek-v41-flash' ? rates.flash : rates.pro;
    rule.peakWindows = rates.peakWindows;
    rule.input = model.input;
    rule.output = model.output;
    rule.cacheRead = model.cacheRead;
    rule.offPeak = model.offPeak;
  }
  return [...custom, ...builtin];
}

/** Keep only well-formed `[start, end)` hour pairs. */
function normalizePeakWindows(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((w) => Array.isArray(w) && w.length === 2 && Number.isFinite(Number(w[0])) && Number.isFinite(Number(w[1])))
    .map(([start, end]) => [Math.max(0, Math.min(24, Number(start))), Math.max(0, Math.min(24, Number(end)))]);
}

/**
 * Match one rule against a route.
 *
 * The pattern is tried against `provider/model` first and then the bare model, so a gateway
 * id (`openrouter/anthropic/claude-sonnet-4`) still hits the Claude rule.
 *
 * A rule that names a vendor only matches when the resolved vendor is *that* vendor. When
 * the vendor could not be resolved, a vendor-scoped rule declines — pricing an unknown route
 * off someone else's card is exactly the mistake this scoping exists to prevent.
 */
export function matchPriceRule(rule, { provider, model, vendor } = {}) {
  const pattern = str(rule?.pattern).trim();
  if (!pattern) return false;
  const ruleVendor = str(rule?.vendor).trim().toLowerCase();
  if (ruleVendor) {
    if (ruleVendor !== str(vendor).trim().toLowerCase()) return false;
  }
  const prov = str(provider).trim();
  const mod = str(model).trim();
  if (!mod) return false;
  let re;
  try {
    re = new RegExp(pattern, 'i');
  } catch {
    return false;
  }
  return re.test(prov ? `${prov}/${mod}` : mod) || re.test(mod);
}

/** Is `atMs` inside any of the rule's peak windows (in the rule's own timezone)? */
export function isPeakAt(rule, atMs) {
  const windows = Array.isArray(rule?.peakWindows) ? rule.peakWindows : [];
  if (!windows.length) return false;
  if (atMs == null || !Number.isFinite(Number(atMs))) return true; // unknown clock → assume peak (conservative)
  const offset = Number(rule.tzOffsetMinutes ?? 480);
  const d = new Date(Number(atMs) + offset * 60_000);
  if (rule.weekdaysOnly) {
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) return false;
  }
  if (rule.cnHolidays) {
    const key = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    if ((rule.holidays?.[d.getUTCFullYear()] ?? cnBreaks).some(([start, end]) => key >= start && key <= end)) return false;
  }
  const hour = d.getUTCHours() + d.getUTCMinutes() / 60;
  return windows.some(([start, end]) => (start <= end ? hour >= start && hour < end : hour >= start || hour < end));
}

/** The rates in force at `atMs` for one rule. */
function ratesAt(rule, atMs, forcePeak) {
  const past = Number.isFinite(atMs) && rule.history?.find(v => atMs < v.until);
  if (past) {
    const model = rule.id === 'deepseek-v41-flash' ? past.rates.flash : past.rates.pro;
    rule = { ...rule, input: model.input, output: model.output, cacheRead: model.cacheRead,
      offPeak: model.offPeak, peakWindows: past.rates.peakWindows };
  }
  const off = rule.offPeak;
  const windows = Array.isArray(rule.peakWindows) ? rule.peakWindows : [];
  if (!off || !windows.length) {
    return { input: rule.input, output: rule.output, cacheRead: rule.cacheRead ?? null, peak: false };
  }
  const peak = forcePeak || isPeakAt(rule, atMs);
  const src = peak ? rule : off;
  return {
    input: num(src.input, rule.input),
    output: num(src.output, rule.output),
    cacheRead: num(src.cacheRead, null),
    peak,
  };
}

/**
 * Resolve the price for one model call.
 *
 * @param {{provider?:string, model?:string, vendor?:string}} route
 * @param {{overrides?:object[], catalog?:object[], atMs?:number}} [options]
 * @returns {null | {id:string, currency:string, input:number, output:number, cacheRead:number|null, label:string, source:string, vendor:string, peak:boolean}}
 */
export function resolvePrice(route = {}, options = {}) {
  const catalog = Array.isArray(options.catalog) ? options.catalog : buildCatalog(options.overrides, options.official);
  const model = str(route.model).trim();
  if (!model) return null;
  const atMs = Number.isFinite(Number(options.atMs)) ? Number(options.atMs) : null;
  for (const rule of catalog) {
    if (!matchPriceRule(rule, route)) continue;
    const rates = ratesAt(rule, atMs, options.forcePeak);
    return {
      id: rule.id,
      currency: rule.currency,
      input: rates.input,
      output: rates.output,
      cacheRead: rates.cacheRead,
      label: rule.label,
      source: rule.source,
      vendor: rule.vendor || '',
      peak: rates.peak,
    };
  }
  return null;
}

// Some hosts only return total_tokens. No rate can be applied without the split.
export function lacksTokenSplit(row) {
  return Number(row.totalTokens) > 0 && !(Number(row.promptTokens) > 0 || Number(row.completionTokens) > 0);
}

/**
 * Price one call.
 *
 * Cached input is cheaper when the vendor publishes a cache-read rate; the remainder of the
 * prompt is billed at the normal input rate. When the host reports no cache split, the whole
 * prompt is input — which is the conservative direction for a spend estimate.
 *
 * @param {{promptTokens?:number, completionTokens?:number, cacheHitTokens?:number}} usage
 * @param {object|null} price result of `resolvePrice`
 * @returns {null | {currency:string, amount:number, inputAmount:number, outputAmount:number, priceId:string}}
 */
export function computeCost(usage = {}, price = null) {
  if (!price || lacksTokenSplit(usage)) return null;
  const promptTokens = Math.max(0, Math.floor(num(usage.promptTokens, 0) || 0));
  const completionTokens = Math.max(0, Math.floor(num(usage.completionTokens, 0) || 0));
  const cacheHitTokens = Math.min(promptTokens, Math.max(0, Math.floor(num(usage.cacheHitTokens, 0) || 0)));
  const uncached = Math.max(0, promptTokens - cacheHitTokens);
  const cacheRate = price.cacheRead === null || price.cacheRead === undefined ? price.input : price.cacheRead;

  const inputAmount = (uncached * price.input + cacheHitTokens * cacheRate) / PER_MILLION;
  const outputAmount = (completionTokens * price.output) / PER_MILLION;
  return {
    currency: price.currency,
    amount: roundMoney(inputAmount + outputAmount),
    inputAmount: roundMoney(inputAmount),
    outputAmount: roundMoney(outputAmount),
    priceId: price.id,
  };
}

/** True for a usable cost object produced by `computeCost`. */
export function isCost(value) {
  return Boolean(value && typeof value === 'object' && BILLING_CURRENCIES.includes(str(value.currency)) && Number.isFinite(Number(value.amount)));
}

/** Add a cost object into a `{ CNY: n, USD: n }` accumulator (in place, returns it). */
export function addCost(into, cost) {
  const totals = into && typeof into === 'object' ? into : {};
  if (!isCost(cost)) return totals;
  const currency = str(cost.currency);
  totals[currency] = roundMoney((Number(totals[currency]) || 0) + Number(cost.amount));
  return totals;
}

/** True when a totals object carries at least one non-zero amount. */
export function hasMoney(totals) {
  if (!totals || typeof totals !== 'object') return false;
  return Object.values(totals).some((v) => Math.abs(Number(v) || 0) >= 0.0000005);
}

// Use the original call time for peak pricing. A deleted override must not leave its
// stale amount behind. Only rows without a model can rely on their saved amount.
export function repriceRow(row, { catalog, overrides, official, vendorOf } = {}) {
  if (!row || row.blocked) return row;
  const vendor = str(row.vendor) || (row.provider && vendorOf ? str(vendorOf(row.provider)) : '');
  const price = row.model && row.model !== 'unknown'
    ? resolvePrice({ ...row, vendor }, { catalog, overrides, official, atMs: Date.parse(row.at) }) : null;
  const cost = !row.model && !lacksTokenSplit(row) && isCost(row.cost)
    ? row.cost : computeCost(row, price);
  const hit = Math.min(row.promptTokens || 0, row.cacheHitTokens || 0);
  const cacheSavings = price && cost && price.cacheRead != null
    ? Math.max(0, hit * (price.input - price.cacheRead) / PER_MILLION) : 0;
  const high = price && !price.peak && cost ? resolvePrice({ ...row, vendor }, { catalog, overrides, official, atMs: Date.parse(row.at), forcePeak:true }) : null;
  const offSavings = high?.peak ? Math.max(0, computeCost(row,high).amount-cost.amount) : 0;
  return { ...row, vendor, cost, cacheSavings, offSavings, priced: isCost(cost) };
}

/**
 * Aggregate ledger rows into the shapes the card and the settings panel draw.
 *
 * Rows are re-priced at read time from `model`/`provider` against the current catalog
 * (overrides included), so correcting a price in settings immediately re-costs history
 * instead of only future calls. Rows with no model — written before the route was recorded —
 * fall back to the `cost` stored in the ledger when they have one.
 *
 * Blocked rows are excluded from money (they never called a model); rows that cannot be
 * priced are counted in `unpricedCalls` so the UI can be honest about coverage.
 *
 * @param {object[]} rows usage ledger rows (already date-filtered or not)
 * @param {{sinceMs?:number, untilMs?:number, provider?:string, model?:string, overrides?:object[], catalog?:object[]}} [options]
 */
export function aggregateBilling(rows, options = {}) {
  const sinceMs = Number.isFinite(Number(options.sinceMs)) ? Number(options.sinceMs) : -Infinity;
  const untilMs = Number.isFinite(Number(options.untilMs)) ? Number(options.untilMs) : Infinity;
  const wantProvider = str(options.provider);
  const wantModel = str(options.model);
  const catalog = Array.isArray(options.catalog) ? options.catalog : buildCatalog(options.overrides || [], options.official);

  const totals = {};
  const byProvider = new Map();
  const byModel = new Map();
  const byKind = new Map();
  const byDay = new Map();
  let calls = 0;
  let pricedCalls = 0;
  let unpricedCalls = 0;
  let unpricedTokens = 0;
  let estimatedCalls = 0;
  let totalTokens = 0;

  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object' || row.blocked) continue;
    const at = Date.parse(str(row.at));
    if (Number.isFinite(at) && (at < sinceMs || at > untilMs)) continue;

    const provider = str(row.provider) || 'unknown';
    const priced = options.prepriced ? row : repriceRow(row, { catalog, vendorOf: options.vendorOf });
    const vendor = str(priced.vendor);
    const model = str(row.model) || 'unknown';
    const kind = str(row.kind) || 'chat';
    // Group by vendor when the route's baseURL told us one: "aliyun" says more about whose
    // price card applies than the profile's own route id ("qwen-token-plan") does.
    const group = vendor || provider;
    if (wantProvider && group !== wantProvider && provider !== wantProvider) continue;
    if (wantModel && model !== wantModel) continue;

    const tokens = Math.max(0, Number(row.totalTokens) || 0);
    calls += 1;
    totalTokens += tokens;
    if (row.estimated) estimatedCalls += 1;

    const cost = priced.cost;
    const counted = cost && (!options.countCurrency || cost.currency===options.countCurrency);
    if (counted) pricedCalls += 1;
    else {
      unpricedCalls += 1;
      // Tokens behind the missing money — the UI shows this so an incomplete total reads as
      // incomplete instead of silently looking like the whole day's spend.
      unpricedTokens += tokens;
    }
    addCost(totals, cost);

    const dayKey = str(row.dateKey) || (Number.isFinite(at) ? new Date(at).toISOString().slice(0, 10) : 'unknown');

    const bump = (map, key, seed) => {
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { ...seed, calls: 0, totalTokens: 0, cost: {}, estimated: 0, pricedCalls: 0, unpricedCalls: 0, unpricedTokens: 0 };
        map.set(key, bucket);
      }
      bucket.calls += 1;
      bucket.totalTokens += tokens;
      if (row.estimated) bucket.estimated += 1;
      if (counted) bucket.pricedCalls += 1;
      else { bucket.unpricedCalls += 1; bucket.unpricedTokens += tokens; }
      addCost(bucket.cost, cost);
      return bucket;
    };

    bump(byProvider, group, { provider: group, vendor });
    const modelBucket = bump(byModel, `${provider}/${model}`, { provider, model });
    if (cost) {
      const counts = modelBucket.callsByCurrency ??= {};
      counts[cost.currency] = (counts[cost.currency] || 0) + 1;
    }
    bump(byKind, kind, { kind });
    bump(byDay, dayKey, { dateKey: dayKey });
  }

  // Token counts are comparable across currencies. Money rankings are per currency in the UI.
  const sorted = (map) => [...map.values()].sort((a, b) => b.totalTokens - a.totalTokens);

  return {
    ok: true,
    asOf: BILLING_AS_OF,
    totals,
    calls,
    pricedCalls,
    unpricedCalls,
    unpricedTokens,
    estimatedCalls,
    totalTokens,
    byProvider: sorted(byProvider),
    byModel: sorted(byModel),
    byKind: sorted(byKind),
    byDay: [...byDay.values()].sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey))),
  };
}

/** Human money: `¥1.23`, `$0.0042` — small amounts keep four decimals so they are not "0". */
export function formatCost(amount, currency = 'CNY') {
  const n = Number(amount) || 0;
  const sign = currency === 'USD' ? '$' : currency === 'CNY' ? '¥' : `${currency} `;
  const abs = Math.abs(n);
  if (abs > 0 && abs < 0.01) return `${sign}${n.toFixed(4)}`;
  if (abs > 0 && abs < 1) return `${sign}${n.toFixed(3)}`;
  return `${sign}${n.toFixed(2)}`;
}

/** Compact token count used on the card: 1.2M / 12.3k / 987. */
export function formatTokens(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `${(v / 1000).toFixed(1)}k`;
  return String(Math.round(v));
}

/** Render a `{ CNY, USD }` totals object as `¥1.23 · $0.02`, or `—` when empty. */
export function formatTotals(totals, { max = 2 } = {}) {
  if (!totals || typeof totals !== 'object') return '—';
  const parts = Object.entries(totals)
    .filter(([, v]) => Number(v) > 0 || (v === 0 && !hasMoney(totals)))
    .slice(0, max)
    .map(([currency, v]) => formatCost(v, currency));
  return parts.length ? parts.join(' · ') : '—';
}