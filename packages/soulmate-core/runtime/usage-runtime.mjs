// Token metering: every model call appends one line to logs/usage.jsonl.
// Automatic work is additionally gated by a daily cap the user sets in the panel
// (config.usage.dailyAutoTokenCap). User-initiated calls are recorded but never refused.
// Also owns the panel's usage snapshot and the host-model catalogue probe.

import { saveVisionImage } from './vision.mjs';
import { createRebuild } from './billing-rebuild.mjs';
import { createOfficialSync } from './official-sync.mjs';
import { createWallet, readTurn, tariff } from './cost-detail.mjs';
import { loadConfig, saveConfigAuto } from '../state.mjs';
import {
  appendUsageRow,
  buildBlockedRow,
  buildUsageRow,
  checkDailyCap,
  checkKindDailyCap,
  normalizeUsage,
  readUsageRows,
  sumSessionAssistantUsage,
  summarizeUsage,
} from '../usage.mjs';
import { isChatModel, resolveLlmModel } from '../llm-model-pick.mjs';
import { isPriceEntry, resolvePrice } from '../billing.mjs';
import { createBillingRuntime } from './billing-runtime.mjs';
import { errMsg, str } from '../small-utils.mjs';

export function createUsageRuntime({ companionActive, home, cfg, warn, pushEvent, sessionController, getLlm, getAttachments, desktopSelection, getProfileContext, ctx }) {
  const sync = createOfficialSync({ home, cfg, warn });
  const loadUsageConfig = async () => {
    await sync.ready;
    const conf = await loadConfig(home);
    const u = conf.usage ?? {};
    const cap = Number(u.dailyAutoTokenCap);
    const b = u.billing ?? {};
    return {
      cap: Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 0,
      onCapReached: u.onCapReached === 'warn' ? 'warn' : 'block',
      keepDays: Math.max(0, Math.floor(Number(u.keepDays) || 0)),
      tzOffsetMinutes: Number.isFinite(Number(conf.proactive?.tzOffsetMinutes))
        ? Number(conf.proactive.tzOffsetMinutes)
        : 480,
      billing: {
        enabled: b.enabled !== false,
        showCard: b.showCard !== false,
        autoSync: b.autoSync !== false,
        turnLimit:b.turnLimit ?? 0, burstLimit:b.burstLimit ?? 0,
        monthlyBudget: b.monthlyBudget ?? 0, lowBalance: b.lowBalance ?? 0,
        official: sync.read(),
        displayCurrency: ['CNY', 'USD'].includes(str(b.displayCurrency).toUpperCase())
          ? str(b.displayCurrency).toUpperCase()
          : 'CNY',
        prices: Array.isArray(b.prices) ? b.prices : [],
      },
    };
  };

  const wallet = createWallet(ctx, (cfg?.walletCacheSeconds ?? 15) * 1000);
  const billingRuntime = createBillingRuntime({ ctx, home, loadUsageConfig, getProfileContext, desktopSelection,
    pushEvent(type, data) { if (type === 'usage') wallet.invalidate(); pushEvent?.(type, data); }, warn });
  const { vendorOf, getBillingSnapshot, getRangeBill: range, getTurnCost } = billingRuntime;
  async function getRangeBill(options) {
    const bill = await range(options);
    if (!bill.enabled) return bill;
    const card = await getBillingSnapshot();
    const balance = await wallet.read();
    return { ...bill, spending: card.spending, extras:card.extras, balance,
      reconciliation: await billingRuntime.compareBalance(balance,wallet.epoch()) };
  }
  async function sidebarCost() {
    const card = await getBillingSnapshot();
    if (!card.enabled || !card.showCard) return card;
    const balance = await wallet.read();
    await billingRuntime.compareBalance(balance,wallet.epoch());
    return { ...card, tariff: tariff(Date.now(), sync.read()), balance };
  }
  async function turnDetails(query) {
    return readTurn(query, sessionController?.(), (await loadUsageConfig()).billing, vendorOf);
  }

  /** Which route is the DSH conversation picker currently on (the fallback when a call cannot say). */
  const liveRoute = () => {
    try {
      const live = typeof desktopSelection?.current === 'function' ? desktopSelection.current() : undefined;
      return { model: str(live?.model), provider: str(live?.provider) };
    } catch {
      return { model: '', provider: '' };
    }
  };

  const recordUsage = async (row) => {
    const res = row.messageId ? await billingRuntime.recordMessage(row) : await appendUsageRow(home.usagePath, row);
    if (res.duplicate) return res;
    if (res.ok && !row.blocked) wallet.invalidate();
    if (!res.ok) warn('usage ledger append failed', res.error);
    // Cheap wake-up for the cost card and the usage tab: they watch this feed, so a new
    // call shows up within a poll instead of when the next slow timer happens to fire.
    else if (typeof pushEvent === 'function' && !row.blocked) {
      pushEvent('usage', { kind: row.kind, tokens: row.totalTokens, priced: row.priced === true });
    }
    return res;
  };

  /**
   * Ask the model, then record what it cost.
   *
   * `call` is the host's generateReply-shaped function; `prompt`/`reply` are used only for
   * the estimate fallback when the host does not report usage. A refused auto call writes a
   * `blocked` row so "she wanted to speak but the cap stopped her" stays explainable.
   *
   * Cost side: the row records the route (`model`/`provider`) and a priced `cost` object.
   * The route comes from the call result when it carries one (`oneShotLlm` attaches it),
   * then from the caller's explicit `model`/`provider`, then from the DSH picker's live
   * selection. If no price rule matches, the row is still written — with `priced: false`,
   * never with a fabricated ¥0.
   */
  const meteredCall = async ({ background=false, kind, trigger, call, prompt, fallbackReply = '', model = '', provider = '' }) => {
    const cfgUsage = await loadUsageConfig();
    let capCheck = { allow: true, reason: 'no-cap', used: 0, cap: cfgUsage.cap, remaining: Infinity };

    if (trigger === 'auto') {
      const rows = await readUsageRows(home.usagePath).catch(() => []);
      capCheck = checkDailyCap({
        rows,
        cap: cfgUsage.cap, trigger, kind,
        reserve: cfgUsage.onCapReached === 'block' && companionActive?.(), background,
        nowMs: Date.now(),
        tzOffsetMinutes: cfgUsage.tzOffsetMinutes,
      });
      if (!capCheck.allow) {
        // `warn` records the overage and still runs; `block` refuses outright.
        if (cfgUsage.onCapReached === 'block') {
          const live = liveRoute();
          const route = { model: str(model) || live.model, provider: str(provider) || live.provider };
          await recordUsage(buildBlockedRow({ kind, note: capCheck.reason === 'companion-reserve' ? 'reserved for companion' : `daily token cap reached (${capCheck.used}/${capCheck.cap})`, ...route }));
          pushEvent('usage-blocked', { kind, used: capCheck.used, cap: capCheck.cap });
          return { ok: false, blocked: true, reason: capCheck.reason === 'companion-reserve' ? capCheck.reason : 'daily-token-cap', used: capCheck.used, cap: capCheck.cap };
        }
      }
    }

    let out = null;
    let error = null;
    try {
      out = await call();
    } catch (err) {
      error = err;
    }

    const replyText = typeof out === 'string' ? out : str(out?.text);
    const usage = normalizeUsage(out);
    const resultModel = str(out?.model ?? out?.modelId);
    const resultProvider = str(out?.provider);
    const live = liveRoute();
    const route = {
      model: resultModel || str(model) || live.model,
      provider: resultProvider || str(provider) || live.provider,
    };
    const vendor = vendorOf(route.provider);
    const nowMs = out?.billingTime ?? Date.now();
    const price = cfgUsage.billing.enabled && !(error && (kind==='douyin'||str(kind).startsWith('screen')))
      ? resolvePrice({ ...route, vendor }, { overrides: cfgUsage.billing.prices, official: cfgUsage.billing.official, atMs: nowMs })
      : null;
    const row = buildUsageRow({
      nowMs, kind, trigger, usage, vendor, price,
      prompt: str(prompt),
      reply: replyText || str(fallbackReply),
      note: error ? (kind==='douyin'?'douyin call failed':str(kind).startsWith('screen') ? 'vision call failed' : `call failed: ${errMsg(error)}`) : capCheck.reason,
      model: route.model,
      provider: route.provider,
    });
    const messageId = str(out?.billingMessageId).trim();
    if (messageId && usage.real) row.messageId = messageId;
    await recordUsage(row);
    if (error) throw error;
    return { ok: true, out, usage, cap: capCheck, route, cost: row.priced ? 'priced' : 'unpriced' };
  };

  async function listHostModels() {
    if (typeof cfg.listLlmModels === 'function') {
      try {
        return (await cfg.listLlmModels()) || [];
      } catch (err) {
        warn('listLlmModels inject failed', err);
        return [];
      }
    }
    try {
      const llm = getLlm?.();
      if (!llm) return [];
      if (typeof llm.modelCatalog === 'function') {
        const cat = await llm.modelCatalog();
        if (Array.isArray(cat)) return cat;
        if (Array.isArray(cat?.models)) return cat.models;
      }
      if (typeof llm.listModels === 'function') {
        const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : [];
        if (!providers?.length) {
          const alone = await llm.listModels('');
          return Array.isArray(alone) ? alone : [];
        }
        const out = [];
        for (const p of providers) {
          const pid = typeof p === 'string' ? p : p?.id;
          if (!pid) continue;
          try {
            const models = await llm.listModels(pid);
            for (const m of models || []) out.push({ ...m, provider: pid });
          } catch {
            // skip one bad provider
          }
        }
        return out;
      }
    } catch (err) {
      warn('host model list failed', err);
    }
    return [];
  }

  /** One-shot text generation for dream/distill; injectable via cfg.llmOneShot for tests. */
  async function oneShotLlm({ prompt, modelId, kind, image, providerId }) {
    const content=[{ type:'text',text:prompt }]
    // Every return path carries the route it actually used, so `meteredCall` can price the
    // row without guessing. Consumers read `.text`; the extra fields are inert for them.
    const withRoute = (result, route = {}) => {
      const base = typeof result === 'string'
        ? { text: result }
        : (result && typeof result === 'object' ? result : { text: str(result) });
      return {
        ...base,
        model: str(base.model ?? base.modelId) || str(route.model),
        provider: str(base.provider) || str(route.provider),
      };
    };
    if (typeof cfg.llmOneShot === 'function') {
      return withRoute(await cfg.llmOneShot({ prompt, modelId, kind, ...(image?{image}:{}),...(providerId?{provider:providerId}:{}) }), { model: modelId });
    }
    if (image) content.push(await saveVisionImage(getAttachments?.(),image));
    // User decision (2026-11-24): every internal call defaults to the model currently
    // selected in the DSH conversation picker. An explicit modelId (a per-feature
    // setting the user filled in) still wins; auto-cheapest is only the last resort.
    const live = typeof desktopSelection?.current === 'function' ? desktopSelection.current() : undefined;
    if (!str(modelId).trim() && live?.model) modelId = str(live.model);
    const controller = sessionController();
    if (!providerId && typeof controller?.generateReply === 'function') {
      const res = await controller.generateReply({ text: prompt, model: modelId, purpose: kind, ...(image?{content}:{}) });
      return withRoute(res, { model: modelId, provider: providerId||live?.provider });
    }
    // Desktop hosts expose no generateReply. The real host `llm` service is an adapter
    // registry with a streaming API — llm.stream({provider, model, messages, …}) yields
    // text-delta / usage / finish chunks. (The earlier chat/complete guess never matched
    // this surface; a real install failed 139 IM proactive attempts in a row.)
    const llm = typeof getLlm === 'function' ? getLlm() : null;
    if (llm && typeof llm.stream === 'function') {
      let provider = str(providerId||live?.provider);
      let model = str(modelId);
      // The live selection already names its provider. With an explicit modelId but no
      // live provider, resolve that exact model's provider from the catalog — never a
      // different model. With neither, there is nothing the user selected: fail loudly.
      if (!provider && model) {
        try {
          const models = await listHostModels();
          const hit = models.find((m) => str(m?.id || m?.model || m?.name) === model && m?.provider);
          if (hit) provider = str(hit.provider);
        } catch { /* fall through */ }
      }
      if (!provider || !model) {
        throw new Error('[soulmate] no DSH model selection available — 请先在 DSH 会话里选择一个模型');
      }
      // Account-authenticated routes (deepseek-account) scope their token to a live
      // session; carrying the tracked session id lets the host attach the account
      // credential instead of falling back to a (possibly dead) API key.
      const liveSessionId = str(desktopSelection?.currentSessionId?.());
      const runStream = async (p, m, effort) => {
        const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(90_000) : undefined;
        let text = '';
        let usage = null;
        const blocks = new Map();
        let finish = null;
        for await (const chunk of llm.stream({
          provider: p,
          model: m,
          messages: [{ role: 'user', content }],
          purpose: kind,
          ...(liveSessionId && p === str(live?.provider) ? { sessionId: liveSessionId } : {}),
          ...(effort ? { reasoningEffort: effort } : {}),
          ...(signal ? { signal } : {}),
        })) {
          if (chunk?.type === 'text-delta') text += str(chunk.text);
          else if (chunk?.type === 'usage' && chunk.usage) usage = chunk.usage;
          else if (chunk?.type === 'block-end' && chunk.block) blocks.set(chunk.index, chunk.block);
          else if (chunk?.type === 'finish') finish = chunk.reason;
        }
        if (!text.trim()) {
          for (const b of blocks.values()) {
            if (b?.type === 'text' && str(b.text).trim()) { text = str(b.text); break; }
          }
        }
        return { text, usage, finish };
      };
      const effort = live?.reasoningEffort && str(model) === str(live.model) ? live.reasoningEffort : '';
      let { text, usage, finish } = await runStream(provider, model, effort);
      // User rule (final, 2026-11-24): default to the DSH-selected model; a failed route
      // MAY fall back to another chat route, but every reroute must be surfaced to the
      // user (toast + audit) — never a silent substitution.
      const retriable = (f) => f?.kind === 'error'
        && (/UNKNOWN_MODEL|AUTH|QUOTA|RATE|EXHAUST|INVALID/i.test(`${str(f.failure?.code)} ${str(f.failure?.message)}`));
      if (!image && kind!=='douyin' && kind!=='voice' && !text.trim() && retriable(finish)) {
        const fromRoute = `${provider}/${model}`;
        const fromReason = str(finish?.failure?.message) || str(finish?.failure?.code) || 'provider error';
        try {
          const models = await listHostModels();
          const tried = new Set([fromRoute]);
          const alts = models.filter((m) => m?.provider && isChatModel(m)
            && !tried.has(`${str(m.provider)}/${str(m.id || m.model || m.name)}`));
          alts.sort((a, b) => (str(b.provider) === provider ? 1 : 0) - (str(a.provider) === provider ? 1 : 0));
          for (const alt of alts.slice(0, 2)) {
            const ap = str(alt.provider);
            const am = str(alt.id || alt.model || alt.name);
            const r = await runStream(ap, am, '');
            provider = ap; model = am;
            text = r.text; usage = r.usage; finish = r.finish;
            if (text.trim()) {
              // Visible notice: the user must know this reply did NOT use their selection.
              pushEvent('llm-rerouted', {
                kind,
                from: fromRoute,
                to: `${ap}/${am}`,
                reason: fromReason.slice(0, 160),
              });
              warn(`llm rerouted for ${kind}: ${fromRoute} → ${ap}/${am} (${fromReason.slice(0, 80)})`);
              break;
            }
            if (!retriable(finish)) break;
          }
        } catch { /* keep original failure */ }
      }
      if (finish && finish.kind === 'error') {
        const f = finish.failure || {};
        throw new Error(`[soulmate] llm call failed on ${provider}/${model}: ${str(f.message) || 'provider error'}${f.code ? ` (${f.code})` : ''}`);
      }
      if (!text.trim()) {
        throw new Error(`[soulmate] llm stream returned no text (provider=${provider} model=${model})`);
      }
      return { text, usage, model, provider };
    }
    if (llm && typeof llm.chat === 'function') {
      const res = await llm.chat({ ...(providerId?{provider:providerId}:{}), model: modelId, messages: [{ role: 'user', content }], purpose: kind });
      return withRoute(res, { model: modelId, provider: providerId||live?.provider });
    }
    if (!image && llm && typeof llm.complete === 'function') {
      const res = await llm.complete({ model: modelId, prompt, purpose: kind });
      return withRoute(res, { model: modelId, provider: providerId||live?.provider });
    }
    throw new Error('[soulmate] no llm one-shot available');
  }

  async function kindBudget(kind, cap, at) {
    const rows = await readUsageRows(home.usagePath).catch(() => []);
    const tz = Number((await loadConfig(home)).proactive?.tzOffsetMinutes) || 480;
    return checkKindDailyCap({ rows, kind, cap, nowMs: at, tzOffsetMinutes: tz });
  }

  /**
   * Everything the Token 统计 tab needs: today's spend, the 7-day trend, per-kind split,
   * and the cap state. Estimates are flagged so the UI never presents a guess as a meter.
   */
  async function getUsageSnapshot(options = {}) {
    const cfgUsage = await loadUsageConfig();
    const ledger = await billingRuntime.loadLedger(cfgUsage);
    const all = ledger.rows;
    const nowMs = Number.isFinite(Number(options.nowMs)) ? Number(options.nowMs) : Date.now();
    const today = summarizeUsage(all, { nowMs, tzOffsetMinutes: cfgUsage.tzOffsetMinutes });
    const cap = checkDailyCap({
      rows: all,
      cap: cfgUsage.cap,
      trigger: 'auto',
      nowMs,
      tzOffsetMinutes: cfgUsage.tzOffsetMinutes,
    });

    // 7-day trend, oldest first, so the panel can draw a sparkline without re-aggregating.
    const trend = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dayMs = nowMs - i * 86_400_000;
      const s = summarizeUsage(all, { nowMs: dayMs, tzOffsetMinutes: cfgUsage.tzOffsetMinutes });
      trend.push({ dateKey: s.dateKey, totalTokens: s.totalTokens, autoTokens: s.autoTokens, userTokens: s.userTokens, calls: s.calls, blocked: s.blocked });
    }

    const conf = await loadConfig(home);
    const p = conf.proactive || {};
    const rows = all;
    const dreamKind = checkKindDailyCap({
      rows,
      kind: 'dream-llm',
      cap: Number(p.dreamLlmDailyCap) || 0,
      nowMs,
      tzOffsetMinutes: cfgUsage.tzOffsetMinutes,
    });
    const distillKind = checkKindDailyCap({
      rows,
      kind: 'distill-llm',
      cap: Number(p.distillLlmDailyCap) || 0,
      nowMs,
      tzOffsetMinutes: cfgUsage.tzOffsetMinutes,
    });
    let models = [];
    try {
      models = await listHostModels();
    } catch {
      models = [];
    }
    const dreamModel = resolveLlmModel({ models, preferredId: p.dreamLlmModel || '' });
    const distillModel = resolveLlmModel({ models, preferredId: p.distillLlmModel || '' });

    // Host「轨迹/统计」用量：专属对话窗回合合计（与插件自动账本分开，避免对话显示为 0）。
    let sessionChat = { ok: false, totalTokens: 0, promptTokens: 0, completionTokens: 0, turns: 0, withUsage: 0, sessionId: '' };
    try {
      const chatHome = conf.chatHome || {};
      const sessionId = String(chatHome.activeSessionId || '').trim();
      const controller = sessionController();
      if (sessionId && typeof controller?.events === 'function') {
        const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(12_000)
          : new AbortController().signal;
        const page = await controller.events({
          address: { kind: 'session', sessionId },
          maxMessages: 80,
        }, signal);
        const summed = sumSessionAssistantUsage(page);
        sessionChat = { ...summed, sessionId, ok: true };
      }
    } catch (err) {
      sessionChat = { ...sessionChat, ok: false, error: errMsg(err) };
    }

    const billing = await getBillingSnapshot({ nowMs, cfgUsage, ledger });
    return {
      ok: true,
      at: new Date(nowMs).toISOString(),
      billing,
      config: {
        dailyAutoTokenCap: cfgUsage.cap,
        onCapReached: cfgUsage.onCapReached,
        keepDays: cfgUsage.keepDays,
        billing: { ...cfgUsage.billing, sync: sync.status() },
      },
      today,
      sessionChat,
      cap: { used: cap.used, limit: cap.cap, remaining: cap.remaining, reached: !cap.allow, unlimited: !(cap.cap > 0) },
      trend,
      ledgerPath: home.usagePath,
      llmBudgets: {
        dream: {
          enabled: p.dreamLlmEnabled === true,
          cap: dreamKind.cap,
          used: dreamKind.used,
          remaining: dreamKind.remaining,
          model: dreamModel.id,
          modelLabel: dreamModel.label,
          modelAuto: dreamModel.auto,
          autoOffReason: p.dreamLlmAutoOffReason || '',
        },
        distill: {
          enabled: p.distillLlmEnabled === true,
          cap: distillKind.cap,
          used: distillKind.used,
          remaining: distillKind.remaining,
          model: distillModel.id,
          modelLabel: distillModel.label,
          modelAuto: distillModel.auto,
          autoOffReason: p.distillLlmAutoOffReason || '',
        },
        models: models.map((m) => ({
          id: String(m.id || m.model || m.name || ''),
          label: String(m.displayName || m.title || m.name || m.id || ''),
        })).filter((m) => m.id),
      },
    };
  }

  /** Persist the cap knobs the panel exposes. Bad values fail loudly, never silently clamp. */
  async function setUsageConfig(patch = {}) {
    const allowed = ['dailyAutoTokenCap', 'onCapReached', 'keepDays'];
    const next = {};
    for (const key of allowed) {
      if (patch[key] === undefined) continue;
      next[key] = patch[key];
    }
    if (next.dailyAutoTokenCap !== undefined) {
      const n = Number(next.dailyAutoTokenCap);
      if (!Number.isFinite(n) || n < 0) throw new Error('[soulmate] usage.dailyAutoTokenCap must be a number >= 0 (0 = no cap)');
      next.dailyAutoTokenCap = Math.floor(n);
    }
    if (next.onCapReached !== undefined && !['block', 'warn'].includes(String(next.onCapReached))) {
      throw new Error('[soulmate] usage.onCapReached must be "block" or "warn"');
    }
    if (next.keepDays !== undefined) {
      const n = Number(next.keepDays);
      if (!Number.isFinite(n) || n < 0) throw new Error('[soulmate] usage.keepDays must be a number >= 0 (0 = 永久保留)');
      next.keepDays = Math.floor(n);
    }
    // Billing knobs. Price overrides are validated entry by entry: a typo'd rule that is
    // silently dropped would leave the card showing a number the user thinks they changed.
    if (patch.billing !== undefined) {
      const b = patch.billing;
      if (!b || typeof b !== 'object' || Array.isArray(b)) {
        throw new Error('[soulmate] usage.billing must be an object');
      }
      const nextBilling = {};
      for (const key of ['monthlyBudget', 'lowBalance','turnLimit','burstLimit']) {
        if (b[key] === undefined) continue;
        if (!Number.isFinite(b[key]) || b[key] < 0) throw new Error('预算与余额提醒须为非负金额');
        nextBilling[key] = b[key];
      }
      if (b.enabled !== undefined) {
        if (typeof b.enabled !== 'boolean') throw new Error('[soulmate] usage.billing.enabled must be a boolean');
        nextBilling.enabled = b.enabled;
      }
      if (b.autoSync !== undefined) {
        if (typeof b.autoSync !== 'boolean') throw new Error('usage.billing.autoSync must be boolean');
        nextBilling.autoSync = b.autoSync;
      }
      if (b.showCard !== undefined) {
        if (typeof b.showCard !== 'boolean') throw new Error('[soulmate] usage.billing.showCard must be a boolean');
        nextBilling.showCard = b.showCard;
      }
      if (b.displayCurrency !== undefined) {
        const cur = str(b.displayCurrency).toUpperCase();
        if (!['CNY', 'USD'].includes(cur)) throw new Error('[soulmate] usage.billing.displayCurrency must be CNY or USD');
        nextBilling.displayCurrency = cur;
      }
      if (b.prices !== undefined) {
        if (!Array.isArray(b.prices)) throw new Error('[soulmate] usage.billing.prices must be an array');
        if (b.prices.length > 100) throw new Error('[soulmate] usage.billing.prices holds at most 100 rules');
        nextBilling.prices = b.prices.map((entry, index) => {
          if (!isPriceEntry(entry)) {
            throw new Error(`[soulmate] usage.billing.prices[${index}] needs a pattern and non-negative input/output prices`);
          }
          const clean = {
            pattern: str(entry.pattern || entry.match).trim(),
            currency: (str(entry.currency).toUpperCase() || 'CNY'),
            input: Number(entry.input),
            output: Number(entry.output),
          };
          try { new RegExp(clean.pattern, 'i'); }
          catch { throw new Error(`[soulmate] usage.billing.prices[${index}] 匹配规则不是有效的正则表达式`); }
          if (entry.cacheRead != null && (entry.cacheRead === '' || !Number.isFinite(Number(entry.cacheRead)))) {
            throw new Error(`[soulmate] usage.billing.prices[${index}] 缓存单价无效`);
          }
          if (entry.vendor) clean.vendor = str(entry.vendor).toLowerCase().slice(0, 40);
          if (!['CNY', 'USD'].includes(clean.currency)) {
            throw new Error(`[soulmate] usage.billing.prices[${index}].currency must be CNY or USD`);
          }
          if (entry.cacheRead !== undefined && entry.cacheRead !== null) clean.cacheRead = Number(entry.cacheRead);
          if (entry.label) clean.label = str(entry.label).slice(0, 60);
          // Peak pricing: keep the same shape the built-in catalog uses, so an override can
          // express "this route is cheaper at night" without a code change.
          if (entry.offPeak && typeof entry.offPeak === 'object') {
            const off = { input: Number(entry.offPeak.input ?? entry.input), output: Number(entry.offPeak.output ?? entry.output) };
            if (!Number.isFinite(off.input) || !Number.isFinite(off.output) || off.input < 0 || off.output < 0) {
              throw new Error(`[soulmate] usage.billing.prices[${index}].offPeak needs non-negative input/output`);
            }
            if (entry.offPeak.cacheRead !== undefined) off.cacheRead = Number(entry.offPeak.cacheRead);
            clean.offPeak = off;
          }
          if (Array.isArray(entry.peakWindows)) {
            clean.peakWindows = entry.peakWindows
              .filter((w) => Array.isArray(w) && w.length === 2 && Number.isFinite(Number(w[0])) && Number.isFinite(Number(w[1])))
              .map(([s, e]) => [Number(s), Number(e)]);
          }
          if (entry.tzOffsetMinutes !== undefined) clean.tzOffsetMinutes = Number(entry.tzOffsetMinutes);
          if (entry.cnHolidays===true) clean.cnHolidays=true;
          if (entry.weekdaysOnly !== undefined) clean.weekdaysOnly = entry.weekdaysOnly === true;
          return clean;
        });
      }
      if (Object.keys(nextBilling).length) next.billing = nextBilling;
    }
    if (Object.keys(next).length) await saveConfigAuto(home, { usage: next });
    if (patch.billing?.autoSync === true) void sync.sync();
    const config = await loadUsageConfig();
    config.billing.sync = sync.status();
    return { ok: true, config };
  }

  return { meteredCall, listHostModels, oneShotLlm, kindBudget, getUsageSnapshot, getBillingSnapshot, getRangeBill, getTurnCost,
    rebuild: createRebuild({ home, loadUsageConfig, vendorOf, sessionsDir:cfg?.sessionsDir || ctx?.get?.('dshHomePath')?.('sessions'),keep:cfg?.ledgerBackups }),
    sessionBill: billingRuntime.sessionBill,
    holidays:()=>sync.read().holidays,
    startSync: sync.start, async syncPrices() {
      await sync.sync(true);
      const config = await loadUsageConfig();
      return { ok: true, billing: { ...config.billing, sync: sync.status() } };
    },
    sidebarCost, turnDetails, dispose() { sync.dispose(); wallet.dispose(); billingRuntime.dispose(); }, setUsageConfig, loadUsageConfig };
}
