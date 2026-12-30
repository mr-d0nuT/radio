import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const codi = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ABAST = 'https://exemple/radio/';

function cachesFalses() {
  const magatzems = new Map();
  const norm = k => new URL(typeof k === 'string' ? k : k.url).href;
  const clau = k => norm(k).split('?')[0];
  const obre = nom => {
    if (!magatzems.has(nom)) {
      const m = new Map();
      magatzems.set(nom, {
        m,
        async put(k, r) { m.set(norm(k), r); },
        async match(k, o = {}) {
          const u = norm(k);
          if (m.has(u)) return m.get(u).clone();
          if (o.ignoreSearch) for (const [x, r] of m) if (clau(x) === clau(u)) return r.clone();
          return undefined;
        }
      });
    }
    return magatzems.get(nom);
  };
  return {
    magatzems,
    open: async nom => obre(nom),
    keys: async () => [...magatzems.keys()],
    delete: async nom => magatzems.delete(nom),
    async match(k, o) {
      for (const nom of magatzems.keys()) { const r = await obre(nom).match(k, o); if (r) return r; }
      return undefined;
    }
  };
}

function carrega({ enLinia = true, respostes = {}, redirigides = [] } = {}) {
  const oients = {}, caches = cachesFalses();
  const peticions = [];
  const memoria = [];
  const fetch = async (req, opcions = {}) => {
    const url = typeof req === 'string' ? req : req.url;
    peticions.push(url);
    memoria.push({ url, cache: opcions.cache || (typeof req === 'string' ? undefined : req.cache), redirect: opcions.redirect });
    if (enLinia === 'penjada') return new Promise(() => {});
    if (!enLinia) throw new TypeError('Failed to fetch');
    if (respostes[url] instanceof Error) throw respostes[url];
    const r = new Response(respostes[url] || 'de la xarxa: ' + url, { status: 200 });
    if (redirigides.includes(url)) Object.defineProperty(r, 'redirected', { value: true });
    return r;
  };
  const self = {
    location: { href: ABAST + 'sw.js' },
    registration: { scope: ABAST },
    addEventListener: (nom, fn) => { oients[nom] = fn; },
    skipWaiting: () => {},
    clients: { claim: async () => {} }
  };
  class Request { constructor(url, o = {}) { Object.assign(this, o); this.url = new URL(url).href; } }
  vm.runInNewContext(codi, { self, caches, fetch, Request, Response, URL, Promise, console, setTimeout: (f, ms) => setTimeout(f, ms / 100) });
  return { oients, caches, peticions, memoria, set enLinia(v) { enLinia = v; } };
}

function peticio(sw, url, { method = 'GET', mode = 'no-cors' } = {}) {
  const ev = { request: { url, method, mode }, resposta: null, respondWith(p) { this.resposta = p; }, waitUntil() {} };
  sw.oients.fetch(ev);
  return ev;
}

test('el service worker no toca el audio, las descargas, las APIs ni lo que no es GET', () => {
  const sw = carrega();
  for (const url of [
    'https://stream.exemple.com/radio.mp3',
    ABAST + 'llista.m3u8',
    ABAST + '__baixades__/0123456789abcdef',
    'https://de1.api.radio-browser.info/json/stations/search?name=x',
    'https://itunes.apple.com/lookup?id=1',
    'https://flagcdn.com/w20/es.png',
    'https://np.tritondigital.com/public/nowplaying?mountName=X'
  ]) assert.equal(peticio(sw, url).resposta, null, url);
  assert.equal(peticio(sw, ABAST + 'index.html', { method: 'POST' }).resposta, null);
  assert.equal(peticio(sw, 'https://altre.exemple/', { mode: 'navigate' }).resposta, null);
});

test('con conexión, la página llega de la red y se guarda una copia', async () => {
  const sw = carrega({ respostes: { [ABAST]: 'pàgina nova' } });
  const r = await peticio(sw, ABAST, { mode: 'navigate' }).resposta;
  assert.equal(await r.text(), 'pàgina nova');
  await new Promise(res => setTimeout(res, 0));
  const desada = await sw.caches.match(ABAST);
  assert.equal(await desada.text(), 'pàgina nova');
});

test('sin conexión, la página y sus scripts salen de lo guardado', async () => {
  const sw = carrega({ respostes: { [ABAST]: 'pàgina', [ABAST + 'salut.js']: 'salut' } });
  await peticio(sw, ABAST, { mode: 'navigate' }).resposta;
  await peticio(sw, ABAST + 'salut.js').resposta;
  await new Promise(res => setTimeout(res, 0));
  sw.enLinia = false;
  assert.equal(await (await peticio(sw, ABAST + '?pont=1', { mode: 'navigate' }).resposta).text(), 'pàgina');
  assert.equal(await (await peticio(sw, ABAST + 'index.html', { mode: 'navigate' }).resposta).text(), 'pàgina');
  assert.equal(await (await peticio(sw, ABAST + 'salut.js').resposta).text(), 'salut');
});

test('al instalarse guarda la carcasa; si una pieza falla, las demás igual', async () => {
  const sw = carrega({ respostes: { [ABAST + 'mpg123.js']: new TypeError('x') } });
  let espera;
  sw.oients.install({ waitUntil: p => { espera = p; } });
  await espera;
  const m = [...sw.caches.magatzems.get('radio-app-1').m.keys()];
  for (const u of [ABAST, ABAST + 'index.html', ABAST + 'salut.js', ABAST + 'baixades.js', ABAST + 'visuals.js', ABAST + 'sincro.js', ABAST + 'manifest.json',
                   'https://cdn.tailwindcss.com/', 'https://cdn.jsdelivr.net/npm/hls.js@1.7.4'])
    assert.ok(m.includes(u), u);
  assert.ok(!m.includes(ABAST + 'mpg123.js'));
});

test('al activarse borra las carcasas viejas y deja las descargas', async () => {
  const sw = carrega();
  await sw.caches.open('radio-app-0');
  await sw.caches.open('radio-app-1');
  await sw.caches.open('radio-baixades');
  let espera;
  sw.oients.activate({ waitUntil: p => { espera = p; } });
  await espera;
  assert.deepEqual((await sw.caches.keys()).sort(), ['radio-app-1', 'radio-baixades']);
});

test('la página registra sw.js solo en https o en localhost', () => {
  const i = html.indexOf("navigator.serviceWorker.register('sw.js')");
  assert.ok(i > 0);
  const tros = html.slice(html.indexOf('// La carcassa es desa al dispositiu'), i);
  assert.match(tros, /'serviceWorker' in navigator/);
  assert.match(tros, /location\.protocol === 'https:'/);
  assert.match(tros, /localhost/);
});

// Amb un service worker al davant, WebKit no es torna a enganxar quan
// StreamTheWorld talla el flux (cada 32 KB): Cadena Dial sonava 10 s de 40,
// amb cinc talls; sense, 37 s seguits (motor de Safari, 6-12-2026).
test('en Safari y el iPhone no hay service worker: con él, StreamTheWorld se corta', async () => {
  const i = html.indexOf('// La carcassa es desa al dispositiu');
  assert.ok(i > 0);
  const bloc = html.slice(i, html.indexOf('</script>', i));
  const corre = async ({ apple, controlat, jaRecarregada = false }) => {
    const fet = { registra: 0, treu: 0, recarrega: 0 };
    const sessio = new Map(jaRecarregada ? [['swFora', '1']] : []);
    let alCarregar = null;
    vm.runInNewContext(bloc, {
      esApple: apple, console,
      navigator: { serviceWorker: {
        controller: controlat ? {} : null,
        register: async () => { fet.registra++; },
        getRegistrations: async () => [{ unregister: async () => { fet.treu++; return true; } }]
      } },
      location: { protocol: 'https:', hostname: 'mr-d0nut.github.io', reload: () => { fet.recarrega++; } },
      window: { addEventListener: (nom, f) => { if (nom === 'load') alCarregar = f; } },
      sessionStorage: { getItem: k => sessio.get(k) ?? null, setItem: (k, v) => sessio.set(k, String(v)) }
    });
    if (alCarregar) alCarregar();
    for (let k = 0; k < 5; k++) await new Promise(r => setTimeout(r, 0));
    return fet;
  };

  assert.deepEqual(await corre({ apple: false, controlat: false }), { registra: 1, treu: 0, recarrega: 0 });
  // El d'abans es treu, i la pàgina que encara el té al davant es recarrega un cop.
  assert.deepEqual(await corre({ apple: true, controlat: true }), { registra: 0, treu: 1, recarrega: 1 });
  assert.deepEqual(await corre({ apple: true, controlat: false }), { registra: 0, treu: 1, recarrega: 0 });
  // Mai en bucle: si ja s'ha recarregat en aquesta sessió, no ho torna a fer.
  assert.deepEqual(await corre({ apple: true, controlat: true, jaRecarregada: true }), { registra: 0, treu: 1, recarrega: 0 });
});

// El navegador demana Tailwind com a https://cdn.tailwindcss.com/ (amb la barra)
// i el CDN el redirigeix a /3.x: la memòria del navegador només el guarda 4 hores.
test('sin conexión, Tailwind sale de lo guardado tal como lo pide el navegador', async () => {
  const sw = carrega();
  let espera;
  sw.oients.install({ waitUntil: p => { espera = p; } });
  await espera;
  sw.enLinia = false;
  const ev = peticio(sw, 'https://cdn.tailwindcss.com/');
  assert.ok(ev.resposta, 'el service worker se tiene que encargar de Tailwind');
  assert.match(await (await ev.resposta).text(), /cdn\.tailwindcss\.com/);
});

test('con conexión, Tailwind se guarda aunque llegue redirigido; la página redirigida no', async () => {
  const sw = carrega({ redirigides: ['https://cdn.tailwindcss.com/', ABAST] });
  await peticio(sw, 'https://cdn.tailwindcss.com/').resposta;
  await peticio(sw, ABAST, { mode: 'navigate' }).resposta;
  await new Promise(res => setTimeout(res, 0));
  assert.ok(await sw.caches.match('https://cdn.tailwindcss.com/'), 'Tailwind tiene que quedar guardado');
  assert.equal(await sw.caches.match(ABAST), undefined);
});

test('la página y sus scripts se piden a GitHub cada vez: una publicación nueva llega al abrir la app, sin los 10 minutos de caché', async () => {
  const sw = carrega();
  await peticio(sw, ABAST, { mode: 'navigate' }).resposta;
  await peticio(sw, ABAST + '?pont=1', { mode: 'navigate' }).resposta;
  await peticio(sw, ABAST + 'salut.js?v=2').resposta;
  await peticio(sw, ABAST + 'visuals.js').resposta;
  for (const m of sw.memoria) assert.equal(m.cache, 'no-cache', m.url);
  assert.equal(sw.memoria[0].redirect, 'manual', 'una navegació no accepta una resposta redirigida: la redirecció, al navegador');
  assert.deepEqual(sw.memoria.map(m => m.url), [ABAST, ABAST + '?pont=1', ABAST + 'salut.js?v=2', ABAST + 'visuals.js'], 'la mateixa adreça, amb la cerca');
});

test('Tailwind y hls.js, del CDN, como siempre: no son nuestros', async () => {
  const sw = carrega();
  await peticio(sw, 'https://cdn.tailwindcss.com/').resposta;
  assert.notEqual(sw.memoria[0].cache, 'no-cache');
});

test('con cobertura que no llega a responder, se abre con lo guardado en vez de esperar', async () => {
  const sw = carrega({ respostes: { [ABAST]: 'pàgina', [ABAST + 'tracks.js']: 'tracks' } });
  await peticio(sw, ABAST, { mode: 'navigate' }).resposta;
  await peticio(sw, ABAST + 'tracks.js').resposta;
  await new Promise(res => setTimeout(res, 0));
  sw.enLinia = 'penjada';
  const limit = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('encara espera')), 500))]);
  assert.equal(await (await limit(peticio(sw, ABAST, { mode: 'navigate' }).resposta)).text(), 'pàgina');
  assert.equal(await (await limit(peticio(sw, ABAST + 'tracks.js').resposta)).text(), 'tracks');
});

test('la página del DJ del coche no ocupa el sitio de la de la app, y también se abre sin conexión', async () => {
  const sw = carrega({ respostes: { [ABAST]: 'app', [ABAST + 'cotxe.html']: 'cotxe' } });
  await peticio(sw, ABAST, { mode: 'navigate' }).resposta;
  await peticio(sw, ABAST + 'cotxe.html', { mode: 'navigate' }).resposta;
  await new Promise(res => setTimeout(res, 0));
  sw.enLinia = false;
  assert.equal(await (await peticio(sw, ABAST, { mode: 'navigate' }).resposta).text(), 'app');
  assert.equal(await (await peticio(sw, ABAST + 'cotxe.html', { mode: 'navigate' }).resposta).text(), 'cotxe');
});
