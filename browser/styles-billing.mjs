// Billing stylesheet, split out of styles.mjs so the cost surfaces can grow without
// pushing the main sheet past its line ceiling. Visual language borrowed from
// dsh-cost-meter: KPI tiles with big tabular numbers and hairline dividers, a bordered
// chart card with blue bars over faint gridlines, ranking rows with a share bar, and a
// clean per-day table. Injected after the base sheet (see styles.mjs).
const BILLING_CSS = `
.sm-cost{--sm-accent:#4d6bfe;display:flex;flex-direction:column;align-items:stretch;width:min(100%,560px);font-size:12px;color:var(--sm-ink2,#4e5561)}
.sm-cost-head{display:flex;width:100%;min-width:0;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--sm-line,#e3e5e8);border-radius:12px;background:var(--dsw-alias-bg-base,#fff);color:inherit;font:inherit;text-align:left;cursor:pointer;box-shadow:0 1px 3px #00000008;transition:border-color .15s,box-shadow .15s,background .15s}
.sm-cost-head:hover{border-color:color-mix(in srgb,var(--sm-accent,#4d6bfe) 38%,var(--sm-line,#e3e5e8));box-shadow:0 2px 8px #0000000d;background:color-mix(in srgb,var(--sm-accent,#4d6bfe) 2%,var(--dsw-alias-bg-base,#fff))}
.sm-cost-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--sm-accent,#4d6bfe)}
.sm-cost-primary{display:flex;align-items:baseline;gap:7px;min-width:0;white-space:nowrap}
.sm-cost-label{font-size:11px;color:var(--sm-ink3,#8a8f99)}
.sm-cost-today,.sm-cost-amount{font-weight:650;font-variant-numeric:tabular-nums;color:var(--sm-ink,#0f1115)}
.sm-cost-primary .sm-cost-today{font-family:var(--sm-mono);font-size:16px;letter-spacing:-.02em}
.sm-cost-divider{width:1px;height:20px;flex:none;background:var(--sm-line,#e3e5e8)}
.sm-cost-metric,.sm-cost-lifetime{display:flex;align-items:baseline;gap:4px;white-space:nowrap;font-size:11px;color:var(--sm-ink3,#8a8f99)}
.sm-cost-metric>b,.sm-cost-lifetime>b{font-family:var(--sm-mono);font-weight:500;font-variant-numeric:tabular-nums;color:var(--sm-ink2,#4e5561)}
.sm-cost-lifetime{margin-left:auto}
.sm-cost-tok,.sm-cost-unpriced,.sm-cost-note{margin:0;font-size:10.5px;line-height:1.5;color:var(--sm-ink3,#8a8f99)}
.sm-cost-unpriced{padding:2px 6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 10%,transparent);color:var(--dsw-alias-state-warn-primary,#b86b00);white-space:nowrap}
.sm-cost-chev{flex:none;color:var(--sm-ink3,#8a8f99);font-size:17px;line-height:1;transition:transform .18s}
.sm-cost-chev.open{transform:rotate(90deg)}
.sm-cost-body{width:100%;margin-top:7px;padding:12px 14px;border:1px solid var(--sm-line,#e3e5e8);border-radius:12px;background:var(--dsw-alias-bg-base,#fff);box-shadow:0 4px 16px #0000000f;display:flex;flex-direction:column;gap:8px}
.sm-cost-sum{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-size:10.5px;color:var(--sm-ink3,#8a8f99)}
.sm-cost-row{display:grid;grid-template-columns:minmax(56px,88px) 1fr auto auto;align-items:center;gap:8px;font-size:11.5px}
.sm-cost-meter{display:block;height:4px;border-radius:2px;background:color-mix(in srgb,var(--sm-ink,#0f1115) 7%,transparent);overflow:hidden}
.sm-cost-meter>em{display:block;height:100%;border-radius:2px;background:color-mix(in srgb,#4176e6 70%,transparent)}
@media(max-width:700px){.sm-cost-head{gap:7px;padding:8px 9px}.sm-cost-lifetime{display:none}.sm-cost-primary .sm-cost-today{font-size:14px}.sm-cost-unpriced{font-size:9px;padding:2px 5px}}
.sm-cost-sidebar{width:100%;max-width:100%}
.sm-cost-head-sidebar{gap:7px;padding:8px 9px;border-radius:10px}
.sm-cost-head-sidebar .sm-cost-primary{flex:1;justify-content:space-between}
.sm-cost-head-sidebar .sm-cost-primary .sm-cost-today{font-size:14px;white-space:normal;overflow-wrap:anywhere;text-align:right}
.sm-cost-head-sidebar .sm-cost-divider,.sm-cost-head-sidebar .sm-cost-metric,.sm-cost-head-sidebar .sm-cost-lifetime{display:none}
.sm-cost-sidebar .sm-cost-body{padding:9px 10px}
.sm-cost-sidebar .sm-cost-row{grid-template-columns:minmax(48px,1fr) auto auto;gap:6px;font-size:10.5px}
.sm-cost-sidebar .sm-cost-meter{display:none}

.sm-cost-sidebar{position:relative;box-sizing:border-box;gap:5px;padding:6px 9px 33px;min-width:0;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary,#747c89)}
.sm-spend-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:10px 0;text-align:center;font-size:12px;font-variant-numeric:tabular-nums}
.sm-spend-calendar button{padding:6px 1px;color:inherit;cursor:pointer;border-radius:7px;border:1px solid transparent;min-width:0}
.sm-spend-calendar button:hover{border-color:#4d6bfe}
.sm-spend-calendar button:disabled{opacity:.4;cursor:default}
.sm-spend-calendar small{display:block;overflow:hidden;text-overflow:ellipsis}
.sm-session-bill{display:flex;flex-wrap:wrap;align-items:center;gap:3px 12px;font-size:11px;color:var(--dsw-alias-label-secondary,#66758c);font-variant-numeric:tabular-nums}
.sm-session-bill b,.sm-insight-grid b{color:var(--sm-accent,#4d6bfe);font-weight:600}
.sm-bill-alert{color:#bb6900;background:#ffad2417;font-size:12px;line-height:1.6;padding:5px 8px;border-radius:8px}
.sm-insight-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:10px;font-size:12px}
.sm-insight-grid b{display:block;font:600 18px/1.7 var(--sm-mono,monospace)}
.sm-price-editor details{margin:9px 0;overflow-wrap:anywhere}
.sm-price-editor details .sm-price-actions{margin:8px 0}
.sm-price-actions label input.sm-bill-select{display:block;max-width:145px;margin-top:4px}
.sm-wallet{width:100%;min-width:0}
.sm-wallet-row,.sm-tariff{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sm-wallet-row a{color:inherit;text-decoration:none}
.sm-wallet-row a:hover,.sm-turn-bill summary:hover{color:#4d6bfe}
.sm-wallet-row b{font-weight:550;color:var(--dsw-alias-label-primary,inherit)}
.sm-cost-sidebar>.sm-cost-head{background:transparent;border:0;box-shadow:none;padding:4px 0;gap:4px;flex-wrap:wrap}
.sm-cost-sidebar .sm-cost-primary{flex:1 0 100%}
.sm-cost-sidebar .sm-cost-label{font-size:12px;color:inherit}
.sm-cost-sidebar .sm-cost-primary .sm-cost-today{font:600 13px var(--sm-mono,monospace);color:var(--sm-accent)}
.sm-cost-sidebar .sm-cost-dot,.sm-cost-sidebar .sm-cost-chev{display:none}
.sm-cost-sidebar .sm-cost-body{box-sizing:border-box;overflow-wrap:anywhere}
.sm-tariff{position:absolute;left:9px;right:9px;bottom:8px;color:#4d6bfe;font-size:11px;line-height:16px;flex-wrap:wrap}
.sm-tariff.peak{color:#cd7600}
.sm-clockbar{flex:1;min-width:38px;height:5px;background:#5376fc;border-radius:3px;position:relative}
.sm-clockbar::before{content:"";position:absolute;inset:-6px 0;cursor:crosshair}
.sm-clockbar i,.sm-clockbar em{pointer-events:none}
.sm-tariff-tip{position:absolute;bottom:calc(100% + 7px);left:clamp(0px,calc(var(--hover-x) - 76px),calc(100% - 152px));width:152px;justify-content:center;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:2px 7px;max-width:100%;box-sizing:border-box;padding:6px 9px;border-radius:8px;background:#202942;color:white;box-shadow:0 3px 12px #13244a26;font:12px/18px system-ui;font-variant-numeric:tabular-nums;pointer-events:none}
.sm-clockbar:hover::after{content:"";position:absolute;top:-6px;left:var(--hover-x);transform:translateX(-50%);border:4px solid transparent;border-top-color:#202942;pointer-events:none}
.sm-clockbar i{position:absolute;top:0;bottom:0;background:#ffa31c}
.sm-clockbar em{position:absolute;top:-2px;width:2px;height:9px;background:var(--dsw-alias-label-primary,#262e40);box-shadow:0 0 0 1px #fff;border-radius:2px}
.sm-turn-bill{color:var(--dsw-alias-label-secondary,#737b89);font-size:12px;line-height:1.75;overflow-wrap:anywhere;margin:9px 0 3px;font-variant-numeric:tabular-nums}
.sm-turn-bill summary{cursor:pointer;user-select:none;width:fit-content}
.sm-turn-body{padding:4px 0 3px 11px;margin:4px 0;border-left:2px solid #4d6bfe30}
.sm-turn-split{display:flex;gap:12px;flex-wrap:wrap;margin:4px 0;color:var(--dsw-alias-label-primary,inherit)}
.sm-turn-call{margin-left:12px}

.sm-usage-bill{display:flex;flex-direction:column;gap:0;margin-top:14px;padding-top:14px;border-top:1px solid var(--sm-line,#e3e5e8)}

.sm-bill-h{font-size:14px;font-weight:600;color:var(--sm-ink,#0f1115);margin:18px 0 10px}
.sm-bill-h:first-child{margin-top:0}
.sm-bill-kpis{display:flex;flex-wrap:wrap;margin:0 0 4px}
.sm-bill-kpi{flex:1 1 110px;min-width:110px;padding:2px 16px;border-left:1px solid var(--sm-line,#e3e5e8)}
.sm-bill-kpi:first-child{padding-left:0;border-left:0}
.sm-bill-kpi>span{display:block;font-size:11px;color:var(--sm-ink3,#8a8f99)}
.sm-bill-kpi>b{display:block;overflow-wrap:anywhere;font-family:var(--sm-mono);font-size:23px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--sm-ink,#0f1115);line-height:1.35;margin:1px 0}
.sm-bill-kpi>em{display:block;font-style:normal;font-size:11px;color:var(--sm-ink3,#8a8f99)}
.sm-bill-kpi.warn>b{color:var(--dsw-alias-state-warn-primary,#f59e0b)}

.sm-bill-chart{border:1px solid var(--sm-line,#e3e5e8);border-radius:12px;padding:14px 16px;margin:0 0 4px;background:var(--dsw-alias-bg-base,#fff)}
.sm-bill-chart-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 12px;font-size:13px}
.sm-bill-chart-head>b{font-weight:600;color:var(--sm-ink,#0f1115)}
.sm-bill-chart-head>span{font-size:11px;color:var(--sm-ink3,#8a8f99);font-variant-numeric:tabular-nums}
.sm-bill-bars{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(5px,1fr);overflow-x:auto;gap:clamp(2px,0.5vw,7px);align-items:end;height:118px;padding:0 2px;background:repeating-linear-gradient(to top,transparent,transparent 28px,var(--sm-line,#e3e5e8) 28px,var(--sm-line,#e3e5e8) 29px)}
.sm-bill-bar{display:flex;align-items:flex-end;justify-content:center;height:100%}
.sm-bill-bar>i{display:block;width:62%;max-width:44px;min-height:2px;background:var(--sm-accent,#4d6bfe);border-radius:4px 4px 0 0}
.sm-bill-axis{display:flex;justify-content:space-between;margin:6px 0 0;font-size:10.5px;color:var(--sm-ink3,#8a8f99)}

.sm-bill-rank{display:flex;flex-direction:column;gap:12px;margin:0 0 4px}
.sm-bill-rank-row{display:flex;flex-direction:column;gap:4px}
.sm-bill-rank-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.sm-bill-rank-top>b{font-size:13px;font-weight:600;color:var(--sm-ink,#0f1115);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-bill-rank-top>span{font-family:var(--sm-mono);font-variant-numeric:tabular-nums;font-size:13px;color:var(--sm-ink,#0f1115);flex:none}
.sm-bill-rank-sub{font-size:11px;color:var(--sm-ink3,#8a8f99)}
.sm-bill-share{height:5px;border-radius:3px;background:color-mix(in srgb,var(--sm-ink,#0f1115) 7%,transparent);overflow:hidden}
.sm-bill-share>i{display:block;height:100%;border-radius:3px;background:var(--sm-accent,#4d6bfe)}

.sm-bill-days{max-height:360px;display:flex;flex-direction:column;margin:0 0 4px;border:1px solid var(--sm-line,#e3e5e8);border-radius:12px;overflow:auto}
.sm-bill-day{display:grid;flex:none;grid-template-columns:88px 1fr auto auto;align-items:center;gap:10px;padding:8px 14px;font-size:12px;border-top:1px solid var(--sm-line,#e3e5e8)}
.sm-bill-day:first-child{border-top:0}
.sm-bill-day>b{font-weight:600;color:var(--sm-ink,#0f1115);white-space:nowrap}
.sm-bill-day>span{color:var(--sm-ink3,#8a8f99);font-variant-numeric:tabular-nums}
.sm-bill-day>em{font-style:normal;font-family:var(--sm-mono);font-variant-numeric:tabular-nums;color:var(--sm-ink,#0f1115)}
.sm-bill-day.zero>em{color:var(--sm-ink3,#8a8f99)}

.sm-bill-pills{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.sm-bill-pill{padding:4px 12px;border:1px solid var(--sm-line,#e3e5e8);border-radius:999px;background:var(--dsw-alias-bg-base,#fff);color:var(--sm-ink2,#4e5561);font:inherit;font-size:12px;cursor:pointer;transition:background .15s,border-color .15s}
.sm-bill-pill:hover{background:var(--dsw-alias-interactive-bg-hover,#f2f3f5)}
.sm-bill-pill.active{background:var(--sm-accent,#4d6bfe);border-color:var(--sm-accent,#4d6bfe);color:#fff}
.sm-bill-filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 14px}
.sm-bill-select,.sm-bill-date{height:30px;padding:0 8px;border:1px solid var(--sm-line,#e3e5e8);border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:var(--sm-ink,#0f1115);font:inherit;font-size:12px}
.sm-bill-select{max-width:200px}
.sm-price-editor{margin:14px 0;padding:12px 14px;border-radius:12px;border:1px solid var(--sm-line,#e3e5e8);font-size:13px;color:var(--sm-ink,#0f1115)}
.sm-price-editor summary{cursor:pointer;font-weight:600}
.sm-price-rule{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(195px,100%),1fr));gap:10px 12px;padding:10px 0 14px;border-top:1px solid var(--sm-line,#e3e5e8)}
.sm-price-rule label:first-of-type{grid-column:span 2}
.sm-price-editor{container-type:inline-size}
@container(max-width:405px){.sm-price-rule label:first-of-type{grid-column:1/-1}}
.sm-price-rule label{display:flex;flex-direction:column;gap:5px;min-width:0;color:var(--sm-ink2,#4e5561);font-size:12px}
.sm-price-rule .sm-bill-select{max-width:100%;width:100%;box-sizing:border-box}
.sm-price-actions{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px}
.sm-price-actions b{margin-right:auto}
.sm-price-actions button:disabled{opacity:.5;cursor:default}
.sm-price-editor>.sm-price-actions button:last-of-type{background:var(--sm-accent,#4d6bfe);color:white;border-color:transparent}
`

module.exports = { BILLING_CSS }
