export const SURFACE_CSS = `
:root {
  --bg:#f5f6fa; --surf-2:#f3f5fa; --surf-3:#e5eaf4; --line:#dce1eb; --line-hi:#bac4d5;
  --acc:#214fd7; --acc-soft:#edf2ff; --fg:#111c35; --fg-2:#35445e; --mut:#53617b;
  --glass:rgba(250,251,254,.94); --sh-1:0 2px 5px #0b245407,0 16px 42px -26px #0b245430;
  --f-serif:Georgia,"Times New Roman",serif;
}
html[data-theme=dark] {
  --bg:#101522; --surf-1:#171f30; --surf-2:#11192a; --surf-3:#1f2a40;
  --line:#2c3850; --line-hi:#485775; --glass:rgba(16,21,34,.94); --mut:#a8b6cd;
  --acc:#95b6ff; --acc-soft:#202f4c;
}
[hidden]{display:none!important}
html{scroll-padding-top:86px}
footer strong{color:var(--fg)}
code,.sub,.hero-split>*{min-width:0;overflow-wrap:anywhere}
h1 code,.spec-meta code{white-space:normal}
.tbl-wrap{max-width:100%;overflow-x:auto}
html[data-theme=dark] footer{color:var(--fg-2)}
.tb-in{min-height:66px;max-width:1140px}
.tb-brand{font-size:16px;letter-spacing:-.55px}
.tb-brand em{color:var(--acc);font-size:1.1em}
.brand-ic{color:var(--acc);width:25px;height:25px}
.tb-nav a{font-size:13.5px}
.tb-nav a[aria-current=page]{color:var(--acc);background:var(--acc-soft);border-color:transparent}
.cmd-trig,.icon-btn,.langs{border-color:var(--line)}
.tb-util{gap:10px}
.langs a{padding:7px 8px}
.wrap,.tb-in{box-sizing:border-box}
.wrap{max-width:1180px;padding:36px 20px 52px}
:where(.grid,.spec-split,.desk,.row,.fgrid,.tb-in,.proof,.vs-grid)>*{min-width:0}
h1,h2,h3,dd,pre,.box,.card,.panel,footer,.k b,.mut,.probar{overflow-wrap:anywhere}
button,.btn,input,select,textarea{max-width:100%}
button,.btn{line-height:1.35;white-space:normal;overflow-wrap:normal;word-break:normal}
td .btn,td button{white-space:nowrap}
button.pri,.btn.pri{background:var(--acc);border-color:var(--acc);color:var(--acc-fg)}
button.pri:hover,.btn.pri:hover{opacity:1;background:color-mix(in srgb,var(--acc) 90%,var(--fg));box-shadow:0 4px 10px #173a9d1a}
button:not(:disabled):active,.btn:active{transform:scale(.975)}
:where(a,button,input,textarea,summary,select):focus-visible,.dropzone:focus-within{outline:3px solid var(--acc);outline-offset:3px}
:where(.panel,.box,.card) a:not(.btn){color:var(--acc)}
.hero-split{display:grid;grid-template-columns:minmax(0,1.68fr) minmax(0,1fr);align-items:center;gap:18px;padding:0;border:none;margin:0 0 29px;min-height:165px}
.hero-split h1{font:600 clamp(42px,4.55vw,64px)/1.07 var(--f-sans);letter-spacing:-.061em;margin:0 0 14px;text-wrap:balance}
.hero-split h1 em{font:italic 400 1.06em/1 var(--f-serif);color:var(--acc);letter-spacing:-.062em}
.hero-split .topic{font-size:clamp(29px,3.2vw,47px);letter-spacing:-.042em}
.hero-split .sub{font-size:clamp(16px,1.25vw,18px);line-height:1.55;max-width:55ch;letter-spacing:-.012em;color:var(--mut)}
.ledger{display:block;width:100%;border:0;color:var(--acc);pointer-events:none}
.engraving{transform-origin:50% 50%;transition:transform .65s var(--ease)}
[data-workspace=maps] .engraving{transform:rotate(-8deg) scaleY(.86)}
[data-workspace=commerce] .engraving{transform:rotate(6deg) scaleY(.94)}
[data-workspace=website] .engraving{transform:scaleX(.92) rotate(-3deg)}
[data-workspace=data] .engraving{transform:rotate(-3deg) scale(.94,.78)}
.workbench{border-radius:16px;position:relative}
.tabs{position:relative;padding:0 20px;flex-wrap:nowrap;background:var(--surf-1);justify-content:space-between;gap:0;overflow-x:auto;scrollbar-width:thin}
.tab{white-space:nowrap;flex:1 0 auto;gap:10px;min-height:61px;font-size:15px;font-weight:600;letter-spacing:-.014em}
.tab .ic{width:19px;height:19px}
.tab:hover{color:var(--acc);background:var(--surf-2)}
.tab[aria-selected=true]{color:var(--acc);border-bottom-width:3px}
.tab:focus-visible{outline-offset:-5px}
.panel.active{animation:none}
.panel{padding:clamp(20px,3vw,36px)}
.panel:has(>.desk){padding:0}
.desk{display:grid;grid-template-columns:1fr 1fr}
.desk>div{padding:clamp(24px,2.65vw,36px) clamp(26px,3.2vw,44px) 26px}
.desk h2,.directory h2{font-weight:620;font-size:clamp(24px,2vw,30px);letter-spacing:-.04em;line-height:1.2;margin:0}
.formats{margin:5px 0 21px;color:var(--mut);font-size:14px}
.desk .dropzone{isolation:isolate;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;background:color-mix(in srgb,var(--acc-soft) 57%,var(--surf-1));border:1px dashed color-mix(in srgb,var(--acc) 58%,var(--surf-1));border-radius:10px;padding:20px 12px;min-height:147px;text-align:center;gap:3px;margin:0}
.desk .dropzone .ic{color:var(--acc);width:30px;height:30px;margin-bottom:7px;stroke-width:1.55;transition:transform .24s var(--ease)}
.dropzone strong{color:var(--acc);font-weight:650}
.dropzone .filemeta{color:var(--mut);font-size:12.5px}
.desk .dropzone input[type=file]{position:absolute;inset:0;width:100%;height:100%;opacity:0;max-width:none;cursor:pointer}
.dropzone:hover .ic,.dropzone.drag .ic{transform:translateY(-4px)}
.desk .dropzone:hover,.desk .dropzone.drag{background:var(--acc-soft);border-color:var(--acc)}
.entry-line,.report-head,.balance,.receipt header,.directory>.row{display:flex;justify-content:space-between;align-items:center;gap:10px}
.entry-line{margin:4px 0 9px}
.flat,.flat:hover{padding:4px 0;border:0;box-shadow:none;background:none;color:var(--acc);font-weight:600}
.flat:hover{text-decoration:underline;text-underline-offset:3px}
.flat span{font:600 13px var(--f-mono)}
.actions{margin:4px 0 14px;gap:10px}
.actions button{min-height:46px;font-size:14px;border-radius:8px;padding:12px 20px;flex:1 1 auto}
.actions .pri{flex-grow:2}
.actions .pri span{font-size:19px;line-height:1;margin-left:5px;transition:transform .22s var(--ease)}
.actions .pri:hover span{transform:translateX(3px)}
.privacy,.hint{font-size:12.5px;line-height:1.5;color:var(--mut);display:flex;align-items:start;gap:7px}
.privacy .ic{margin-top:2px}
details.batch{border-top:1px solid var(--line);padding-top:13px;margin:18px 0 0}
summary{cursor:pointer;font-weight:600}
summary:hover{color:var(--acc)}
.batch summary{font-size:13px;color:var(--fg-2)}
.batch small,.directory small{font:600 11px var(--f-mono);color:var(--acc);margin-left:5px;letter-spacing:0}
.batch .row{margin:11px 0}
.proof{border-left:1px solid var(--line);background:var(--surf-2);scroll-margin-top:10px}
.report-head{margin-bottom:20px}
.report-head h3{margin:0;font-size:18px;font-weight:600;letter-spacing:-.02em}
.stamp{font:600 12px/1.2 var(--f-mono);color:var(--mut);border-left:2px solid currentColor;padding-left:9px}
.receipt{position:relative;background:var(--surf-1);border-radius:7px;border:1px solid var(--line);box-shadow:var(--sh-1);padding:22px 26px 25px;font-variant-numeric:tabular-nums}
.receipt:before{content:"";position:absolute;inset:0 auto auto 26px;width:42px;height:3px;background:var(--acc)}
.receipt header{font:500 13px/1.4 var(--f-mono);gap:8px;flex-wrap:wrap}
.receipt header b{font-size:15px}
.receipt time,.receipt dt{color:var(--mut)}
.receipt dl{margin:16px 0 0;padding-top:16px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;border-top:1px solid var(--line)}
.receipt dd{margin:0;text-align:right;font-weight:550}
.balance{margin-top:16px;padding-top:16px;border-top:1px dashed var(--line-hi);flex-wrap:wrap;font-weight:600}
.balance b{font-size:23px;letter-spacing:-.035em;color:var(--acc)}
.hint{margin:18px 0 4px}
.proof .row,.proof details{margin-top:14px}
.proof ul{padding-left:20px}
#geoSvg{background:var(--surf-1);height:210px;width:100%;border:1px solid var(--line);border-radius:8px}
#geoSvg path,#geoSvg circle{stroke:var(--acc);fill:var(--acc-soft);stroke-width:2}
#geoSvg:empty{display:none}
.plot{padding:12px 0;border-bottom:1px solid var(--line)}
.directory{padding:22px 0}
.guides{border-top:1px solid var(--line);padding:20px 0}
.guides nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr));gap:12px 24px;margin-top:16px}
.guides a{color:var(--fg-2);text-decoration-color:var(--line-hi);text-underline-offset:4px;overflow-wrap:anywhere}
.guides a:hover{color:var(--acc)}
.lookup{padding:18px 0;border-bottom:1px solid var(--line)}
.lookup .row{margin:12px 0}.lookup label{display:block;margin-block:8px}.lookup:first-child{padding-top:0}.lookup h2{margin:0}
.lookup input[type=text]{flex:1 1 185px}
#p5>.row .btn{white-space:normal}
.proof b,.receipt header b{font-weight:650}
.wrap code{overflow-wrap:anywhere;white-space:normal}
.hero-split>*{max-width:100%}
.hero-split .sub{overflow-wrap:anywhere}

.directory>.row{margin-bottom:20px}
.directory small{font-size:14px}
#hubFilter{width:min(300px,100%);font:400 14px var(--f-sans);padding:10px 14px}
.hub-grid{grid-template-columns:repeat(3,minmax(0,1fr));border-radius:10px;overflow:hidden}
.hub-grid a{min-height:65px;padding:14px 18px;font-size:14px;font-weight:550;gap:8px;position:relative}
.hub-grid a:focus-visible{outline-offset:-4px}
.hub-grid .cmd-tag{color:var(--mut);transition:transform .2s var(--ease)}
.hub-grid a:hover .cmd-tag{transform:translateX(-4px);color:var(--acc)}
.hub-grid a:hover{background:var(--acc-soft)}
.cmd-bd.open{z-index:150}
body:has(.cmd-bd.open){overflow:hidden}
button[aria-busy=true]{cursor:progress}
button[aria-busy=true]::after{content:'';width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:working .65s linear infinite}
@keyframes working{to{transform:rotate(360deg)}}
.spec-split .card:has(#out){min-height:100%;background:var(--surf-2)}
.spec-split pre{background:var(--surf-1);min-height:130px;white-space:pre-wrap;overflow-wrap:anywhere}
.spec-hd h1,.masthead h1{font-weight:630;letter-spacing:-.045em}
.k .err,.err{color:var(--bad)}
.k .good,.good{color:var(--ok)}
.k .warn,.warn{color:var(--warn)}
@media(max-width:1070px){
  .tb-nav{display:none}.hero-split h1{font-size:clamp(32px,4.7vw,50px)}
  .tab{min-height:56px;font-size:14px;gap:7px}
  .desk>div{padding:25px}.hub-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:800px){
  .wrap{padding:22px 16px 36px}.hero-split{grid-template-columns:1fr;min-height:0;margin-bottom:24px;position:relative;isolation:isolate}
  .hero-split h1{font-size:clamp(30px,7.9vw,46px);margin:0 0 10px}.hero-split .topic{font-size:30px}
  .hero-split .sub{font-size:15px}.hero-split .ledger{display:none}
  .desk{grid-template-columns:minmax(0,1fr)}.proof{border-left:none;border-top:1px solid var(--line)}
  .tabs{padding:0 7px;scrollbar-width:thin}.tab{min-height:52px;padding:11px 14px}
  .actions button{padding:11px 13px}
}
@media(max-width:640px){
  .tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0;padding:0}
  .tabs .tab{min-width:0;flex-direction:column;font-size:11px;line-height:1.2;padding:11px 2px 9px;gap:6px}
  .tab span{font-size:0}
  .tab span:after{content:attr(data-short);font-size:11px;font-weight:600}
  .tab[aria-selected=true] span:after{font-weight:700}
  .tb-in{min-height:58px}.tb-brand{font-size:15px;gap:6px}.brand-ic{width:21px;height:21px}.tb-util{gap:6px}
  .cmd-trig kbd{display:none}.cmd-trig,.icon-btn{width:44px;height:44px;min-height:44px;justify-content:center;padding:0}
  .hero-langs{margin-bottom:16px}.hero-langs a{padding:9px 12px}
  .hero-split .ledger{display:block;position:absolute;top:-15px;width:130px;right:0;z-index:-1}
  .desk>div{padding:21px 18px}.receipt{padding:20px 15px}.balance b{font-size:20px}
  .formats{font-size:13px}.directory>.row{align-items:stretch;flex-direction:column;gap:14px}
  #hubFilter{width:100%}.hub-grid{grid-template-columns:minmax(0,1fr)}
  .hub-grid a{min-height:56px}.privacy,.hint{font-size:13px}.tabs::-webkit-scrollbar{height:3px;display:block}
  .tabs::-webkit-scrollbar-thumb{background:var(--line-hi)}.receipt dl{font-size:14px}
}
@media(max-width:380px){
  .hero-split .ledger{width:88px;top:-4px}.tb-brand{font-size:14px}.actions button{flex:1 1 100%}
}
@media(prefers-reduced-motion:no-preference){
  .engraving{translate:var(--dx,0) var(--dy,0);transition:translate .28s var(--ease),transform .6s var(--ease)}
  .dropzone.drag{cursor:copy}
  .tabs .tab .ic{transition:transform .22s var(--ease)}
  .tabs .tab:hover .ic{transform:translateY(-2px)}
  .spec-split .card:has(pre[aria-busy=true]){border-color:var(--acc)}
  @view-transition{navigation:auto}
  .topbar{view-transition-name:studio-header}
  ::view-transition-old(root){animation:paper-out .18s ease both}
  ::view-transition-new(root){animation:paper-in .3s var(--ease) both}
  @keyframes paper-out{to{opacity:0;transform:translateX(-7px)}}
  @keyframes paper-in{from{opacity:.3;transform:translateX(13px)}}
  .panel.active{animation:reveal .26s var(--ease)}
  @keyframes reveal{from{clip-path:inset(0 12% 0 0)}to{clip-path:inset(0)}}
  @supports(animation-timeline:view()){
    .hero-split .ledger{animation:lift linear both;animation-timeline:view();animation-range:exit 0% exit 100%}
    @keyframes lift{to{transform:translateY(22px)}}
    .directory h2{animation:register linear both;animation-timeline:view();animation-range:entry 0% entry 100%}
    @keyframes register{from{transform:translateX(-10px)}}
  }
}
@media print{
  :root,html[data-theme=dark]{--bg:#fff;--fg:#000;--mut:#333;--surf-1:#fff;--surf-2:#fff;--acc:#000}
  .desk{display:block}.hero-split,.proof .flat,.workbench~section{display:none!important}
  .proof,.receipt,.workbench{border:0;box-shadow:none}.receipt dl{break-inside:avoid}
}
`;
