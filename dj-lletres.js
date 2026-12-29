/* La lletra escrita de cada cançó, de LRCLIB (lliure i sense compte), quadrada amb el que s'hi sent.
 * Les paraules són les de debò; escoltar només diu on van. Si no es veu clar que hi quadri, no n'hi ha: val més cap que una de desquadrada. */
(function (root) {
    'use strict';
    const API = 'https://lrclib.net/api/search', VERSIO = 1, RITME = .3;
    const neta = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const senseParentesi = s => String(s || '').replace(/\s*[([][^)\]]*[)\]]/g, '').trim();

    /** «Artista - Títol (Radio Edit)» → el que es demana: { artista, titol }. Sense artista no es demana: sortiria la d'un altre. */
    function quina(nom) {
        const i = String(nom).indexOf(' - ');
        if (i < 1) return null;
        const artista = nom.slice(0, i).split(/,|;|\/|&| feat\.? | ft\.? | vs\.? | presents? /i)[0].trim(), titol = senseParentesi(nom.slice(i + 3)).replace(/\s+(feat|ft)\.? .*$/i, '').split(' - ')[0].trim();
        return artista && titol ? { artista, titol } : null;
    }

    /** Un LRC → [{ t, text }], per ordre. Les línies buides hi són: diuen on calla. */
    function llegeixLrc(s) {
        const surt = [];
        for (const l of String(s || '').split(/\r?\n/)) {
            const marques = [...l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
            if (!marques.length) continue;
            const text = l.replace(/\[[^\]]*\]|<[^>]*>/g, '').replace(/[♪♫]/g, '').trim();
            for (const m of marques) surt.push({ t: Number(m[1]) * 60 + Number(m[2].replace(':', '.')), text });
        }
        return surt.sort((a, b) => a.t - b.t);
    }

    /** Les que poden ser aquesta cançó, la que dura més semblant davant. */
    function tria(resultats, { artista, titol, durada }) {
        const a = neta(artista), t = neta(titol), dins = (x, y) => x && y && ((' ' + x + ' ').includes(' ' + y + ' ') || (' ' + y + ' ').includes(' ' + x + ' '));
        const vistes = new Set();
        return (resultats || []).filter(r => r && r.syncedLyrics && !r.instrumental && dins(neta(r.artistName), a) && dins(neta(senseParentesi(r.trackName)), t))
            .sort((x, y) => Math.abs(x.duration - durada) - Math.abs(y.duration - durada))
            .filter(r => { const k = r.syncedLyrics.slice(0, 200); return !vistes.has(k) && vistes.add(k); }).slice(0, 5);
    }

    const pes = w => Math.max(1, (w.match(/[aeiouyàèéíòóúüïáêôãõäö]+/gi) || []).length) + w.length * .12;
    const LLARG = 44, SENSE_ESPAIS = /[\u3040-\u30ff\u3400-\u9fff]/, IGUAL = 2.5;
    const mitges = xs => { const y = [...xs].sort((a, b) => a - b); return y[y.length >> 1]; };

    /** Cada línia amb les seves paraules, repartides fins a la que ve però sense passar del que costa de dir: [{ a, z, mots: [{ text, k, a, z }] }]. */
    function reparteix(linies, mou = 0) {
        const surt = [];
        linies.forEach((l, i) => {
            if (!l.text) return;
            const mots = l.text.split(/\s+/), n = mots.reduce((q, w) => q + pes(w), 0), seguent = linies[i + 1] ? linies[i + 1].t : Infinity;
            const llarg = Math.min((seguent - l.t) * .92, Math.max(.8, n * RITME)), a = l.t + mou;
            let q = 0;
            surt.push({ a, z: a + llarg, mots: mots.map(w => { const m = { text: w, k: neta(w), a: a + llarg * q / n }; q += pes(w); m.z = a + llarg * q / n; return m; }) });
        });
        return surt;
    }

    /** Amb les paraules que s'han sentit: quant s'ha de moure tota la lletra, quantes línies hi estan d'acord, i quantes ho estan tal com és. */
    function perParaules(frases, sentides, marge = 40) {
        const on = new Map(), vots = new Map();
        for (const w of sentides) { const k = neta(w[0]); if (k.length > 2) (on.get(k) || on.set(k, []).get(k)).push(w[1]); }
        for (const f of frases) for (const m of f.mots) {
            const xs = on.get(m.k) || [];
            // Com més es repeteix una paraula, menys diu
            for (const s of xs) if (Math.abs(s - m.a) <= marge) { const k = Math.round((s - m.a) / .4); vots.set(k, (vots.get(k) || 0) + 1 / xs.length); }
        }
        const q = k => (vots.get(k - 1) || 0) + (vots.get(k) || 0) + (vots.get(k + 1) || 0), xs = [...vots.keys()].map(k => ({ m: k * .4, q: q(k) })).sort((a, b) => b.q - a.q);
        if (!xs.length) return { mou: 0, clar: 0, vots: 0, quieta: 0 };
        const segona = xs.find(x => Math.abs(x.m - xs[0].m) > 2);
        return { mou: xs[0].m, clar: 1 - (segona ? segona.q : 0) / xs[0].q, vots: xs[0].q, quieta: Math.max(q(-1), q(0), q(1)) };
    }

    /** Cada línia, clavada on s'han sentit les seves paraules; la resta es reparteixen entremig. */
    function clava(frases, sentides) {
        const W = sentides.map(w => ({ k: neta(w[0]), a: w[1] })).filter(w => w.k).sort((x, y) => x.a - y.a);
        let des = 0, ultim = 0;
        const totes = [];
        frases.forEach((f, i) => {
            while (des < W.length && W[des].a < f.a - 1.6) des++;
            const punts = [];
            let j = des;
            f.mots.forEach((m, n) => {
                for (let q = j; q < W.length && W[q].a < m.a + 1.6; q++) if (W[q].k === m.k && W[q].a > m.a - 1.6) { punts.push({ n, d: W[q].a - m.a }); j = q + 1; break; }
            });
            // Un cop sol pot ser una altra paraula igual: el que s'allunya del del mig no compta
            const mig = punts.length ? mitges(punts.map(p => p.d)) : 0;
            f.punts = punts.filter(p => Math.abs(p.d - mig) < .8); totes.push(...f.punts.map(p => p.d));
        });
        const general = totes.length ? mitges(totes) : 0;
        return frases.map(f => {
            const P = f.punts.length > 1 || (f.punts.length && Math.abs(f.punts[0].d - general) <= .5) ? f.punts : [{ n: 0, d: general }];
            // Cada paraula, el que es mouen les sentides que té a banda i banda
            const d = n => { const y = P.find(p => p.n >= n), x = P.findLast(p => p.n <= n); return !x ? y.d : !y || y === x ? x.d : x.d + (y.d - x.d) * (n - x.n) / (y.n - x.n); };
            const mots = f.mots.map((m, n) => { const a = Math.max(ultim, m.a + d(n)); ultim = a + .04; return { ...m, a }; });
            mots.forEach((m, n) => { const llarg = f.mots[n].z - f.mots[n].a; m.z = mots[n + 1] ? Math.max(m.a, Math.min(mots[n + 1].a, m.a + llarg * 1.5)) : m.a + llarg; });
            return { a: mots[0].a, z: mots[mots.length - 1].z, mots };
        });
    }

    /** Una línia que no hi cap a la pantalla, en dues: per la coma del mig o per la meitat. */
    function parteix(f) {
        const junt = SENSE_ESPAIS.test(f.mots[0].text), text = f.mots.map(m => m.text).join(junt ? '' : ' ');
        if (text.length <= LLARG || f.mots.length < 4) return [{ a: f.a, z: f.z, text, mots: f.mots.map(({ text: t, a, z }) => ({ text: t, a, z })) }];
        let n = 0, on = 1, nota = Infinity;
        for (let i = 1; i < f.mots.length; i++) { n += f.mots[i - 1].text.length + 1; const q = Math.abs(n - text.length / 2) - (/[,;:.!?]$/.test(f.mots[i - 1].text) ? text.length / 5 : 0); if (q < nota) { nota = q; on = i; } }
        const [x, y] = [f.mots.slice(0, on), f.mots.slice(on)];
        return [...parteix({ a: x[0].a, z: x[x.length - 1].z, mots: x }), ...parteix({ a: y[0].a, z: y[y.length - 1].z, mots: y })];
    }

    /**
     * De les lletres trobades ([{ durada, lrc }]) i del que dura la nostra, les frases que s'han de veure: { frases, com }, o null.
     * `com`: 'sentida', quadrada amb les paraules que s'hi han sentit; 'mida', dura el mateix i es deixa tal com és.
     */
    function quadra(trobades, durada, sentides = null) {
        const xs = (trobades || []).map(r => ({ dif: Math.abs(r.durada - durada), linies: llegeixLrc(r.lrc) })).filter(r => r.linies.length > 3);
        if (!xs.length || !durada) return null;
        const acaba = (fs, com) => ({ com, frases: fs.filter(f => f.a < durada - .3 && f.a > -.3).flatMap(parteix) });
        if (sentides && sentides.length > 30) {
            const notes = xs.map(r => { const f = reparteix(r.linies); return { ...r, f, ...perParaules(f, sentides) }; }).map(r => ({ ...r, val: r.vots / r.f.length }));
            const bones = notes.filter(r => r.vots >= 6 && r.val >= .12 && r.clar >= .5).sort((a, b) => b.val - a.val), [bona] = bones;
            if (bona) return acaba(clava(reparteix(bona.linies, bona.mou), sentides), 'sentida');
            const quieta = notes.filter(r => r.dif <= IGUAL && r.quieta >= 4).sort((a, b) => b.quieta - a.quieta)[0];
            return quieta ? acaba(reparteix(quieta.linies), 'mida') : null;
        }
        const igual = xs.filter(r => r.dif <= IGUAL).sort((a, b) => a.dif - b.dif)[0];
        return igual ? acaba(reparteix(igual.linies), 'mida') : null;
    }

    /** Si el que s'ha sentit al segon `s` és escrit allà mateix: les paraules, seguides, a menys d'un segon. */
    function hiEs(frases, paraules, s, marge = 1) {
        const P = frases.flatMap(f => f.mots.map(m => ({ k: neta(m.text), a: m.a }))).filter(m => m.k), F = paraules.map(neta).filter(Boolean);
        return F.length > 0 && P.some((m, i) => Math.abs(m.a - s) <= marge && F.every((w, j) => P[i + j] && P[i + j].k === w));
    }

    /** On es desen, a l'aparell: són quatre línies de text. Sense lloc on desar-les, es tornen a demanar cada cop. */
    function creaCalaix(caches) {
        const clau = k => './lletra-de/' + encodeURIComponent(k), obre = () => caches.open('radio-lletres');
        return {
            llegeix: async k => { if (!caches) return null; const r = await (await obre()).match(clau(k)); return r ? r.json() : null; },
            desa: async (k, x) => { if (caches) await (await obre()).put(clau(k), new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } })); },
        };
    }

    /** `demana`: fetch. De la cançó només en surten l'artista i el títol. Es demanen d'una en una, i cada cançó un sol cop. */
    function creaLletres({ demana = (...x) => root.fetch(...x), calaix = creaCalaix(root.caches), ara = Date.now, espera = ms => new Promise(r => setTimeout(r, ms)), onCanvi = () => {} } = {}) {
        const fetes = new Map(), memo = new WeakMap(), SETMANA = 7 * 864e5;
        let torn = Promise.resolve();
        async function baixa({ artista, titol }) {
            for (let i = 0; i < 4; i++) {
                const r = await demana(API + '?track_name=' + encodeURIComponent(titol) + '&artist_name=' + encodeURIComponent(artista), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
                if (r.ok) return r.json();
                if (r.status !== 429) throw new Error('lletra: HTTP ' + r.status);
                await espera(Math.min(30, Number(r.headers.get('retry-after')) || 3) * 1000);
            }
            throw new Error('lletra: massa demandes');
        }
        async function cerca(clau, q, durada) {
            const vella = await calaix.llegeix(clau).catch(() => null);
            if (vella && vella.v === VERSIO && (vella.trobades.length || ara() - vella.quan < SETMANA)) return vella.trobades;
            const feina = torn.then(() => baixa(q));
            torn = feina.then(() => espera(300), () => {});
            const trobades = tria(await feina, { ...q, durada }).map(r => ({ durada: r.duration, lrc: r.syncedLyrics }));
            await calaix.desa(clau, { v: VERSIO, quan: ara(), trobades }).catch(() => {});
            return trobades;
        }
        /** Les lletres trobades, o null mentre no se sap. */
        function trobades(nom, durada) {
            const q = quina(nom);
            if (!q) return [];
            const clau = neta(q.artista) + '|' + neta(q.titol) + '|' + Math.round(durada / 5), x = fetes.get(clau);
            if (x && !(x.mal && ara() - x.mal > 60000)) return x.t;
            const y = { t: null, mal: 0 };
            y.p = cerca(clau, q, durada).then(t => { y.t = t; onCanvi(); }, () => { y.t = []; y.mal = ara(); onCanvi(); });
            fetes.set(clau, y);
            return null;
        }
        /** Les frases d'aquesta cançó, quadrades: { frases, com }; `false` si no n'hi ha cap que hi vagi; null mentre no se sap. */
        function versos(nom, durada, sentides = null) {
            const t = trobades(nom, durada);
            if (!t) return null;
            const m = memo.get(t), w = sentides || t;
            if (m && m.w === w && m.durada === durada) return m.r;
            const r = quadra(t, durada, sentides) || false;
            memo.set(t, { w, durada, r });
            return r;
        }
        /** El mateix, esperant-la; null si no s'ha pogut mirar. */
        async function porta(nom, durada, sentides) {
            for (let i = 0; i < 2 && trobades(nom, durada) === null; i++) await Promise.all([...fetes.values()].filter(x => x.t === null).map(x => x.p));
            return quina(nom) && [...fetes.values()].some(x => x.mal && x.t === trobades(nom, durada)) ? null : versos(nom, durada, sentides);
        }
        return { versos, porta };
    }

    const api = { API, VERSIO, quina, llegeixLrc, tria, reparteix, perParaules, clava, quadra, hiEs, creaCalaix, creaLletres, neta };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJLletres = api;
})(typeof window !== 'undefined' ? window : globalThis);
