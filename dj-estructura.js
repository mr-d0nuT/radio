/*
 * DJ, L'ESTRUCTURA — de què és fet cada tros d'una cançó
 *
 * dj-ritme.js diu, cop a cop, si hi ha bombo i com de ple va. Aquí se'n treuen els trossos que
 * un DJ reconeix (entrada, pista, respir, final) i els llocs que marcaria amb un retolador: on
 * cau amb tot, quin tros es pot repetir, què es pot tastar abans d'hora i quina frase es canta sola.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const { frases, tall, quina } = root.DJFrases || (typeof require !== 'undefined' ? require('./dj-frases.js') : null);
    const TROS = 16;                                      // quatre compassos: on canvien les coses

    /**
     * Mira una cançó cop a cop. `x`: { mapa, frase, inici, forca, escala, durada, veu }, amb `veu` { pas, veu, mel }, si se sap.
     * i0…i1: els cops que hi ha; fi: on deixa de sonar de debò. bombo, ple, veu i mel, 0…1; pos: lloc dins de la frase, 0…31.
     */
    function mira(x) {
        if (x.memo) return x.memo.mira || (x.memo.mira = miraDeDebo(x));       // les d'un assaig no canvien
        return miraDeDebo(x);
    }
    /** La mateixa cançó, però recordant el que se n'ha mirat mentre duri un pla: hi pregunta centenars de vegades, i les dels plats no ho recorden. */
    const recorda = x => (x.memo ? x : { ...x, memo: {} });
    function miraDeDebo(x) {
        const n = x.escala || 1, q = x.forca && x.forca.length ? x.forca : null;
        const i0 = Math.max(0, Math.ceil(Ritme.copDe(x.mapa, 0) - .02)), i1 = Math.floor(Ritme.copDe(x.mapa, x.durada));
        const v = c => (c < i0 || c >= i1 ? 0 : q ? q[Math.floor(c / n) - x.inici] || 0 : 208);
        // Un pla ho pregunta milers de vegades: cada cop es calcula un sol cop. Els cops amb decimals, al més proper
        const fet = f => { const m = new Float32Array(Math.max(1, i1 - i0 + 1)).fill(-1); return c => { c = Math.round(c); const i = c - i0; if (!(i >= 0 && i < m.length)) return f(c); if (m[i] < 0) m[i] = f(c); return m[i]; }; };
        const fetDb = f => { const m = new Map(); return c => { c = Math.round(c); if (c < i0 || c >= i1) return -80; if (!m.has(c)) m.set(c, f(c)); return m.get(c); }; };
        const o = { i0, i1, bombo: fet(c => (v(c) & 128 ? 1 : 0)), ple: fet(c => Math.min(1, (v(c) & 127) / 100)), pos: fet(c => Ritme.posicio(x.frase || [], c)) };
        const w = x.veu && x.veu.veu.length ? x.veu : null, a = (quin, c) => (w && c >= i0 && c < i1 ? (w[quin][Math.floor(Ritme.segonsDe(x.mapa, c + .5) / w.pas)] || 0) / 100 : 0);
        o.sap = Boolean(w); o.veu = fet(c => a('veu', c)); o.mel = fet(c => a('mel', c));
        // Els aguts, plats i xarles, comptats amb els que la cançó acostuma a dur: 1, com sempre; 0, sorda. Es miren entre
        // bombo i bombo, que el clic del bombo també en té. Sense ones no se sap, i es dona per bo
        const z = x.ondes && x.ondes.length > 300 && x.mapa.length ? x.ondes : null, cru = (c, k = 2) => {
            if (c < i0 || c >= i1) return 0;
            const p = Math.max(0, Math.round(Ritme.segonsDe(x.mapa, c + .3) * 100)), f = Math.min(z.length / 3, Math.max(p + 1, Math.round(Ritme.segonsDe(x.mapa, c + .92) * 100)));
            let t = 0; for (let i = p; i < f; i++) t += z[i * 3 + k];
            return f > p ? t / (f - p) : 0;
        };
        let ref = 0;
        if (z) { const t = []; for (let c = i0; c < i1; c++) if (v(c) & 128) t.push(cru(c)); ref = t.sort((p, q) => p - q)[t.length >> 1] || 0; }
        o.aguts = ref ? fet(c => Math.min(1, cru(c) / ref)) : x.aguts ? c => (c = Math.round(c), c < i0 || c >= i1 ? 0 : (x.aguts[c - i0] ?? 100) / 100) : () => 1;
        // I el brillo de debò, en dB: els aguts de sempre d'aquesta cançó, comparables amb els de qualsevol altra. null: no se sap
        o.brilla = ref && x.cimAguts ? 20 * Math.log10(ref / 255 * x.cimAguts) : x.brilla ?? null;
        // Els mitjos de debò, també en dB: quanta melodia se sent en aquest cop. `mel` diu si n'hi ha; això, si algú la sentirà
        o.mitjos = z && x.cimMitjos ? fetDb(c => 20 * Math.log10(Math.max(1e-4, cru(c, 1) / 255 * x.cimMitjos))) : x.mitjos ? c => (c = Math.round(c), c < i0 || c >= i1 ? -80 : -(x.mitjos[c - i0] ?? 160) / 2) : null;
        const plens = []; for (let c = i0; c < i1; c++) if (o.bombo(c)) plens.push(o.ple(c));
        o.dalt = plens.sort((p, q) => p - q)[plens.length >> 1] || 1;
        o.fi = i1;
        while (o.fi > i0 + 8 && o.ple(o.fi - 1) < .12) o.fi--;           // la cua de silenci no compta
        return o;
    }
    const mitjana = (f, x, y) => { let t = 0; for (let c = x; c < y; c++) t += f(c); return y > x ? t / (y - x) : 0; };

    /**
     * Els trossos: [{ cop, llarg, tipus, bombo, ple }]. tipus: «entrada» i «final», abans i després de la
     * part forta; «pista», bombo i tot a dalt; «ritme», bombo amb poca cosa a sobre; «respir», sense bombo.
     * `cau`: la pista que ve just després d'un respir.
     */
    function trossos(x) {
        const m = mira(x), blocs = [];
        for (let c = m.i0; c < m.fi;) {
            let f = c + 1;
            while (f < m.fi && m.pos(f) % TROS) f++;
            blocs.push({ cop: c, llarg: f - c, bombo: mitjana(m.bombo, c, f), ple: mitjana(m.ple, c, f) });
            c = f;
        }
        if (!blocs.length) return [];
        const dalt = blocs.map(b => b.ple).sort((a, b) => a - b)[Math.floor(blocs.length * .85)] || 1;
        for (const b of blocs) b.tipus = b.bombo < .45 ? 'respir' : b.ple >= dalt * .82 ? 'pista' : 'ritme';
        const primera = blocs.findIndex(b => b.tipus === 'pista'), ultima = blocs.length - 1 - [...blocs].reverse().findIndex(b => b.tipus === 'pista');
        if (primera >= 0) blocs.forEach((b, i) => { if (i < primera) b.tipus = 'entrada'; else if (i > ultima) b.tipus = 'final'; });
        const surt = [];
        for (const b of blocs) {
            const a = surt[surt.length - 1];
            if (a && a.tipus === b.tipus) { const n = a.llarg + b.llarg; a.bombo = (a.bombo * a.llarg + b.bombo * b.llarg) / n; a.ple = (a.ple * a.llarg + b.ple * b.llarg) / n; a.llarg = n; }
            else surt.push({ ...b, cau: Boolean(b.tipus === 'pista' && a && a.tipus === 'respir') });
        }
        return surt;
    }

    /**
     * Com de plena és una cançó a partir d'un cop, 0…1: que hi hagi el cos i els plats que acostuma a dur, ara i d'aquí
     * a quatre compassos. Una entrada amb bombo i prou no és plena, encara que el bombo piqui fort.
     */
    function plena(m, cop, llarg = 32) {
        let p = 1;
        for (let c = cop; c < cop + llarg; c += 8) p = Math.min(p, mitjana(m.ple, c, c + 8) / m.dalt / .8, mitjana(m.aguts, c, c + 8) / .5);
        return Math.max(0, p);
    }
    /** Quants dB d'aguts es guanyen (o es perden, si és negatiu) en passar d'un tros d'una cançó a un tros d'una altra. */
    function salta(de, x, a, y, llarg = 16) {
        if (de.brilla === null || a.brilla === null) return 0;
        const nivell = (m, c) => m.brilla + 20 * Math.log10(Math.max(.05, mitjana(m.aguts, c, c + llarg)));
        return nivell(a, y) - nivell(de, x);
    }
    /**
     * Si entre dos cops se'n poden anar els greus i encara queda cançó: que hi hagi prou brillo, comptat en dB com el de salta().
     * En una de fosca, gairebé tot és bombo i baix, i sense ells no es fa esperar res: s'enfonsa.
     */
    const aguanta = (m, a, z) => m.brilla === null || m.brilla + 20 * Math.log10(Math.max(.05, mitjana(m.aguts, Math.round(a), Math.round(z)))) > AGUANTA;
    const AGUANTA = -34;
    /** Quants dB de melodia es guanyen (o es perden) de la mitjana d'un tros d'A a la d'un tros de B. 0 si no se sap. */
    const melodia = (S, a, z, E, x, y) => (S.mitjos && E.mitjos ? mitjana(E.mitjos, Math.round(x), Math.round(y)) - mitjana(S.mitjos, Math.round(a), Math.round(z)) : 0);
    /** Per sota d'això, aquí no s'hi cau: es notaria un forat. */
    const PLENA = .75;

    /**
     * Els pous: on una cançó s'enfonsa sola, quatre compassos o més, [{ cop, llarg }]. Gairebé no hi sona res, o hi ha bombo i
     * prou, sense plats ni melodia. Un respir amb la seva melodia no ho és: és el que fa bona la caiguda.
     */
    function forats(x) {
        const m = mira(x), surt = [], talls = [];
        // S'apaga del tot una vegada i una altra: a la pista, cada cop sembla que s'hagi acabat la música
        for (let c = m.i0, des = null; c <= m.fi; c++) {
            const muda = c < m.fi && m.ple(c) < .15 * m.dalt;
            if (muda) { if (des === null) des = c; } else if (des !== null) { if (c - des >= 5) talls.push({ des, fins: c }); des = null; }
        }
        const apagat = (x, y) => talls.some((t, i) => i && t.des - talls[i - 1].fins <= 16 && x < t.fins && y > talls[i - 1].des);
        for (let c = m.i0; c + 8 <= m.fi; c += 8) {
            const cos = mitjana(m.ple, c, c + 8) / m.dalt, plats = mitjana(m.aguts, c, c + 8), mel = m.sap ? mitjana(m.mel, c, c + 8) : 1;
            if (!apagat(c, c + 8) && !((cos < .33 && (plats < .5 || mel < .5)) || (cos < .45 && plats < .3) || (plats < .35 && mel < .5))) continue;
            const a = surt[surt.length - 1];
            if (a && a.cop + a.llarg === c) a.llarg += 8; else surt.push({ cop: c, llarg: 8 });
        }
        return surt.filter(f => f.llarg >= 16);
    }
    /** Si n'hi ha cap entre dos cops. */
    const hiHaPou = (pous, des, fins) => pous.some(f => f.cop < fins && f.cop + f.llarg > des);
    /** Com de malament va caure en un cop, pel primer pou que vindrà, 0…1: si és a prop, segur que se sent; com més lluny, més temps de sortir-ne abans. */
    const pesaPou = (pous, cop) => { const f = pous.find(f => f.cop + f.llarg > cop + 8), d = f ? f.cop - cop : 999; return d < 112 ? 1 : Math.max(0, (400 - d) / 576); };

    /**
     * Quants segons sona un tema quan AUTO punxa, de quan ja se'n pot sortir al màxim: precís, null, sencer, de cap a peus
     * (dj-sencera.js); club, en passa el millor; festival, d'una gota a la següent. Aquell primer número és el `quant` de tot el que ve. Els dos
     * de després, fins on se'n pot allunyar, abans o més tard, per sortir-ne on s'acaba una part forta (`sortida`): mana la música.
     * Festival no en té: mesurat, li surten més redobles i pitjors mescles.
     */
    const ESTADA = [null, [130, 170, 117, 221], [88, 118]];
    /** Per sonar més que això no es deixa mai un lloc bo per entrar-hi: se'n surt més tard, i prou. */
    const LLOC = 150;
    /** Fins on dura el cos d'una cançó, en cops: la cua no compta. */
    const cosFins = m => m.i0 + (m.fi - m.i0) * .9;
    /** Entrant-hi per un cop, quants segons li faltaran per sonar tot el que toca. Com més en faltin, pitjor lloc és. A una de curta no se li demana més del que dura. */
    const falta = (x, cop, quant = ESTADA[1][0]) => { const m = mira(x), queda = c => (cosFins(m) - c) * 60 / x.bpm; return Math.max(0, Math.min(quant, LLOC, queda(m.i0)) - queda(cop)); };
    /**
     * Entre quins cops s'ha de deixar una cançó que ha entrat al cop `entrat`: { des, fins }. Ningú no s'espera al final:
     * se'n surt on s'acaba una part forta, la primera que hi hagi dins de l'estada; si no n'hi ha cap, la que en quedi més a
     * prop, abans o després, que val més uns segons de més o de menys que tallar-la pel mig; i si tampoc, on vagi millor. Una que no
     * dura prou per a tota l'estada té més lloc on triar: val més sortir-ne abans i bé que apurar-la.
     */
    function sortida(x, entrat, [min, max, aviat = min, tard = max], vel = 1) {
        const m = mira(x), s = x.bpm * vel / 60, topall = cosFins(m);
        const fins = Math.min(Math.max(entrat, m.i0) + max * s, topall), demana = Math.max(entrat, m.i0) + min * s, des = Math.min(demana, Math.max(entrat + 32, demana > topall ? fins - .25 * Math.max(0, fins - entrat) : fins - 64));
        const acaben = trossos(x).filter(t => t.tipus === 'pista' && t.llarg >= 32).map(t => t.cop + t.llarg), lluny = c => Math.max(des - c, c - fins);
        const inici = Math.max(entrat, m.i0), f = acaben.find(c => c >= des && c <= fins)
            ?? acaben.filter(c => c >= inici + aviat * s && c <= Math.min(topall, inici + tard * s)).sort((a, b) => lluny(a) - lluny(b))[0];
        return f === undefined ? { des, fins } : f < des || f > fins ? { des: f - 32, fins: f } : { des: Math.max(des, f - 32), fins: Math.min(Math.max(f, des + 32), f + 32) };
    }

    /**
     * Des d'on se li compta l'estada: pel lloc on sol caure, si hi ha entrat a prop. Entrar-hi uns compassos abans o després, segons
     * la que la portava, no li ha de canviar la sortida: d'aquesta a aquella altra, sempre la mateixa mescla.
     */
    const PROP = 15;                                      // segons
    /** Els punts d'una cançó que ha de sonar `quant` segons: calculats un cop per a cada intensitat. Un plat sense `memo` canvia de cançó: no se li desa res. */
    function marques(x, quant = ESTADA[1][0]) { const m = x.memo || {}, t = m.marques || (m.marques = {}); return t[quant] || (t[quant] = cues(x, quant)); }
    const desDOn = (x, entrat, quant) => { const g = marques(x, quant).gota, c = g ? g.cop : mira(x).i0; return Math.abs(c - entrat) * 60 / x.bpm <= PROP ? c : entrat; };

    /** Quant creix de cop en caure al cop `c`, 0…1: d'un respir pelat a tot, 1; si ja anava plena, 0. */
    const esclata = (m, c) => Math.max(0, Math.min(1, (mitjana(m.ple, c, c + 16) - mitjana(m.ple, c - 16, c)) / (.6 * (m.dalt || 1))));

    /** Si hi pot entrar per aquí: que després li quedi temps de sonar. Una de curta, gairebé del principi. */
    const hiCap = (x, cop, quant) => falta(x, cop, quant) <= 10;
    /** Entrant-hi per un cop, quants segons s'enfonsarà mentre soni. */
    const buits = (x, pous, cop, quant) => pous.reduce((n, f) => n + Math.max(0, Math.min(cop + quant * x.bpm / 60, f.cop + f.llarg) - Math.max(cop, f.cop)), 0) * 60 / x.bpm;

    /** Entre dos cops, quants segons es queda gairebé muda: aturades de tres cops o més, massa curtes per ser un pou però que se senten igual. */
    function muda(x, des, fins) {
        const m = mira(x);
        let n = 0, seguits = 0;
        for (let c = Math.round(des); c < fins; c++) { seguits = m.ple(c) < .25 * m.dalt ? seguits + 1 : 0; n += seguits === 3 ? 3 : seguits > 3 ? 1 : 0; }
        return n * 60 / x.bpm;
    }

    /** Un tros que es pot repetir: bombo a cada cop, sempre igual de ple, i com menys coses a sobre, millor. 0…1. */
    function repetible(m, cop, llarg) {
        if (cop < m.i0 || cop + llarg > m.fi || m.pos(cop) % 4) return 0;
        const b = mitjana(m.bombo, cop, cop + llarg);
        if (b < .95) return 0;
        const p = mitjana(m.ple, cop, cop + llarg), balla = Math.sqrt(mitjana(c => (m.ple(c) - p) ** 2, cop, cop + llarg));
        return Math.max(0, 1 - balla * 4) * (1 - .5 * p);
    }

    /**
     * Quin és el millor tros d'una cançó que només sonarà `quant` segons: el que va més ple i el que es repeteix, que és el que
     * tothom en recorda. Torna una funció: entrant-hi per un cop, quant s'hi perd respecte del millor lloc, 0…
     */
    function perdut(x, quant) {
        const m = mira(x), dalt = mitjana(m.ple, m.i0, m.fi) || 1, blocs = [], cares = [];
        for (let c = m.i0; c + 16 <= m.fi; c += 16) {
            const o = [];
            for (let k = c; k < c + 16; k++) o.push(m.ple(k) / dalt, m.mel(k), m.veu(k), .5 * m.bombo(k));
            const mu = o.reduce((a, b) => a + b, 0) / o.length, n = Math.sqrt(o.reduce((a, b) => a + (b - mu) ** 2, 0)) || 1;
            blocs.push(2 * Math.min(1.2, mitjana(m.ple, c, c + 16) / dalt)); cares.push(o.map(v => (v - mu) / n));
        }
        // Els dos trossos de més enllà que més s'hi assemblen
        cares.forEach((a, i) => { const [p = 0, q = p] = cares.map((b, j) => (Math.abs(i - j) < 4 ? -1 : a.reduce((t, v, k) => t + v * b[k], 0))).sort((p, q) => q - p); blocs[i] += p + q; });
        const L = Math.max(1, Math.round(quant * x.bpm / 960)), val = i => blocs.slice(i, i + L).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(L, blocs.length - i));
        let cim = 0;
        for (let i = 0; i + L <= blocs.length; i++) cim = Math.max(cim, val(i));
        return cop => { const i = Math.round((cop - m.i0) / 16); return i < blocs.length ? Math.max(0, cim - val(i)) : cim; };
    }

    /**
     * Els punts que un DJ duria marcats, en cops. `curta`: no sonarà sencera, i es pot triar un tros sense pous; si és un número, els segons que ha de sonar. null, si no n'hi ha cap de bo.
     * gota: on cau amb tot i segueix plena, i `v`, com de bé (0…1); ganxo: una frase curta que es reconeix, per tastar-la
     * abans d'hora { cop, llarg }; frase: algú cantant amb poca cosa a sota, la frase sencera { cop, llarg }; crit: dos cops que es
     * reconeixen sols, una veu que ho diu tot en aquells dos cops o una nota, per llançar-los { cop, llarg }; bombo: el cop més net, per picar-lo.
     */
    function cues(x, curta = false) {
        const quant = curta === true ? ESTADA[1][0] : curta, fs = frases(x), pous = curta ? forats(x) : [], m = mira(x), fins = q => Math.min(m.fi - 32, m.i0 + Math.max(96, (m.fi - m.i0) * q)), lluny = fins(curta ? .6 : .45), dalt = mitjana(m.ple, m.i0, m.fi) || 1;
        const gotes = [];
        let gota = null, ganxo = null, frase = null, crit = null, bombo = null, net = 9;
        // Caure a mitja frase, no: només si acaba de començar, que llavors se la pot sentir des del principi (cuida, a dj-frases.js)
        const enmig = (fs, c) => { const f = fs[quina(fs, c)]; return f && c - f.cop > 4 ? tall(fs, c) : .4 * tall(fs, c); };
        const millor = (a, b) => (!a || b.v > a.v ? b : a);
        // Sonant-ne només un tros, ha de ser dels bons: a la que se'n perd prou, val més caure més endavant. Si ja ho és, no es toca
        const tria = Boolean(quant) && quant < LLOC, perd = tria ? perdut(x, quant) : () => 0, val = g => g.v - 6 * Math.max(0, perd(g.cop) - .25);
        for (let c = m.i0; c <= (tria ? fins(.9) : lluny); c++) if (m.pos(c) % 16 === 0) {
            const b = mitjana(m.bombo, c, c + 16), p = mitjana(m.ple, c, c + 16), puja = Math.max(0, b - mitjana(m.bombo, c - 8, c));
            if (b > .6 && plena(m, c) >= PLENA) gotes.push({ cop: c, v: Math.min(1, .35 * b + .25 * Math.min(1, p / dalt) + .25 * puja + (m.pos(c) === 0 ? .15 : 0)) - .0012 * (c - m.i0) - .8 * pesaPou(pous, c) - (curta ? (tria ? .06 : .02) * falta(x, c, quant) + .016 * Math.min(40, buits(x, pous, c, quant)) : 0) - .3 * enmig(fs, c) });
        }
        for (const g of gotes) if (!gota || val(g) > val(gota)) gota = g;
        // Per si la millor no lliga amb la que sona: les que li van al darrere, de més bona a menys
        const altres = gota ? gotes.filter(g => Math.abs(g.cop - gota.cop) >= 16 && val(g) > val(gota) - .35).sort((a, b) => val(b) - val(a)).slice(0, 4) : [];
        // Es tasta el que ve just després de la gota: que en sentir-la sencera es reconegui
        const des = gota ? gota.cop : m.i0;
        for (let c = Math.max(m.i0, des - 16); c <= Math.min(m.fi - 8, des + 48); c++) if (m.pos(c) % 8 === 0) {
            const mel = mitjana(m.mel, c, c + 8), v = mel + .4 * mitjana(m.ple, c, c + 8) - .8 * mitjana(m.veu, c, c + 8);
            if (m.sap && mel > .25) ganxo = millor(ganxo, { cop: c, llarg: 8, v });
        }
        for (const [i, f] of fs.entries()) {              // d'on comença a on s'acaba, i amb aire a banda i banda
            const c = Math.floor(f.cop + .35), llarg = f.fi - c, abans = i ? f.cop - fs[i - 1].fi : 9, despres = i + 1 < fs.length ? fs[i + 1].cop - f.fi : 9;
            if (c < m.i0 + 4 || c > m.i0 + (m.fi - m.i0) * .7 || llarg < 2.5 || llarg > 12.25 || abans < .75 || despres < .75) continue;
            const canta = mitjana(m.veu, c, Math.round(f.fi)), b = mitjana(m.bombo, c, c + 8);
            if (canta > .6) frase = millor(frase, { cop: c, llarg: Math.ceil(llarg * 2) / 2, v: canta - .5 * b - .2 * mitjana(m.ple, c, c + 8) + .1 * Math.min(1, llarg / 6) - .03 * Math.max(0, llarg - 8) + (m.pos(c) % 8 === 0 ? .1 : 0) });
        }
        for (let c = m.i0 + 4; c < m.fi - 4; c++) {
            if (m.sap && m.pos(c) % 2 === 0) {
                // Una paraula escapçada no és un crit: o hi cap sencera, o no hi canta ningú
                const f = fs[quina(fs, c + .5)], sencer = f && f.cop >= c - .4 && f.fi <= c + 2.4, canta = sencer ? mitjana(m.veu, c, c + 2) : 0, nota = f && !sencer ? 0 : mitjana(m.mel, c, c + 2);
                if (sencer || tall(fs, c) + tall(fs, c + 2) < .1) crit = millor(crit, { cop: c, llarg: 2, v: Math.max(canta, .7 * nota) - .5 * mitjana(m.veu, c - 2, c) + .15 * m.ple(c) });
            }
            if (c <= lluny && m.bombo(c) && m.pos(c) % 4 === 0) { const q = m.ple(c) + m.veu(c) + m.mel(c); if (q < net - .02 && m.ple(c) > .2) { net = q; bombo = c; } }
        }
        return { gota, altres, ganxo, frase, crit, bombo };
    }

    /**
     * Per on comença una sessió: ningú no ha vingut a sentir un minut de bombo sol. Setze compassos abans de la gota, o vuit,
     * a principi de frase i on ja hi ha música; si la gota ja és a prop, des del principi. Si el que hi ha abans de la gota és
     * gairebé silenci, s'hi entra de cop. Torna { cop, gota, mut }: `mut`, quina part del camí és callada, 0…1.
     */
    function obertura(x, quant) {
        const m = mira(x), g = marques(x, quant).gota;
        const mut = (c, fi) => { let n = 0; for (let k = c; k < fi; k += 4) n += mitjana(m.ple, k, k + 4) < .22 * m.dalt; return n / Math.max(1, (fi - c) / 4); };
        if (!g) return { cop: m.i0, gota: m.i0, mut: 0 };
        if (g.cop - m.i0 <= 40 && mut(m.i0, g.cop) < .3) return { cop: m.i0, gota: g.cop, mut: mut(m.i0, g.cop) };
        let bo = { cop: g.cop, v: .1 };
        for (const T of [64, 48, 32]) {
            const c = g.cop - T;
            if (c < m.i0) continue;
            const v = mitjana(m.ple, c, c + 8) / m.dalt + .6 * mitjana(m.mel, c, g.cop) + (m.pos(c) === 0 ? .15 : 0) - (T === 32 ? .1 : 0) - 1.6 * mut(c, g.cop);
            if (v > bo.v) bo = { cop: c, v };
        }
        return { cop: bo.cop, gota: g.cop, mut: mut(bo.cop, g.cop) };
    }

    const api = { melodia, recorda, muda, aguanta, obertura, mira, mitjana, trossos, plena, PLENA, salta, forats, hiHaPou, pesaPou, sortida, desDOn, esclata, falta, hiCap, ESTADA, repetible, cues, marques };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJEstructura = api;
})(typeof window !== 'undefined' ? window : globalThis);
