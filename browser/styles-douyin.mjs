const DOUYIN_CSS = `
.sm-dy-composer{box-sizing:border-box;min-width:0;padding:0 var(--dsh-composer-side-clearance,16px) 4px;display:flex;flex-direction:column;align-items:center;container-type:inline-size;font-family:var(--dsw-font-family,inherit);color:var(--dsw-alias-label-secondary,#707580)}
.sm-dy-input-card{box-sizing:border-box;width:100%;max-width:var(--dsh-composer-card-max-width,912px);--dsw-elevation-stroke-color:var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-panel,24px);background:var(--dsw-specific-input-major,Canvas);box-shadow:var(--dsw-elevation-soft,0 0 0 1px #8883,0 3px 12px #0000000a);font-size:var(--dsh-content-font-size,14px);line-height:calc(24px + var(--dsh-content-font-delta,0px));display:flex;flex-direction:column;gap:12px;padding-top:8px}
.sm-dy-input-card textarea{font:inherit;box-sizing:border-box;border:none;outline:none;box-shadow:none;resize:none;field-sizing:content;white-space:pre-wrap;overflow-wrap:anywhere;min-height:36px;max-height:var(--dsh-composer-text-max-height,336px);overflow-y:auto;min-width:0;width:calc(100% - 4px);margin:0 4px 0 0;padding:4px 8px 0 14px;background:transparent;color:var(--dsw-alias-label-primary,CanvasText);caret-color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.sm-dy-input-card textarea::placeholder{color:var(--dsw-alias-label-caption,#93979f)}
.sm-dy-input-row{display:flex;align-items:center;min-width:0;gap:10px;padding:4px 8px 8px;font-size:13px;line-height:20px}
.sm-dy-contact-icon,.sm-dy-input-row button{border:0;padding:0;width:32px;height:32px;flex:none;display:grid;place-items:center;border-radius:50%}
.sm-dy-contact-icon{background:var(--dsw-specific-selector,#8891a014);color:var(--dsw-alias-label-primary,CanvasText)}
.sm-dy-recipient{flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.sm-dy-input-row button{cursor:pointer;background:var(--dsw-alias-button-info-fill,#4d6bfe);color:var(--dsw-alias-label-on-color,white);transition:background-color .1s}
.sm-dy-input-row button:hover:enabled{background:var(--dsw-alias-button-info-hover,#3656db)}
.sm-dy-input-row button:disabled{opacity:.4;cursor:default}
.sm-dy-input-row button[aria-busy=true]{opacity:1;cursor:progress}
.sm-dy-input-dock{box-sizing:content-box;display:flex;align-items:center;justify-content:center;font-size:12px;text-align:center;min-height:calc(22px + var(--dsh-content-font-delta-secondary,0px));padding:4px 44px 0;overflow-wrap:anywhere;color:var(--dsw-alias-label-caption,#858995)}
@container (max-width:1000px){.sm-dy-input-dock{min-height:36px}}
@container (max-width:360px){.sm-dy-channel{display:none}.sm-dy-input-row{gap:6px}.sm-dy-input-dock{padding-inline:24px}}
.sm-dy .dy-line,.sm-dy .dy-contact{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.sm-dy header.dy-line{background:linear-gradient(112deg,#29438d,#4e6bde);border-radius:14px;padding:12px 16px}
.sm-dy header b{font-size:17px;letter-spacing:0}
.sm-dy header span{display:flex;align-items:center;gap:10px;flex-wrap:wrap;overflow-wrap:anywhere}
.sm-dy header small{opacity:.92}
.sm-dy header button{border-color:#ffffff50;background:#ffffff12;color:white}
.sm-dy header button:hover{background:#ffffff29}
.sm-dy section{gap:9px;padding:14px 16px;border-radius:14px}
.sm-dy button{padding:5px 12px;border-radius:8px}
.sm-dy button:disabled{cursor:default;opacity:.55}
.sm-dy .dy-primary{background:#4564df;color:white;border-color:transparent}
.sm-dy .dy-primary:hover{background:#3655cd}
.sm-dy .dy-line label,.sm-dy .dy-contact label{padding:0;background:none;justify-content:flex-start}
.sm-dy .dy-contact label{flex:1 1 235px}
.sm-dy .dy-person{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#7398ff0e}
.sm-dy .dy-person>div{flex:1;min-width:90px;overflow-wrap:anywhere}
.sm-dy .dy-person small{display:block}
.sm-dy .dy-person footer{align-items:center;gap:10px}
.sm-dy .dy-person .dy-avatar{display:grid;place-items:center;object-fit:cover;background:#5172ff22;color:#5376eb;border-radius:50%;width:38px;height:38px;font-weight:600}
.sm-dy .dy-person a{color:var(--lc)}
.sm-dy .dy-bound{color:#139a74;font-size:12px}
.sm-dy .dy-contact input{flex:1;background:#7995ff0c;padding:6px 10px}
.sm-dy input[type=checkbox]{margin:0;width:15px;height:15px;cursor:pointer}
.sm-dy details{min-width:0;border-top:1px solid #7892d728;padding-top:8px}
.sm-dy summary{cursor:pointer;font-weight:500;user-select:none}
.sm-dy summary::marker{color:var(--lc)}
.sm-dy details[open]>:not(summary){margin-top:8px}
.sm-dy details>small{display:block}
.sm-dy .dy-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:8px}
.sm-dy .dy-history .dy-line input,.sm-dy .dy-history .dy-line select{width:auto;min-width:0;max-width:100%}
.sm-dy .dy-history input[placeholder]{flex:1 1 140px}
.sm-dy .dy-log{max-height:390px;overflow:auto;display:grid;gap:7px}
.sm-dy .dy-log article{display:block;padding:10px 14px;border-radius:10px;background:#6388ee0d}
.sm-dy .dy-day{display:flex;align-items:center;gap:12px;color:#6383d7;font-size:12px;margin:8px 0}
.sm-dy .dy-day:before,.sm-dy .dy-day:after{content:"";height:1px;background:#6383d730;flex:1}
.sm-dy .dy-meter{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.sm-dy .dy-sync{color:#5076de}
.sm-dy .dy-meter small{font-variant-numeric:tabular-nums}
.sm-dy .dy-dot{width:7px;height:7px;border-radius:50%;background:#98a3bb}
.sm-dy .dy-dot.on{background:#17b680}
.sm-dy .dy-dot.hold{background:#e9a225}
.sm-life.sm-dy{container-type:inline-size;gap:12px}
.sm-dy [hidden],.sm-dy footer:empty{display:none!important}
.sm-dy .dy-mail{padding:16px 18px;gap:13px;border-color:#7595ef33;background:linear-gradient(120deg,#7895ff0b,#7bb3fd06)}
.sm-dy .dy-profile{background:transparent;padding:0;gap:12px}
.sm-dy .dy-profile .dy-avatar{width:44px;height:44px}
.sm-dy .dy-name{display:flex;align-items:center;gap:8px;font-size:15px}
.sm-dy .dy-name span{font-size:11px;color:var(--dsw-alias-state-business-primary,#5075f7);border-radius:6px;background:#5b7afa15;padding:0 6px}
.sm-dy .dy-meter{font-size:12px;gap:6px;opacity:.86}
.sm-dy .dy-meter span:before{content:'·';margin-right:6px;opacity:.55}
.sm-dy .dy-gear{display:inline-flex;align-items:center;gap:6px;border-color:transparent;color:var(--dsw-alias-state-business-primary,#5075f7);padding:6px 9px}
.sm-dy .dy-gear[aria-expanded=true]{background:#6484f91a}
.sm-dy .dy-run{justify-content:flex-start;gap:14px}
.sm-dy .dy-run .dy-primary{padding:6px 18px;font-weight:500}
.sm-dy .dy-next{margin-inline-start:auto;font-variant-numeric:tabular-nums}
.sm-dy .dy-centers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.sm-dy .dy-centers button{position:relative;display:flex;gap:9px;justify-content:center;align-items:center;padding:14px 5px;border:1px solid transparent;border-radius:13px;font-size:14px;font-weight:500;background:#7493ef0d}
.sm-dy .dy-centers button:hover,.sm-dy .dy-centers button[aria-expanded=true]{background:#6485ff17;border-color:#597ffa55}
.sm-dy .dy-symbol{display:grid;place-items:center;width:32px;height:32px;border-radius:10px;background:#577dff12;color:var(--dsw-alias-state-business-primary,#4d70eb)}
.sm-dy .dy-unread{position:absolute;width:7px;height:7px;right:12px;top:11px;border-radius:50%;background:#ff5266}
.sm-dy .dy-centers small{font-size:11px;font-variant-numeric:tabular-nums;opacity:.68}
.sm-dy .dy-tabs{gap:4px;padding:4px;border-radius:12px;background:#7c98f310}
.sm-dy .dy-tabs button{flex:1 1 auto;border:none}
.sm-dy .dy-tabs button[aria-pressed=true]{background:var(--dsw-specific-input-major,Canvas);color:var(--dsw-alias-state-business-primary,#5075f7);box-shadow:0 1px 5px #304b9b14}
.sm-dy summary{display:flex;align-items:center;gap:6px}
.sm-dy summary::before{content:'+';color:var(--lc);font-size:16px}
.sm-dy details[open]>summary::before{content:'−'}
@container (max-width:660px){.sm-dy .dy-centers{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.sm-dy .dy-centers button{padding-block:9px}.sm-dy .dy-mail{padding:12px}.sm-dy .dy-next{margin-inline-start:0}}
@container (max-width:420px){.sm-dy .dy-run,.sm-dy .dy-profile{gap:7px}.sm-dy .dy-meter{gap:4px}.sm-dy .dy-gear{padding-inline:3px}.sm-dy .dy-centers button{font-size:13px;gap:6px}.sm-dy .dy-symbol{width:25px;height:25px}.sm-dy .dy-profile .dy-avatar{width:36px;height:36px}}
`
module.exports = { DOUYIN_CSS }
