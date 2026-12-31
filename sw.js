/*
 * SW — la carcassa de la pàgina, per obrir-la sense connexió
 *
 * Només per a la pàgina i els seus scripts: primer la xarxa (així cada canvi
 * arriba de seguida, sense esperar la memòria del navegador) i, si no n'hi
 * ha o no respon, el que es va desar. No toca res més:
 * ni l'àudio de les emissores, ni les baixades (__baixades__), ni les APIs,
 * ni les imatges. El que no és seu, el navegador ho fa com si no hi fos.
 */
const MEMORIA = 'radio-app-1';
const CLOSCA = [
    './', './index.html', './estils.js', './salut.js', './escolta.js', './directe.js', './represa.js', './baixades.js', './visuals.js', './sincro.js', './salt.js',
    './altaveus.js', './antena.js', './mpg123.js', './botons.js', './noms.js', './dj-ritme.js', './dj-sessio.js', './dj-veu.js', './dj-generes.js', './dj-frases.js', './dj-estructura.js', './dj-sencera.js', './dj-patrons.js', './dj-pastis.js', './dj-mostres.js', './dj-gestos.js', './dj-porta.js', './dj-gira.js', './dj-midi.js', './dj-caratula.js', './dj-paraules.js', './dj-lletra.js', './dj-lletra-obrer.js', './dj-karaoke.js', './dj-lletres.js', './dj-moments.js', './dj-cabina.js', './dj-rutines.js', './dj-assaig.js', './dj-obrer.js', './dj-motor.js', './dj-skins.js', './dj-aspecte.js', './mesa.js', './carpeta.js', './dj.js', './cotxe.html', './cotxe.js', './llista-fitxer.js', './llista-web.js', './llistes-comunes.js', './tracks.js', './manifest.json', './donut.png',
    './icon-32.png', './icon-180.png', './icon-512.png'
];
// Com les demana el navegador: https://cdn.tailwindcss.com hi arriba com a …com/.
const CDN = ['https://cdn.tailwindcss.com', 'https://cdn.jsdelivr.net/npm/hls.js@1.7.4'].map(u => new URL(u).href);

const abast = () => self.registration.scope;
const absoluta = u => new URL(u, abast()).href;
const senseCerca = u => { const x = new URL(u); return x.origin + x.pathname; };

/** 'pagina', 'closca' o null (no és cosa nostra). */
function quina(req) {
    if (req.method !== 'GET') return null;
    const u = senseCerca(req.url);
    // La del DJ del cotxe és una altra pàgina: desada com la de l'app, l'app s'obriria en blanc
    if (req.mode === 'navigate' && u !== absoluta('./cotxe.html')) return req.url.startsWith(abast()) ? 'pagina' : null;
    if (CDN.includes(req.url)) return 'closca';
    return CLOSCA.some(c => absoluta(c) === u) ? 'closca' : null;
}

self.addEventListener('install', e => {
    e.waitUntil(caches.open(MEMORIA).then(c => Promise.all(
        CLOSCA.map(absoluta).concat(CDN).map(async u => {
            try {
                const r = await fetch(new Request(u, CDN.includes(u) ? { mode: 'no-cors' } : { cache: 'reload' }));
                if (r.ok || r.type === 'opaque') await c.put(u, r);
            } catch (x) {}
        }))));
    self.skipWaiting();
});

self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        for (const k of await caches.keys()) if (k.startsWith('radio-app-') && k !== MEMORIA) await caches.delete(k);
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', e => {
    const q = quina(e.request);
    if (q) e.respondWith(xarxaPrimer(e.request, q));
});

// Amb cobertura dolenta la xarxa no falla: no respon, i la pàgina es quedava en
// blanc. Passat aquest temps s'obre amb el que hi ha desat, i la nova queda per
// al proper cop. Els scripts d'una pàgina oberta així ja no tornen a esperar.
const PACIENCIA = 4000;
let lentaFins = 0;

async function desat(req, q) {
    const c = await caches.open(MEMORIA);
    return q === 'pagina'
        ? (await c.match(absoluta('./'))) || (await c.match(absoluta('./index.html')))
        : c.match(req, { ignoreSearch: true });
}

async function xarxaPrimer(req, q) {
    const xarxa = deLaXarxa(req, q);
    const tard = new Promise(r => setTimeout(r, Date.now() < lentaFins ? 0 : PACIENCIA)).then(async () => {
        const r = await desat(req, q);
        if (!r) return xarxa;
        lentaFins = Date.now() + 15000;
        return r;
    });
    tard.catch(() => {});
    try {
        return await Promise.race([xarxa, tard]);
    } catch (e) {
        return (await desat(req, q)) || Response.error();
    }
}

async function deLaXarxa(req, q) {
    // El que és nostre es demana sense la memòria del navegador: GitHub
    // Pages la deixa fer servir 10 minuts, i l'app obria la versió
    // d'abans d'una publicació (7-12-2026). Amb 'no-cache' es pregunta
    // si n'hi ha de nova; si no, el 304 no baixa res. Per adreça: una
    // navegació no es pot tornar a fer amb opcions. I la redirecció, que
    // la segueixi el navegador: una navegació no accepta una resposta
    // redirigida.
    const r = CDN.includes(req.url) ? await fetch(req)
        : await fetch(req.url, q === 'pagina' ? { cache: 'no-cache', redirect: 'manual' } : { cache: 'no-cache' });
    // La pàgina es desa sempre com a './', vingui amb la cerca que vingui; redirigida no
    // es podria tornar a una navegació. Tailwind sí: el CDN el redirigeix a la seva versió.
    if ((r.ok || r.type === 'opaque') && !(q === 'pagina' && r.redirected)) {
        const copia = r.clone();
        caches.open(MEMORIA).then(c => c.put(q === 'pagina' ? absoluta('./') : req.url, copia)).catch(() => {});
    }
    return r;
}
