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

    /** La tria: amb reconeixement de veu o sense. */
    const TRIA = {
        ca: { titol: 'Vols reconeixement de veu?', diu: 'El karaoke va igual amb totes dues: la lletra arriba d\'internet. Amb reconeixement, l\'app també escolta les cançons, en aquest aparell, per clavar-hi la lletra i trobar mashups.', sense: 'Sense', senseSota: 'La lleugera, amb karaoke: no es baixa res', amb: 'Amb mashups i lletra clavada', ambSota: 'Es baixen 95 MB, un sol cop', boto: 'Reconeixement de veu' },
        es: { titol: '¿Quieres reconocimiento de voz?', diu: 'El karaoke va con las dos: la letra llega de internet. Con reconocimiento, la app además escucha las canciones, en este aparato, para clavar la letra y encontrar mashups.', sense: 'Sin', senseSota: 'La ligera, con karaoke: no se descarga nada', amb: 'Con mashups y letra clavada', ambSota: 'Se descargan 95 MB, una sola vez', boto: 'Reconocimiento de voz' },
        en: { titol: 'Do you want voice recognition?', diu: 'Karaoke works with both: the lyrics come from the internet. With recognition, the app also listens to the songs, on this device, to time the lyrics exactly and find mashups.', sense: 'Without', senseSota: 'The light one, with karaoke: nothing to download', amb: 'With mashups and exact lyrics', ambSota: 'A 95 MB download, just once', boto: 'Voice recognition' },
        fr: { titol: 'Veux-tu la reconnaissance vocale ?', diu: 'Le karaoké marche avec les deux : les paroles viennent d\'internet. Avec la reconnaissance, l\'app écoute aussi les titres, sur cet appareil, pour caler les paroles et trouver des mashups.', sense: 'Sans', senseSota: 'La légère, avec karaoké : rien à télécharger', amb: 'Avec mashups et paroles calées', ambSota: '95 Mo à télécharger, une seule fois', boto: 'Reconnaissance vocale' },
        it: { titol: 'Vuoi il riconoscimento vocale?', diu: 'Il karaoke funziona con entrambe: il testo arriva da internet. Con il riconoscimento, l\'app ascolta anche i brani, su questo dispositivo, per sincronizzare il testo e trovare mashup.', sense: 'Senza', senseSota: 'La leggera, con karaoke: niente da scaricare', amb: 'Con mashup e testo sincronizzato', ambSota: 'Si scaricano 95 MB, una volta sola', boto: 'Riconoscimento vocale' },
        de: { titol: 'Möchtest du Spracherkennung?', diu: 'Karaoke geht mit beiden: Der Text kommt aus dem Internet. Mit Spracherkennung hört die App die Songs auch an, auf diesem Gerät, damit der Text genau passt und Mashups gefunden werden.', sense: 'Ohne', senseSota: 'Die leichte, mit Karaoke: kein Download', amb: 'Mit Mashups und genauem Text', ambSota: '95 MB Download, nur einmal', boto: 'Spracherkennung' },
        zh: { titol: '要开启语音识别吗？', diu: '两种都有卡拉OK：歌词来自网络。开启识别后，应用还会在本设备上聆听歌曲，让歌词精准对时并寻找混搭。', sense: '不开启', senseSota: '轻量版，带卡拉OK：无需下载', amb: '开启混搭和精准歌词', ambSota: '只需下载一次，95 MB', boto: '语音识别' },
        ja: { titol: '音声認識を使いますか？', diu: 'カラオケはどちらでも使えます。歌詞はインターネットから届きます。音声認識を使うと、この端末内で曲を聞き取り、歌詞のタイミングを合わせ、マッシュアップも見つけます。', sense: '使わない', senseSota: '軽量版、カラオケあり：ダウンロードなし', amb: 'マッシュアップと正確な歌詞', ambSota: '95 MBを一度だけダウンロード', boto: '音声認識' },
        ar: { titol: 'هل تريد التعرف على الصوت؟', diu: 'الكاريوكي يعمل مع الخيارين: الكلمات تأتي من الإنترنت. مع التعرف على الصوت، يستمع التطبيق أيضًا إلى الأغاني على هذا الجهاز لضبط توقيت الكلمات وإيجاد مزج مناسب.', sense: 'بدون', senseSota: 'الخفيفة مع كاريوكي: لا تنزيل', amb: 'مع المزج وكلمات مضبوطة', ambSota: 'تنزيل 95 ميغابايت مرة واحدة', boto: 'التعرف على الصوت' },
    };

    const ESTIL = `
#dj .dj-lletra{position:absolute;inset:0;z-index:15;pointer-events:none;overflow:hidden;container-type:size}
.dj-vers{--c:255,255,255;position:absolute;left:0;right:0;top:var(--y,50%);box-sizing:border-box;padding:.5em 3cqw;text-align:center;text-wrap:balance;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-weight:900;line-height:1.12;letter-spacing:-.015em;font-size:clamp(22px,min(calc(94cqw / var(--n) * 1.75),19cqh),150px);opacity:0;transform:translateY(-32%) scale(.94);transition:opacity .5s ease-out,transform .7s cubic-bezier(.16,1,.3,1);will-change:opacity,transform}
.dj-vers::before{content:'';position:absolute;inset:-.7em 0;z-index:-1;background:linear-gradient(transparent,rgba(4,5,12,.5) 34% 66%,transparent)}
.dj-vers.hi{opacity:1;transform:translateY(-50%)}
.dj-vers.fora{opacity:0;transform:translateY(-74%) scale(1.05);transition:opacity .55s ease-in,transform .7s ease-in}
.dj-vers span{color:rgba(255,255,255,.55);text-shadow:0 .04em .12em #000,0 0 .5em rgba(0,0,0,.8);transition:color .22s ease-out,text-shadow .22s ease-out}
.dj-vers span.dit{color:#fff;text-shadow:0 .04em .1em #000,0 0 .32em rgba(var(--c),.95),0 0 .9em rgba(var(--c),.6)}
@container (orientation:portrait){.dj-vers{font-size:clamp(24px,min(calc(94cqw / var(--n) * 3.4),12cqh),110px)}}
.dj-tria-veu{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:16px;background:rgba(6,7,11,.8);color:#fff}
.dj-tria-veu>div{width:min(100%,520px);max-height:100%;overflow:auto;box-sizing:border-box;display:grid;gap:14px;padding:22px;border-radius:20px;background:#14151c;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 24px 70px #000;text-align:center}
.dj-tria-veu h2{margin:0;font-size:21px;font-weight:800;line-height:1.2}.dj-tria-veu p{margin:0;font-size:14px;line-height:1.45;opacity:.8}
.dj-tria-veu section{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.dj-tria-veu button{min-height:76px;padding:12px;border-radius:14px;border:2px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;font:inherit;cursor:pointer;display:grid;gap:3px;align-content:center}
.dj-tria-veu button b{font-size:16px}.dj-tria-veu button small{font-size:12.5px;opacity:.75}
.dj-tria-veu button:is(.ara,:hover,:focus-visible){border-color:rgb(255,92,205);background:rgba(255,92,205,.16);outline:none}
.dj-baixada{position:absolute;left:50%;top:1px;transform:translateX(-50%);z-index:14;display:flex;align-items:center;gap:5px;height:16px;padding:0 8px 0 3px;white-space:nowrap;border-radius:99px;pointer-events:none;background:rgba(8,9,14,.86);box-shadow:0 0 0 1px rgba(255,255,255,.12);color:rgba(255,255,255,.72);font:600 10px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-variant-numeric:tabular-nums;opacity:0;transition:opacity .5s}
.dj-baixada.hi{opacity:1}
.dj-baixada i{display:grid;place-items:center;width:11px;height:11px;border-radius:50%;background:conic-gradient(rgb(255,92,205) calc(var(--p,0) * 1%),rgba(255,255,255,.2) 0)}
.dj-baixada i::before{content:'';width:6px;height:6px;border-radius:50%;background:#0b0c12}
.dj-baixada.fet i::before{background:none}
@media (prefers-reduced-motion:reduce){.dj-vers,.dj-vers.fora{transform:translateY(-50%)}}`;

    /** La targeta que ho pregunta. `ara`: true, false o null si no s'ha triat mai. `tria(si)` quan es prem un dels dos; fora dels botons, es queda com estava. */
    function pregunta(doc, x, ara, tria) {
        const vell = doc.querySelector('.dj-tria-veu');
        if (vell) vell.remove();
        const e = doc.createElement('div'), abans = doc.activeElement, caixa = doc.createElement('div'), files = doc.createElement('section');
        e.className = 'dj-tria-veu'; caixa.dir = 'auto';
        caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', x.titol);
        const posa = (mena, text, on) => { const q = doc.createElement(mena); q.textContent = text; on.append(q); return q; };
        posa('h2', x.titol, caixa); posa('p', x.diu, caixa);
        const tanca = si => { e.remove(); if (abans && abans.focus) abans.focus(); if (si !== null) tria(si); };
        const botons = [[false, x.sense, x.senseSota], [true, x.amb, x.ambSota]].map(([si, nom, sota]) => {
            const b = posa('button', '', files);
            b.type = 'button'; b.className = (ara === null ? !si : ara === si) ? 'ara' : '';
            posa('b', nom, b); posa('small', sota, b);
            b.addEventListener('click', () => tanca(si));
            return b;
        });
        caixa.append(files); e.append(caixa); doc.body.append(e);
        e.addEventListener('click', q => { if (q.target === e) tanca(ara === null ? false : null); });
        e.addEventListener('keydown', q => {
            q.stopPropagation();
            if (q.key === 'Escape') tanca(ara === null ? false : null);
            else if (q.key === 'Tab') { q.preventDefault(); botons[doc.activeElement === botons[0] ? 1 : 0].focus(); }
        });
        botons[ara ? 1 : 0].focus();
    }

    /**
     * Quant falta per baixar qui escolta: una anella i un número, en un racó de la taula, sense tocar res. `on()`: la taula, que canvia
     * amb cada pell. `pinta(n)`: de 0 a 99; 100, ja hi és, i se'n va al cap d'un moment; null, s'ha quedat a mitges.
     */
    function creaBaixada(doc, on, nom) {
        let el = null, rellotge = null, ara = null;
        function pinta(n) {
            ara = n;
            root.clearTimeout(rellotge);
            const taula = on();
            if (n === null) { if (el) el.classList.remove('hi'); return; }
            if (!taula) return;
            if (!el) { el = doc.createElement('div'); el.className = 'dj-baixada'; el.dir = 'auto'; el.append(doc.createElement('i'), doc.createElement('span')); el.setAttribute('role', 'progressbar'); el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100'); }
            if (el.parentNode !== taula) taula.append(el);
            el.setAttribute('aria-label', nom()); el.setAttribute('aria-valuenow', String(n));
            el.children[1].textContent = nom() + ' · ' + n + ' %';
            el.style.setProperty('--p', String(n)); el.classList.toggle('fet', n === 100); el.classList.add('hi');
            if (n === 100) rellotge = root.setTimeout(() => pinta(null), 2500);
        }
        /** La taula s'ha tornat a muntar: que hi segueixi sent. */
        return { pinta, torna: () => { if (ara !== null) pinta(ara); } };
    }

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

    const api = { frases, araDiu, quinPlat, onVa, creaPantalla, creaBaixada, pregunta, TRIA, ESTIL };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJKaraoke = api;
})(typeof window !== 'undefined' ? window : globalThis);
