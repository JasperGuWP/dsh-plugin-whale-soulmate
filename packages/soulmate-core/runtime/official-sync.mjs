import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { setInterval as ticks } from 'node:timers/promises';
import { atomicWriteJson, loadConfig } from '../state.mjs';
import { parseHolidays, parsePrices, validDates, validRates } from './official-rules.mjs';

const priceUrl = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/';
const notices = {
  2026: 'https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm',
  2027: 'https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm',
};

export function createOfficialSync({ home, cfg = {}, warn, now = Date.now }) {
  const path = home?.rootDir && join(home.rootDir, 'cache', 'official-billing.json');
  const controller = new AbortController();
  const { signal } = controller;
  const hours = cfg.priceSyncHours;
  let active, issues = [], rules = { holidays: {} }, checked = {};
  const ready = !path ? Promise.resolve() : readFile(path, 'utf8').then(raw => {
    const cache = JSON.parse(raw);
    if (validRates(cache.rates)) rules.rates = cache.rates;
    if (Array.isArray(cache.history) && cache.history.every((v,i) =>
      Number.isSafeInteger(v?.until) && v.until > (cache.history[i-1]?.until ?? 0) && validRates(v.rates))) {
      rules.history = cache.history;
    }
    for (const [year, dates] of Object.entries(cache.holidays || {})) {
      if (/^\d{4}$/.test(year) && validDates(year, dates)) rules.holidays[year] = dates;
    }
    for (const key of ['rates', ...Object.keys(rules.holidays)]) {
      if (Number.isFinite(cache.checked?.[key])) checked[key] = cache.checked[key];
    }
  }).catch(err => { if (err.code !== 'ENOENT') warn?.('计费缓存读取失败', err); });

  async function get(url) {
    const res = await (cfg.priceFetch || fetch)(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), redirect: 'error',
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (text.length > 2000000) throw new Error('响应过大');
    return text;
  }
  async function calendar(year) {
    let url = notices[year];
    if (!url) {
      // For future years the index only locates the notice. Never import its dates.
      const index = JSON.parse(await get('https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/'+year+'.json'));
      url = index.papers?.find(link => /^https:\/\/www\.gov\.cn\/zhengce\/(?:zhengceku|content)\/\d{6}\/content_\d+\.htm$/.test(link));
      if (!url) throw new Error('未找到放假通知');
    }
    return parseHolidays(await get(url), year);
  }
  async function update(force) {
    await ready;
    const at = now(), year = new Date(at + 28800000).getUTCFullYear();
    const next = { ...rules, holidays: { ...rules.holidays } }, stamps = { ...checked };
    const errors = [];
    await Promise.all(['rates', year, year+1].map(async key => {
      const prices = key === 'rates';
      if (!force && (prices ? rules.rates : rules.holidays[key]) && checked[key] <= at &&
          at - checked[key] < (prices ? hours : 24)*3600000) return;
      try {
        if (prices) {
          const rates = parsePrices(await get(priceUrl));
          if (rules.rates && JSON.stringify(rules.rates) !== JSON.stringify(rates)) {
            if (at <= (rules.history?.at(-1)?.until ?? 0)) throw new Error('系统时间异常');
            next.history = [...(rules.history ?? []), { until: at, rates: rules.rates }];
          }
          next.rates = rates;
        }
        else next.holidays[key] = await calendar(key);
        stamps[key] = at;
      } catch (err) {
        errors.push(prices ? '价格与峰谷时段' : key+' 年假期');
        if (!signal.aborted && key !== year+1) warn?.('官方计费同步失败 '+key, err);
      }
    }));
    if (signal.aborted) return;
    issues = errors;
    if (Object.keys(stamps).some(k => stamps[k] !== checked[k])) {
      await atomicWriteJson(path, { ...next, checked: stamps });
      rules = next;
      checked = stamps;
    }
  }
  function sync(force = false) {
    return active ??= update(force).catch(err => {
      issues = ['缓存写入'];
      warn?.('计费同步失败', err);
    }).finally(() => { active = null; });
  }
  async function run() {
    async function check() {
      try {
        const b = (await loadConfig(home)).usage?.billing;
        if (!signal.aborted && b?.enabled !== false && b?.autoSync !== false) await sync();
      } catch (err) { warn?.('计费同步设置读取失败', err); }
    }
    await check();
    for await (const _ of ticks(hours*3600000, null, { signal, ref: false })) await check();
  }
  return {
    start() {
      if (!process.env.NODE_TEST_CONTEXT || cfg.priceFetch) run().catch(err => {
        if (!signal.aborted) warn?.('计费同步任务停止', err);
      });
    },
    sync, ready, read: () => rules,
    status: () => ({ hours, checked, issues, busy: Boolean(active) }),
    dispose: () => controller.abort(),
  };
}
