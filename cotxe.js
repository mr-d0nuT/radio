/*
 * COTXE — el DJ d'Android Auto, sense pantalla
 *
 * Al cotxe no hi ha cap pàgina: l'app n'obre una d'amagada (cotxe.html, des de DJCotxe.java) i li
 * parla per un port. Els plats són els de sempre (dj.js); aquí només s'hi fa el que faria el dit: triar
 * les cançons, començar, callar, mescla-ho ja. El so no surt per aquí: va a trossos cap a l'app, que
 * el fa sonar com un reproductor, perquè Android Auto només s'emporta aquest.
 *
 * De l'app: { fes: 'comenca', tot, cancons: [{ id, titol, url }], dosi } · 'segueix' · 'calla' · 'seguent' · { fes: 'dosi', dosi }
 * Cap a l'app: { punt: true }, i després { id, linia, sona, dosi } quan canvia, { error: true } i el so.
 */
(function (root) {
    'use strict';
    const Cabina = root.DJCabina || (typeof require !== 'undefined' ? require('./dj-cabina.js') : null);
    const HZ = 48000;                 // la de DJCotxe.java
    const CADA = 24;                  // blocs entre mirada i mirada: mig segon

    /** Un bloc de l'antena (1024 mostres de l'esquerra i 1024 de la dreta) tal com el vol Android: 16 bits, entrellaçats. */
    function pcm(bloc) {
        const n = bloc.length / 2, s = new Int16Array(bloc.length);
        for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
            const v = bloc[c * n + i];
            s[i * 2 + c] = v >= 1 ? 32767 : v <= -1 ? -32768 : v * 32767;
        }
        return s.buffer;
    }

    /** Només cançons d'aquest telèfon: les adreces que serveix l'app, i cap altra. */
    function adrecaBona(url, base) {
        try {
            const u = new URL(url, base), b = new URL('.', base);
            return u.origin === b.origin && ['__tracks__/', '__carpeta__/'].some(p => u.pathname.startsWith(b.pathname + p)) ? u.href : '';
        } catch { return ''; }
    }

    /** El que es llegeix a la pantalla del cotxe, a sota del títol. Sense compte enrere: no s'ha d'estar mirant. */
    function linia(t, p) {
        if (!p) return '';
        if (p.ara && p.rutina) return t.ara + ': ' + (t.rutines[p.rutina] || p.rutina);
        return p.a ? t.ve + ': ' + p.a : '';
    }

    function crea({ envia, base, DJ = root.DJ, ls = root.localStorage, faContext = () => new root.AudioContext({ latencyHint: 'playback', sampleRate: HZ }) }) {
        let cancons = new Map(), items = [], ctx = null, dj = null, dit = '', blocs = 0, vol = false, adormir = null;
        const llengua = () => { let l = ''; try { l = ls.getItem('radioLang') || ''; } catch {} return Cabina.TEXTOS[l] ? l : 'ca'; };

        /** Diu com va, si ha canviat. */
        function estat() {
            if (!dj) return;
            const m = dj.motor(), sona = Boolean(m && m.sona()), c = sona ? m.plats[m.mana()].canco : null;
            const x = { linia: sona ? linia(Cabina.TEXTOS[llengua()], m.proxima()) : '', sona, dosi: dj.dosi(), ...(c && { id: c.id }) }, text = JSON.stringify(x);
            if (text !== dit) { dit = text; envia(text); }
        }
        function rep(bloc) {
            if (!vol) return;
            const b = pcm(bloc);
            envia(b, [b]);
            if (++blocs % CADA === 0) estat();
        }
        async function engega() {
            if (!dj) {
                ctx = faContext();
                dj = DJ.createUI({
                    ctx: () => ctx, sensePantalla: true, lang: llengua, url: id => (cancons.get(id) || {}).url,
                    grups: () => [{ id: 'totes', nom: '', items }], onTema: () => estat(), onSona: () => estat(),
                });
                // Sense cap altaveu al darrere: aquí només es calcula
                if (ctx.setSinkId) await ctx.setSinkId({ type: 'none' }).catch(() => {});
                const { va, hz } = await dj.antena(rep);
                if (!va || hz !== HZ) throw new Error('sense antena');
                dj.aLaSala(false);
            }
            clearTimeout(adormir);
            await ctx.resume();
        }

        const ORDRES = {
            async comenca(o) {
                cancons = new Map((o.cancons || []).map(c => ({ id: String(c.id), titol: String(c.titol || ''), sub: '', portada: '', url: adrecaBona(c.url, base) })).filter(c => c.url).map(c => [c.id, c]));
                items = [...cancons.values()];
                if (items.length < 2) throw new Error('no n\'hi ha prou');
                vol = true;
                await engega();
                await dj.punxa(o.tot ? [] : items.map(c => c.id), o.dosi);
            },
            async segueix() { if (!dj) return; vol = true; await engega(); if (vol) dj.fes('segueix'); },
            calla() {
                vol = false;
                if (!dj) return;
                dj.fes('calla');
                adormir = setTimeout(() => ctx.suspend().catch(() => {}), 300);
            },
            seguent() { if (dj) dj.fes('seguent'); },
            dosi(o) { if (dj) dj.posaDosi(o.dosi); },
        };
        // D'una en una: una pausa enmig de la càrrega s'ha de trobar els plats a punt
        let feina = Promise.resolve();
        return function ordre(text) {
            let o;
            try { o = JSON.parse(text); } catch { return feina; }
            if (!o || !Object.hasOwn(ORDRES, o.fes)) return feina;
            feina = feina.then(() => ORDRES[o.fes](o)).then(estat).catch(e => { console.warn('cotxe:', e); if (vol) { vol = false; envia('{"error":true}'); } });
            return feina;
        };
    }

    const api = { crea, pcm, adrecaBona, linia, HZ };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.Cotxe = api;

    if (root.document && root.document.documentElement.dataset.cotxe !== undefined) {
        root.addEventListener('message', function obre(e) {
            // El port el dona l'app; una altra pàgina que n'hagi obert aquesta, no
            if (e.data !== 'cotxe' || !e.ports[0] || root.parent !== root || root.opener) return;
            root.removeEventListener('message', obre);
            const port = e.ports[0], ordre = crea({ envia: (x, passa) => port.postMessage(x, passa || []), base: root.location.href });
            port.onmessage = m => ordre(m.data);
            port.postMessage('{"punt":true}');
        });
    }
})(typeof window !== 'undefined' ? window : globalThis);
