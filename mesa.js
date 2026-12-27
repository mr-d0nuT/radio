/*
 * MESA — la Traktor Kontrol S2 MK3 mou els plats
 *
 * Aquesta mesa no parla MIDI: envia el seu estat per HID. L'informe 0x01 porta els
 * botons, les rodes i els giratoris; el 0x02, els lliscadors i potenciòmetres
 * (12 bits). Els llums són un sol informe, el 0x80. Aquí es tradueixen a les
 * mateixes ordres que la pantalla (dj-motor.js), i l'app d'Android (TaulaPlugin)
 * fa de cable. El byte 0 és sempre el número de l'informe.
 */
(function (root) {
    'use strict';

    // nom → [byte, màscara]
    const BOTONS = {
        'a.reves': [1, 0x01], 'a.flx': [1, 0x02], 'a.mes': [1, 0x04], 'a.llista': [1, 0x08], 'a.grid': [1, 0x10], 'a.shift': [1, 0x20], 'a.hotcues': [1, 0x40], 'a.samples': [1, 0x80],
        'a.sync': [2, 0x01], 'a.key': [2, 0x02], 'a.cue': [2, 0x04], 'a.play': [2, 0x08], 'a.pad1': [2, 0x10], 'a.pad2': [2, 0x20], 'a.pad3': [2, 0x40], 'a.pad4': [2, 0x80],
        'a.pad5': [3, 0x01], 'a.pad6': [3, 0x02], 'a.pad7': [3, 0x04], 'a.pad8': [3, 0x08],
        'fx1': [3, 0x10], 'fx2': [3, 0x20], 'fx3': [3, 0x40], 'fx4': [3, 0x80], 'a.pfl': [4, 0x01], 'b.pfl': [4, 0x02],
        'b.reves': [4, 0x04], 'b.flx': [4, 0x08], 'b.mes': [4, 0x10], 'b.llista': [4, 0x20], 'b.grid': [4, 0x40], 'b.shift': [4, 0x80], 'b.hotcues': [5, 0x01], 'b.samples': [5, 0x02],
        'b.sync': [5, 0x04], 'b.key': [5, 0x08], 'b.cue': [5, 0x10], 'b.play': [5, 0x20], 'b.pad1': [5, 0x40], 'b.pad2': [5, 0x80],
        'b.pad3': [6, 0x01], 'b.pad4': [6, 0x02], 'b.pad5': [6, 0x04], 'b.pad6': [6, 0x08], 'b.pad7': [6, 0x10], 'b.pad8': [6, 0x20], 'quant': [6, 0x40], 'micro': [6, 0x80],
        'a.tria': [7, 0x01], 'a.salta': [7, 0x02], 'a.bucle': [7, 0x04], 'b.tria': [7, 0x08], 'b.salta': [7, 0x10], 'b.bucle': [7, 0x20],
        'a.ma': [8, 0x40], 'b.ma': [8, 0x80],
    };
    // Giratoris sense topall: quatre bits que donen la volta. nom → [byte, desplaçament]
    const GIRATORIS = { 'a.tria': [9, 0], 'a.salta': [9, 4], 'a.bucle': [10, 0], 'b.tria': [10, 4], 'b.salta': [11, 0], 'b.bucle': [11, 4] };
    const RODES = [12, 16];                          // 10 bits de posició i 22 de rellotge
    const PASSOS_VOLTA = 600, VOLTA = 1.8;           // 1,8 s de cançó per volta, com un vinil a 33⅓
    const MANDOS = {
        'a.tempo': 0x01, 'a.vol': 0x03, 'creuat': 0x05, 'b.vol': 0x07, 'b.tempo': 0x09,
        'a.pre': 0x0B, 'a.alt': 0x0D, 'a.mig': 0x0F, 'a.baix': 0x11, 'a.fx': 0x13, 'cascosMescla': 0x19, 'cascosVol': 0x1B,
        'b.pre': 0x1D, 'b.alt': 0x1F, 'b.mig': 0x21, 'b.baix': 0x23, 'b.fx': 0x25,
    };
    const LLUMS = {
        'a.reves': 0x01, 'a.flx': 0x02, 'a.mes': 0x03, 'a.llista': 0x04, 'a.grid': 0x05, 'a.shift': 0x06, 'a.hotcues': 0x07, 'a.samples': 0x08, 'a.sync': 0x09, 'a.key': 0x0A, 'a.cue': 0x0B, 'a.play': 0x0C, 'a.pad': 0x0D,
        fx: 0x16, 'a.pfl': 0x1A, 'b.pfl': 0x1B, 'a.vu': 0x1C, 'b.vu': 0x22,
        'b.reves': 0x28, 'b.flx': 0x29, 'b.mes': 0x2A, 'b.llista': 0x2B, 'b.grid': 0x2C, 'b.shift': 0x2D, 'b.hotcues': 0x2E, 'b.samples': 0x2F, 'b.sync': 0x30, 'b.key': 0x31, 'b.cue': 0x32, 'b.play': 0x33, 'b.pad': 0x34,
        quant: 0x3C, micro: 0x3D,
    };
    const LLARG_LLUMS = 62, FLUIX = 0x7C, FORT = 0x7E, APAGAT = 0;
    const PAD_FOSC = 0x02;
    // Un color per a cada punt, com a la pantalla: verd, ambre, lila, rosa, blau, vermell, cian, taronja
    const COLOR_PADS = [0x1E, 0x12, 0x32, 0x3A, 0x2E, 0x06, 0x26, 0x0E];
    const BUCLES = [1, 2, 4, 8], SALTS = [-4, -1, 1, 4];

    /**
     * `fes(ordre, valor)` i `valor(ordre)`: el motor. `llista(que, valor)`: 'mou', 'posa', 'obre'.
     * `sona(d)`: si el plat gira sol. `estat()`: el que han de dir els llums.
     */
    function creaS2({ fes, valor = () => null, llista = () => {}, sona = () => false, onControl = () => {} }) {
        let abans = null, roda = [null, null], invertit = false;
        const sampler = new Set(), giratori = {}, ma = [false, false], shift = [false, false], mode = [0, 0], fx = [0, 0];
        const enviat = {}, cru = {}, enganxat = {};
        const D = nom => (nom[0] === 'b' ? 1 : 0), L = d => 'ab'[d];

        function boto(nom, on) {
            const [qui, que] = nom.includes('.') ? nom.split('.') : ['', nom], d = qui === 'b' ? 1 : 0, p = L(d) + '.', s = shift[d];
            onControl(nom, on ? 1 : 0);
            if (que === 'shift') { shift[d] = on; return; }
            if (que === 'ma') { ma[d] = on; fes(p + 'ma', on); return; }
            if (que === 'cue') { if (s && on) fes(p + 'ves', 0); else if (!s || !on) fes(p + 'cueMesa', on); return; }
            if (que === 'reves') { fes(p + 'reves', on); return; }
            const pad = /^pad(\d)$/.exec(que);
            if (pad && !on && sampler.delete(nom)) fes('mostra', [Number(pad[1]) - 1, false, nom]);
            if (!on) return;
            if (pad) {
                const i = Number(pad[1]) - 1;
                if (mode[d] === 0) fes(p + (s ? 'treuPunt' : 'punt'), i);
                else if (mode[d] === 1) { sampler.add(nom); fes('mostra', [i, true, nom]); }
                else if (i < 4) fes(p + 'bucle', BUCLES[i]); else fes(p + 'salt', SALTS[i - 4]);
                return;
            }
            switch (que) {
            case 'play': fes(p + (s ? 'frena' : 'play')); break;
            case 'sync': if (s) fes(p + 'pitch', 0); else fes(p + 'magic'); break;
            case 'hotcues': mode[d] = 0; break;
            case 'samples': mode[d] = mode[d] === 1 || s ? 2 : 1; break;
            case 'flx': fes(p + 'slip'); break;
            case 'grid': fes(p + 'tap'); break;
            case 'pfl': fes(p + 'cascos'); break;
            case 'bucle': fes(p + 'bucleOn'); break;
            case 'salta': fes(p + 'stop'); break;
            case 'tria': llista('posa', d); break;
            case 'llista': llista('obre', d); break;
            case 'quant': fes('quantitza'); break;
            case 'fx1': fx[0] = fx[1] = 0; deixaFx(); break;
            case 'fx2': fx[0] = fx[1] = 1; deixaFx(); break;
            case 'fx3': fes('auto'); break;
            case 'fx4': fes('automix'); break;
            }
        }
        // En canviar què mou el botó FILTER, ha de tornar a passar pel valor d'ara
        const deixaFx = () => { for (const k of ['a.fx', 'b.fx']) enganxat[k] = false; };

        function gira(nom, passos) {
            const [q, que] = nom.split('.'), d = q === 'b' ? 1 : 0;
            onControl(nom + ' gir', passos);
            if (que === 'tria') llista('mou', shift[d] ? passos * 10 : passos);
            else if (que === 'bucle') fes(q + '.midaBucle', passos);
            else fes(q + '.salt', passos * (shift[d] ? 4 : 1));
        }

        function curt(b) {
            // El primer cop els giratoris i les rodes només diuen on són; els botons, si estan premuts
            for (const [nom, [i, m]] of Object.entries(BOTONS)) {
                const ara = Boolean(b[i] & m);
                if (ara !== Boolean(abans && abans[i] & m)) boto(nom, ara);
            }
            for (const [nom, [i, desp]] of Object.entries(GIRATORIS)) {
                const v = b[i] >> desp & 15, a = giratori[nom];
                giratori[nom] = v;
                if (a === undefined || a === v) continue;
                gira(nom, ((v - a + 24) % 16) - 8);
            }
            RODES.forEach((i, d) => {
                const v = (b[i] | b[i + 1] << 8) & 0x3FF, a = roda[d];
                roda[d] = v;
                if (a === null || a === v) return;
                const passos = ((v - a + 1536) % 1024) - 512, s = passos / PASSOS_VOLTA * VOLTA;
                onControl(L(d) + '.roda', passos);
                if (ma[d]) fes(L(d) + '.gir', s);                          // a sobre: scratch
                else if (sona(d)) fes(L(d) + '.empeny', s * .12);          // de costat, sonant: un copet
                else fes(L(d) + '.empeny', s * (shift[d] ? 8 : 1));        // aturat: buscar el lloc
            });
            abans = b.slice();
        }

        /** L'ordre i el valor de cada mando, tal com els vol el motor. */
        function destiDe(nom, x) {
            const [q, que] = nom.split('.');
            if (que === 'tempo') { const v = Math.abs(x - .5) < .008 ? .5 : x; return [q + '.pitch', (invertit ? v - .5 : .5 - v) * 2]; }
            if (que === 'fx') return [q + (fx[D(nom)] ? '.eco' : '.filtre'), x];
            return [nom, x];
        }

        function llarg(b) {
            for (const [nom, i] of Object.entries(MANDOS)) {
                if (i + 1 >= b.length) continue;
                const v = b[i] | b[i + 1] << 8;
                if (cru[nom] === v) continue;
                const primer = cru[nom] === undefined;
                if (!primer && Math.abs(cru[nom] - v) < 3 && v > 8 && v < 4087) continue;   // tremolor del sensor
                cru[nom] = v;
                const [ordre, x] = destiDe(nom, Math.min(1, v / 4095)), ara = valor(ordre), dit = enviat[ordre];
                onControl(nom, v);
                // Endollada a mitja festa: que la velocitat del que sona no faci un salt
                if (primer && nom.endsWith('tempo') && sona(D(nom)) && ara !== null) { enganxat[nom] = false; enviat[ordre] = { v: ara, x }; continue; }
                // Si la pantalla, MAGIC o l'automix l'han mogut, el mando no fa cap salt: torna
                // a manar quan passa pel valor que hi ha
                if (!primer && ara !== null) {
                    if (dit === undefined || Math.abs(ara - dit.v) > .004) enganxat[nom] = false;
                    if (enganxat[nom] === false) {
                        const era = dit && dit.x !== undefined ? dit.x : x, prop = Math.abs(x - ara) < .03, creua = (era - ara) * (x - ara) <= 0;
                        enviat[ordre] = { v: ara, x };
                        if (!prop && !creua) continue;
                        enganxat[nom] = true;
                    }
                }
                fes(ordre, x);
                enviat[ordre] = { v: valor(ordre) ?? x, x };
            }
        }

        return {
            /** Un informe tal com surt del cable. */
            entra(b) { if (b[0] === 1 && b.length >= 20) curt(b); else if (b[0] === 2 && b.length >= 3) llarg(b); },
            /** S'ha desendollat: res no es queda premut, i en tornar es comença de nou. */
            deixa() {
                for (const [nom, [i, m]] of Object.entries(BOTONS)) if (abans && abans[i] & m) boto(nom, false);
                abans = null; roda = [null, null];
                for (const o of [giratori, cru, enviat, enganxat]) for (const k of Object.keys(o)) delete o[k];
            },
            inverteix(si) { invertit = si; delete cru['a.tempo']; delete cru['b.tempo']; },
            /** Els llums. `e`: { plats: [{ toca, alCue, quadrat, slip, punts, bucle, cascos, nivell, carregada }], auto, mescla, quantitza } */
            llums(e) {
                const o = new Uint8Array(LLARG_LLUMS);
                o[0] = 0x80;
                const posa = (nom, si) => { o[LLUMS[nom]] = si ? FORT : FLUIX; };
                e.plats.forEach((x, d) => {
                    const p = L(d) + '.';
                    posa(p + 'play', x.toca); posa(p + 'cue', x.alCue); posa(p + 'sync', x.quadrat); posa(p + 'flx', x.slip); posa(p + 'pfl', x.cascos);
                    posa(p + 'shift', shift[d]); posa(p + 'reves', x.reves); posa(p + 'grid', false); posa(p + 'llista', false);
                    posa(p + 'hotcues', mode[d] === 0); posa(p + 'samples', mode[d] !== 0);
                    o[LLUMS[p + 'key']] = o[LLUMS[p + 'mes']] = APAGAT;      // aquests dos no fan res
                    for (let i = 0; i < 8; i++) {
                        o[LLUMS[p + 'pad'] + i] = mode[d] === 0
                            ? (x.punts[i] !== null && x.punts[i] !== undefined ? COLOR_PADS[i] : x.carregada ? FLUIX : PAD_FOSC)
                            : mode[d] === 1 ? COLOR_PADS[i] : !x.carregada ? PAD_FOSC : i < 4 ? (x.bucle === BUCLES[i] ? 0x1E : 0x2C) : 0x10;
                    }
                    for (let i = 0; i < 6; i++) o[LLUMS[p + 'vu'] + i] = x.nivell > [.05, .15, .3, .5, .7, .97][i] ? FORT : APAGAT;
                });
                [fx[0] === 0, fx[0] === 1, e.auto, e.mescla].forEach((si, i) => { o[LLUMS.fx + i] = si ? FORT : FLUIX; });
                posa('quant', e.quantitza);
                o[LLUMS.micro] = APAGAT;
                return o;
            },
        };
    }

    // ---------------------------------------------------------------- cable
    /** El que arriba pel port: uns quants informes seguits, cadascun amb la seva llargada al davant. */
    function separa(dades) {
        const b = new Uint8Array(dades), surt = [];
        for (let i = 0; i < b.length;) { const n = b[i]; if (!n || i + 1 + n > b.length) break; surt.push(b.slice(i + 1, i + 1 + n)); i += 1 + n; }
        return surt;
    }

    /**
     * Uneix la mesa (per l'app d'Android) amb la pantalla de DJ. `plugin`: Capacitor.Plugins.Taula.
     * `estat()`: el dels llums. `onEstat({ estat, nom, canals })`: per dir-ho a la pantalla.
     */
    function connecta({ plugin, finestra = root, fes, valor, llista, sona, estat, onEstat = () => {}, onEntra = () => {} }) {
        let port = null, darrers = '', clau = '', viva = false, temps = null;
        const info = { estat: 'cap', nom: '', canals: 0, detall: '', control: '', informes: [] };
        const s2 = creaS2({
            fes, valor, llista, sona,
            onControl: (nom, v) => { info.control = nom + ' ' + v; },
        });
        const apunta = b => {                             // el rastre, per si cal ajustar res amb la mesa al davant
            const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
            if (h === darrers) return;
            darrers = h;
            info.informes.push(h);
            if (info.informes.length > 80) info.informes.shift();
        };
        const canvia = x => { Object.assign(info, x); onEstat(info); };

        function encen() {
            if (!port || !viva) return;
            const o = s2.llums(estat()), k = o.join();
            if (k === clau) return;
            clau = k;
            port.postMessage(o.buffer);
        }

        finestra.addEventListener('message', e => {
            if (e.data !== 'taula' || e.source || !e.ports || !e.ports[0]) return;   // amb `source`, ve d'una altra pàgina, no de l'app
            port = e.ports[0];
            port.onmessage = m => { for (const b of separa(m.data)) { apunta(b); s2.entra(b); } };
        });
        plugin.addListener('taula', e => {
            const era = viva;
            viva = e.estat === 'connectada';
            clau = '';
            canvia({ estat: e.estat, nom: e.nom || info.nom, canals: e.canals || 0, detall: e.detall || '' });
            clearInterval(temps);
            if (viva) temps = setInterval(encen, 40); else s2.deixa();
            if (viva !== era) onEntra(viva);
        });
        plugin.comenca().catch(() => {});
        return {
            info, inverteix: s2.inverteix,
            /** Quatre canals: sala i cascos. Torna si la mesa els ha acceptat. */
            so: async hz => { try { const r = await plugin.so({ hz }); canvia({ detall: r.detall || '' }); return Boolean(r.ok); } catch (e) { canvia({ detall: String(e && e.message || e) }); return false; } },
            soFora: () => plugin.soFora().catch(() => {}),
            bloc: b => { if (port) port.postMessage(b); },
        };
    }

    const api = { creaS2, connecta, separa, BOTONS, GIRATORIS, MANDOS, LLUMS, LLARG_LLUMS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.Mesa = api;
})(typeof window !== 'undefined' ? window : globalThis);
