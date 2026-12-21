const ARCADE_CSS=`.sm-life .arcade{padding:14px;gap:12px;container-type:inline-size}
.arc-row,.arc-hud{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.sm-life .arc-row button{padding:5px 11px;font-size:12px}
.arc-field{position:relative;isolation:isolate;overflow:hidden;border-radius:17px;background:radial-gradient(ellipse at 45% 116%,#ae85ee 0%,transparent 56%),radial-gradient(ellipse at 92% 45%,#345ec2,transparent 58%),linear-gradient(150deg,#0e1946,#2d327d 56%,#5554b1);color:#fff;height:clamp(380px,65cqw,490px);user-select:none}
.arc-field.catching{touch-action:none;cursor:crosshair}
.arc-sky,.arc-sky svg,.arc-sky i,.arc-stage,.arc-time,.arc-player,.arc-net,.arc-star,.arc-burst{position:absolute;pointer-events:none}
.arc-sky{inset:0;overflow:hidden;z-index:-1}
.arc-sky svg{width:100%;height:33%;left:0;bottom:0}
.arc-sky i{animation:arc-glint 3.7s ease-in-out infinite alternate;color:#e1f5ff;font-style:normal}
.arc-sky:after{content:"";position:absolute;top:16%;left:-14%;width:130%;height:43%;border-bottom:2px solid #80dbfa45;border-radius:50%;transform:rotate(-18deg);box-shadow:0 13px 26px #52e9ff1c,inset 0 -18px 36px #82caff20}
.arc-hud{padding:13px 17px;gap:4px;font:600 13px/20px system-ui;font-variant-numeric:tabular-nums;color:#dfeaff}
.arc-hud span:first-child,.arc-hud span:nth-child(4){color:#ffe7a7}
.arc-time{top:46px;left:4%;height:4px;width:92%;background:#ffffff26;border-radius:8px}
.arc-time i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,#a995ff,#7ef5ff)}
.arc-stage{inset:58px 12px 12px;pointer-events:auto}
.arc-cover,.arc-quiz{height:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;gap:9px;animation:arc-in .45s ease-out}
.arc-cover{padding:0 11px;color:#e2efff;font-size:13px}
.arc-cover>b{font-size:23px;letter-spacing:2px;color:white}
.arc-orbit{position:relative;height:39%;width:100%;min-height:68px;animation:arc-float 3.4s ease-in-out infinite}
.arc-orbit:before,.arc-orbit:after{content:"";position:absolute;bottom:0;left:50%;width:clamp(115px,28%,210px);height:18%;border:1px solid #b6eaff8c;border-radius:50%;transform:translateX(-50%);background:#b5d1ff17;z-index:-1}
.arc-orbit:after{transform:translateX(-50%) scale(1.26);background:none;border-color:#bce4ff50}
.sm-life .arc-field :is(video,img){display:block;height:100%;width:100%;object-fit:contain;pointer-events:none;background:none;border-radius:0}
.sm-life .arc-field button{color:#fff;border-color:#e5efff50;background:#eaf4ff1a;font-weight:600}
.sm-life .arc-field button:hover{background:#eaf4ff38}
.sm-life .arc-field .arc-primary{margin-top:5px;border-radius:30px;padding:10px 36px;background:linear-gradient(115deg,#fff,#d4ecff);color:#2a4097;box-shadow:0 5px 16px #13195333;font-size:15px}
.sm-life .arc-field .arc-primary:hover{background:#fff;transform:translateY(-1px)}
.arc-reward{color:#ffecac;animation:arc-in .65s ease-out;font-weight:600}
.arc-cards{height:100%;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));max-width:520px;gap:clamp(5px,1.3cqw,10px);margin:auto;perspective:900px}
.sm-life .arc-cards button,.sm-life .arc-cards button:hover{border:0;background:transparent;padding:0;min-height:0;position:relative;opacity:1}
.arc-cards span,.arc-cards i,.arc-cards b{position:absolute;inset:0;border-radius:11px;display:grid;place-items:center}
.arc-cards span{transform-style:preserve-3d;transition:transform .36s}
.arc-cards i,.arc-cards b{backface-visibility:hidden;border:1px solid #accaff99;overflow:hidden}
.arc-cards i{font:normal 26px system-ui;color:#ffefc8;background:radial-gradient(circle,#849ef3,transparent 60%),linear-gradient(145deg,#586ccc,#3d4399);box-shadow:inset 0 0 0 4px #5867bb,inset 0 0 0 5px #b5c9ff61}
.arc-cards i:after{content:"";position:absolute;width:29px;height:29px;transform:rotate(45deg);border:1px solid #d5e7ff80;border-radius:7px}
.arc-cards button:hover i{filter:brightness(1.12)}
.arc-cards b,.arc-cards .up span{transform:rotateY(180deg)}
.arc-cards b{background:linear-gradient(#e8edff,#afc9ff);grid-template-rows:minmax(0,1fr) 18px}
.sm-life .arc-cards b img{max-width:none;width:170%}
.arc-cards em{font:600 11px system-ui;color:#243c81}
.arc-cards .matched b{background:#bff4ef;border:2px solid #81ffd5;animation:arc-glint .38s reverse}
.arc-cover:has(.arc-reward) .arc-orbit:after{animation:arc-ring 1.2s ease-out both}
@keyframes arc-ring{from{opacity:1;transform:translateX(-50%) scale(.8)}to{opacity:0;transform:translateX(-50%) scale(2)}}
.arc-player{bottom:-3%;width:65%;height:32%;transform:translateX(-50%)}
.arc-net{top:72%;transform:translateX(-50%);height:4%;border-radius:50%;border-bottom:3px solid #ffeba2;box-shadow:0 3px 8px #ffdc815c}
.arc-star{color:#ffe485;font:26px/1 system-ui;text-shadow:0 0 7px #ffbd5e99;transform:translate(-50%,-50%)}
.arc-star:after{content:"";position:absolute;width:4px;height:46px;bottom:80%;left:44%;background:linear-gradient(transparent,#ffefacbb);border-radius:50%}
.arc-burst{font-weight:700;color:#ffeca9;text-shadow:0 1px 4px #19246b;white-space:nowrap;animation:arc-points .72s both}
.arc-burst i{position:absolute;left:50%;top:0;animation:arc-sparks .65s both}
.arc-bubble{background:#f4f7ff;color:#2d408a;padding:9px 17px;border-radius:17px 17px 17px 4px;max-width:87%;font-weight:600}
.sm-life .arc-quiz :is(img,video){height:40%;min-height:0}
.arc-quiz>div:last-child{display:grid;grid-template-columns:1fr 1fr;gap:7px;width:min(94%,380px)}
.sm-life .arc-quiz .correct{background:#207762}
@container(max-width:410px){.arc-hud{font-size:11px;padding:12px 8px}.arc-stage{inset:58px 7px 9px}.sm-life .arc-row button{padding:5px 8px}.arc-cover{font-size:12px;gap:6px}.arc-field{height:378px}.arc-cover>b{font-size:19px}}
@keyframes arc-glint{from{opacity:.38}to{opacity:1}}
@keyframes arc-in{from{opacity:0;transform:translateY(10px)}}
@keyframes arc-float{50%{transform:translateY(-5px)}}
@keyframes arc-points{from{transform:translate(-50%,-20%)}to{opacity:0;transform:translate(-50%,-190%)}}
@keyframes arc-sparks{from{transform:rotate(var(--a)) translateY(-7px)}to{transform:rotate(var(--a)) translateY(-44px);opacity:0}}
@media(prefers-reduced-motion:reduce){.arc-field *{animation:none!important;transition:none!important}}
`
module.exports={ARCADE_CSS}
