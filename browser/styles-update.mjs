const UPDATE_CSS = `
.sm-panel-update{margin-left:auto;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;min-width:0}
.sm-up-dialog{box-sizing:border-box;width:min(438px,94vw);max-height:88vh;padding:20px;border:1px solid var(--dsw-alias-border-l2,#dce4fa);border-radius:16px;color:var(--dsw-alias-label-primary,#17244a);background:var(--dsw-alias-bg-base,#fff);box-shadow:0 18px 70px #14275030;font:14px/1.55 system-ui;text-align:left}
.sm-up-dialog[open]{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
.sm-up-dialog::backdrop{background:#0c19384a}
.sm-up-row,.sm-up-dialog label{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.sm-up-dialog select{border:1px solid #829af764;border-radius:8px;padding:7px;color:inherit;background:var(--dsw-alias-bg-base,#fff);max-width:100%}
.sm-up-dialog small{display:block;font-size:12px;opacity:.8}
.sm-up-dialog hr{width:100%;margin:0;border:0;border-top:1px solid #829af740}
.sm-up-dialog a,.sm-up-dialog summary{color:var(--dsw-alias-brand,#4765df);cursor:pointer}
.sm-up-report,.sm-up-dialog code{display:block;overflow-wrap:anywhere;white-space:normal;border-radius:10px;background:#7287ef10;padding:10px;font-size:12px}
.sm-up-dialog code{margin:8px 0;user-select:text}
.sm-up-report>div{display:flex;justify-content:space-between;gap:8px;margin:5px 0}
.sm-up-report>div:not(.sm-up-row){display:grid;grid-template-columns:1fr 1fr auto}
.sm-up-report>div span:last-child{white-space:nowrap}
`
module.exports = { UPDATE_CSS }
