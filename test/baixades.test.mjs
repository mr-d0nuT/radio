import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Baixades = createRequire(import.meta.url)('../baixades.js');

// ---------- Peces pures ----------

test('id de un episodio: siempre el mismo, distinto para otro, 16 hex', () => {
  const a = Baixades.idDe('https://traffic.megaphone.fm/APO2540598752.mp3');
  assert.equal(a, Baixades.idDe('https://traffic.megaphone.fm/APO2540598752.mp3'));
  assert.notEqual(a, Baixades.idDe('https://traffic.megaphone.fm/APO2540598753.mp3'));
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.match(Baixades.idDe('https://www.ivoox.com/episodi_mf_1_feed_1.mp3?ç=ñ'), /^[0-9a-f]{16}$/);
});

test('tamaños legibles', () => {
  assert.equal(Baixades.mida(320e6, 'es'), '320 MB');
  assert.equal(Baixades.mida(5.2e6, 'es'), '5,2 MB');
  assert.equal(Baixades.mida(1.24e9, 'es'), '1,2 GB');
  assert.equal(Baixades.mida(1.5e9, 'en'), '1.5 GB');
});

test('la lista se queda solo con lo que está guardado de verdad', () => {
  assert.deepEqual(Baixades.concilia([{ id: 'a' }, { id: 'b' }], new Set(['b'])), [{ id: 'b' }]);
  assert.deepEqual(Baixades.concilia(null, new Set()), []);
});

// ---------- Baixador web (fetch + Cache Storage) ----------

const BASE = 'https://exemple/radio/__baixades__/';

function cachesFalses({ quota = false } = {}) {
  const desat = new Map();
  const cache = {
    async put(clau, resp) {
      const cos = new Uint8Array(await resp.arrayBuffer());   // com el de debò: llegeix tot el cos
      if (quota) throw Object.assign(new Error('ple'), { name: 'QuotaExceededError' });
      desat.set(String(clau), { cos, tipus: resp.headers.get('content-type') });
    },
    async match(clau) {
      const d = desat.get(String(clau));
      return d ? new Response(d.cos, { headers: { 'content-type': d.tipus || '' } }) : undefined;
    },
    async delete(clau) { return desat.delete(String(clau)); },
    async keys() { return [...desat.keys()].map(url => ({ url })); }
  };
  return { desat, open: async nom => { assert.equal(nom, 'radio-baixades'); return cache; } };
}

// Un servidor amb l'episodi en trossos; `penja` deixa el cos obert després del primer tros.
function servidor({ trossos = 4, mida = 1000, estat = 200, cors = true, penja = false, art = true } = {}) {
  const crides = [];
  const f = async (url, opc = {}) => {
    crides.push(url);
    if (!cors) throw new TypeError('Failed to fetch');
    if (url.endsWith('.jpg')) {
      if (!art) throw new TypeError('Failed to fetch');
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
    }
    let i = 0;
    const cos = new ReadableStream({
      pull(c) {
        if (penja && i === 1) {
          return new Promise((_, rej) => opc.signal.addEventListener('abort', () => {
            const e = new Error('aborted'); e.name = 'AbortError'; c.error(e); rej(e);
          }));
        }
        if (i >= trossos) { c.close(); return; }
        c.enqueue(new Uint8Array(mida).fill(i++));
      }
    });
    return new Response(cos, { status: estat, headers: { 'content-type': 'audio/mpeg', 'content-length': String(trossos * mida) } });
  };
  f.crides = crides;
  return f;
}

const web = (f, c) => Baixades.creaBaixadorWeb({ fetch: f, caches: c, URL, base: BASE });

test('web: guarda el episodio y la carátula, y avisa del progreso hasta el total', async () => {
  const c = cachesFalses();
  const b = web(servidor(), c);
  const progres = [];
  const r = await b.baixa({ id: 'aaaa000000000001', url: 'https://x/ep.mp3', art: 'https://x/art.jpg' }, (rebut, total) => progres.push([rebut, total]));
  assert.deepEqual(r, { bytes: 4000, art: true });
  assert.equal(c.desat.get(BASE + 'aaaa000000000001').cos.length, 4000);
  assert.equal(c.desat.get(BASE + 'aaaa000000000001').tipus, 'audio/mpeg');
  assert.ok(c.desat.has(BASE + 'aaaa000000000001.img'));
  assert.deepEqual(progres.at(-1), [4000, 4000]);
  assert.ok(progres.length >= 2 && progres[0][0] < 4000);
  assert.equal(b.natiu, false);
});

test('web: sin carátula legible, el episodio se guarda igual', async () => {
  const c = cachesFalses();
  const r = await web(servidor({ art: false }), c).baixa({ id: 'aaaa000000000002', url: 'https://x/ep.mp3', art: 'https://x/art.jpg' });
  assert.deepEqual(r, { bytes: 4000, art: false });
});

test('web: lo que no deja leerse (iVoox) → cors; un 404 → http; sin sitio → espai; y no queda nada', async () => {
  const casos = [
    [servidor({ cors: false }), cachesFalses(), 'cors'],
    [servidor({ estat: 404 }), cachesFalses(), 'http'],
    [servidor(), cachesFalses({ quota: true }), 'espai']
  ];
  for (const [f, c, codi] of casos) {
    await assert.rejects(web(f, c).baixa({ id: 'aaaa000000000003', url: 'https://x/ep.mp3' }), e => e.codi === codi);
    assert.equal(c.desat.size, 0, codi);
  }
});

test('web: cancelar a medias → cancel, y no queda nada', async () => {
  const c = cachesFalses();
  const b = web(servidor({ penja: true }), c);
  const p = b.baixa({ id: 'aaaa000000000004', url: 'https://x/ep.mp3' }, () => b.cancela('aaaa000000000004'));
  await assert.rejects(p, e => e.codi === 'cancel');
  assert.equal(c.desat.size, 0);
});

test('web: ids sin carátulas, borrar quita las dos cosas, y el local es un blob:', async () => {
  const c = cachesFalses();
  const b = web(servidor(), c);
  await b.baixa({ id: 'aaaa000000000005', url: 'https://x/a.mp3', art: 'https://x/art.jpg' });
  await b.baixa({ id: 'aaaa000000000006', url: 'https://x/b.mp3' });
  assert.deepEqual([...(await b.ids())].sort(), ['aaaa000000000005', 'aaaa000000000006']);
  assert.match(await b.urlLocal('aaaa000000000005'), /^blob:/);
  assert.match(await b.urlArt('aaaa000000000005'), /^blob:/);
  assert.equal(await b.urlArt('aaaa000000000006'), null);
  assert.equal(await b.urlLocal('ffff000000000000'), null);
  await b.esborra('aaaa000000000005');
  assert.deepEqual([...(await b.ids())], ['aaaa000000000006']);
  assert.ok(!c.desat.has(BASE + 'aaaa000000000005.img'));
});

test('web: espacio libre a partir de la estimación del navegador', async () => {
  const b = Baixades.creaBaixadorWeb({ fetch: servidor(), caches: cachesFalses(), URL, base: BASE, estimacio: async () => ({ quota: 5e9, usage: 1e9 }) });
  assert.equal(await b.lliure(), 4e9);
  assert.equal(await web(servidor(), cachesFalses()).lliure(), null);
});

// ---------- Baixador natiu (connector de l'app d'Android) ----------

function connectorFals() {
  const oients = {}, crides = [];
  const P = {
    fets: [], enCursLlista: [],
    addListener: async (nom, fn) => { (oients[nom] = oients[nom] || []).push(fn); return { remove() {} }; },
    emet: (nom, d) => (oients[nom] || []).forEach(fn => fn(d)),
    baixa: async a => { crides.push(['baixa', a]); return {}; },
    cancela: async a => { crides.push(['cancela', a]); return {}; },
    esborra: async a => { crides.push(['esborra', a]); return {}; },
    llista: async () => ({ fets: P.fets, enCurs: P.enCursLlista, lliure: 7e9 })
  };
  P.crides = crides;
  return P;
}
const espera = ms => new Promise(r => setTimeout(r, ms));

test('nativo: cada descarga espera su propio "fet" y recibe su progreso', async () => {
  const P = connectorFals();
  const b = Baixades.creaBaixadorNatiu(P, { base: BASE, ua: 'UA' });
  const progres = [];
  const p = b.baixa({ id: 'bbbb000000000001', url: 'https://ivoox/ep.mp3', art: 'https://ivoox/a.jpg' }, (r, t) => progres.push([r, t]));
  await espera(0);
  assert.deepEqual(P.crides[0], ['baixa', { id: 'bbbb000000000001', url: 'https://ivoox/ep.mp3', art: 'https://ivoox/a.jpg', ua: 'UA' }]);
  P.emet('progres', { id: 'altre', rebut: 1, total: 9 });
  P.emet('progres', { id: 'bbbb000000000001', rebut: 50, total: 100 });
  P.emet('fet', { id: 'altre', bytes: 9 });
  P.emet('fet', { id: 'bbbb000000000001', bytes: 100, art: true });
  assert.deepEqual(await p, { bytes: 100, art: true });
  assert.deepEqual(progres, [[50, 100]]);
  assert.equal(b.natiu, true);
});

test('nativo: un error de su id rechaza con su código', async () => {
  const P = connectorFals();
  const b = Baixades.creaBaixadorNatiu(P, { base: BASE });
  const p = b.baixa({ id: 'bbbb000000000002', url: 'https://x/ep.mp3' });
  await espera(0);
  P.emet('error', { id: 'bbbb000000000002', codi: 'espai' });
  await assert.rejects(p, e => e.codi === 'espai');
});

test('nativo: el local lo sirve la app, y la lista sale del conector', async () => {
  const P = connectorFals();
  P.fets = [{ id: 'bbbb000000000003', bytes: 5, art: false }];
  P.enCursLlista = [{ id: 'bbbb000000000004', rebut: 1, total: 2 }];
  const b = Baixades.creaBaixadorNatiu(P, { base: BASE });
  assert.equal(await b.urlLocal('bbbb000000000003'), BASE + 'bbbb000000000003');
  assert.equal(await b.urlArt('bbbb000000000003'), BASE + 'bbbb000000000003.img');
  assert.deepEqual([...(await b.ids())], ['bbbb000000000003']);
  assert.deepEqual(await b.enCurs(), [{ id: 'bbbb000000000004', rebut: 1, total: 2 }]);
  assert.equal(await b.lliure(), 7e9);
  await b.esborra('bbbb000000000003');
  b.cancela('bbbb000000000004');
  assert.deepEqual(P.crides.map(c => c[0]), ['esborra', 'cancela']);
});

test('nativo: seguir una descarga que ya acabó mientras la página se recargaba', async () => {
  const P = connectorFals();
  P.fets = [{ id: 'bbbb000000000005', bytes: 42, art: true }];
  const b = Baixades.creaBaixadorNatiu(P, { base: BASE });
  assert.deepEqual(await b.segueix('bbbb000000000005'), { bytes: 42, art: true });
  // I una que ja no és enlloc (l'app es va tancar a mitges): error, no una espera eterna.
  await assert.rejects(b.segueix('bbbb000000000006'), e => e.codi === 'xarxa');
});
