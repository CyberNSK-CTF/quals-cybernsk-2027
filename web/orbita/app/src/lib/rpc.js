'use strict';








class Snapshot {
  constructor(f) { this.station = f.station; this.metrics = f.metrics || {}; }
}

class Ref {
  constructor(f) { this.id = f.id; }
}



class Template {
  constructor(f) {
    this.engine = String(f.engine || 'text');
    this.source = String(f.source == null ? '' : f.source);
    this.data = f.data || {};
  }
  compile() {
    if (this.engine === 'text') return () => this.source;
    if (this.engine === 'micro') {
      // eslint-disable-next-line no-new-func
      const fn = new Function('ctx', 'with (ctx) { return `' + this.source + '`; }');
      return (data) => fn(data || this.data || {});
    }
    throw new Error('unknown engine');
  }
}

class Report {
  constructor(f) { this.title = f.title; this.template = f.template; this.data = f.data || {}; }
  materialize() {
    if (!(this.template instanceof Template)) throw new Error('report requires a template');
    return { title: this.title, rendered: this.template.compile()(this.data) };
  }
}

const REGISTRY = { Snapshot, Ref, Report, Template };


const BANNED = /require|child_process|process|global|eval|Function|constructor|import|module/i;

function rehydrate(node) {
  if (Array.isArray(node)) return node.map(rehydrate);
  if (node === null || typeof node !== 'object') return node;
  if (node.$t) {
    const C = REGISTRY[node.$t];
    if (!C) throw new Error('unknown manifest type');
    const fields = {};
    for (const k in node) { if (k === '$t') continue; fields[k] = rehydrate(node[k]); }
    if (node.$t === 'Template' && typeof fields.source === 'string' && BANNED.test(fields.source)) {
      throw new Error('template source rejected');
    }
    return new C(fields);
  }
  const out = {};
  for (const k in node) out[k] = rehydrate(node[k]);
  return out;
}


function runManifest(manifest) {
  const v = rehydrate(manifest);
  if (v && typeof v.materialize === 'function') return v.materialize();
  return v;
}

module.exports = { rehydrate, runManifest, REGISTRY };
