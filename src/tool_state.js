// Shared request lifecycle for the single-operation tool pages.
export const TOOL_STATE = String.raw`
const toolMain=document.getElementById('main');
const toolResult=toolMain.querySelector('#out, #rawOut');
const toolActions=[...toolMain.querySelectorAll('button[data-output]')];
let toolTask=null;
if(toolResult)toolResult.setAttribute('aria-live','polite');

function lockDownloads(lock) {
  for(const button of toolActions) button.disabled=lock;
}
function resetTask(){
  if(toolTask) {
    toolTask.controller.abort();
    toolTask.button.disabled=false;
    toolTask.button.removeAttribute('aria-busy');
    toolTask=null;
  }
  lockDownloads(true);
  if(toolResult) {
    toolResult.textContent='Run the check again to update the result.';
    toolResult.removeAttribute('aria-busy');
  }
  for(const selector of ['#cpcView','#preview','#dutySummary'])toolMain.querySelector(selector)?.replaceChildren();
  const dutyData=toolMain.querySelector('#dutyData');
  if (dutyData) {
    dutyData.hidden=true;
    toolResult.hidden=false;
  }
}

async function toolRequest(path,options={}) {
  const signal=toolTask?.controller.signal;
  const response=await fetch(path,{...options,signal});
  const json=await response.json().catch(()=>null);
  if (signal?.aborted) throw new Error('Request stopped.');
  if (!response.ok || !json) {
    const link = json?.official_url || json?.search_url;
    const error = new Error(json?.error || 'No usable result. Try again.');
    if (link && /^https:\/\/(?:[a-z0-9-]+\.)*(?:usitc\.gov|trade-tariff\.service\.gov\.uk|news\.google\.com)\//i.test(link)) error.reference=link;
    throw error;
  }
  const row=json.data?.[0];
  if(row?.error || row?.blocked_ssrf || row?.ok===false)throw new Error(row.error||'No usable result.');
  if(row?.errors?.length && !row.diagnostics && !row.invoice) throw new Error(row.errors.join(' '));
  if(!row)throw new Error(json.error||'No data returned. Check the input and try again.');
  if(toolTask) toolTask.valid=!!row.sanitized_csv || (
      row.valid!==false && row.repair_complete!==false && row.self_validated_en16931!==false && row.draft_checks_passed!==false &&
      row.compliant_7_elements!==false && row.compliant_checklist!==false &&
      row.gtin_validation?.valid!==false && row.cbam_quarterly_xml!==null
    );
  return {json:async()=>json,ok:true,status:response.status};
}

async function runTool(button,operation) {
  if (toolTask) return;
  const active={button,controller:new AbortController(),valid:false};
  toolTask=active;
  lockDownloads(true);
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  toolResult?.setAttribute('aria-busy','true');
  const timeout=setTimeout(()=>active.controller.abort(),25000);
  try {
    await operation();
    if (toolTask===active)lockDownloads(!active.valid);
  } catch (err) {
    if(toolTask!==active)return;
    const message=err.name==='AbortError'?'Timed out. Please retry.':err.message||'Request failed. Retry in a moment.';
    if(toolResult) {
      toolResult.textContent=message;
      if(err.reference){
        const link=document.createElement('a');
        link.textContent='Open the official source';
        link.href=err.reference;
        link.target='_blank';
        link.rel='noopener noreferrer';
        toolResult.append(document.createElement('br'),link);
      }
    }
    utToast(message,'bad');
  } finally {
    clearTimeout(timeout);
    if (toolTask===active) {
      toolTask=null;
      button.disabled=false;
      button.removeAttribute('aria-busy');
      toolResult?.removeAttribute('aria-busy');
    }
  }
}
if(toolMain.querySelector('[data-operation]')){
  lockDownloads(true);
  toolMain.addEventListener('input',e=>{
    if(e.target.matches('input:not([readonly]),select,textarea:not([readonly])'))resetTask();
  });
}
for(const z of toolMain.querySelectorAll('.dropzone')){
  const inp=z?.querySelector?.('input[type="file"]');
  if(!inp)continue;
  ['dragenter','dragover'].forEach(ev=>z.addEventListener(ev,e=>{e.preventDefault();z.classList.add('drag');}));
  ['dragleave','drop'].forEach(ev=>z.addEventListener(ev,e=>{e.preventDefault();z.classList.remove('drag');}));
  z.addEventListener('drop',e=>{
    const fl=e.dataTransfer?.files;
    if(!fl?.length)return;
    try{
      const dt=new DataTransfer();
      for(const f of inp.multiple?fl:[fl[0]])dt.items.add(f);
      inp.files=dt.files;
    }catch{
      try{Object.defineProperty(inp,'files',{configurable:true,value:fl});}catch{}
    }
    inp.dispatchEvent(new Event('change',{bubbles:true}));
  });
}
`;
