// A small DOMParser for the unit tests, which run in Node without a browser. It covers what
// js/engine/parser.js asks for and nothing more, and expects well-formed HTML.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'title', 'textarea']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s) =>
  s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    dec ? String.fromCodePoint(+dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (NAMED[name] ?? all),
  );

class Text {
  nodeType = 3;
  constructor(value) {
    this.nodeValue = value;
  }
  get textContent() {
    return this.nodeValue;
  }
}

class Element {
  nodeType = 1;
  parentElement = null;
  childNodes = [];
  constructor(name, attrs = {}) {
    this.localName = name;
    this.tagName = name.toUpperCase();
    this.attrs = attrs;
  }
  get className() {
    return this.attrs.class || '';
  }
  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1);
  }
  get textContent() {
    return this.childNodes.map((n) => n.textContent).join('');
  }
  getAttribute(name) {
    return this.attrs[name] ?? null;
  }
  append(node) {
    node.parentElement = this;
    this.childNodes.push(node);
  }
  replaceWith(text) {
    const node = new Text(text);
    node.parentElement = this.parentElement;
    this.parentElement.childNodes.splice(this.parentElement.childNodes.indexOf(this), 1, node);
  }
  remove() {
    this.parentElement.childNodes.splice(this.parentElement.childNodes.indexOf(this), 1);
  }
  closest(name) {
    for (let el = this; el; el = el.parentElement) if (el.localName === name) return el;
    return null;
  }
  matches(selector) {
    return selector.split(',').some((one) => {
      const parts = one.trim().split(/\s+/);
      let el = this;
      if (!simple(el, parts.pop())) return false;
      while (parts.length) {
        const want = parts.pop();
        do el = el.parentElement;
        while (el && !simple(el, want));
        if (!el) return false;
      }
      return true;
    });
  }
  querySelectorAll(selector) {
    return this.children.flatMap((el) => [...(el.matches(selector) ? [el] : []), ...el.querySelectorAll(selector)]);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function simple(el, selector) {
  const [, name, rest] = selector.match(/^([\w*]*)(.*)$/);
  if (name && name !== '*' && name !== el.localName) return false;
  if (rest.includes(':first-child') && el.parentElement?.children[0] !== el) return false;
  return [...rest.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(
    ([, key, value]) => key in el.attrs && (value === undefined || el.attrs[key] === value),
  );
}

globalThis.DOMParser ??= class {
  parseFromString(html) {
    const root = new Element('#root');
    let at = root;
    const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi;
    let last = 0;
    const text = (end) => end > last && at.append(new Text(decode(html.slice(last, end))));
    for (let m = re.exec(html); m; m = re.exec(html)) {
      text(m.index);
      last = re.lastIndex;
      if (m[1]) {
        const open = at.closest(m[1].toLowerCase());
        if (open) at = open.parentElement;
      } else if (m[2]) {
        const name = m[2].toLowerCase();
        const attrs = {};
        for (const a of m[3].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+)))?/g))
          attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
        const el = new Element(name, attrs);
        at.append(el);
        if (RAW.has(name)) {
          const end = html.toLowerCase().indexOf('</' + name, last);
          const body = html.slice(last, end);
          el.append(new Text(name === 'title' || name === 'textarea' ? decode(body) : body));
          last = re.lastIndex = html.indexOf('>', end) + 1;
        } else if (!VOID.has(name)) at = el;
      }
    }
    text(html.length);
    const documentElement = root.querySelector('html') || root;
    return {
      documentElement,
      body: documentElement.querySelector('body'),
      querySelector: (s) => root.querySelector(s),
      querySelectorAll: (s) => root.querySelectorAll(s),
    };
  }
};
