/*
 * LA TAULA PER MIDI — la Numark Party Mix III mou l'app
 *
 * Cap botó de debò no fa res pel seu compte: prem el mateix que hi ha dibuixat a la pantalla
 * (DJSkins.creaMans), i els seus llums surten del mateix lloc. Numark no publica quin missatge
 * envia cada peça de la III, i per això no se'n suposa cap: el primer cop la pantalla n'encén una
 * darrere l'altra, es toca a la taula, i queda après en aquest aparell.
 */
(function (root) {
    'use strict';

    const L = d => 'ab'[d], lim = (v, a, b) => Math.max(a, Math.min(b, v));

    // ------------------------------------------------------------ missatges
    /** Els octets que arriben pel cable, en missatges sencers. Salta els sysex i el rellotge. */
    function separa(b) {
        const surt = [];
        let estat = 0, dins = false, q = [];
        for (const x of b) {
            if (x >= 0xF8) continue;
            if (x === 0xF0) { dins = true; continue; }
            if (x >= 0x80) { dins = false; estat = x < 0xF0 ? x : 0; q = []; continue; }
            if (dins || !estat) continue;
            q.push(x);
            if (q.length === ((estat & 0xE0) === 0xC0 ? 1 : 2)) { surt.push([estat, ...q]); q = []; }
        }
        return surt;
    }
    /** D'on ve un missatge: { on: 'n4:20' (nota) | 'c0:6' (control) | 'p0' (rodeta de to), v }. Una nota a zero és deixar-la anar. */
    function llegeix([s, a, b = 0]) {
        const c = s & 15, k = s & 0xF0;
        if (k === 0x90 || k === 0x80) return { on: `n${c}:${a}`, v: k === 0x80 ? 0 : b };
        if (k === 0xB0) return { on: `c${c}:${a}`, v: b };
        if (k === 0xE0) return { on: `p${c}`, v: b * 128 + a };
        return null;
    }
    /** El mateix lloc, `n` canals més enllà: els dos plats solen ser iguals en canals diferents. */
    const mouCanal = (on, n) => on.replace(/^([ncp])(\d+)/, (_, m, c) => m + (Number(c) + n));
    const canal = on => Number(/\d+/.exec(on)[0]);

    // ------------------------------------------------------------ les peces
    const DOS = ['play', 'cue', 'sync', 'mode', 'veu', 'instrumental', ...Array.from({ length: 8 }, (_, i) => 'pad' + (i + 1)), 'modes', 'pfl', 'roda', 'pitch', 'vol', 'alt', 'mig', 'baix', 'filtre'];
    const MENA = { roda: 'roda', llista: 'gir', modes: 'modes' };
    for (const k of ['pitch', 'vol', 'alt', 'mig', 'baix', 'filtre', 'volum', 'cascosVol', 'creuat']) MENA[k] = 'mando';
    const parts = nom => { const [q, k] = nom.includes('.') ? nom.split('.') : [null, nom]; return { d: q === null ? null : 'ab'.indexOf(q), k }; };
    const mena = nom => MENA[parts(nom).k] || 'boto';
    /** L'ordre en què s'aprenen: un plat sencer, l'altre (que si és igual es dona per après) i el mig. */
    const PASSOS = [...DOS.map(k => 'a.' + k), 'b.play', 'b.vol', ...DOS.filter(k => k !== 'play' && k !== 'vol').map(k => 'b.' + k), 'a.carrega', 'b.carrega', 'llista', 'tria', 'volum', 'cascosVol', 'mixa', 'creuat'];
    const MODES = ['cue', 'bucle', 'fx', 'mostra', 'mata'];

    /** On és, a la taula dibuixada. */
    function lloc(nom) {
        const { d, k } = parts(nom), pad = /^pad(\d)$/.exec(k), D = d === null ? '' : `[data-d="${d}"]`;
        if (k === 'roda') return `[data-dj-disc="${d}"]`;
        if (k === 'modes') return `[data-hw="pad"]${D}[data-i="0"]`;
        if (pad) return `[data-hw="pad"]${D}[data-i="${pad[1] - 1}"]`;
        if (k === 'llista' || k === 'tria') return '[data-hw-gira="llista"]';
        if (MENA[k] === 'mando') return `[data-ctl="${nom}"]`;
        return `[data-hw="${k === 'mode' ? 'modeShift' : k}"]${D}`;
    }

    /** I al revés: quina peça és un tros de la taula dibuixada (els seus `data-`). */
    function peca(x) {
        const q = x.d === undefined ? '' : L(Number(x.d)) + '.';
        if (x.djDisc !== undefined) return L(Number(x.djDisc)) + '.roda';
        if (x.hwGira) return 'llista';
        const n = x.ctl || (x.hw === 'pad' ? `${q}pad${Number(x.i) + 1}` : x.hw === 'modeShift' ? q + 'mode' : x.hw ? q + x.hw : '');
        return PASSOS.includes(n) ? n : '';
    }

    const NOMS = { play: 'PLAY', cue: 'CUE', sync: 'SYNC', mode: 'MODE', veu: 'ACAPELLA', instrumental: 'INSTRUMENTAL', pfl: '🎧', roda: '◎', pitch: 'TEMPO', vol: 'FADER', alt: 'HIGH', mig: 'MID', baix: 'LOW', filtre: 'FILTER', carrega: 'LOAD', llista: 'BROWSE', tria: 'BROWSE', volum: 'MAIN', cascosVol: '🎧 LEVEL', mixa: 'FADE FX', creuat: 'CROSSFADER' };
    // boto, al màxim, TEMPO avall, creuat a la dreta, volta, BROWSE, el mateix pad en l'altre mode
    const TEXTOS = {
        ca: { boto: 'Prem', mando: 'Porta fins al màxim', pitch: 'Baixa fins a baix de tot', creuat: 'Porta fins a la dreta de tot', roda: 'Posa un dit a sobre del plat i fes-li fer una volta sencera a la dreta', gir: 'Gira a la dreta, a poc a poc', modes: 'Prem MODE una vegada i després el PAD 1', ja: 'Aquest ja el tinc', plat: 'plat', enrere: 'Enrere', salta: 'Salta', fet: 'Ja està', ajusta: 'Ensenya-li la taula', nova: 'Aquesta peça encara no la conec: ensenya-me-la a «Tria la teva taula»', apunt: 'Taula apresa' },
        es: { boto: 'Pulsa', mando: 'Llévalo hasta el máximo', pitch: 'Bájalo hasta abajo del todo', creuat: 'Llévalo hasta la derecha del todo', roda: 'Pon un dedo encima del plato y dale una vuelta entera a la derecha', gir: 'Gira a la derecha, despacio', modes: 'Pulsa MODE una vez y después el PAD 1', ja: 'Este ya lo tengo', plat: 'plato', enrere: 'Atrás', salta: 'Saltar', fet: 'Listo', ajusta: 'Enseñarle la mesa', nova: 'Esta pieza aún no la conozco: enséñamela en «Elige tu mesa»', apunt: 'Mesa aprendida' },
        en: { boto: 'Press', mando: 'Move it all the way up', pitch: 'Pull it all the way down', creuat: 'Slide it all the way right', roda: 'Put a finger on top of the platter and give it one full turn to the right', gir: 'Turn it right, slowly', modes: 'Press MODE once, then PAD 1', ja: 'I already have this one', plat: 'deck', enrere: 'Back', salta: 'Skip', fet: 'Done', ajusta: 'Teach the controller', nova: 'I don\'t know this part yet: teach me in “Choose your controller”', apunt: 'Controller learned' },
        fr: { boto: 'Appuie sur', mando: 'Pousse-le au maximum', pitch: 'Descends-le tout en bas', creuat: 'Glisse-le tout à droite', roda: 'Pose un doigt sur le plateau et fais-lui faire un tour complet à droite', gir: 'Tourne à droite, doucement', modes: 'Appuie une fois sur MODE, puis sur PAD 1', ja: 'Celui-ci, je l\'ai déjà', plat: 'platine', enrere: 'Retour', salta: 'Passer', fet: 'Terminé', ajusta: 'Apprendre la table', nova: 'Je ne connais pas encore cette pièce : montre-la-moi dans « Choisis ta table »', apunt: 'Table apprise' },
        it: { boto: 'Premi', mando: 'Portalo al massimo', pitch: 'Abbassalo fino in fondo', creuat: 'Portalo tutto a destra', roda: 'Metti un dito sul piatto e fagli fare un giro completo a destra', gir: 'Gira a destra, piano', modes: 'Premi MODE una volta e poi PAD 1', ja: 'Questo ce l\'ho già', plat: 'piatto', enrere: 'Indietro', salta: 'Salta', fet: 'Fatto', ajusta: 'Insegna la console', nova: 'Questo pezzo non lo conosco ancora: mostramelo in «Scegli la tua console»', apunt: 'Console imparata' },
        de: { boto: 'Drücke', mando: 'Ganz auf Maximum', pitch: 'Ganz nach unten ziehen', creuat: 'Ganz nach rechts schieben', roda: 'Finger auf den Teller legen und eine ganze Umdrehung nach rechts', gir: 'Langsam nach rechts drehen', modes: 'Einmal MODE drücken, dann PAD 1', ja: 'Den kenne ich schon', plat: 'Deck', enrere: 'Zurück', salta: 'Überspringen', fet: 'Fertig', ajusta: 'Controller anlernen', nova: 'Dieses Teil kenne ich noch nicht: zeig es mir unter „Wähle deinen Controller“', apunt: 'Controller angelernt' },
        zh: { boto: '按下', mando: '推到最大', pitch: '拉到最底', creuat: '推到最右', roda: '手指放在转盘上，向右转一整圈', gir: '慢慢向右转', modes: '按一次 MODE，再按 PAD 1', ja: '这个已经学会了', plat: '转盘', enrere: '返回', salta: '跳过', fet: '完成', ajusta: '学习控制器', nova: '还不认识这个部件：请在“选择你的控制器”里教我', apunt: '控制器已学会' },
        ja: { boto: '押す', mando: '最大まで動かす', pitch: '一番下まで下げる', creuat: '右端まで動かす', roda: 'プラッターの上に指を置き、右へ一周回す', gir: 'ゆっくり右へ回す', modes: 'MODE を一度押してから PAD 1', ja: 'これは登録済みです', plat: 'デッキ', enrere: '戻る', salta: 'スキップ', fet: '完了', ajusta: 'コントローラーを覚えさせる', nova: 'この部品はまだ知りません。「コントローラーを選ぶ」で教えてください', apunt: 'コントローラーを覚えました' },
        ar: { boto: 'اضغط', mando: 'حرّكه إلى الحد الأقصى', pitch: 'أنزله إلى الأسفل تمامًا', creuat: 'حرّكه إلى أقصى اليمين', roda: 'ضع إصبعك فوق القرص وأدره دورة كاملة إلى اليمين', gir: 'أدره إلى اليمين ببطء', modes: 'اضغط MODE مرة ثم PAD 1', ja: 'هذه القطعة معروفة', plat: 'القرص', enrere: 'رجوع', salta: 'تخطٍّ', fet: 'تم', ajusta: 'علّمه الطاولة', nova: 'لا أعرف هذه القطعة بعد: علّمني إياها في «اختر طاولتك»', apunt: 'تم تعلّم الطاولة' },
    };
    /** El que s'ha de fer ara, amb el nom que porta imprès la peça. */
    function diu(x, lang = 'en') {
        const t = TEXTOS[lang] || TEXTOS.en, { d, k } = parts(x.nom), pad = /^pad(\d)$/.exec(k);
        const nom = (pad ? 'PAD ' + pad[1] : k === 'modes' ? 'MODE' : NOMS[k]) + (d === null ? '' : ` · ${t.plat} ${d + 1}`);
        return { nom, que: x.avis ? t.ja : t[k] || t[x.mena], n: `${x.n}/${x.tots}` };
    }

    /** Un giratori sense límits diu passes de dues maneres: 1 i 127, o 65 i 63. */
    const pas = (v, centre) => (centre ? v - 64 : v < 64 ? v : v - 128);
    const esCentre = vs => vs.every(v => Math.abs(v - 64) <= 32) && vs.some(v => v !== 64);

    // ------------------------------------------------------------ aprendre
    /**
     * `mapa`: { de: { lloc: peça }, fi: { peça: lloc dels bits fins }, inv: { peça: true }, centre, passos, tocs }
     * `ara()`: ms. `onPas(estat)`: { nom, mena, n, tots, k } o null quan s'ha acabat.
     */
    function creaAprenent({ ara = () => Date.now(), onPas = () => {}, onFi = () => {}, previ = null } = {}) {
        let i = 0, vist = {}, k = 1, darrer = 0, ignora = '', avis = '';
        const m = previ ? JSON.parse(JSON.stringify(previ)) : { de: {}, fi: {}, inv: {}, centre: {}, passos: {}, tocs: {} }, pila = [];
        const cua = new Set();                            // el que s'ha mogut en un mando: el seu darrer missatge arriba quan ja es demana la peça següent
        const segurs = new Set();                         // les peces que s'han tocat ara; les d'un altre dia es poden canviar
        const nom = () => PASSOS[i];
        const te = x => Object.keys(m.de).find(on => m.de[on] === x);
        const diu = () => onPas({ nom: nom(), mena: mena(nom()), n: i + 1, tots: PASSOS.length, k, avis });
        const neteja = () => { vist = {}; k = 1; avis = ''; };
        const oblida = x => { for (const q of ['de', 'tocs']) for (const on of Object.keys(m[q])) if (m[q][on] === x) delete m[q][on]; for (const q of ['fi', 'inv', 'centre', 'passos']) delete m[q][x]; };
        function posa(on, x) { oblida(x); m.de[on] = x; segurs.add(x); }
        function seguent() {
            if (mena(nom()) === 'mando') for (const on of Object.keys(vist)) cua.add(on);
            pila.push(i); neteja();
            do i++; while (i < PASSOS.length && fets.has(PASSOS[i]));
            if (i >= PASSOS.length) acaba(); else diu();
        }
        const fets = new Set();
        let acabat = false;
        function acaba() { if (acabat) return; acabat = true; onFi(m); onPas(null); }

        /** El segon plat: si PLAY i VOLUME són com els del primer en un altre canal, la resta també. */
        function mirall() {
            const p = [te('a.play'), te('b.play')], v = [te('a.vol'), te('b.vol')];
            if ([...p, ...v].some(x => !x)) return;
            const n = canal(p[1]) - canal(p[0]);
            if (!n || mouCanal(p[0], n) !== p[1] || mouCanal(v[0], n) !== v[1]) return;
            const nous = [];
            for (const q of ['de', 'tocs']) for (const [on, x] of Object.entries(m[q])) if (/^a\./.test(x) && x !== 'a.carrega') {
                const alla = mouCanal(on, n);
                if (m.de[alla] && segurs.has(m.de[alla]) && m.de[alla] !== 'b' + x.slice(1)) return;                  // aquest lloc ja és d'una altra peça: no són iguals
                nous.push([q, alla, 'b' + x.slice(1)]);
            }
            for (const [q, on, x] of nous) m[q][on] = x;
            for (const x of Object.keys(m.fi)) if (/^a\./.test(x)) m.fi['b' + x.slice(1)] = mouCanal(m.fi[x], n);
            for (const q of ['inv', 'centre', 'passos']) for (const x of Object.keys(m[q])) if (/^a\./.test(x)) m[q]['b' + x.slice(1)] = m[q][x];
            for (const x of DOS) fets.add('b.' + x);
        }

        function entra(msg) {
            const x = llegeix(msg);
            if (!x || acabat) return;
            const { on, v } = x, que = nom(), q = mena(que), t = darrer = ara();
            if (on === ignora) { if (!v) ignora = ''; return; }
            const altre = m.de[on] && m.de[on] !== que && segurs.has(m.de[on]) ? m.de[on] : '';
            if (q === 'boto' || q === 'modes') {
                if (v < (on[0] === 'n' ? 1 : 64) || on[0] === 'p' || cua.has(on)) return;
                const { d } = parts(que);
                if (q === 'modes') {
                    // El mateix PAD 1 en cada mode: unes taules hi envien sempre el mateix, i d'altres no
                    if (on === te(L(d) + '.mode')) return;
                    const u = te(L(d) + '.pad1');
                    if (!u || on === u) { seguent(); return; }
                    const salt = Number(on.split(':')[1]) - Number(u.split(':')[1]), mou = mouCanal(u, canal(on) - canal(u));
                    if (altre || on[0] !== u[0] || mou.split(':')[0] !== on.split(':')[0]) return;
                    for (let p = 1; p <= 8; p++) { const o = te(`${L(d)}.pad${p}`); if (!o) continue; const [c, n] = mouCanal(o, canal(on) - canal(u)).split(':'), nou = `${c}:${Number(n) + salt}`; if (!m.de[nou]) m.de[nou] = `${L(d)}.pad${p}@${MODES[k]}`; }
                    ignora = on;
                    if (++k > 4) seguent(); else diu();
                    return;
                }
                if (altre) { avis = altre; diu(); return; }       // aquest ja és après: s'ha tocat el d'abans
                posa(on, que); ignora = on;
                seguent();
                return;
            }
            if (q === 'roda' && on[0] === 'n') { if (v && !altre) { m.tocs[on] = que; vist.toc = true; } else if (!v && m.tocs[on] === que) tic(true); return; }
            if (on[0] === 'n' || altre || Object.values(m.fi).includes(on)) return;
            const y = vist[on] || (vist[on] = { vs: [], min: 1e9, max: -1, suma: 0 });
            y.vs.push(v); y.min = Math.min(y.min, v); y.max = Math.max(y.max, v); y.t = t;
            if (q === 'gir') {
                if (on[0] !== 'c' || y.vs.length < 4) return;
                posa(on, que); m.centre[que] = esCentre(y.vs);
                m.inv[que] = y.vs.reduce((s, z) => s + pas(z, m.centre[que]), 0) < 0;
                seguent();
            } else if (q === 'mando') {
                const top = on[0] === 'p' ? 16383 : 127;
                if (y.max - y.min < top * .35 || (v > top * .02 && v < top * .98)) return;
                // Els bits fins d'un control de 14: el que va 32 números més amunt i balla al mateix temps
                const [c, n] = on.split(':'), fi = `${c}:${Number(n) + 32}`, gros = `${c}:${Number(n) - 32}`;
                if (on[0] === 'c' && Number(n) >= 32 && vist[gros] && vist[gros].vs.length > 2) return;
                posa(on, que);
                if (on[0] === 'c' && vist[fi] && vist[fi].vs.length > 2) m.fi[que] = fi;
                m.inv[que] = v < top / 2;
                seguent();
                if (que === 'b.vol') { mirall(); if (fets.has(nom())) { do i++; while (i < PASSOS.length && fets.has(PASSOS[i])); diu(); } }
            }
        }

        /** La roda no diu quan s'ha acabat la volta: quan la mà la deixa, o quan fa una estona que no es mou. */
        function tic(deixada = false) {
            if (acabat || mena(nom()) !== 'roda' || (!deixada && ara() - darrer < 1200)) return;
            const [on, y] = Object.entries(vist).filter(([o]) => o[0] === 'c').sort((a, b) => b[1].vs.length - a[1].vs.length)[0] || [];
            if (!y || y.vs.length < 8) return;
            const que = nom(), centre = esCentre(y.vs), suma = y.vs.reduce((s, z) => s + pas(z, centre), 0);
            if (Math.abs(suma) < 24) return;
            const tocs = Object.keys(m.tocs).filter(o => m.tocs[o] === que);
            posa(on, que);
            for (const o of tocs) m.tocs[o] = que;
            m.centre[que] = centre; m.inv[que] = suma < 0; m.passos[que] = Math.abs(suma);
            seguent();
        }

        return {
            entra, tic, mapa: m,
            comenca() { i = 0; neteja(); diu(); },
            salta() { if (!acabat) seguent(); },
            enrere() { if (!acabat && pila.length) { i = pila.pop(); neteja(); diu(); } },
            /** Una peça tocada a la pantalla: ara toca aprendre aquesta. */
            ves(x) { const n = PASSOS.indexOf(x); if (n < 0 || acabat) return false; pila.push(i); i = n; neteja(); diu(); return true; },
            acaba,
        };
    }

    // ------------------------------------------------------------ manar
    /**
     * La taula ja apresa. `mans`: DJSkins.creaMans. `fes`, `valor(ordre)`, `sona(d)`: el motor.
     * `sentit()`: 1 o -1, cap on accelera el TEMPO.
     */
    function creaTaula({ mapa, mans, fes, valor = () => null, sona = () => false, sentit = () => -1, onControl = () => {} }) {
        const ma = [false, false], enganxat = {}, era = {}, gros = {}, enviat = new Map(), premuts = new Map();
        const deFi = Object.fromEntries(Object.entries(mapa.fi || {}).map(([x, on]) => [on, x]));

        function boto(nom, on) {
            const [n, mode] = nom.split('@'), { d, k } = parts(n), pad = /^pad(\d)$/.exec(k);
            onControl(n, on ? 1 : 0);
            if (pad) { if (on && mode) mans.mode[d] = mode; mans.prem('pad', d, String(pad[1] - 1), on); return; }
            mans.prem(k === 'mode' ? 'modeShift' : k, d, undefined, on);
        }

        /** Amb SHIFT, dos mandos fan d'uns altres que la taula no té. */
        const desti = nom => (!mans.shiftAra() ? nom : nom === 'cascosVol' ? 'cascosMescla' : nom === 'volum' ? 'volMostres' : /\.filtre$/.test(nom) ? nom.replace('filtre', 'fxFons') : nom);

        function mando(nom, cru, top) {
            let x = cru / top;
            if (mapa.inv[nom]) x = 1 - x;
            const { k } = parts(nom);
            if (!['vol', 'volum', 'cascosVol'].includes(k) && Math.abs(x - .5) < .0085) x = .5;       // el mig de debò
            const ordre = desti(nom), ara = valor(ordre);
            onControl(nom, x);
            if (ordre !== nom) mans.usa();
            const v = k === 'pitch' ? (x - .5) * 2 * sentit() * -1 : x, prop = k === 'pitch' ? .06 : .05;
            const abans = era[nom];
            era[nom] = { v, ordre };
            // Ningú no sap on són els mandos fins que es mouen, i la pantalla i AUTO també els mouen:
            // el de debò no fa cap salt, agafa el valor quan hi passa per sobre
            if (ara !== null && ara !== undefined) {
                const e = enganxat[nom];
                if (!e || e.ordre !== ordre || Math.abs(e.v - ara) > .02) {
                    const creua = abans && abans.ordre === ordre && (abans.v - ara) * (v - ara) <= 0;
                    if (Math.abs(v - ara) > prop && !creua) { delete enganxat[nom]; return; }
                }
            }
            fes(ordre, v);
            enganxat[nom] = { ordre, v: valor(ordre) ?? v };
        }

        function roda(nom, v) {
            const { d } = parts(nom), n = pas(v, mapa.centre[nom]) * (mapa.inv[nom] ? -1 : 1), q = L(d) + '.', s = n / (mapa.passos[nom] || 600) * 1.8;
            if (!n) return;
            onControl(nom, n);
            if (ma[d]) fes(q + 'gir', s);                                       // a sobre: scratch
            else if (sona(d)) fes(q + 'empeny', s * .12);                       // de costat, sonant: un copet
            else { const rapid = mans.shiftAra(d); if (rapid) mans.usa(); fes(q + 'empeny', s * (rapid ? 8 : 1)); }
        }

        return {
            /** Un missatge. Torna false si aquesta peça no la coneix. */
            entra(msg) {
                const x = llegeix(msg);
                if (!x) return true;
                const { on, v } = x, toc = mapa.tocs[on];
                if (toc) { const { d } = parts(toc); ma[d] = v > 0; fes(L(d) + '.ma', ma[d]); return true; }
                if (deFi[on]) { const nom = deFi[on]; if (gros[nom] !== undefined) mando(nom, gros[nom] * 128 + v, 16383); return true; }
                const nom = mapa.de[on];
                if (!nom) return false;
                const q = mena(nom.split('@')[0]);
                if (q === 'mando') {
                    if (mapa.fi[nom]) gros[nom] = v; else mando(nom, v, on[0] === 'p' ? 16383 : 127);
                } else if (q === 'gir') { const n = pas(v, mapa.centre[nom]) * (mapa.inv[nom] ? -1 : 1); if (n) { onControl(nom, n); mans.gira('llista', null, mans.shiftAra() ? n * 10 : n); } }
                else if (q === 'roda') roda(nom, v);
                else {
                    const dalt = v >= (on[0] === 'n' ? 1 : 64);
                    if (premuts.has(on) === dalt) return true;
                    if (dalt) premuts.set(on, nom); else premuts.delete(on);
                    boto(nom, dalt);
                }
                return true;
            },
            /** Els llums que han canviat: missatges a punt d'enviar. `ences`: la fase de les pampallugues. */
            llums(ences = true) {
                const surt = [];
                for (const [on, nom] of Object.entries(mapa.de)) {
                    const [n, mode] = nom.split('@'), { d, k } = parts(n), pad = /^pad(\d)$/.exec(k);
                    if (on[0] !== 'n' || mena(n) !== 'boto' || k === 'mode' || k === 'tria') continue;
                    if (mode && mans.modeAra(d) !== mode) continue;
                    const q = pad ? mans.llum('pad', d, String(pad[1] - 1)) : mans.llum(k, d, undefined), v = q === 1 || (q === 2 && ences) ? 127 : 1;
                    if (enviat.get(on) === v) continue;
                    enviat.set(on, v);
                    surt.push([0x90 | canal(on), Number(on.split(':')[1]), v]);
                }
                return surt;
            },
            /** S'ha desendollat: res no es queda premut, i en tornar els llums s'envien tots. */
            deixa() {
                for (const [on, nom] of [...premuts]) { premuts.delete(on); boto(nom, false); }
                ma.forEach((m, d) => { if (m) { ma[d] = false; fes(L(d) + '.ma', false); } });
                enviat.clear();
                for (const o of [enganxat, era, gros]) for (const k of Object.keys(o)) delete o[k];
            },
        };
    }

    // ------------------------------------------------------------ el mapa, desat
    const CLAU = 'radioDJmidi';
    const bo = m => Boolean(m && m.de && Object.keys(m.de).length && ['fi', 'inv', 'centre', 'passos', 'tocs'].every(k => m[k] && typeof m[k] === 'object') && Object.values(m.de).every(x => PASSOS.includes(String(x).split('@')[0])));
    const nomNet = nom => String(nom).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    function llegeixMapa(memoria, nom) { try { const m = JSON.parse(memoria.getItem(CLAU) || '{}')[nomNet(nom)]; return bo(m) ? m : null; } catch { return null; } }
    function desaMapa(memoria, nom, m) { try { const tot = JSON.parse(memoria.getItem(CLAU) || '{}'); tot[nomNet(nom)] = m; memoria.setItem(CLAU, JSON.stringify(tot)); return true; } catch { return false; } }

    // ------------------------------------------------------------ el cable
    /**
     * Per on arriba el MIDI: el navegador, o l'app del Mac i la d'Android, que el passen elles.
     * `onAparell({ nom, hi })`, `onEntra(octets, nom)`. Torna { obre(demanat), envia(missatge, nom), hiHa } .
     */
    function creaCable({ finestra = root, onAparell, onEntra }) {
        const nav = finestra.navigator || {}, mac = finestra.webkit && finestra.webkit.messageHandlers && finestra.webkit.messageHandlers.midi;
        const plugin = finestra.Capacitor && finestra.Capacitor.Plugins && finestra.Capacitor.isPluginAvailable && finestra.Capacitor.isPluginAvailable('Midi') ? finestra.Capacitor.Plugins.Midi : null;
        let acces = null, obert = null;
        const hexa = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(''), bytes = h => (String(h).match(/../g) || []).map(x => parseInt(x, 16));
        if (mac || plugin) {
            const rep = e => { if (e.dades) onEntra(bytes(e.dades), e.nom || ''); else onAparell({ nom: e.nom || '', hi: Boolean(e.hi) }); };
            return {
                hiHa: true,
                obre() {
                    if (obert) return obert;
                    if (mac) { finestra.radioMidi = rep; return (obert = mac.postMessage({ fes: 'obre' }).then(() => true)); }
                    plugin.addListener('midi', rep);
                    return (obert = plugin.obre().then(() => true));
                },
                envia(m, nom) { const p = mac ? mac.postMessage({ fes: 'envia', dades: hexa(m), nom }) : plugin.envia({ dades: hexa(m), nom }); if (p && p.catch) p.catch(() => {}); },
            };
        }
        const escolta = p => { p.onmidimessage = e => onEntra(e.data, p.name || ''); };
        return {
            hiHa: Boolean(nav.requestMIDIAccess),
            /** Sense `demanat` no fa sortir cap pregunta: només si ja s'havia donat permís. */
            async obre(demanat = false) {
                if (!nav.requestMIDIAccess) return false;
                if (acces) return true;
                if (!demanat) { const p = await nav.permissions.query({ name: 'midi' }); if (p.state !== 'granted') return false; }
                acces = await nav.requestMIDIAccess();
                acces.onstatechange = e => { const p = e.port; if (p.type !== 'input') return; const hi = p.state === 'connected'; if (hi) escolta(p); onAparell({ nom: p.name || '', hi }); };
                for (const p of acces.inputs.values()) if (p.state === 'connected') { escolta(p); onAparell({ nom: p.name || '', hi: true }); }
                return true;
            },
            envia(m, nom) { if (acces) for (const p of acces.outputs.values()) if (p.name === nom && p.state === 'connected') try { p.send(m); } catch { /* s'acaba de desendollar */ } },
        };
    }

    const api = { separa, llegeix, creaAprenent, creaTaula, creaCable, llegeixMapa, desaMapa, lloc, peca, diu, TEXTOS, mena, parts, PASSOS, MODES };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJMidi = api;
})(typeof window !== 'undefined' ? window : globalThis);
