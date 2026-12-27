// La Traktor S2 MK3: dels bytes que envia als plats, i dels plats als seus llums.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { creaS2, separa, connecta, BOTONS, GIRATORIS, MANDOS, LLUMS } = createRequire(import.meta.url)('../mesa.js');

function mesa({ valors = {}, sona = false } = {}) {
    const dit = [], c = Object.assign(new Uint8Array(20), { 0: 1 }), l = Object.assign(new Uint8Array(39), { 0: 2 });
    const s2 = creaS2({ fes: (o, v) => { dit.push(v === undefined ? o : `${o}=${typeof v === 'number' ? +v.toFixed(3) : v}`); if (typeof v === 'number') valors[o] = v; }, valor: o => valors[o] ?? null, llista: (q, v) => dit.push(`llista.${q}=${v}`), sona: () => sona });
    s2.entra(c);
    const treu = () => dit.splice(0);
    return {
        s2, treu, valors,
        prem(nom, on = true) { const [i, m] = BOTONS[nom]; c[i] = on ? c[i] | m : c[i] & ~m; s2.entra(c.slice()); return treu(); },
        toca(nom) { const a = this.prem(nom); return a.concat(this.prem(nom, false)); },
        gira(nom, v) { const [i, d] = GIRATORIS[nom]; c[i] = c[i] & ~(15 << d) | (v & 15) << d; s2.entra(c.slice()); return treu(); },
        roda(d, tic, rellotge = 0) { const v = ((rellotge << 10) | (tic & 1023)) >>> 0, i = d ? 16 : 12; for (let k = 0; k < 4; k++) c[i + k] = v >>> 8 * k; s2.entra(c.slice()); return treu(); },
        mou(nom, v) { const i = MANDOS[nom]; l[i] = v & 255; l[i + 1] = v >> 8; s2.entra(l.slice()); return treu(); },
    };
}

test('cada botó té el seu bit, i cap n\'és compartit', () => {
    const bits = Object.values(BOTONS).map(b => b.join());
    assert.equal(new Set(bits).size, bits.length);
    const llocs = Object.values(MANDOS);
    assert.equal(new Set(llocs).size, llocs.length);
    assert.ok(llocs.every(i => i % 2 === 1 && i + 1 < 39));
});

test('els botons de cada plat fan el que diuen, un sol cop per premuda', () => {
    const m = mesa();
    assert.deepEqual(m.toca('a.play'), ['a.play']);
    assert.deepEqual(m.toca('b.play'), ['b.play']);
    assert.deepEqual(m.toca('b.sync'), ['b.magic']);
    assert.deepEqual(m.toca('a.cue'), ['a.cueMesa=true', 'a.cueMesa=false']);
    assert.deepEqual(m.toca('b.reves'), ['b.reves=true', 'b.reves=false']);
    assert.deepEqual(m.toca('a.pfl'), ['a.cascos']);
    assert.deepEqual(m.toca('fx4'), ['automix']);
    assert.deepEqual(m.toca('b.tria'), ['llista.posa=1']);
    assert.deepEqual(m.toca('a.key').concat(m.toca('micro')), []);
});

test('dos botons alhora no es trepitgen', () => {
    const m = mesa();
    m.prem('a.play');
    assert.deepEqual(m.prem('b.pad3'), ['b.punt=2']);
    assert.deepEqual(m.prem('a.play', false), []);
});

test('els pads: punts, esborrar amb SHIFT, i bucles i salts amb SAMPLES', () => {
    const m = mesa();
    assert.deepEqual([1, 8].flatMap(i => m.toca('a.pad' + i)), ['a.punt=0', 'a.punt=7']);
    m.prem('a.shift');
    assert.deepEqual(m.toca('a.pad2'), ['a.treuPunt=1']);
    assert.deepEqual(m.toca('b.pad2'), ['b.punt=1'], 'el SHIFT d\'un plat no toca l\'altre');
    m.prem('a.shift', false);
    m.toca('a.samples');
    assert.deepEqual(m.prem('a.pad1'), ['mostra=0,true,a.pad1']);
    m.toca('a.samples');
    assert.deepEqual(m.prem('a.pad1', false), ['mostra=0,false,a.pad1']);
    assert.deepEqual([1, 4, 5, 8].flatMap(i => m.toca('a.pad' + i)), ['a.bucle=1', 'a.bucle=8', 'a.salt=-4', 'a.salt=4']);
});

test('els giratoris: el primer cop no mouen res, i donen la volta sense saltar', () => {
    const m = mesa();
    assert.deepEqual(m.gira('a.tria', 1), ['llista.mou=1']);
    assert.deepEqual(m.gira('a.tria', 15), ['llista.mou=-2']);
    assert.deepEqual(m.gira('a.tria', 0), ['llista.mou=1']);
    assert.deepEqual(m.gira('b.bucle', 1), ['b.midaBucle=1']);
    assert.deepEqual(m.gira('b.salta', 15), ['b.salt=-1']);
    const nova = []; const s2 = creaS2({ fes: o => nova.push(o), llista: o => nova.push(o) });
    s2.entra(Object.assign(new Uint8Array(20), { 0: 1, 9: 0x7A, 12: 200 }));
    assert.deepEqual(nova, [], 'el primer informe només diu on és cada cosa');
});

test('la roda: a sobre fa scratch, de costat un copet, i no salta en donar la volta', () => {
    const m = mesa({ sona: true });
    assert.deepEqual(m.prem('a.ma'), ['a.ma=true']);
    assert.deepEqual(m.roda(0, 100), ['a.gir=0.3'], '100 passos de 600 són un sisè de volta');
    m.roda(0, 1020 - 500); m.roda(0, 1020);
    assert.deepEqual(m.roda(0, 1028), ['a.gir=0.024']);
    assert.deepEqual(m.roda(0, 1020), ['a.gir=-0.024']);
    m.prem('a.ma', false);
    assert.deepEqual(m.roda(0, 1030), ['a.empeny=0.004']);
    assert.deepEqual(m.roda(0, 1030, 99999), [], 'el rellotge corre sol: no és moure la roda');
    assert.deepEqual(m.roda(1, 50), ['b.empeny=0.018']);
});

test('els mandos van de punta a punta', () => {
    const m = mesa();
    assert.ok(m.mou('creuat', 4095).includes('creuat=1'));
    assert.deepEqual(m.mou('creuat', 0), ['creuat=0']);
    assert.deepEqual(m.mou('b.vol', 2048), ['b.vol=0.5']);
    assert.deepEqual(m.mou('b.vol', 2049), [], 'el tremolor del sensor no compta');
    assert.deepEqual(m.mou('a.tempo', 4095), ['a.pitch=-1'], 'amunt, més lent; avall, més ràpid');
    assert.deepEqual(m.mou('a.tempo', 2060), ['a.pitch=0'], 'el mig és el mig encara que no sigui exacte');
    m.s2.inverteix(true);
    assert.ok(m.mou('a.tempo', 4095).includes('a.pitch=1'));
});

test('el FILTER mou el filtre o l\'eco, segons el botó FX', () => {
    const m = mesa();
    assert.ok(m.mou('a.fx', 1000).includes('a.filtre=0.244'));
    m.toca('fx2');
    m.valors['a.eco'] = 0;
    assert.deepEqual(m.mou('a.fx', 1200), [], 'no hi ha salt en canviar');
    m.mou('a.fx', 60);
    assert.deepEqual(m.mou('a.fx', 2000), ['a.eco=0.488']);
});

test('si l\'automix ha mogut el crossfader, el de la mesa no fa cap salt fins que hi passa', () => {
    const m = mesa();
    m.mou('creuat', 100); m.mou('creuat', 200);
    m.valors.creuat = 1;
    assert.deepEqual(m.mou('creuat', 600), []);
    assert.deepEqual(m.mou('creuat', 2000), []);
    assert.deepEqual(m.mou('creuat', 4050), ['creuat=0.989']);
    assert.deepEqual(m.mou('creuat', 3000), ['creuat=0.733'], 'i ja torna a manar');
});

test('els llums: un informe 0x80 de 62 bytes amb cada cosa al seu lloc', () => {
    const m = mesa(), buit = { toca: false, alCue: false, quadrat: false, slip: false, reves: false, cascos: false, nivell: 0, bucle: 0, punts: Array(8).fill(null), carregada: false };
    const e = { plats: [{ ...buit, toca: true, carregada: true, nivell: .4, punts: [1, ...Array(7).fill(null)] }, buit], auto: true, mescla: false, quantitza: true };
    const o = m.s2.llums(e);
    assert.deepEqual([o.length, o[0]], [62, 0x80]);
    assert.deepEqual([o[LLUMS['a.play']], o[LLUMS['b.play']]], [0x7E, 0x7C]);
    assert.deepEqual([o[LLUMS['a.pad']], o[LLUMS['a.pad'] + 1], o[LLUMS['b.pad']]], [0x1E, 0x7C, 0x02]);
    assert.deepEqual([...o.slice(0x1C, 0x22)], [0x7E, 0x7E, 0x7E, 0, 0, 0]);
    assert.equal(o[LLUMS.fx + 2], 0x7E);
});

test('el cable: uns quants informes seguits, i un de tallat no fa mal', async () => {
    assert.deepEqual(separa(new Uint8Array([2, 1, 9, 3, 2, 7, 8, 5, 1]).buffer).map(x => [...x]), [[1, 9], [2, 7, 8]]);
    let oient, avis; const enviat = [], port = { postMessage: b => enviat.push(b) }, dit = [], entra = [];
    const c = connecta({
        plugin: { addListener: (_, f) => { avis = f; }, comenca: async () => {} }, finestra: { addEventListener: (_, f) => { oient = f; } },
        fes: o => dit.push(o), valor: () => null, llista() {}, sona: () => false, onEntra: x => entra.push(x),
        estat: () => ({ plats: [0, 1].map(() => ({ punts: [], nivell: 0 })), auto: false }),
    });
    oient({ data: 'una altra cosa', ports: [{}] });
    oient({ data: 'taula', ports: [port] });
    avis({ estat: 'connectada', nom: 'S2', canals: 4 });
    const r = Object.assign(new Uint8Array(20), { 0: 1, 2: 8 });
    port.onmessage({ data: new Uint8Array([20, ...r]).buffer });
    assert.deepEqual([dit, entra, c.info.canals], [['a.play'], [true], 4]);
    await new Promise(r => setTimeout(r, 100));
    assert.equal(enviat.length, 1, 'els llums només s\'envien si canvien');
    avis({ estat: 'desconnectada' });
    assert.deepEqual(entra, [true, false]);
});

test('desendollar la mesa amb la mà a la roda no deixa el plat clavat', () => {
    const m = mesa();
    m.prem('a.ma'); m.prem('b.cue');
    m.s2.deixa();
    assert.deepEqual(m.treu().sort(), ['a.ma=false', 'b.cueMesa=false']);
    m.s2.entra(Object.assign(new Uint8Array(20), { 0: 1, 9: 0x55, 12: 77 }));
    assert.deepEqual(m.treu(), [], 'en tornar, torna a mirar on és tot');
});

test('endollada amb un plat sonant, la velocitat no fa un salt', () => {
    const m = mesa({ sona: true, valors: { 'a.pitch': 0 } });
    assert.ok(!m.mou('a.tempo', 3500).some(x => x.startsWith('a.pitch')));
    assert.deepEqual(m.mou('a.tempo', 3000), []);
    assert.deepEqual(m.mou('a.tempo', 1900), ['a.pitch=0.072'], 'en passar pel lloc, ja mana');
});
