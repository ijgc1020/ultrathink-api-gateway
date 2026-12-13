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
  for(const selector of ['#cpcView','#preview'])toolMain.querySelector(selector)?.replaceChildren();
}

async function toolRequest(path,options={}) {
  const signal=toolTask?.controller.signal;
  const response=await fetch(path,{...options,signal});
  const json=await response.json().catch(()=>null);
  if (signal?.aborted) throw new Error('Request stopped.');
  if (!response.ok || !json) throw new Error(json?.error || 'No usable result. Try again.');
  const row=json.data?.[0];
  if(row?.error || row?.blocked_ssrf || row?.ok===false)throw new Error(row.error||'No usable result.');
  if(row?.errors?.length && !row.diagnostics && !row.invoice) throw new Error(row.errors.join(' '));
  if(!row)throw new Error(json.error||'No data returned. Check the input and try again.');
  if(toolTask) toolTask.valid=!!row.sanitized_csv || row.valid!==false && row.repair_complete!==false && row.self_validated_en16931!==false;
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
    if(toolResult) toolResult.textContent=message;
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
`;
