import { hasAsciiControl } from './utils.js';

/** The example is available only when the request contains no target. */
export const SITE_VALUE = { type:'string', minLength:1, pattern:'\\S' };
export const SITE_AUDIT_INPUT = {
  type:'object', additionalProperties:false,
  properties:{url:{...SITE_VALUE,description:'Public domain or HTTP(S) URL. Omit to request the labeled example.'}},
};
export const SITE_COMPARE_INPUT = {
  type:'object', additionalProperties:false,
  properties:{
    a:{...SITE_VALUE,description:'First public domain to compare. Supply a and b together, or omit both for the labeled example.'},
    b:{...SITE_VALUE,description:'Second public domain to compare. Supply a and b together, or omit both for the labeled example.'},
  },
  dependentRequired:{a:['b'],b:['a']},
};
const publicMetadata = /^(?:utm_|(?:fbclid|gclid|msclkid|_|_?ts?|_?cb|nocache|cache[_-]?bust)$)/i;

export function readSiteTargets(input, schema) {
  const rest = input instanceof URLSearchParams;
  const targets = Object.create(null);
  const invalid = () => Object.assign(new Error(schema===SITE_COMPARE_INPUT
    ? 'Supply both public domains using a and b once each, or omit both for the example.'
    : 'Supply one nonempty public URL using url, or omit it for the example.'),{statusCode:400});
  for (const [key,value] of rest ? input : Object.entries(input)) {
    if (rest && publicMetadata.test(key)) continue;
    if (!Object.hasOwn(schema.properties,key) || Object.hasOwn(targets,key) ||
        typeof value!=='string' || !value.trim() || hasAsciiControl(value)) throw invalid();
    targets[key] = value.trim();
  }
  if (!Object.keys(targets).length) return null;
  if (Object.keys(schema.properties).some(key=>!Object.hasOwn(targets,key))) throw invalid();
  return targets;
}

// Run only after JSON.parse validates the bounded RPC body. JSON.parse alone
// drops all but the final occurrence, including escaped spellings of a key.
export function hasRepeatedJsonKeys(raw) {
  const stack=[];
  for (let i=0; i<raw.length; ++i) {
    if (raw[i]==='{') stack.push(null);
    else if (raw[i]==='}') stack.pop();
    else if (raw[i]==='"') {
      const start=i;
      while (++i<raw.length && raw[i]!=='"') if (raw[i]==='\\') ++i;
      let next=i+1;
      while (next<raw.length && /\s/.test(raw[next])) ++next;
      if (raw[next]!==':') continue;
      const key=JSON.parse(raw.slice(start,i+1));
      const names=stack[stack.length-1] ??= new Set();
      if (names.has(key)) return true;
      names.add(key);
    }
  }
  return false;
}
