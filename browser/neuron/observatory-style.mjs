module.exports = `
:host{display:block;isolation:isolate;color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
main{position:absolute;inset:0;overflow:hidden;background:#060f27;color:#edf6ff;font:14px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;text-align:left;container-type:size;--line:1px solid #c2c8ff3b;--muted:#c2c9f4}
canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
main:before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(#060721bf,transparent 20%,transparent 76%,#0b082cc9)}
header,nav,aside,footer,section,output{position:absolute;z-index:2}
header,button,label,footer,section,.row{display:flex;align-items:center;gap:9px}
header{left:2.6%;right:2.6%;top:22px}
svg{flex:none;width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round}
header>svg{width:40px;height:40px;color:#b4deff;filter:drop-shadow(0 0 3px #9086ff)}
h1{font-size:21px;letter-spacing:.11em;line-height:1.3;margin:0 0 3px;font-weight:620}
small,output{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
button,input{font:inherit;color:inherit;background:none;border:none;min-width:0}
button{cursor:pointer;justify-content:center;min-height:34px;padding:6px 11px;border-radius:10px;font-size:13px;white-space:nowrap;transition:background .2s,color .2s}
button:hover,button[aria-pressed=true]{background:#9383ff42;color:white}
button:focus-visible,input:focus-visible{outline:2px solid #7acfff;outline-offset:1px}
button:disabled{opacity:.4;cursor:default}
header button,label,aside,footer,section,nav{border:var(--line);background:linear-gradient(120deg,#28306bbd,#100e32ba);backdrop-filter:blur(18px);box-shadow:0 12px 36px #02071932,inset 0 1px #ffffff06;color:#daebff}
header button,label{height:38px;border-radius:12px}
label{margin-left:auto;padding:0 12px;color:#aaccef}
input[type=search]{width:clamp(120px,17cqw,230px);color:#fff;font-size:13px;outline:none}
label:focus-within{border-color:#78bdff}
input::placeholder{color:#a0b8d4}
nav{left:2.6%;top:50%;transform:translateY(-54%);padding:9px;width:158px;max-height:calc(100% - 228px);overflow:auto;border-radius:18px;scrollbar-width:thin}
nav button{width:100%;justify-content:flex-start;margin:2px 0;gap:12px;padding:8px 12px;color:#c1d9f5}
nav button[aria-pressed=true]{background:linear-gradient(105deg,#495fecdb,#9664ef65);box-shadow:inset 0 0 0 1px #86c9ff36}
nav small{margin-left:auto;color:inherit}
i{display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;box-shadow:0 0 4px currentColor}
nav button:last-child{border-top:1px solid #acccff28;margin-top:6px;color:#ffe1a9}
aside{top:50%;right:2.6%;transform:translateY(-56%);width:clamp(205px,21cqw,292px);padding:20px;border-radius:20px;background:radial-gradient(ellipse at top left,#614e9d87,transparent 70%),#101436e6}
aside h2{margin:12px 0 6px;font-size:18px;line-height:1.55;color:white;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
aside p{font-size:13px;line-height:1.9;color:#c4d9f3;overflow:auto;max-height:min(19cqh,154px);overflow-wrap:anywhere;scrollbar-width:thin;margin:8px 0 15px}
aside button{background:linear-gradient(110deg,#545de6,#8465d9);width:100%;margin-top:16px;color:white}
aside button:hover{background:#478cff}
.browse{justify-content:space-between;flex-wrap:nowrap;margin-top:10px}
.browse button{width:32px;min-height:24px;margin:0;background:#8eb8ff18;font:18px/1 Arial;padding:3px}
.browse small{white-space:nowrap}
#type{color:#b4ddff;letter-spacing:.06em}
#dateText{display:block;border-top:1px solid #afceff22;padding-top:12px}
section{bottom:96px;left:50%;transform:translateX(-50%);border-radius:26px;padding:4px 8px;gap:1px}
section button{padding:7px 10px;border-radius:20px}
section button:nth-child(3){margin-right:6px}
section button:nth-child(4){margin-left:6px}
footer{bottom:22px;left:50%;transform:translateX(-50%);width:min(790px,94%);border-radius:18px;padding:10px 14px;gap:12px}
footer button{background:#8382ff38;color:#cfe5ff}
footer input[type=date]{font-size:13px;min-width:120px;width:127px}
.track{position:relative;flex:1;height:34px;min-width:38px}
#bars{position:absolute;inset:1px 7px 12px;display:flex;gap:2px;align-items:flex-end}
#bars b{background:linear-gradient(#c6a6ff,#70bbff90);border-radius:2px;flex:1}
input[type=range]{position:absolute;width:100%;left:0;bottom:0;margin:0;height:14px;accent-color:#b2baff;cursor:pointer}
output{left:50%;transform:translateX(-50%);top:88px;pointer-events:none;text-align:center;text-shadow:0 1px 6px #001325;width:60%}
#daily{white-space:nowrap} .row{flex-wrap:wrap}
@container(max-width:900px){
  nav{width:132px;padding:5px}nav button{padding:6px 9px;gap:8px}
  aside{padding:14px;width:185px}header{gap:6px}header button span{display:none}
  header>svg{width:29px}h1{font-size:17px}aside h2{font-size:15px}
}
@container(max-width:680px) or (max-height:555px){
  header{top:10px}header>svg,#daily{display:none}header button{padding:7px}
  nav{overflow-x:auto;scrollbar-width:none;top:66px;left:3%;right:3%;width:auto;display:flex;transform:none;padding:2px;border-radius:12px;max-height:none}
  nav button{flex:none;width:auto;padding:4px 8px;min-height:28px;font-size:12px}nav button:last-child{margin:2px;border:none}
  aside{top:auto;bottom:127px;padding:10px;transform:none;width:170px}aside p{max-height:58px;margin:4px 0}aside h2{margin:4px 0;-webkit-line-clamp:1}
  aside button{margin-top:6px;min-height:27px;padding:3px}
  footer{bottom:10px;padding:6px;gap:4px}section{bottom:68px}
  output{top:114px;left:4%;width:50%;transform:none;text-align:left}
}
@container(max-width:500px){
  section button span{display:none}
  header{gap:3px}input::placeholder{color:transparent}label:before{content:"搜索";font-size:12px}label:focus-within:before{display:none}header button{padding:5px}label{padding:6px}label svg{display:none}input[type=search]{width:56px}
  h1{font-size:15px}header small{font-size:10px;display:block;max-width:130px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}section button{padding:6px}
  aside{max-width:44%}aside p,#dateText{display:none}footer button{padding:5px}
}
@container(max-height:440px){aside p,#dateText,.browse{display:none}aside{bottom:110px}section{left:3%;transform:none}}
`
