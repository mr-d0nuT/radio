/* La lletra a sobre de tot: cada frase surt quan es canta, s'encén paraula a paraula, i se'n va quan arriba la que ve.
 * `frases`, `araDiu` i `quinPlat` són comptes i prou; `creaPantalla` les dibuixa. */
(function (root) {
    'use strict';
    const LLARG = 40, SEGUIDES = 9, SILENCI = .9, ABANS = .3, DESPRES = 1.3, SENTIDA = .25;
    const SENSE_ESPAIS = /[\u3040-\u30ff\u3400-\u9fff]/;

    /**
     * De les paraules ([què, de, a, com de segura]) a les frases: es talla on qui canta calla, on acaba la frase i, si és llarga, a la coma.
     * [{ a, z, text, mots: [{ text, a, z }] }], sense trepitjar-se mai.
     */
    function frases(paraules) {
        const surt = [];
        let f = [], n = 0;
        const tanca = () => {
            if (f.length) surt.push({ a: f[0].a, z: f[f.length - 1].z, text: f.map(m => m.text).join(SENSE_ESPAIS.test(f[0].text) ? '' : ' '), mots: f });
            f = []; n = 0;
        };
        for (const [que, a, z, segura = 1] of paraules || []) {
            const text = String(que).trim();
            if (!text || segura < SENTIDA) continue;
            const ultim = f[f.length - 1];
            if (ultim && (a - ultim.z > SILENCI || n + text.length > LLARG || f.length >= SEGUIDES || /[.?!…。？！]$/.test(ultim.text) || (/[,;:、，]$/.test(ultim.text) && f.length >= 4) || (f.length >= 3 && /^\p{Lu}/u.test(text) && !/^I\b/.test(text)))) tanca();
            f.push({ text, a, z: Math.max(a, z) }); n += text.length + 1;
        }
        tanca();
        return surt;
    }

    /** La frase que toca al segon `s`: surt una mica abans de cantar-se i s'aguanta fins que en ve una altra o fa estona que ha callat. -1, cap. */
    function araDiu(fs, s) {
        let i = 0, j = fs.length;
        while (i < j) { const k = (i + j) >> 1; if (fs[k].a - ABANS <= s) i = k + 1; else j = k; }
        return i && s < fs[i - 1].z + DESPRES ? i - 1 : -1;
    }

    /** De quin plat és la lletra: el que se sent més, si ara diu res; si calla, l'altre, mentre se senti de debò. -1, cap. */
    function quinPlat(plats) {
        const ordre = [0, 1].filter(d => plats[d] && plats[d].sona > .05).sort((x, y) => plats[y].sona - plats[x].sona);
        for (const d of ordre) if (plats[d].i >= 0 && (d === ordre[0] || plats[d].sona > .35)) return d;
        return -1;
    }

    /**
     * A quina alçada va el mig de la frase (0–1): al mig, o just a sobre o a sota de la peça que no s'ha de tapar, el que caigui més a prop.
     * `mitja`: mitja alçada de la frase; `evita`: [dalt, baix] de la peça, o res.
     */
    function onVa(mitja, evita) {
        if (!evita || .5 + mitja <= evita[0] || .5 - mitja >= evita[1]) return .5;
        const llocs = [evita[0] - mitja, evita[1] + mitja].filter(y => y - mitja >= 0 && y + mitja <= 1);
        return llocs.length ? llocs.sort((a, b) => Math.abs(a - .5) - Math.abs(b - .5))[0] : .5;
    }

    const ESTIL = `
#dj .dj-lletra{position:absolute;inset:0;z-index:15;pointer-events:none;overflow:hidden;container-type:size}
.dj-vers{--c:255,255,255;position:absolute;left:0;right:0;top:var(--y,50%);box-sizing:border-box;padding:.5em 3cqw;text-align:center;text-wrap:balance;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-weight:900;line-height:1.12;letter-spacing:-.015em;font-size:clamp(22px,min(calc(94cqw / var(--n) * 1.75),19cqh),150px);opacity:0;transform:translateY(-32%) scale(.94);transition:opacity .5s ease-out,transform .7s cubic-bezier(.16,1,.3,1);will-change:opacity,transform}
.dj-vers::before{content:'';position:absolute;inset:-.7em 0;z-index:-1;background:linear-gradient(transparent,rgba(4,5,12,.5) 34% 66%,transparent)}
.dj-vers.hi{opacity:1;transform:translateY(-50%)}
.dj-vers.fora{opacity:0;transform:translateY(-74%) scale(1.05);transition:opacity .55s ease-in,transform .7s ease-in}
.dj-vers span{color:rgba(255,255,255,.55);text-shadow:0 .04em .12em #000,0 0 .5em rgba(0,0,0,.8);transition:color .22s ease-out,text-shadow .22s ease-out}
.dj-vers span.dit{color:#fff;text-shadow:0 .04em .1em #000,0 0 .32em rgba(var(--c),.95),0 0 .9em rgba(var(--c),.6)}
@container (orientation:portrait){.dj-vers{font-size:clamp(24px,min(calc(94cqw / var(--n) * 3.4),12cqh),110px)}}
@media (prefers-reduced-motion:reduce){.dj-vers,.dj-vers.fora{transform:translateY(-50%)}}`;

    /** `colors`: el de cada plat; `evita()`: el rectangle, a la pantalla, de la peça que no s'ha de tapar. Torna { el, pinta(vers | null) }, amb vers = { clau, d, frase, s }. */
    function creaPantalla(doc, colors, evita = () => null) {
        const el = doc.createElement('div');
        el.className = 'dj-lletra'; el.setAttribute('aria-hidden', 'true');
        let viu = null;
        function treu() {
            if (!viu) return;
            const e = viu.e;
            viu = null;
            e.classList.remove('hi'); e.classList.add('fora');
            root.setTimeout(() => e.remove(), 750);
        }
        return {
            el,
            pinta(v) {
                if (!v) { treu(); return; }
                if (!viu || viu.clau !== v.clau) {
                    treu();
                    const e = doc.createElement('div'), junts = SENSE_ESPAIS.test(v.frase.text);
                    e.className = 'dj-vers'; e.dir = 'auto';
                    e.style.setProperty('--c', colors[v.d]);
                    e.style.setProperty('--n', Math.max(8, v.frase.text.length * (junts ? 1.8 : 1)));
                    const mots = v.frase.mots.map((m, i) => { const s = doc.createElement('span'); s.textContent = m.text; if (i && !junts) e.append(' '); e.append(s); return s; });
                    el.append(e);
                    // Mesurar-la aquí també fa que entri fosa, i no de cop
                    const c = el.getBoundingClientRect(), p = evita(), cos = parseFloat(root.getComputedStyle(e).fontSize) * .5;
                    e.style.setProperty('--y', (onVa((e.offsetHeight / 2 - cos) / (c.height || 1), p && c.height ? [(p.top - c.top) / c.height, (p.bottom - c.top) / c.height] : null) * 100).toFixed(1) + '%');
                    e.classList.add('hi');
                    viu = { clau: v.clau, e, mots, dits: -1 };
                }
                let dits = 0;
                while (dits < v.frase.mots.length && v.frase.mots[dits].a <= v.s) dits++;
                if (dits !== viu.dits) { viu.dits = dits; viu.mots.forEach((s, i) => s.classList.toggle('dit', i < dits)); }
            },
        };
    }

    const api = { frases, araDiu, quinPlat, onVa, creaPantalla, ESTIL };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJKaraoke = api;
})(typeof window !== 'undefined' ? window : globalThis);
