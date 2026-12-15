const plain = html => html.replace(/<[^>]+>|&nbsp;|\s/gi, '');
const fail = () => { throw new Error('官方规则格式不完整'); };
const fields = ['input', 'output', 'cacheRead'];

export function validRates(data) {
  const windows = data?.peakWindows;
  return Array.isArray(windows) && windows.length > 0 && windows.length <= 12 &&
    windows.every((w, i) => Array.isArray(w) && w.length === 2 && w.every(Number.isFinite) &&
      w[0] >= (windows[i-1]?.[1] ?? 0) && w[0] < w[1] && w[1] <= 24) &&
    ['flash', 'pro'].every(id => fields.every(k => {
      const high = data[id]?.[k], low = data[id]?.offPeak?.[k];
      return Number.isFinite(high) && Number.isFinite(low) && high > 0 && low >= 0 && low <= high;
    }));
}

export function parsePrices(html) {
  const table = [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)]
    .find(m => m[1].includes('缓存未命中'))?.[1] || '';
  const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m =>
    [...m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => plain(c[1])));
  const models = rows.find(r => r[0] === '模型版本')?.slice(1);
  if (models?.length !== 2) fail();
  const ids = models.map(m => /^DeepSeek-V4\.1-Flash(?:-\d{4})?$/i.test(m) ? 'flash'
    : /^DeepSeek-V4-Pro(?:-\d{4})?$/i.test(m) ? 'pro' : fail());
  const data = { flash: { offPeak: {} }, pro: { offPeak: {} } };
  let key;
  for (const row of rows) {
    const header = row.find(c => /^百万tokens/i.test(c));
    if (header) key = header.includes('缓存未命中') ? 'input' : header.includes('缓存命中') ? 'cacheRead'
      : header.includes('输出') ? 'output' : fail();
    const period = row.at(-3);
    if (!['空闲时段', '高峰时段'].includes(period)) continue;
    if (!key) fail();
    ids.forEach((id, i) => {
      const dest = period === '高峰时段' ? data[id] : data[id].offPeak;
      const price = row.at(i-2).match(/^(\d+(?:\.\d+)?)元$/);
      if (!price || key in dest) fail();
      dest[key] = Number(price[1]);
    });
  }
  const ranges = plain(html).match(/北京时间周一至周五[（(]不含中国法定节假日[）)](.{1,160}?)为高峰时段/)?.[1];
  if (!ranges) fail();
  const time = (h,m) => Number(h) + Number(m)/60;
  data.peakWindows = ranges.split(/[、，,]/).map(range => {
    const m = range.match(/^(\d{1,2}):([0-5]\d)[-–—~至](\d{1,2}):([0-5]\d)$/);
    if (!m) fail();
    return [time(m[1],m[2]), time(m[3],m[4])];
  });
  if (!validRates(data)) fail();
  return data;
}

function dayIndex(key) {
  const date = new Date(Date.UTC(Math.floor(key/10000), Math.floor(key/100)%100 - 1, key%100));
  if (Number(date.toISOString().slice(0,10).replaceAll('-', '')) !== key) fail();
  return date.getTime()/86400000;
}
export function validDates(year, dates) {
  return Array.isArray(dates) && dates.length >= 6 && dates.length <= 10 && dates.every((pair,i) =>
    Array.isArray(pair) && pair.length === 2 && pair.every(k => Number.isInteger(k) && Math.floor(k/10000) === Number(year)) &&
    pair[0] > (dates[i-1]?.[1] ?? 0) && pair[1] >= pair[0] && dayIndex(pair[1])-dayIndex(pair[0]) < 16);
}

export function parseHolidays(html, year) {
  const text = plain(html);
  if (!text.includes('国务院办公厅关于'+year+'年部分节假日安排的通知')) fail();
  const dates = [], names = new Set();
  for (const m of text.matchAll(/、([元旦春节清明劳动端午中秋国庆、]+)：(\d+)月(\d+)日(?:（[^）]*）)?(?:至(?:(\d+)月)?(\d+)日(?:（[^）]*）)?)?放假(?:调休)?，共(\d+)天/g)) {
    const [,name,month,d,endMonth,endDay,total] = m;
    name.split('、').forEach(n => names.add(n));
    const a = year*10000 + month*100 + Number(d);
    const b = year*10000 + (endMonth || month)*100 + Number(endDay || d);
    if (dayIndex(b)-dayIndex(a)+1 !== Number(total)) fail();
    dates.push([a,b]);
  }
  if (!validDates(year, dates) || !['元旦','春节','清明节','劳动节','端午节','中秋节','国庆节'].every(n => names.has(n))) fail();
  return dates;
}
