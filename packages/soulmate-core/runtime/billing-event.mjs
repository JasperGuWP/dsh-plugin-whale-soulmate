import { normalizeUsage } from '../usage.mjs';
import { str } from '../small-utils.mjs';

export function eventTime(event) {
  const raw = event.time ?? event.at;
  const value = typeof raw === 'number' ? raw : Date.parse(raw);
  return Number.isFinite(new Date(value).getTime()) ? value : undefined;
}

// A compacted turn can be replayed under a different sequence number.
export function billingEvent(event, route = {}) {
  const summary = event.type === 'compaction/summary';
  if (!summary && event.type !== 'assistant/message') return null;
  const data = event.data ?? event;
  const msg = data.message ?? data;
  const id = str(msg.id || data.messageId || data.message_id || event.messageId).trim();
  const messageId = summary && data.compactionId ? 'compaction:' + data.compactionId : id;
  const usage = normalizeUsage({ usage: data.usage ?? msg.usage ?? data.tokenUsage ?? msg.tokenUsage });
  const model = str(msg.source?.model || data.model || msg.model || data.modelId || data.request?.model || data.config?.model || route?.model);
  const provider = str(msg.source?.provider || data.provider || msg.provider || data.providerId || data.request?.provider || data.config?.provider || route?.provider);
  const billingMode = classify(provider, data.billingMode ?? msg.source?.billingMode ?? route?.billingMode);
  return { messageId, usage, model, provider, billingMode, at: eventTime(event), summary };
}

export function classify(provider, mode) {
  mode = String(mode || '').toLowerCase();
  if (mode === 'plan' || mode === 'subscription') return 'Plan';
  if (mode === 'api') return 'API';
  return /(?:^|[-_])(plan|subscription|codex|copilot)(?:$|[-_])|^(kimi-code|workbuddy|cursor|windsurf|trae)$/i.test(provider) ? 'Plan' : 'API';
}
