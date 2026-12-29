// Les taules de DJ: que cada peça dibuixada faci alguna cosa, i que se sàpiga quina s'ha endollat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { TAULES, ORIGINAL, taulaDe, idDe, esTaula, htmlTaula, formaDe, encaixa, creaMans, colloca, agrupa, aprop, creix } = createRequire(import.meta.url)('../dj-skins.js');
const atributs = (h, re) => [...h.matchAll(re)].map(m => m[0]);
const dada = (tros, nom) => (new RegExp(`data-${nom}="([^"]*)"`).exec(tros) || [])[1];

/** Un motor de mentida: ho apunta tot i respon com si hi hagués cançó. */
function motorFals() {
    const plat = () => ({ ondes: [1], bpm: 120, primer: 0, cue: 0, punts: Array(8).fill(null), mates: [false, false, false], fxPosats: [], fxTria: 0, fxTemps: .5, filtre: .5, entrada: null });
    return { plats: [plat(), plat()], taula: { fx: 0, volum: 1, cascosMescla: 0, quantitza: true }, estat: () => ({ toca: true, bucle: null }), pos: () => 1, cop: () => 2, bpmAra: () => 120, quadrat: () => true };
}
function banc() {
    const fets = [], motor = motorFals();
    const mans = creaMans({ fes: (q, v) => { fets.push([q, v]); return true; }, motor: () => motor, llista: (q, v) => fets.push(['llista.' + q, v]), sense: () => fets.push(['sense']), energia: () => fets.push(['energia']), lletra: () => fets.push(['lletra']) });
    return { fets, motor, mans };
}

test('hi ha onze taules, cadascuna amb el seu nom, i la de sempre a part', () => {
    assert.equal(TAULES.length, 11);
    assert.equal(new Set(TAULES.map(t => t.id)).size, 11);
    assert.equal(taulaDe(ORIGINAL), null);
});

for (const t of TAULES) test(`${t.nom}: cada botó fa feina o diu que no en té`, () => {
    const h = htmlTaula(t);
    assert.doesNotMatch(h, /undefined|NaN/);
    const botons = atributs(h, /<button[^>]*data-hw="[^>]*>/g);
    for (const p of ['play', 'cue', 'sync']) for (const d of ['0', '1']) assert.ok(botons.some(b => dada(b, 'hw') === p && dada(b, 'd') === d), `falta ${p} ${d}`);
    for (const b of botons) {
        const { fets, mans } = banc(), que = dada(b, 'hw'), d = dada(b, 'd') === undefined ? null : Number(dada(b, 'd')), i = dada(b, 'i'), alt = dada(b, 'alt') || '';
        const estat = () => JSON.stringify([mans.mode, mans.estat, mans.llum(que, d, i, alt)]);
        // Un mode que ja hi és no canvia res: se'n posa un altre abans
        if (que === 'mode') mans.mode[d] = 'res';
        const abans = estat();
        mans.prem(que, d, i, true, alt); mans.prem(que, d, i, false, alt);
        assert.ok(fets.length || estat() !== abans, `${que} ${d} ${i} no fa res`);
    }
    // Els pads, en tots els modes que la taula deixa triar
    for (const m of new Set(botons.filter(b => dada(b, 'hw') === 'mode').flatMap(b => [dada(b, 'i'), dada(b, 'alt')]).filter(Boolean))) for (const b of botons.filter(x => dada(x, 'hw') === 'pad')) {
        const { fets, mans } = banc(), d = Number(dada(b, 'd'));
        mans.mode[d] = m;
        mans.prem('pad', d, dada(b, 'i'), true); mans.prem('pad', d, dada(b, 'i'), false);
        assert.ok(fets.length && fets.every(([, v]) => v === undefined || !Number.isNaN(v)), `pad ${dada(b, 'i')} en ${m}`);
    }
    for (const l of atributs(h, /data-llum="[^>]*>/g)) assert.ok([0, 1, 2, 3].includes(banc().mans.llum(dada(l, 'llum'), dada(l, 'd') === undefined ? null : Number(dada(l, 'd')), dada(l, 'i'))));
});

test('SHIFT: aguantat dura mentre s\'aguanta; amb un toc sol, fins al toc següent', () => {
    const { fets, mans } = banc(), toc = (q, d, i) => { mans.prem(q, d, i, true); mans.prem(q, d, i, false); };
    mans.prem('shift', 0, undefined, true); toc('pad', 0, '2'); mans.prem('shift', 0, undefined, false); toc('pad', 0, '2');
    assert.deepEqual(fets.splice(0).map(f => f[0]), ['a.treuPunt', 'a.punt']);
    toc('shift', 0); toc('pad', 0, '1'); toc('pad', 0, '1'); toc('shift', 0); toc('pad', 0, '1');
    assert.deepEqual(fets.splice(0).map(f => f[0]), ['a.treuPunt', 'a.treuPunt', 'a.punt']);
});

test('en canviar de taula no queda res premut', () => {
    const { fets, mans } = banc();
    mans.prem('rev', 1, undefined, true); mans.prem('cue', 0, undefined, true); mans.prem('shift', 0, undefined, true);
    fets.length = 0; mans.deixa();
    assert.deepEqual(fets.sort(), [['a.cueMesa', false], ['b.reves', false]]);
    assert.equal(mans.llum('shift', 0), 0);
});

test('sap quina taula és pel nom amb què es presenta', () => {
    for (const [nom, id] of [['DJControl Inpulse 200 MK2', 'i200'], ['DJControl Inpulse 300 MK2', 'i300'], ['DJControl Inpulse 300', 'i300'], ['DJControl Inpulse 500', 'i500'], ['DJControl Inpulse T7', 't7'],
        ['DJControl Starlight', 'star'], ['DJ Control Jogvision', 'visio'], ['P32 DJ', 'p32'], ['DJControl Mix Ultra', 'ultra'], ['Hercules DJControl T10', 't10'], ['Traktor Kontrol S2 MK3', 's2mk3']]) assert.equal(idDe(nom), id, nom);
    assert.equal(idDe('Teclat USB'), '');
    assert.equal(idDe(null), '');
    assert.ok(esTaula({ nom: 'DJControl Instinct' }));
    assert.ok(esTaula({ nom: '', fabricant: 1784 }));
    assert.ok(!esTaula({ nom: 'Teclat USB', fabricant: 1133 }));
});

test('la taula sempre hi cap, a qualsevol pantalla', () => {
    const tros = (w, h) => { const v = {}; return { dataset: { w, h }, style: Object.assign(v, { setProperty: (k, x) => { v[k] = x; } }) }; };
    for (const t of TAULES) for (const [w, h] of [[828, 290], [374, 560], [784, 960], [1264, 610], [320, 400], [2000, 700]]) {
        const parts = [tros(...t.plat), tros(...t.mescla), tros(...t.plat)];
        encaixa({ children: parts, classList: { toggle() {} } }, w, h);
        const [a, m, b] = parts.map(p => [parseFloat(p.style.width), parseFloat(p.style.height)]);
        if (w >= h) { assert.ok(a[0] + m[0] + b[0] <= w + 1 && Math.max(a[1], m[1]) <= h + 1, `${t.id} ${w}x${h}`); continue; }
        const costat = a[0] * 2 <= w;
        assert.ok(m[0] <= w + 1 && a[0] <= w + 1 && (costat ? a[1] : a[1] * 2) + m[1] <= h + 1, `${t.id} ${w}x${h}`);
    }
});

const retol = (x, y, mida, mes = {}) => ({ x, y, k: 3, mida, ancora: .5, gir: 0, ...mes });

test('en una pantalla gran els rètols es queden com a la taula de debò', () => {
    const r = colloca([retol(100, 50, 11), retol(100, 100, 11)], [[0], [1]], [{ x0: 90, x1: 110, y0: 40, y1: 48 }], 400, 300);
    assert.deepEqual(r.map(x => [x.fs, x.dx, x.dy]), [[11, 0, 0], [11, 0, 0]]);
});

test('en una de petita creixen fins que es llegeixen, i mai no en queda cap d\'il·legible ni dos de muntats', () => {
    const rets = Array.from({ length: 12 }, (_, i) => retol(20 + i * 9, 50, 3.4)), r = colloca(rets, rets.map((_, i) => [i]), [], 200, 100);
    const vists = r.flatMap((x, i) => x ? [{ de: rets[i].x + x.dx - 1.5 * x.fs, fins: rets[i].x + x.dx + 1.5 * x.fs, dalt: 50 + x.dy, fs: x.fs }] : []);
    assert.ok(vists.length > 2 && vists.length < 12);
    assert.ok(vists.every(v => v.fs >= 6));
    for (const a of vists) for (const b of vists) if (a !== b) assert.ok(a.fins <= b.de || b.fins <= a.de || Math.abs(a.dalt - b.dalt) >= .78 * a.fs);
});

test('una columna de rètols surt sencera o no surt', () => {
    const rets = [retol(50, 20, 4), retol(50, 60, 4), retol(50, 100, 4)], tapa = { x0: 0, x1: 100, y0: 95, y1: 105 };
    assert.deepEqual(agrupa(rets.map(r => ({ ...r, x0: 50, y0: r.y, m: 7, clau: 'hw-t' }))), [[0, 1, 2]]);
    assert.ok(colloca(rets, [[0, 1, 2]], [], 100, 120).every(Boolean));
    assert.ok(colloca(rets.map(r => ({ ...r, net: 1 })), [[0, 1, 2]], [tapa], 100, 120).every(x => x === null));
});

test('el nom d\'una roda, si a sota no hi cap, va al costat; i cap rètol surt de la seva placa', () => {
    const roda = { x0: 40, x1: 60, y0: 10, y1: 30 }, marc = { x0: 0, y0: 5, x1: 200, y1: 35 };
    const [r] = colloca([retol(50, 34, 3, { roda, marc })], [[0]], [roda], 200, 100);
    assert.ok(50 + r.dx - 1.5 * r.fs >= 60 && Math.abs(34 + r.dy - 20) < .01);
});

test('totes les taules tenen una peça que obre la llista i un sol botó AUTO, dels grossos', () => {
    for (const t of TAULES) {
        const h = htmlTaula(t);
        assert.match(h, /data-hw(-prem)?="(tria|llista)"/, t.nom);
        const autos = atributs(h, /<button[^>]*data-hw="auto"[^>]*>/g);
        assert.equal(autos.length, 1, t.nom);
        assert.match(autos[0], /hw-joia/, t.nom);
    }
});

test('els botons grossos no trepitgen cap altra peça, ni surten de la taula', () => {
    for (const t of TAULES) {
        const peces = [...t.fMescla().matchAll(/class="(hw-[ervh]) ([^"]*)"[^>]*?--x:([\d.-]+);--y:([\d.-]+);--w:([\d.-]+);--h:([\d.-]+)/g)].map(([, mena, e, ...n]) => {
            const [x, y, w, h] = n.map(Number), alt = mena === 'hw-r' ? w : h;
            return { e, w, x0: 'rv'.includes(mena[3]) ? x - w / 2 : x, y0: 'rh'.includes(mena[3]) ? y - alt / 2 : y, x1: ('rv'.includes(mena[3]) ? x - w / 2 : x) + w, y1: ('rh'.includes(mena[3]) ? y - alt / 2 : y) + alt };
        });
        const joies = peces.filter(p => p.e.includes('hw-joia')), mixos = peces.filter(p => p.e.includes('hw-mix'));
        assert.ok(joies.length, t.nom);
        assert.equal(mixos.length, 2, t.nom);
        const energia = peces.filter(p => p.e.includes('hw-energia'));
        assert.equal(energia.length, 1, t.nom + ': un sol mando d\'energia');
        for (const m of [...mixos, ...energia]) {
            assert.ok(m.x0 >= 3 && m.y0 >= 3 && m.x1 <= t.mescla[0] - 3 && m.y1 <= t.mescla[1] - 3, t.nom + ': MIX o energia surt');
            for (const p of peces) if (p !== m && !/hw-placa|hw-malla/.test(p.e)) assert.ok(m.x1 <= p.x0 || p.x1 <= m.x0 || m.y1 <= p.y0 || p.y1 <= m.y0, `${t.nom}: ${m.e} sobre ${p.e}`);
        }
        for (const j of joies) {
            const cx = (j.x0 + j.x1) / 2, cy = (j.y0 + j.y1) / 2, r = j.w / 2;
            assert.ok(j.x0 >= 3 && j.y0 >= 3 && j.x1 <= t.mescla[0] - 3 && j.y1 <= t.mescla[1] - 3, t.nom + ': surt');
            for (const p of peces) {
                if (p === j || /hw-placa|hw-malla/.test(p.e)) continue;
                const lluny = Math.hypot(Math.max(p.x0 - cx, 0, cx - p.x1), Math.max(p.y0 - cy, 0, cy - p.y1));
                assert.ok(lluny >= r + 1, `${t.nom}: ${p.e} a ${Math.round(lluny - r)}`);
            }
        }
    }
});

test('un dit que cau just al costat d\'un giratori petit també el toca; una mica més enllà, no', () => {
    const petit = { left: 100, top: 100, width: 17, height: 17 }, gran = { left: 300, top: 100, width: 80, height: 80 };
    assert.equal(aprop([petit, gran], 108, 108), 0);
    assert.equal(aprop([petit, gran], 126, 110), 0, 'a 17 píxels del centre');
    assert.equal(aprop([petit, gran], 140, 110), -1);
    assert.equal(aprop([petit, gran], 296, 140), -1, 'un de gran no creix: ja s\'encerta');
    assert.equal(aprop([petit, { ...petit, left: 124 }], 123, 108), 1, 'entre dos, el més proper');
    assert.equal(aprop([{ left: 0, top: 0, width: 0, height: 0 }], 4, 4), -1, 'el que no es veu no es toca');
});

test('en una pantalla petita, els botons grossos creixen fins on hi ha lloc, sense trepitjar ningú', () => {
    const boto = { x0: 90, y0: 90, x1: 110, y1: 110 }, toca = (r, p) => Math.min(r.x + r.w / 2, p.x1) - Math.max(r.x - r.w / 2, p.x0) > 0 && Math.min(r.y + r.h / 2, p.y1) - Math.max(r.y - r.h / 2, p.y0) > 0;
    const sol = creix(boto, [], 200, 200);
    assert.ok(sol.w === sol.h && sol.w >= 44 && sol.x === 100 && sol.y === 100, 'amb tot l\'espai, rodó i al seu lloc');
    // Amb un veí a dalt i un a sota: més ample que alt, i sense tocar-los
    const veins = [{ x0: 60, x1: 140, y0: 60, y1: 84 }, { x0: 60, x1: 140, y0: 116, y1: 140 }], r = creix(boto, veins, 200, 200);
    assert.ok(r.h > 20 && r.w >= r.h * 1.4, JSON.stringify(r));
    assert.ok(veins.every(v => !toca(r, v)));
    // Tancat pels quatre costats, es queda com era; i un que ja és gros no es toca
    assert.equal(creix(boto, [...veins, { x0: 70, x1: 88, y0: 80, y1: 120 }, { x0: 112, x1: 130, y0: 80, y1: 120 }].map(v => ({ ...v, y0: v.y0 === 60 ? 60 : v.y0, y1: v.y1 === 84 ? 88 : v.y1 })).map(v => v.y0 === 116 ? { ...v, y0: 112 } : v), 200, 200), null);
    assert.equal(creix({ x0: 0, y0: 0, x1: 60, y1: 60 }, [], 200, 200), null);
});

test('les fletxes del crossfader: s\'encén la del plat on anirà la mescla; mentre mescla, l\'altra la deixa', () => {
    const { fets, motor, mans } = banc();
    let cap = -1, mescla = false;
    motor.vaCap = () => cap; motor.mesclant = () => mescla;
    assert.deepEqual([0, 1].map(d => mans.llum('ara', d)), [1, 1], 'en silenci, totes dues conviden');
    cap = 1;
    assert.deepEqual([0, 1].map(d => mans.llum('ara', d)), [0, 1]);
    mans.prem('ara', 1, undefined, true); mans.prem('ara', 1, undefined, false);
    assert.deepEqual(fets.splice(0).map(f => f[0]), ['automix'], 'un toc, una mescla');
    mescla = true;
    mans.prem('ara', 1, undefined, true); mans.prem('ara', 1, undefined, false);
    assert.deepEqual(fets.splice(0), [], 'la que ja corre no la talla');
    assert.equal(mans.llum('ara', 0), 0);
    mans.prem('ara', 0, undefined, true);
    assert.deepEqual(fets.map(f => f[0]), ['automix'], 'STOP');
});

test('els MIX, allargats, creixen fins a la mida d\'un dit i es fan enllà de la vora', () => {
    const r = creix({ x0: 6, y0: 95, x1: 46, y1: 105 }, [{ x0: 70, x1: 200, y0: 85, y1: 115 }], 260, 200, { alts: 34, amples: [64, 56, 48, 40], dx: [0, 2, 4, 6, 8] });
    assert.ok(r.h === 34 && r.w >= 48 && r.x - r.w / 2 >= 3 && r.x + r.w / 2 <= 68, JSON.stringify(r));
});

test('un rètol no queda mai a mig tapar per un botó que ha crescut: es fa a un costat o s\'amaga', () => {
    const mogut = { x0: 0, x1: 100, y0: 20, y1: 60, mogut: true };
    for (const m of [6, 11]) {
        assert.equal(colloca([retol(50, 58, m)], [[0]], [mogut], 100, 66)[0], null, 'mida ' + m);
        const [r] = colloca([retol(50, 90, m)], [[0]], [mogut], 100, 120);
        assert.ok(r, 'lluny, hi és');
    }
});

test('PRECÍS / CLUB / FESTIVAL: un mando a cada taula, amb les tres paraules a dins i sempre encès', () => {
    for (const t of TAULES) {
        const [b] = htmlTaula(t).match(/<button[^>]*data-hw="energia"[\s\S]*?<\/button>/);
        assert.equal((b.match(/<b\b/g) || []).length, 3, t.nom);
    }
    const { fets, mans } = banc();
    mans.prem('energia', null, undefined, true); mans.prem('energia', null, undefined, false);
    assert.deepEqual(fets, [['energia']], 'un toc, un pas');
    assert.equal(mans.llum('energia', null), 1);
});

test('si un botó que ha crescut tapa un rètol d\'una columna, els altres de la columna hi segueixen sent', () => {
    const mogut = { x0: 0, x1: 100, y0: 84, y1: 116, mogut: true };
    const r = colloca([20, 50, 100].map(y => retol(50, y, 7)), [[0, 1, 2]], [mogut], 100, 118);
    assert.ok(r[0] && r[1]); assert.equal(r[2], null);
});

test('sampler: el pad es deixa encara que canviï de mode o de taula', () => {
    const { mans, fets } = banc();
    mans.prem('mode', 1, 'mostra', true);
    mans.prem('pad', 1, '7', true);
    mans.prem('pad', 1, '3', true);
    mans.prem('mode', 1, 'cue', true);
    mans.prem('pad', 1, '7', false);
    mans.deixa();
    assert.deepEqual(fets, [ [7, true, 'ui-1-7'], [3, true, 'ui-1-3'], [7, false, 'ui-1-7'], [3, false, 'ui-1-3'] ].map(v => ['mostra', v]));
});

test('la Party Mix III té tres maneres de posar-se, amb les mateixes peces i en el mateix ordre', () => {
    const t = taulaDe('party3'), net = h => h.replace(/style="[^"]*"/g, '').replace(/(class="hw-t[^"]*?) (?:esq|dreta)\b/g, '$1').replace(/ +/g, ' ').replace(/ "/g, '"');
    assert.deepEqual([[1164, 670], [828, 298], [374, 712], [752, 840], [1900, 900]].map(([w, h]) => formaDe(t, w, h)), ['', 'ampla', 'estreta', '', '']);
    assert.equal(formaDe(taulaDe('i300'), 374, 712), '');
    for (const f of [t.ampla, t.estreta]) {
        for (const d of [0, 1]) assert.equal(net(f.fPlat(d)), net(t.fPlat(d)));
        assert.equal(net(f.fMescla()), net(t.fMescla()));
    }
});

test('i en cap no hi ha una peça a sobre d\'una altra, ni fora de la taula', () => {
    const t = taulaDe('party3');
    for (const [nom, f] of [['foto', t], ['ampla', t.ampla], ['estreta', t.estreta]]) for (const [html, [W, H]] of [[t && f.fPlat(0), f.plat], [f.fPlat(1), f.plat], [f.fMescla(), f.mescla]]) {
        const P = [...html.matchAll(/class="(hw-[ervh]) ([^"]*)"[^>]*?--x:([\d.-]+);--y:([\d.-]+);--w:([\d.-]+);--h:([\d.-]+)/g)].filter(m => !/hw-(led|linia)/.test(m[2])).map(([, mena, e, ...n]) => {
            const [x, y, w, h] = n.map(Number), r = mena === 'hw-r', k = /anellblanc/.test(e) ? 1.5 : 1;
            return { e, r: r ? w / 2 * k : 0, x: r ? x : mena === 'hw-v' ? x : x + w / 2, y: r || mena === 'hw-h' ? y : y + h / 2, w: r ? w * k : w, h: r ? w * k : h };
        });
        for (const p of P) assert.ok(p.x - p.w / 2 >= -1 && p.x + p.w / 2 <= W + 1 && p.y - p.h / 2 >= -1 && p.y + p.h / 2 <= H + 1, `${nom}: ${p.e} surt`);
        P.forEach((a, i) => P.slice(i + 1).forEach(b => {
            const lx = Math.abs(a.x - b.x) - (a.w + b.w) / 2, ly = Math.abs(a.y - b.y) - (a.h + b.h) / 2, cx = Math.max(0, Math.abs(a.x - b.x) - (a.r ? b.w : a.w) / 2), cy = Math.max(0, Math.abs(a.y - b.y) - (a.r ? b.h : a.h) / 2);
            const lluny = a.r && b.r ? Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r : a.r || b.r ? Math.hypot(cx, cy) - (a.r || b.r) : Math.max(lx, ly);
            assert.ok(lluny >= -.5, `${nom}: ${a.e} (${a.x},${a.y}) i ${b.e} (${b.x},${b.y}): ${lluny.toFixed(1)}`);
        }));
    }
});
