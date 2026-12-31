/*
 * DJ, L'ASSAIG — AUTO assaja la sessió en silenci abans de tocar-la
 *
 * Triar bé les cançons és mitja sessió. Aquí no hi ha so: amb el que s'ha escoltat de cada cançó s'imaginen moltes
 * sessions senceres, tema a tema i amb la mescla de debò de dj-rutines.js a cada canvi, i es queda la millor. Va per
 * actes d'una desena de temes: cadascun puja, i el que ve segueix des del pols on s'ha arribat. Les que no van amb
 * les altres no es perden: sonen al final.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);
    const { muda, mira, marques, sortida, desDOn, obertura, forats, ESTADA } = root.DJEstructura || (typeof require !== 'undefined' ? require('./dj-estructura.js') : null);
    const Generes = root.DJGeneres || (typeof require !== 'undefined' ? require('./dj-generes.js') : null);
    const Sessio = root.DJSessio || (typeof require !== 'undefined' ? require('./dj-sessio.js') : null);
    const Pastis = root.DJPastis || (typeof require !== 'undefined' ? require('./dj-pastis.js') : null);
    const Rutines = root.DJRutines || (typeof require !== 'undefined' ? require('./dj-rutines.js') : null);
    const Paraules = root.DJParaules || (typeof require !== 'undefined' ? require('./dj-paraules.js') : null);
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));

    const VERSIO = 6;                                     // si canvia el que es desa, es torna a escoltar
    const ABANS = [5, 4, 1, 3];                              // aquests encara serveixen, mentre no s'hi torna: només els falten els mitjos, el brillo, o les notes
    const ACTE = 10, SESSIONS = 32, REPARA = 12, NITS = 8;             // temes d'un acte; quants se n'assagen amb unes cançons, a partir de quin, un sí i un no, s'arregla el millor, i amb quantes tries de cançons
    const SENTIDA = .06;                                  // el que resta cada cançó que ha sonat fa poc
    const GRINYOLA = .4;                                  // i dues que no lliguen sonant juntes: val més buscar-ne una altra
    const MUT = .08;
    const DE_MES = 1.5, PROU_TRUCS = .2;                  // quina part de les mescles poden ser un truc abans que l'acte en valgui menys: el contrast és que quasi tot sigui net
    const NETES = new Set(['capes', 'blend', 'flota', 'bandes', 'respir', 'alhora', 'doble', 'veu', 'paraula']);
    const LLEIG = .9;                                     // el que resta una mescla que ni arreglant-la queda bé: val més una altra cançó
    const FEINA = 15000;                                  // i prou: el que hi pot pensar, com a molt, en ms de processador
    // ---- Per ajustar d'oïda: el que val cada rutina quan surt rodona. Rescatar és el que es fa quan no hi ha res millor
    const VAL = { redoble: 1, capes: 1, alhora: .95, flota: .9, respir: .9, anada: .85, bandes: .8, veu: .75, resposta: .7, tasta: .7, doble: .65, talls: .55, blend: .5, falsa: 1, tons: .92, rentat: .85, escalada: 1, engany: .95, quequeig: .82, scratch: .88, suspens: 1, clava: .85, malabars: .95, traspas: 1, paraula: 1.15 };
    /** Els moments: els que fan aixecar els braços, i els que se n'enduen un tros amunt. */
    const MOMENTS = new Set(['redoble', 'capes', 'escalada', 'engany', 'quequeig', 'scratch', 'falsa', 'tons', 'rentat', 'suspens', 'malabars', 'traspas', 'paraula']), CIMS = new Set(['redoble', 'suspens', 'escalada', 'engany', 'falsa']);

    /** El que cal saber d'una cançó per assajar-la: uns quinze mil bytes. `a`: el que torna dj-ritme.js; `veu`: el de dj-veu.js; `etiqueta`: el gènere que duu escrit el fitxer. */
    function resumeix(a, veu, durada, etiqueta = '') {
        const net = { v: VERSIO, etiqueta, bpm: a.bpm, primer: a.primer, confianca: a.confianca, mapa: a.mapa, frase: a.frase, inici: a.inici, forca: a.forca && Uint8Array.from(a.forca), durada, veu: veu && { pas: veu.pas, veu: Uint8Array.from(veu.veu), mel: Uint8Array.from(veu.mel), ...(veu.notes && { notes: { ...veu.notes, n: Uint8Array.from(veu.notes.n) } }) } };
        if (!a.mapa || !a.mapa.length) return net;
        const m = mira({ ...net, escala: 1, ondes: a.ondes, cimAguts: a.cimAguts, cimMitjos: a.cimMitjos }), aguts = new Uint8Array(Math.max(0, m.i1 - m.i0));
        for (let i = 0; i < aguts.length; i++) aguts[i] = Math.round(100 * m.aguts(m.i0 + i));
        const mitjos = m.mitjos && Uint8Array.from(aguts, (_, i) => Math.round(lim(-2 * m.mitjos(m.i0 + i), 0, 160)));
        return { ...net, ...(mitjos && { mitjos }), aguts, brilla: m.brilla === null ? null : Math.round(m.brilla * 10) / 10 };
    }

    /** Un plat com els del motor, per a dj-rutines.js. `desat`: el que s'hi ha tocat a mà. */
    function plat(d, desat) {
        const { bpm, primer, escala = 1, genere: aMa } = desat || {}, v = d && d.veu && d.veu.veu.length ? d.veu.veu.reduce((n, q) => n + q, 0) / d.veu.veu.length / 100 : null;
        // El mateix gènere que hi trobarà el plat: d'ell depèn quina mescla es fa
        const genere = Generes.genereDe({ aMa, etiqueta: d && d.etiqueta, so: d || {}, veu: v }).genere, com = { ...d, genere, escala: 1, memo: {} };
        if (bpm) return { ...com, bpm, primer: primer ?? d.primer, mapa: [[primer ?? d.primer, 0, 60 / bpm]], frase: [], inici: 0, forca: null, aguts: null, mitjos: null, confianca: 1 };
        if (escala === 1) return com;
        return { ...com, escala, bpm: d.bpm * escala, mapa: d.mapa.map(([t, i, m]) => [t, i * escala, m / escala]), frase: d.frase.map(([c, q]) => [Math.round(c * escala), Math.round(q * escala) % 32]), aguts: null, mitjos: null };
    }

    /** Els daus d'un canvi: els mateixos assajant que tocant, i així surt el que s'havia assajat. */
    function daus(llavor, de, a) {
        let h = 2166136261;
        for (const c of [llavor, de, a].join('·')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
        return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    }
    /** Els d'una parella: sempre els mateixos, i uns per a cada rutina. D'aquesta a aquesta, sempre la mateixa mescla. */
    const dausDe = (de, a) => Object.assign(daus('mescla', de, a), { per: r => daus(r, de, a) });

    const REPOS = () => ({ baix: .5, mig: .5, alt: .5, vol: 1, eco: 0, hp: 0, lp: 0, filtre: .5, pong: 0, ecoT: 0, rev: 0, aire: 0, to: 0, bomba: 0, gel: 0, costat: 0 });
    const onEntra = (x, quant) => { const g = marques(x, quant); return g.gota ? g.gota.cop : mira(x).i0; };
    /** A quina velocitat va una cançó per sonar a `tempo`. Una de comptada a la meitat, també. */
    const velDe = (x, tempo) => { const v = tempo / x.bpm; return v > 1.5 ? v / 2 : v < .75 ? v * 2 : v; };

    /** La nota d'un canvi, si fa no fa 0…1. `sona`: segons que haurà sonat A; `buit`: quants d'aquests s'haurà enfonsat. */
    function nota(p, { sona, xoc, grinyolen = false, segur, gota, buit = 0, mut = 0, dosi = 2 }) {
        // A precís, esvair-se no és cap rescat: és el que es fa quan no es poden trobar bé, i val una mica menys que trobar-se
        const v = VAL[p.rutina] ?? (dosi ? undefined : .3), net = dosi ? 1 : 1.6;   // a precís no hi ha cap truc que ho tapi: que lligui
        if (v === undefined) return -.6;                  // un rescat
        return v * (.45 + .55 * lim(p.va, 0, 1)) + .2 * gota - .35 * net * xoc - (grinyolen && Rutines.SOLAPEN.has(p.rutina) ? GRINYOLA : 0) - .3 * (1 - segur) - .035 * lim(-3 - (p.brillo || 0), 0, 10) - .01 * Math.max(0, (ESTADA[dosi] || [0])[0] - 10 - sona) - .012 * Math.min(30, buit) - MUT * Math.min(8, mut) - LLEIG * net * Math.min(1.1, p.lleig || 0);
    }

    /**
     * Les notes dels canvis i, sobretot, que no se'n repeteixi cap de seguida: la mescla d'una parella és la que és, i la
     * varietat la posa l'ordre. Dues de vistoses seguides tampoc: si a cada canvi hi ha un truc, deixa de ser un truc.
     */
    function resum(canvis, abans = [], dosi = 2) {
        const n = canvis.length, notes = canvis.map(c => c.nota);
        // A precís totes es fan igual, i així ha de ser: només compta que lliguin
        if (!dosi) return notes.reduce((a, b) => a + b, 0) / n + .35 * Math.min(...notes);
        const menes = [...abans].reverse().concat(canvis.map(c => c.rutina)).map(Rutines.mena);
        const trucs = canvis.filter(c => !NETES.has(Rutines.mena(c.rutina))).length;
        const parells = menes.slice(1).map((m, i) => [menes[i], m]), iguals = parells.filter(([p, q]) => p === q).length, vistoses = parells.filter(([p, q]) => p !== q && Rutines.VISTOSES.has(p) && Rutines.VISTOSES.has(q)).length;
        return notes.reduce((a, b) => a + b, 0) / n + .35 * Math.min(...notes) + .25 * new Set(canvis.map(c => Rutines.mena(c.rutina))).size / Math.min(n, 6) - (1.6 * iguals + .3 * vistoses) / n - DE_MES * Math.max(0, trucs / n - PROU_TRUCS);
    }

    /**
     * Assaja una sessió: `l`, [{ id, tempo, ... }]; `plats`, id → plat(); `r`, id → el que se n'ha sentit. `de`: { id, tempo }, la que ja sona, o null.
     * Torna { nota, canvis: [{ de, a, rutina, nota, sona }] }.
     */
    function assaja(l, { plats, r, de = null, dosi = 2, passat = [] }) {
        const canvis = [], estada = ESTADA[dosi], quant = estada ? estada[0] : undefined, fila = de ? [de, ...l] : l, ob = !de && l.length && estada ? obertura(plats(l[0].id), quant) : null;
        let entrat = ob ? ob.gota : de && estada ? onEntra(plats(de.id), quant) : 0, lliure = 8;
        for (let i = 0; i + 1 < fila.length; i++) {
            const A = plats(fila[i].id), B = plats(fila[i + 1].id), vel = velDe(A, fila[i].tempo), viu = estada ? sortida(A, desDOn(A, entrat, quant), estada, vel) : null, puja = i || de ? 0 : -12 * Math.log2(vel), xoc = lim((Sessio.xocDeTons(r(fila[i].id), r(fila[i + 1].id), Math.pow(2, puja / 12)) - .35) / .65, 0, 1), grinyolen = Sessio.grinyolen(r(fila[i].id), r(fila[i + 1].id), Math.pow(2, puja / 12));
            const p = Rutines.prepara(A, B, { vel, des: entrat + lliure, viu, xoc, grinyolen, puja, repos: { A: REPOS(), B: REPOS() }, millor: true, firma: true, dosi, atzar: dausDe(fila[i].id, fila[i + 1].id) });
            const sona = (p.seu - entrat) * 60 / (A.bpm * vel), g = marques(B, quant), gota = g.gota && Math.abs(g.gota.cop - (p.cau ?? p.meu)) < 1 ? g.gota.v : 0;
            const pous = A.memo.forats || (A.memo.forats = forats(A)), buit = pous.reduce((n, f) => n + Math.max(0, Math.min(p.seu, f.cop + f.llarg) - Math.max(entrat, f.cop)), 0) * 60 / (A.bpm * vel);
            canvis.push({ de: fila[i].id, a: fila[i + 1].id, rutina: p.rutina, sona, des: entrat, seu: p.seu, nota: nota(p, { sona, xoc, grinyolen, segur: Rutines.seguretat(A, B), gota, buit: estada ? buit : 0, mut: estada ? muda(A, entrat, p.seu) : 0, dosi }) });
            entrat = p.meu ?? 0; lliure = 8 + (p.fi || 0);
        }
        // Una mala mescla pesa més que deu de bones; i val més si no es fa sempre el mateix
        const n = canvis.length;
        if (!n) return { nota: 0, canvis };
        return { nota: resum(canvis, passat.slice(0, 1), dosi) - (ob ? .5 * ob.mut + (ob.cop === ob.gota ? .15 : 0) : 0), canvis };
    }

    /** Com de forta és una llista: les que tenen empenta, i de pressa. */
    const empenta = (l, dosi = 2) => l.reduce((n, x) => n + (x.e || .5) + .3 * (x.p || 0) + [0, .1, .4][dosi] * lim((x.b - 134) / 16, 0, 1), 0) / Math.max(1, l.length);

    /** El que val un acte sencer: les mescles, l'empenta, que pugi, i que hi hagi moments dels que fan aixecar els braços. */
    const DITES = .15;                                     // que dues cançons es diguin la mateixa paraula passa poc: si hi és, que hi sigui
    const CURT = 6;                                        // un acte de dues o tres cançons surt rodó perquè no hi ha gairebé res a fallar
    const valor = (s, l, n = 0, dosi = 2) => {
        const puja = l[l.length - 1].tempo - l[0].tempo, festa = [0, .5, 1][dosi];
        // Precís, com més pla millor; club, uns deu BPM i prou; festival, amunt
        const pols = [-.02 * Math.max(0, Math.abs(puja) - 4), .012 * lim(puja, 0, 10) - .02 * Math.max(0, puja - 12), .012 * lim(puja, 0, 10)][dosi];
        return s.nota - .15 * Math.max(0, Math.min(CURT, n) - l.length) + .8 * empenta(l, dosi) + festa * (.05 * Math.min(4, s.canvis.filter(c => MOMENTS.has(c.rutina)).length) + .04 * Math.min(3, new Set(s.canvis.map(c => c.rutina).filter(q => MOMENTS.has(q))).size) + (s.canvis.slice(-3).some(c => CIMS.has(c.rutina)) ? .04 : 0)) + pols + DITES * Math.min(3, s.canvis.filter(c => c.rutina === 'paraula').length);
    };

    /**
     * El millor acte, amb la seva pitjor mescla canviada: una altra cançó al lloc de la que hi arriba o de la que se'n va,
     * dues girades, o sense ella. Torna la llista, encara per assajar, o null si ja no queda res per provar.
     */
    function retoca(bo, xs, { de, provades, r, dau, dosi }) {
        const hi = new Set(bo.l.map(x => x.id)), noms = new Map(bo.l.map(x => [x.id, Sessio.paraules(x.titol)])), xoc = (a, b) => (a && b ? Sessio.xocDeTons(r(a.id), r(b.id)) : 0);
        const lliures = xs.filter(x => Pastis.hiVa(x) && !hi.has(x.id) && !(de && x.id === de.id)).map(x => ({ ...x, b: x.b < 100 ? x.b * 2 : x.b, w: Sessio.paraules(x.titol) }));
        // Les de pont ja baixen el pols tant com es pot: no es toquen, i la resta surt des d'on el deixen
        const ponts = bo.l.filter(x => x.pont).length, des = ponts ? bo.l[ponts - 1].tempo : de ? de.tempo : 0;
        for (const c of [...bo.canvis].sort((a, b) => a.nota - b.nota).slice(0, 3)) {
            const j = bo.l.findIndex(x => x.id === c.a), idees = [];
            for (const k of [j, j - 1]) if (k >= ponts) {
                const vell = bo.l[k], bones = lliures.filter(x => Math.abs(x.b - vell.b) <= 6 && ![...noms].some(([id, w]) => id !== vell.id && Sessio.mateixTema(w, x.w)))
                    .map(x => ({ x, v: xoc(bo.l[k - 1] || de, x) + xoc(x, bo.l[k + 1]) + .02 * Math.abs(x.b - vell.b) - .15 * (x.e || .5) + .1 * dau() })).sort((a, b) => a.v - b.v).slice(0, 4);
                for (const { x } of bones) { const { w, ...net } = x; idees.push([...bo.l.slice(0, k), net, ...bo.l.slice(k + 1)]); }
                if (k + 1 < bo.l.length) idees.push([...bo.l.slice(0, k), bo.l[k + 1], vell, ...bo.l.slice(k + 2)]);
            }
            // Primer una idea de cada lloc, i no totes les d'un
            const mig = Math.ceil(idees.length / 2);
            for (let q = 0; q < mig; q++) for (const l of [idees[q], idees[q + mig]]) {
                if (!l || provades.has(l.map(x => x.id).join())) continue;
                provades.add(l.map(x => x.id).join());
                const amb = [...l.slice(0, ponts), ...Pastis.polsa(l.slice(ponts), { des, dosi })];
                // Una de lenta darrere d'una de ràpida s'hauria d'accelerar massa per atrapar-la
                const corre = (t, x) => t > x.b * Pastis.SEP[1] + .01, passada = amb.some((x, i) => corre(x.tempo, x) || (i >= ponts && i && corre(amb[i - 1].tempo, x)));
                if (amb.length >= bo.l.length && !passada) return amb;
            }
        }
        return null;
    }

    /**
     * Les parelles que es poden acabar la frase l'una a l'altra, amb les paraules ja comprovades: [{ de, a, val }], de millor a pitjor.
     * Una sessió a sorts gairebé mai no les posaria juntes.
     */
    function parelles(xs, plats) {
        const amb = xs.map(x => [x.id, plats(x.id)]).filter(([, p]) => p && p.paraules && Object.values(p.segures || {}).some(v => v > 0)), surt = [];
        for (const [de, A] of amb) for (const [a, B] of amb) if (de !== a) { const [q] = Paraules.bessones(A, B, { segures: true, max: 1 }); if (q) surt.push({ de, a, val: q.val }); }
        return surt.sort((p, q) => q.val - p.val);
    }
    /** Una llista d'ids ja endreçada sense assaig, amb cada parella de costat: la que respon ve darrere de la que pregunta. `de`: la que ja sona. */
    function acosta(ids, plats, de = null) {
        const fetes = new Set(), surt = [...ids];
        for (const p of parelles([...(de ? [{ id: de }] : []), ...ids.map(id => ({ id }))], plats)) {
            if (fetes.has(p.de) || fetes.has(p.a) || p.a === de) continue;
            surt.splice(surt.indexOf(p.a), 1); surt.splice(p.de === de ? 0 : surt.indexOf(p.de) + 1, 0, p.a);
            fetes.add(p.de); fetes.add(p.a);
        }
        return surt;
    }
    /**
     * `l`, amb les dues d'una parella de costat: si hi són, s'ajunten; si no, prenen el lloc d'unes altres. Comença per on ja era la
     * primera, i si allà el pols no puja com cal, prova els altres llocs. null si no pot ser enlloc.
     */
    function ajunta(l, xs, p, { de, dau, dosi }) {
        const neta = x => ({ ...x, b: x.b < 100 ? x.b * 2 : x.b }), troba = id => { const x = l.find(y => y.id === id) || xs.find(y => y.id === id); return x && neta(x); };
        const primera = Boolean(de && de.id === p.de), A = primera ? null : troba(p.de), B = troba(p.a), ponts = l.filter(x => x.pont).length;
        if (!B || (!primera && !A) || l.some(x => x.pont && (x.id === p.de || x.id === p.a)) || (primera && ponts)) return null;
        const treu = [...l], teves = [p.de, p.a], calen = l.filter(x => teves.includes(x.id)).length - (primera ? 1 : 2);
        for (let n = calen; n < 0; n++) { const j = treu.map((x, q) => q).filter(q => q >= ponts && !teves.includes(treu[q].id)); if (!j.length) break; treu.splice(j[Math.floor(dau() * j.length)], 1); }
        const resta = treu.filter(x => !teves.includes(x.id)), noms = [...resta, ...(A ? [A] : []), B].map(x => Sessio.paraules(x.titol));
        if (noms.some((w, q) => noms.some((v, z) => z > q && Sessio.mateixTema(w, v)))) return null;
        const des = ponts ? l[ponts - 1].tempo : de ? de.tempo || 0 : 0, corre = (t, x) => t > x.b * Pastis.SEP[1] + .01;
        const era = l.filter(x => x.id !== p.a).findIndex(x => x.id === p.de), on = era >= 0 ? era : ponts + Math.floor(dau() * (resta.length - ponts + 1));
        const llocs = primera ? [0] : Array.from({ length: resta.length - ponts + 1 }, (_, q) => q + ponts).sort((a, b) => Math.abs(a - on) - Math.abs(b - on));
        for (const k of llocs) {
            const nou = [...resta.slice(0, k), ...(A ? [A] : []), B, ...resta.slice(k)], amb = [...nou.slice(0, ponts), ...Pastis.polsa(nou.slice(ponts), { des, dosi })];
            if (amb.length < nou.length || amb.some((x, q) => corre(x.tempo, x) || (q >= ponts && q && corre(amb[q - 1].tempo, x)))) continue;     // en posar-hi el pols, alguna ha caigut o s'ha d'estirar massa
            return amb;
        }
        return null;
    }

    /**
     * Busca el millor acte. `xs`: les que queden, [{ id, titol, sub, genere, ...el que se n'ha sentit }]. `de`: { id, tempo } o null.
     * `feta(de, a)`: 1 si aquest canvi ja s'ha sentit algun dia, 0 si no; `sentida(id)`: 1 si la cançó ha sonat fa poc. `totes`: les que quedaran per als actes que vénen, si no són les mateixes. És un generador, perquè es pugui fer a estones: cada volta és una sessió assajada. Torna { l, nota, canvis, llavor } o null.
     */
    function* busca(xs, { totes = xs, feta = () => 0, sentida = () => 0, plats, r, de = null, dosi = 2, llavor = 1, quantes = SESSIONS, llarg = ACTE, passat }) {
        let bo = null;
        // Les que s'hi posen arreglant-lo tampoc no poden ser més lentes que les que hi obren
        const seves = de ? xs : Pastis.perObrir(xs, dosi), dHi = de ? totes : Pastis.perObrir(totes, dosi);
        const fins = totes.filter(Pastis.hiVa).map(x => ({ id: x.id, f: (x.b < 100 ? x.b * 2 : x.b) * Pastis.SEP[1] }));
        const provades = new Set(), dites = dosi ? parelles([...(de ? [de] : []), ...dHi], plats).filter(p => !de || p.a !== de.id).slice(0, 12) : [];
        for (let i = 0; i < quantes; i++) {
            const dau = daus(llavor, i, 'dita'), dita = bo && dites.length && i % 3 === 1 ? ajunta(bo.l, dHi, dites[Math.floor(dau() ** 1.5 * dites.length)], { de, dau, dosi }) : null;
            const nou = dita || (bo && i >= REPARA && i % 2 ? retoca(bo, seves, { de, provades, r, dau: daus(llavor, i, 'repara'), dosi }) : null), seva = nou ? bo.llavor : llavor * 1000 + i;
            const l = nou || Pastis.llista(xs, { llavor: seva, llarg, des: de ? de.tempo : 0, dosi });
            if (!l.length) continue;                       // d'aquí no se'n pot seguir; potser d'una altra tria, sí
            const s = assaja(l, { plats, r, de: de && plats(de.id) ? de : null, dosi, passat }), hi = new Set(l.map(x => x.id)), cim = l[l.length - 1].tempo;
            // Pujar on ningú més no arriba deixa la sessió sense sortida: han de quedar cançons per seguir des d'allà
            const queden = fins.filter(x => !hi.has(x.id)), tall = queden.length >= 3 && queden.filter(x => x.f >= cim).length < 2 ? .6 : 0, v = valor(s, l, Math.min(llarg, fins.length), dosi) - tall - .12 * s.canvis.reduce((n, c) => n + feta(c.de, c.a), 0) - SENTIDA * l.reduce((n, x) => n + sentida(x.id), 0);
            if (!bo || v > bo.v) bo = { v, l, nota: s.nota, canvis: s.canvis, llavor: seva };
            yield bo;
        }
        return bo;
    }

    /**
     * Cada nit, unes altres: si sempre es busqués entre totes, sempre guanyarien les mateixes. De les que hi ha se'n
     * treuen unes quantes a sorts, i les que han sonat fa poc tenen menys números.
     */
    function aSorts(xs, llavor, sentida) {
        const n = Math.max(ACTE + 6, Math.ceil(xs.length * .55));
        if (xs.length <= n) return xs;
        const num = new Map(xs.map(x => [x.id, daus(llavor, x.id, 'sorts')() + .6 * sentida(x.id)]));
        return [...xs].sort((a, b) => num.get(a.id) - num.get(b.id)).slice(0, n);
    }
    /** Una tria de cançons, trenta-dos assajos; una altra tria… i de tot plegat, el millor. Cada volta dona el millor fins ara. */
    function* nits({ amb, on, seva, dosi, passat }, { feta, sentida, plats, r }) {
        let bo = null;
        for (let k = 0; k < NITS; k++) for (const b of busca(aSorts(amb, seva + k * 7919, sentida), { totes: amb, feta, sentida, plats, r, de: on, dosi, llavor: seva + k * 7919, passat })) { if (!bo || b.v > bo.v) bo = b; yield bo; }
        return bo;
    }
    /** Fa anar el generador de `f` fins que s'acaba o passen `ms`. */
    function corre(f, ms, ara) {
        const t0 = ara();
        for (;;) { const q = f.g.next(); if (q.value) f.bo = q.value; if (q.done) { f.fi = true; return; } const t = ara() - t0; if (t > ms) { f.gastat += t; return; } }
    }
    /** El plat d'una cançó. `d`: el que ha desat resumeix(); `m`: el que s'hi ha tocat a mà. */
    const platAmb = (d, m) => (d.mapa && d.mapa.length ? plat(d, m) : null);

    /**
     * L'altre costat de creaGuio(), dins d'un Worker (dj-obrer.js): un sol assaig pot tardar mig segon en una tauleta, i si es fes
     * al fil que dibuixa els discos s'encallarien. Rep { n, mapes: [{ id, d, m }], tasca, de, fetes, sentides }, i torna { n, bo, fi } cada
     * cop que en troba una de millor. Amb una feina nova, o { n, para: true }, deixa la que feia.
     */
    function aten(fil, { programa = f => setTimeout(f, 0), ara = () => Date.now() } = {}) {
        const plats = new Map();
        let feina = null;
        fil.onmessage = ({ data }) => {
            feina = null;
            for (const { id, d, m } of data.mapes || []) plats.set(id, platAmb(d, m));
            if (data.para) return;
            const { n, tasca, de } = data, sent = new Map(tasca.amb.map(x => [x.id, x])), fetes = new Set(data.fetes), sentides = new Set(data.sentides);
            if (de) sent.set(tasca.on.id, de);
            const f = feina = { gastat: 0, bo: null, g: nits(tasca, { plats: id => plats.get(id) || null, r: id => sent.get(id), feta: (x, y) => (fetes.has(x + '→' + y) ? 1 : 0), sentida: id => (sentides.has(id) ? 1 : 0) }) };
            const passa = () => {
                if (feina !== f) return;
                const abans = f.bo;
                corre(f, 40, ara);
                const fi = Boolean(f.fi) || f.gastat >= FEINA, { bo } = f;
                if (fi) feina = null;
                if (fi || bo !== abans) fil.postMessage({ n, fi, bo: bo && { v: bo.v, llavor: bo.llavor, l: bo.l.map(x => ({ id: x.id, tempo: x.tempo })) } });
                if (!fi) programa(passa);
            };
            passa();
        };
    }

    /**
     * El guió de la nit: què ve després del que sona. `mapa(id)`: el que ha desat resumeix(), o null; `r(id)`: el que se n'ha
     * sentit; `desat(id)`: el que s'hi ha tocat a mà; `sentida(id)`: 1 si ha sonat fa poc, 0 si no;
     * `feta(de, a)`: 1 si aquest canvi ja s'ha tocat. `onCanvi()`, quan té un acte nou.
     * Assaja en un Worker, si `obrer()` en torna un; si no, aquí mateix, a estones. L'obrer no pot cridar `feta`: `fetes()` li'n dona la llista, 'de→a'.
     */
    function creaGuio({ mapa, r, desat = () => null, sentida = () => 0, feta = () => 0, fetes = () => [], obrer = () => null, onCanvi = () => {}, programa = f => setTimeout(f, 24), ara = () => Date.now() }) {
        let acte = null, feina = null, fil, torn = 0;
        const enviats = new Map(), plats = new Map(), tempos = new Map();
        /** El plat d'una cançó, si ja se n'ha desat el mapa. */
        function platDe(id) {
            const d = mapa(id);
            if (!d) return null;
            const m = desat(id) || {}, clau = [m.bpm, m.primer, m.escala, m.genere].join(), fet = plats.get(id);
            if (fet && fet.d === d && fet.clau === clau) return fet.x;
            const x = platAmb(d, m);
            plats.set(id, { d, clau, m, x });
            return x;
        }
        /** Les que hi van. De les que ja han sonat, una altra versió s'espera. */
        function van(xs, sonades) {
            const totes = xs.filter(Pastis.hiVa), noms = sonades.map(Sessio.paraules), noves = totes.filter(x => { const w = Sessio.paraules(x.titol); return !noms.some(n => Sessio.mateixTema(n, w)); });
            return noves.length >= 3 ? noves : totes;
        }
        /** El que queda de l'acte a partir de `de`, si encara val. */
        function queda(xs, de) {
            if (!acte) return [];
            const i = de ? acte.ids.indexOf(de.id) : -1;
            if (de && i < 0 && acte.de !== de.id) return [];
            const hi = new Set(xs.map(x => x.id));
            return acte.ids.slice(i + 1).filter(id => hi.has(id));
        }
        function adopta(b, de, amb) {
            acte = { ids: b.l.map(x => x.id), de: de && de.id, amb };
            for (const x of b.l) tempos.set(x.id, x.tempo);
        }
        /** D'on se segueix: la que sona, amb el pols on és o on va. */
        const pols = de => (de && { id: de.id, tempo: tempos.get(de.id) || (de.b < 100 ? de.b * 2 : de.b) || 0 });
        function comenca(xs, de, { dosi, llavor, sonades, passat }) {
            const tots = van(xs, sonades), amb = tots.filter(x => platDe(x.id)), prou = amb.length >= Math.min(6, tots.length), on = pols(de);
            if (!tots.length) return null;
            // Sense mapes encara no es pot assajar: una llista curta i de les bones, que ja és la meitat de la feina
            if (!prou) { const l = Pastis.llista(tots, { llavor: llavor * 1000, llarg: ACTE, des: on ? on.tempo : 0, dosi }); return { fet: { l, llavor: llavor * 1000 }, on, amb: amb.length }; }
            return { tasca: { amb, on, seva: llavor * 100 + (de ? tempos.size : 0), dosi, passat }, on, amb: amb.length, gastat: 0 };
        }
        /** Aquí mateix, fins a `ms`. */
        function aqui(f, ms) {
            f.g = f.g || nits(f.tasca, { feta, sentida, plats: platDe, r });
            corre(f, ms, ara);
        }
        function acaba(f) {
            feina = null;
            if (f.bo) { adopta(f.bo, f.on, f.amb); acte.clau = f.acte; acte.dites = f.dites; onCanvi(); }
        }
        function aEstones(f) {
            const passa = () => {
                if (feina !== f) return;
                aqui(f, 12);
                if (!f.fi && f.gastat < FEINA) programa(passa); else acaba(f);
            };
            programa(passa);
        }
        /** Tot a l'obrer: els mapes, que pesen, només el primer cop. Torna cert si se'n fa càrrec. */
        function aFora(f) {
            if (fil === undefined) {
                fil = obrer();
                if (fil) {
                    fil.onmessage = ({ data }) => { const g = feina; if (!g || g.torn !== data.n) return; if (data.bo) g.bo = data.bo; if (data.fi) acaba(g); };
                    fil.onerror = () => { fil = null; if (feina) aEstones(feina); };
                }
            }
            if (!fil) return false;
            const { amb, on } = f.tasca, mapes = [];
            for (const id of new Set([...(on ? [on.id] : []), ...amb.map(x => x.id)])) {
                const x = platDe(id), p = plats.get(id);
                if (x && enviats.get(id) !== x) { enviats.set(id, x); mapes.push({ id, d: p.d, m: p.m }); }
            }
            f.torn = ++torn;
            fil.postMessage({ n: torn, mapes, tasca: f.tasca, de: on && r(on.id), fetes: [...fetes()], sentides: amb.filter(x => sentida(x.id)).map(x => x.id) });
            return true;
        }
        const deixa = () => { if (feina && feina.torn && fil) fil.postMessage({ para: true }); feina = null; };
        return {
            /** Quan toca, assaja el que ve sense fer esperar ningú. `clau`: el que, si canvia, fa tornar-hi. */
            assaja(xs, de, o) {
                const q = queda(xs, de), amb = van(xs, o.sonades).map(x => platDe(x.id)).filter(Boolean), mapes = amb.length;
                const dites = amb.reduce((n, p) => n + Object.values(p.segures || {}).filter(v => v > 0).length, 0), clau = [o.clau, o.dosi, o.llavor, de && de.id].join();
                if (feina && feina.clau === clau && feina.dites === dites) return;
                deixa();
                // L'acte que hi ha encara serveix, si no és que ara se'n sap molt més que quan es va fer, o que dues ja es poden dir la mateixa paraula
                if (q.length && acte.clau === o.clau + o.dosi && mapes < acte.amb * 1.3 + 2 && (!dites || dites === acte.dites)) return;
                const f = comenca(xs, de, o);
                if (!f) return;
                if (f.fet) { if (!q.length || acte.clau !== o.clau + o.dosi) { adopta(f.fet, f.on, f.amb); acte.clau = o.clau + o.dosi; onCanvi(); } return; }
                feina = f; f.clau = clau; f.dites = dites; f.acte = o.clau + o.dosi;
                if (!aFora(f)) aEstones(f);
            },
            /** Tot el que queda, en ordre. Si no hi ha cap acte a punt, se n'assaja un de pressa; amb `mira`, només s'ensenya el que hi ha. */
            ordre(xs, de, o) {
                let q = queda(xs, de);
                if (!q.length || acte.clau !== o.clau + o.dosi) {
                    const meva = feina && feina.clau === [o.clau, o.dosi, o.llavor, de && de.id].join(), f = meva ? feina : o.mira ? null : comenca(xs, de, o);
                    if (o.mira) q = f && f.bo ? f.bo.l.map(x => x.id) : [];
                    else if (f) {
                        if (!f.fet && !(f.torn && f.bo)) aqui(f, 220);      // l'obrer potser encara no ha dit res
                        if (meva) deixa();
                        const b = f.fet || f.bo;
                        if (b) { adopta(b, f.on, f.amb); acte.clau = o.clau + o.dosi; q = queda(xs, de); }
                    }
                }
                const fets = new Set(q), resta = xs.filter(x => !fets.has(x.id)), seguits = Pastis.llista(resta, { llavor: o.llavor, llarg: Infinity }).map(x => x.id), hi = new Set(seguits);
                const altres = resta.filter(x => !hi.has(x.id));
                return [...q, ...seguits, ...altres.filter(Pastis.hiVa).map(x => x.id), ...Sessio.ordena(altres.filter(x => !Pastis.hiVa(x)), de)];
            },
            tempo: id => tempos.get(id) || null,
            /** Un ordre fet sense assajar, amb les que es poden acabar la frase de costat. */
            acosta: (ids, de) => acosta(ids, platDe, de),
            /** Els daus amb què es fa aquest canvi, assajant i tocant. */
            daus: dausDe,
            oblida() { acte = null; deixa(); },
        };
    }

    /**
     * On es desen els mapes: són massa grossos per a localStorage. `te(id)` i `llegeix(id)` responen a l'acte: abans,
     * `obre()` (quins hi ha) i `porta(ids)` (els que faran falta). Sense IndexedDB, duren el que dura la pàgina.
     */
    function creaMapes(idb) {
        const viu = new Map(), hiHa = new Map();              // id → amb quina versió es va desar
        let oberta = null;
        const demana = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
        const base = () => new Promise((ok, no) => {
            const r = idb.open('radioDJ', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('mapes');
            r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error);
        });
        const calaix = (db, mode) => db.transaction('mapes', mode).objectStore('mapes');
        const obre = () => (oberta = oberta || (idb ? base().then(async db => { for (const k of await demana(calaix(db, 'readonly').getAllKeys())) { const i = k.indexOf('·'), v = Number(k.slice(0, i)), id = k.slice(i + 1); if (v === VERSIO || (ABANS.includes(v) && !hiHa.has(id))) hiHa.set(id, v); } return db; }) : Promise.resolve(null)).catch(() => null));
        return {
            obre,
            te: id => hiHa.has(id),
            /** Serveix, però n'hi falta alguna cosa: quan no hi hagi res més a escoltar, s'hi torna. */
            vell: id => hiHa.has(id) && hiHa.get(id) !== VERSIO,
            llegeix: id => viu.get(id) || null,
            async porta(ids) {
                const db = await obre(), calen = ids.filter(id => hiHa.has(id) && !viu.has(id));
                if (!db || !calen.length) return;
                const s = calaix(db, 'readonly');
                await Promise.all(calen.map(id => demana(s.get(hiHa.get(id) + '·' + id)).then(d => { if (d) viu.set(id, d); else hiHa.delete(id); }, () => hiHa.delete(id))));
            },
            async desa(id, d) {
                const db = await obre(), abans = hiHa.get(id);
                viu.set(id, d); hiHa.set(id, VERSIO);
                if (!db) return;
                // Si no hi cap, el d'abans es queda: val més que res
                const desat = await demana(calaix(db, 'readwrite').put(d, VERSIO + '·' + id)).then(() => true, () => false);
                if (desat && abans !== undefined && abans !== VERSIO) await demana(calaix(db, 'readwrite').delete(abans + '·' + id)).catch(() => {});
            },
        };
    }

    const api = { creaMapes, creaGuio, aten, VERSIO, ACTE, SESSIONS, VAL, nota, resum, resumeix, plat, daus, dausDe, assaja, valor, busca, velDe, parelles, ajunta, acosta };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJAssaig = api;
})(typeof window !== 'undefined' ? window : globalThis);
