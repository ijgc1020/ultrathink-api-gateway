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
  const stack = [];
  const len = raw.length;
  for (let i = 0; i < len; ++i) {
    const ch = raw.charCodeAt(i);
    if (ch === 123) stack.push(null); // '{'
    else if (ch === 125) stack.pop(); // '}'
    else if (ch === 34) { // '"'
      const start = i;
      let escaped = false;
      while (++i < len) {
        const c = raw.charCodeAt(i);
        if (c === 34) break;
        if (c === 92) { escaped = true; ++i; }
      }
      let next = i + 1;
      while (next < len) {
        const ws = raw.charCodeAt(next);
        if (ws === 32 || ws === 9 || ws === 10 || ws === 13) ++next;
        else break;
      }
      if (next >= len || raw.charCodeAt(next) !== 58) continue; // ':'
      const key = escaped ? JSON.parse(raw.slice(start, i + 1)) : raw.slice(start + 1, i);
      const names = stack[stack.length - 1] ??= new Set();
      if (names.has(key)) return true;
      names.add(key);
    }
  }
  return false;
}
