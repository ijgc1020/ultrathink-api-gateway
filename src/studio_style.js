/** Studio & pSEO-only CSS (loaded exclusively on renderStudioHtml pages; zero duplication with SHARED_CSS). */
export const STUDIO_CSS = `.hero-langs{display:none}
.hero-split{display:grid;grid-template-columns:minmax(0,1.68fr) minmax(0,1fr);align-items:center;gap:18px;padding:0;border:none;margin:0 0 29px;min-height:165px}
.hero-split>*{min-width:0;max-width:100%;overflow-wrap:anywhere}
.hero-split h1{font:600 clamp(42px,4.55vw,64px)/1.07 var(--f-sans);letter-spacing:-.061em;margin:0 0 14px;text-wrap:balance}
.hero-split h1 em{font:italic 400 1.06em/1 var(--f-serif);color:var(--acc);letter-spacing:-.062em}
.hero-split .topic{font-size:clamp(29px,3.2vw,47px);letter-spacing:-.042em}
.hero-split .sub{font-size:clamp(16px,1.25vw,18px);line-height:1.55;max-width:55ch;letter-spacing:-.012em;color:var(--mut);overflow-wrap:anywhere}
.ledger{display:block;width:100%;border:0;color:var(--acc);pointer-events:none}
.engraving{transform-origin:50% 50%;transition:transform .65s var(--ease)}
[data-workspace=maps] .engraving{transform:rotate(-8deg) scaleY(.86)}
[data-workspace=commerce] .engraving{transform:rotate(6deg) scaleY(.94)}
[data-workspace=website] .engraving{transform:scaleX(.92) rotate(-3deg)}
[data-workspace=data] .engraving{transform:rotate(-3deg) scale(.94,.78)}
.workbench{background:var(--surf-1);border:1px solid var(--line);border-radius:16px;box-shadow:var(--sh-1);overflow:hidden;margin-bottom:var(--s5);position:relative}
.tabs{display:flex;position:relative;padding:0 20px;flex-wrap:nowrap;border-bottom:1px solid var(--line);background:var(--surf-1);justify-content:space-between;gap:0;overflow-x:auto;scrollbar-width:thin}
.tab{position:relative;display:inline-flex;align-items:center;white-space:nowrap;flex:1 0 auto;gap:10px;padding:13px 14px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--mut);cursor:pointer;min-height:61px;font-size:15px;font-weight:600;letter-spacing:-.014em;transition:color var(--dur) var(--ease)}
.tab .ic{width:19px;height:19px}
.tab:hover{color:var(--acc);background:var(--surf-2);border-color:transparent}
.tab.active,.tab[aria-selected=true]{color:var(--acc);border-bottom:3px solid var(--acc);background:transparent;font-weight:700}
.tab.active .ic,.tab[aria-selected=true] .ic{color:var(--acc)}
.tab:focus-visible{outline-offset:-5px}
.panel{display:none;padding:clamp(20px,3vw,36px);overflow-wrap:anywhere}
.panel.active{display:block;animation:none}
.panel:has(>.desk){padding:0}
.panel a:not(.btn){color:var(--acc)}
.desk{display:grid;grid-template-columns:1fr 1fr}
:where(.desk,.proof)>*{min-width:0}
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
.receipt header b,.proof b{font-weight:650}
.receipt header b{font-size:15px}
.receipt time,.receipt dt{color:var(--mut)}
.receipt dl{margin:16px 0 0;padding-top:16px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;border-top:1px solid var(--line)}
.receipt dd{margin:0;text-align:right;font-weight:550}
.balance{margin-top:16px;padding-top:16px;border-top:1px dashed var(--line-hi);flex-wrap:wrap;font-weight:600}
.balance b{font-size:23px;letter-spacing:-.035em;color:var(--acc)}
.hint{margin:18px 0 4px}
.proof .row,.proof details{margin-top:14px}
.proof ul{padding-left:20px}
svg.map{display:block}
#geoSvg{background:var(--surf-1);height:210px;width:100%;border:1px solid var(--line);border-radius:8px}
#geoSvg path,#geoSvg circle{stroke:var(--acc);fill:var(--acc-soft);stroke-width:2}
#geoSvg:empty{display:none}
.plot{padding:12px 0;border-bottom:1px solid var(--line)}
.directory{padding:22px 0}
.directory>.row{margin-bottom:20px}
.directory small{font-size:14px}
#hubFilter{width:min(300px,100%);font:400 14px var(--f-sans);padding:10px 14px}
.hub-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--line);border-left:1px solid var(--line);border-radius:10px;overflow:hidden}
.hub-grid a{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:65px;padding:14px 18px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--surf-1);color:var(--fg);text-decoration:none;font-size:14px;font-weight:550;position:relative;transition:background var(--dur) var(--ease)}
.hub-grid a:focus-visible{outline-offset:-4px}
.hub-grid a:hover{background:var(--acc-soft);color:var(--acc)}
.hub-grid a.feat{background:var(--surf-2);font-weight:700}
.hub-grid .cmd-tag{color:var(--mut);transition:transform .2s var(--ease)}
.hub-grid a:hover .cmd-tag{transform:translateX(-4px);color:var(--acc)}
.guides{border-top:1px solid var(--line);padding:20px 0}
.guides nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr));gap:12px 24px;margin-top:16px}
.guides a{color:var(--fg-2);text-decoration-color:var(--line-hi);text-underline-offset:4px;overflow-wrap:anywhere}
.guides a:hover{color:var(--acc)}
.lookup{padding:18px 0;border-bottom:1px solid var(--line)}
.lookup .row{margin:12px 0}.lookup label{display:block;margin-block:8px}.lookup:first-child{padding-top:0}.lookup h2{margin:0}
.lookup input[type=text]{flex:1 1 185px}
#p5>.row .btn{white-space:normal}
@media(max-width:1070px){.hero-split h1{font-size:clamp(32px,4.7vw,50px)}.tab{min-height:56px;font-size:14px;gap:7px}.desk>div{padding:25px}.hub-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:800px){.hero-split{grid-template-columns:1fr;min-height:0;margin-bottom:24px;position:relative;isolation:isolate}.hero-split h1{font-size:clamp(30px,7.9vw,46px);margin:0 0 10px}.hero-split .topic{font-size:30px}.hero-split .sub{font-size:15px}.hero-split .ledger{display:none}.desk{grid-template-columns:minmax(0,1fr)}.proof{border-left:none;border-top:1px solid var(--line)}.tabs{padding:0 7px}.tab{min-height:52px;padding:11px 14px}.actions button{padding:11px 13px}}
@media(max-width:640px){.panel{padding:var(--s4)}.hero-langs{display:inline-flex;margin-bottom:16px}.hero-langs a{padding:9px 12px}.hero-split .ledger{display:block;position:absolute;top:-15px;width:130px;right:0;z-index:-1}.tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0;padding:0;width:100%}.tabs .tab{min-width:0;flex-direction:column;font-size:11px;line-height:1.2;padding:11px 2px 9px;gap:6px}.tab span{font-size:0}.tab span:after{content:attr(data-short);font-size:11px;font-weight:600}.tab[aria-selected=true] span:after{font-weight:700}.tabs::-webkit-scrollbar{height:3px;display:block}.tabs::-webkit-scrollbar-thumb{background:var(--line-hi)}.desk>div{padding:21px 18px}.receipt{padding:20px 15px}.receipt dl{font-size:14px}.balance b{font-size:20px}.formats{font-size:13px}.directory>.row{align-items:stretch;flex-direction:column;gap:14px}#hubFilter{width:100%}.hub-grid{grid-template-columns:minmax(0,1fr)}.hub-grid a{min-height:56px}.privacy,.hint{font-size:13px}}
@media(max-width:380px){.hero-split .ledger{width:88px;top:-4px}.actions button{flex:1 1 100%}}
@media(prefers-reduced-motion:no-preference){.engraving{translate:var(--dx,0) var(--dy,0);transition:translate .28s var(--ease),transform .6s var(--ease)}.tabs .tab .ic{transition:transform .22s var(--ease)}.tabs .tab:hover .ic{transform:translateY(-2px)}.panel.active{animation:reveal .26s var(--ease)}@keyframes reveal{from{clip-path:inset(0 12% 0 0)}to{clip-path:inset(0)}}@supports(animation-timeline:view()){.hero-split .ledger{animation:lift linear both;animation-timeline:view();animation-range:exit 0% exit 100%}@keyframes lift{to{transform:translateY(22px)}}.directory h2{animation:register linear both;animation-timeline:view();animation-range:entry 0% entry 100%}@keyframes register{from{transform:translateX(-10px)}}}}
@media print{.tabs,#p2,#p3,#p4,#p5,.hero-split,.proof .flat,.workbench~section{display:none!important}.desk{display:block}.proof,.receipt,.workbench{border:0;box-shadow:none}.panel{border:1px solid #ccc;background:#fff;color:#000;box-shadow:none}.receipt dl{break-inside:avoid}}`;
