// This script runs on third-party pages. Keep it independent of Worker globals.
const styles = `
      :host{display:block;min-width:0;text-align:left}
      *{box-sizing:border-box}
      .widget{--ink:#f5f8ff;--muted:#b7c6df;--line:#364762;--accent:#a8c6ff;--paper:#121e32;--input:#0a1426;color-scheme:dark;
        max-width:488px;width:100%;font:15px/1.45 system-ui,sans-serif;letter-spacing:normal;text-transform:none;
        text-align:left;direction:ltr;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:clamp(14px,4%,24px);overflow-wrap:anywhere}
      .light{--ink:#14213c;--muted:#50617c;--line:#d2daeb;--accent:#204cd6;--paper:#fff;--input:#f5f7fd;color-scheme:light}
      .brand{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:650;letter-spacing:-.02em}
      .brand::before{content:"";width:20px;height:15px;transform:skew(-23deg);background:repeating-linear-gradient(90deg,var(--accent) 0 2px,transparent 2px 5px)}
      .title{font-size:clamp(21px,4vw,26px);letter-spacing:-.043em;line-height:1.16;margin:16px 0 6px;font-weight:650;text-wrap:balance}
      .detail,.hint,dl{color:var(--muted);font-size:14px}
      form{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 10px}
      input,button{font:inherit;min-width:0;min-height:44px;border-radius:8px}
      input{flex:2 1 190px;font-size:16px;padding:9px 11px;border:1px solid var(--muted);background:var(--input);color:var(--ink)}
      input::placeholder{color:var(--muted);opacity:1}
      button{flex:1 1 94px;border:0;padding:10px 12px;background:var(--accent);color:var(--paper);font-weight:600;cursor:pointer}
      button:hover{filter:brightness(1.07)}button:active{transform:translateY(1px)}
      button:disabled{cursor:progress;opacity:.8}
      :focus-visible{outline:3px solid var(--accent);outline-offset:3px}
      .hint{font-size:13px}.status:not(:empty){margin-top:15px;font-weight:600}
      dl{margin:9px 0 0}dl>div{display:flex;flex-wrap:wrap;justify-content:space-between;gap:5px;border-top:1px solid var(--line);padding:8px 0}
      dd{margin:0;color:var(--ink);font-weight:600}
      a{display:inline-block;color:var(--accent);text-underline-offset:3px;font-weight:600;font-size:14px;padding:9px 0 3px}
      @media(prefers-reduced-motion:no-preference){button{transition:transform .14s,filter .14s}.status:not(:empty){animation:reveal .18s ease-out}@keyframes reveal{from{opacity:.5;transform:translateY(2px)}}}
`;

const install = String.raw`function installChecker(api, studio) {
  const script = document.currentScript;
  const light = script?.dataset.theme === 'light';
  function mount() {
    if (window.__ultrathinkUcpWidgetLoaded) return;
    let host = document.getElementById('ultrathink-ucp-widget');
    if (!host) {
      host = document.createElement('div');
      host.id = 'ultrathink-ucp-widget';
      if (script && document.body.contains(script)) script.after(host);
      else document.body.append(host);
    }
    if (host.shadowRoot || !host.attachShadow) return;
    const root = host.attachShadow({mode:'open'});
    window.__ultrathinkUcpWidgetLoaded = true;
    function make(tag, cls, value) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (value) node.textContent = value;
      return node;
    }
    const style = make('style');
    if (script?.nonce) style.nonce = script.nonce;
    style.textContent = ${JSON.stringify(styles)};
    const panel = make('section', light ? 'widget light' : 'widget');
    panel.setAttribute('aria-label','Storefront discovery checker');
    panel.lang = 'en';
    const form = make('form');
    const input = make('input');
    input.placeholder = 'shop.example.com';
    input.setAttribute('aria-label','Store domain');
    input.setAttribute('inputmode','url');
    input.setAttribute('autocapitalize','none');
    input.setAttribute('aria-describedby','note');
    input.autocomplete = 'off';
    input.spellcheck = false;
    const button = make('button','','Check');
    button.type = 'submit';
    const hint = make('div','hint','Only the hostname goes to EuroCompliance Studio.');
    hint.id = 'note';
    const status = make('div','status');
    status.setAttribute('role','status');
    status.setAttribute('aria-atomic','true');
    const results = make('div');
    const link = make('a');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    form.append(input, button);
    panel.append(make('div','brand','EuroCompliance Studio'),make('div','title','Can shopping assistants find your store?'),
      make('div','detail','Check the UCP manifest, llms.txt and A2A agent card.'),form,hint,status,results,link);
    root.append(style,panel);
    let current;
    function reset() {
      current?.abort();
      current = null;
      button.disabled = false;
      button.textContent = 'Check';
      input.removeAttribute('aria-invalid');
      status.textContent = '';
      results.replaceChildren();
      link.href = studio + '/ucp-validator';
      link.textContent = 'Open the full checker \u2192';
    }
    function hostname(value) {
      const text = value.trim();
      if (!text || !/^(?:https?:\/\/)?[^/?#]+/i.test(text) || /^https?:(?!\/\/[^/])/i.test(text) || /[\s\\]/.test(text) || /^(?!https?:)[a-z][\w+.-]*:/i.test(text)) return '';
      try {
        const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
        const host = url.hostname.replace(/\.$/,'');
        if (url.username || url.password || url.port || host.length>253 || /(?:^|\.)(?:localhost|local|internal|\d+)$/.test(host)) return '';
        return /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z][a-z\d-]*[a-z\d]$/.test(host) ? host : '';
      } catch { return ''; }
    }
    function show(data, domain) {
      const score = data?.agentic_commerce_score;
      const label = domain.replace(/^www\./,'');
      if (!data || data.error || data.blocked_ssrf || data.domain !== label || data.url !== 'https://'+domain ||
          !Number.isInteger(data.http_status) || (data.partial!==undefined && typeof data.partial!=='boolean') ||
          (data.unavailable!==undefined && !Array.isArray(data.unavailable)) ||
          (!data.partial && data.unavailable?.length) ||
          (!data.partial && !(data.http_status>=200 && data.http_status<300 || [404,410].includes(data.http_status))) ||
          (score===null ? !data.partial : !Number.isInteger(score) || score<0 || score>100) ||
          (data.partial && !data.unavailable?.length) ||
          (data.ucp_valid && !data.has_ucp_manifest)) throw new Error();
      // Partial responses may have null for an explicitly unavailable probe.
      // Older responses used false. Never interpret either as measured absence.
      for (const [key,prop] of [['ucp','ucp_valid'],['ucp','has_ucp_manifest'],['llms.txt','has_llms_txt'],['a2a','has_a2a_agent_card']]) {
        if (typeof data[prop]!=='boolean' && !(data[prop]===null && data.unavailable?.includes(key))) throw new Error();
      }
      const list = make('dl');
      function signal(title,key,detected,absent='Not detected') {
        const row = make('div');
        row.append(make('dt','',title), make('dd','',data.unavailable?.includes(key) ? 'Unverified' : detected ? 'Found' : absent));
        list.append(row);
      }
      signal('Valid UCP manifest','ucp',data.ucp_valid,data.has_ucp_manifest ? 'Needs review' : 'Not detected');
      signal('llms.txt','llms.txt',data.has_llms_txt);
      signal('A2A agent card','a2a',data.has_a2a_agent_card);
      results.append(list);
      status.textContent = domain + (data.partial ? ' \u00b7 Incomplete check. Retry to get a score.' : ' \u00b7 ' + score + '/100');
      if (data.partial) {
        const other = data.unavailable.filter(k=>!['ucp','llms.txt','a2a'].includes(k));
        if (other.length) results.append(make('div','hint','Also unverified \u2014 '+other.join(', ')));
        return;
      }
      const exact = label !== domain;
      link.href = studio + (exact ? '/ucp-validator?url='+encodeURIComponent('https://'+domain) : '/audit/'+domain);
      link.textContent = exact ? 'Review the exact host in Studio \u2192' : 'View full report \u2192';
    }
    reset();
    input.addEventListener('input',reset);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (current) return;
      reset();
      const domain = hostname(input.value);
      if (!domain) {
        input.setAttribute('aria-invalid','true');
        status.textContent='Enter a public store domain, such as shop.example.com.';
        input.focus();
        return;
      }
      input.value = domain;
      const task = current = new AbortController();
      const timer = setTimeout(()=>task.abort(),15000);
      button.disabled = true;
      button.textContent = 'Checking\u2026';
      status.textContent = 'Checking '+domain+'\u2026';
      try {
        const res = await fetch(api+'/v1/ucp-audit?url='+encodeURIComponent('https://'+domain),
          {credentials:'omit',referrerPolicy:'no-referrer',signal:task.signal});
        if (!res.ok) throw new Error();
        const payload = await res.json();
        if (!Array.isArray(payload?.data) || payload.data.length!==1 ||
            (payload.partial && !payload.data[0]?.partial)) throw new Error();
        if (task===current && !task.signal.aborted) show(payload.data?.[0],domain);
      } catch {
        if (task===current) status.textContent='Could not verify '+domain+'. Please retry.';
      } finally {
        clearTimeout(timer);
        if (task===current) {
          if (task.signal.aborted) status.textContent='The check timed out. Please retry.';
          current=null;
          button.disabled=false;
          button.textContent='Check';
        }
      }
    });
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded',mount,{once:true});
}
`;

export function renderEmbedWidgetJs(origin) {
  const hosted = new URL(origin).hostname.match(/(?:^|\.)eurocompliancestudio\.com$/);
  const api = hosted ? 'https://api.eurocompliancestudio.com' : origin;
  const studio = hosted ? 'https://eurocompliancestudio.com' : origin;
  return '(' + install + ')(' + JSON.stringify(api) + ',' + JSON.stringify(studio) + ');';
}
