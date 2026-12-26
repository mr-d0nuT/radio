/*
 * DJ, EL MOTOR — dos plats, el ritme de cada cançó i la mescla
 *
 * nucliPlats corre dins de l'AudioWorklet: té les dues cançons senceres i en llegeix
 * cada mostra. Per això els bucles no es noten, el disc es pot girar amb la mà i
 * MAGIC quadra els cops exactes. analitza troba el ritme. creaMotor hi posa la taula:
 * guany, tres bandes, filtre, eco, volum i crossfader.
 *
 * Tot es mou amb ordres (fes('a.play'), fes('creuat', .5)): la pantalla i, més
 * endavant, una mesa connectada en diuen les mateixes.
 */
(function (root) {
    'use strict';

    // ------------------------------------------------------------------ nucli
    /** Sense res de fora: el seu text s'envia tal qual a l'AudioWorklet. */
    function nucliPlats() {
        const FOS = 256;                                  // mostres de fosa en cada salt
        const nou = () => ({
            canals: null, len: 0, pos: 0, v: 0, vel: 1, toca: false, ma: false, obj: 0,
            bpm: 0, primer: 0, bucle: null, ant: 0, fos: 0, fi: false, frena: false,
            empenta: 0, signe: 1, slip: false, ombra: null,
        });
        const frac = x => x - Math.floor(x);

        class Plats {
            constructor(sr) { this.sr = sr; this.p = [nou(), nou()]; }
            per(d) { return this.p[d].bpm ? 60 / this.p[d].bpm * this.sr : 0; }

            ordre(m) {
                const d = this.p[m.d], altre = this.p[1 - m.d];
                switch (m.k) {
                case 'carrega':
                    this.p[m.d] = Object.assign(nou(), { canals: m.canals, len: m.canals[0].length, bpm: m.bpm || 0, primer: m.primer || 0, pos: m.pos || 0, vel: m.vel || 1 });
                    break;
                case 'treu': this.p[m.d] = nou(); break;
                case 'graella': d.bpm = m.bpm; d.primer = m.primer; break;
                case 'toca':
                    if (!d.canals) break;
                    if (m.on && d.pos >= d.len) d.pos = 0;
                    d.toca = m.on; d.frena = Boolean(m.frena); d.fi = false;
                    break;
                case 'ves': this.salta(d, m.pos); d.fi = false; break;
                case 'vel': d.vel = m.v; break;
                case 'ma':
                    if (m.on && !d.ma) d.obj = d.pos;
                    d.ma = m.on;
                    break;
                case 'gir': if (d.ma) d.obj += m.mostres; break;
                case 'empeny': if (d.canals) d.empenta += m.mostres; break;    // un copet al disc
                case 'reves': d.signe = m.on ? -1 : 1; break;
                case 'slip': d.slip = m.on; break;
                case 'salt': if (d.canals) this.salt(d, m.temps * (this.per(m.d) || this.sr / 2)); break;
                case 'bucle': this.bucle(m.d, m.temps, m.a, m.hi); break;
                case 'quadra': if (d.canals) this.quadra(m.d, d, altre, m.max || .16); break;
                }
            }

            /** Uns quants cops endavant o enrere, sense perdre el ritme. El bucle, si n'hi ha, també hi va. */
            salt(d, mostres) {
                if (d.pos + mostres < 0 || d.pos + mostres >= d.len) return;
                if (d.bucle) { d.bucle.a += mostres; d.bucle.b += mostres; }
                this.salta(d, d.pos + mostres);
            }

            /** Salta sense clic: el tros d'abans s'apaga mentre entra el nou. */
            salta(d, pos) { d.ant = d.pos; d.fos = Math.abs(d.v) > .01 ? FOS : 0; d.pos = pos; }

            /** `des`: on comença, si no és al cop on som. `hi`: hi salta ara mateix, sense perdre el pols. */
            bucle(i, temps, des, hi) {
                const d = this.p[i];
                if (!temps) { d.bucle = null; return; }
                if (!d.canals) return;
                const per = this.per(i) || this.sr / 2, llarg = temps * per;
                // Comença al cop on som; si ja n'hi ha un, només canvia de mida
                const a = des !== undefined ? des : d.bucle ? d.bucle.a : d.primer + Math.floor((d.pos - d.primer) / per + .02) * per;
                d.bucle = { a, b: a + llarg, temps };
                if (hi) {
                    if (d.slip && d.toca && d.ombra === null) d.ombra = d.pos;
                    this.salta(d, a + frac((d.pos - d.primer) / per) * per % llarg);
                } else if (d.pos >= d.bucle.b) this.salta(d, a + (d.pos - a) % llarg);
            }

            /** MAGIC: la velocitat de l'altre i el cop a sobre del seu. */
            quadra(i, d, altre, max) {
                if (altre.canals && altre.toca && altre.bpm && d.bpm) {
                    const bpmAltre = altre.bpm * altre.vel;
                    // 70 i 140 van junts: es tria la relació que menys canvia la cançó
                    const r = [1, 2, .5].map(k => ({ k, v: bpmAltre * k / d.bpm })).sort((x, y) => Math.abs(Math.log(x.v)) - Math.abs(Math.log(y.v)))[0];
                    if (Math.abs(r.v - 1) <= max) {
                        d.vel = r.v;
                        const pd = this.per(i), pa = this.per(1 - i);
                        const falta = (1 - frac((altre.pos - altre.primer) / pa)) * pa / altre.vel;   // fins al seu proper cop
                        const vull = frac(-falta * d.vel / pd), tinc = frac((d.pos - d.primer) / pd);
                        let mou = vull - tinc;
                        if (mou > .5) mou -= 1; else if (mou < -.5) mou += 1;
                        this.salta(d, d.pos + mou * pd);
                    }
                }
                d.toca = true; d.frena = false; d.fi = false;
                if (!d.ma && Math.abs(d.v) < .01) d.v = d.vel;       // surt ja al tempo
            }

            mostra(c, len, pos) {
                const i = Math.floor(pos);
                if (i < 1 || i >= len - 2) return 0;
                const f = pos - i, a = c[i - 1], b = c[i], x = c[i + 1], y = c[i + 2];
                return b + .5 * f * (x - a + f * (2 * a - 5 * b + 4 * x - y + f * (3 * (b - x) + y - a)));
            }

            omple(sortides, n) {
                for (let k = 0; k < 2; k++) {
                    const d = this.p[k], out = sortides[k];
                    if (!d.canals || (!d.toca && !d.ma && Math.abs(d.v) < 1e-4 && Math.abs(d.empenta) < 1)) {
                        d.v = d.empenta = 0;
                        for (const c of out) c.fill(0, 0, n);
                        continue;
                    }
                    const E = d.canals[0], D = d.canals[1] || E, sE = out[0], sD = out[1] || null;
                    // FLX: mentre es juga amb la cançó, per sota continua; en deixar-la, hi torna
                    const juga = d.slip && d.toca && (d.ma || d.signe < 0 || Boolean(d.bucle));
                    if (juga && d.ombra === null) d.ombra = d.pos;
                    else if (!juga && d.ombra !== null) { const o = d.ombra; d.ombra = null; if (d.toca && o < d.len) this.salta(d, o); }
                    if (d.ombra !== null) d.ombra += d.vel * n;
                    for (let i = 0; i < n; i++) {
                        const vull = d.ma ? (d.obj - d.pos) / (this.sr * .012) : d.toca ? d.vel * d.signe : 0;
                        d.v += (vull - d.v) * (d.ma ? .02 : !d.toca && d.frena ? .00012 : .006);
                        const tros = d.ma ? 0 : d.empenta * .002;
                        d.empenta -= d.ma ? d.empenta : tros;
                        const g = Math.min(1, Math.abs(d.v + tros) * 12);   // aturat no deixa zumzeig
                        let e = this.mostra(E, d.len, d.pos), r = this.mostra(D, d.len, d.pos);
                        if (d.fos > 0) {
                            const f = d.fos / FOS;
                            e = e * (1 - f) + this.mostra(E, d.len, d.ant) * f;
                            r = r * (1 - f) + this.mostra(D, d.len, d.ant) * f;
                            d.ant += d.v; d.fos--;
                        }
                        if (sD) { sE[i] = e * g; sD[i] = r * g; } else sE[i] = (e + r) * .5 * g;
                        d.pos += d.v + tros;
                        if (d.pos < 0 && d.signe < 0 && !d.ma) d.pos = 0;
                        if (d.bucle && !d.ma && d.v > 0 && d.pos >= d.bucle.b) this.salta(d, d.pos - (d.bucle.b - d.bucle.a));
                    }
                    if (d.pos >= d.len && d.toca && !d.ma) { d.toca = false; d.fi = true; d.v = 0; }
                }
            }

            estat() {
                return this.p.map(d => ({ pos: d.pos, v: d.v, vel: d.vel, toca: d.toca, ma: d.ma, fi: d.fi, bucle: d.bucle && { ...d.bucle } }));
            }
        }
        return Plats;
    }

    const BLOC = 480;                                     // mostres de cada enviament a la mesa: 10 ms
    const CODI_WORKLET = `const Plats=(${nucliPlats})();
registerProcessor('plats',class extends AudioWorkletProcessor{
constructor(){super();this.x=new Plats(sampleRate);this.n=0;this.port.onmessage=e=>{this.x.ordre(e.data);if(e.data.k!=='gir')this.port.postMessage({t:currentTime,p:this.x.estat()})}}
process(_,o){this.x.omple(o,o[0][0].length);if(++this.n%4===0)this.port.postMessage({t:currentTime,p:this.x.estat()});return true}});
registerProcessor('surt4',class extends AudioWorkletProcessor{
constructor(){super();this.nou()}
nou(){this.b=new ArrayBuffer(4+${BLOC}*8);new Uint8Array(this.b)[0]=0x41;this.s=new Int16Array(this.b,4);this.i=0}
process(e){const c=e[0],n=c[0]?c[0].length:128;for(let i=0;i<n;i++){for(let k=0;k<4;k++){const v=c[k]?c[k][i]:0;this.s[this.i++]=v<=-1?-32768:v>=1?32767:v*32767}
if(this.i===${BLOC}*4){this.port.postMessage(this.b,[this.b]);this.nou()}}return true}})`;

    // ---------------------------------------------------------------- anàlisi
    /** Ritme, primer cop, volum i ondes d'una cançó. Sense res de fora: corre en un Worker. */
    function analitza(mono, sr) {
        const FPS = 200, hop = sr / FPS, n = Math.floor(mono.length / hop);
        const baix = new Float32Array(n), mig = new Float32Array(n), alt = new Float32Array(n);
        const kb = 1 - Math.exp(-2 * Math.PI * 150 / sr), ka = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
        let b1 = 0, b2 = 0, a1 = 0;
        for (let f = 0; f < n; f++) {
            const i0 = Math.floor(f * hop), i1 = Math.floor((f + 1) * hop);
            let eb = 0, em = 0, ea = 0;
            for (let i = i0; i < i1; i++) {
                const x = mono[i];
                b1 += (x - b1) * kb; b2 += (b1 - b2) * kb; a1 += (x - a1) * ka;
                const h = x - a1, m = a1 - b2;
                eb += b2 * b2; em += m * m; ea += h * h;
            }
            const q = i1 - i0;
            baix[f] = Math.sqrt(eb / q); mig[f] = Math.sqrt(em / q); alt[f] = Math.sqrt(ea / q);
        }

        // Ondes: cent columnes per segon i tres bandes
        const cols = Math.ceil(n / 2), ondes = new Uint8Array(cols * 3);
        [baix, mig, alt].forEach((e, k) => {
            let max = 1e-6;
            for (const v of e) if (v > max) max = v;
            for (let c = 0; c < cols; c++) ondes[c * 3 + k] = Math.round(255 * Math.max(e[c * 2], e[c * 2 + 1] || 0) / max);
        });

        // Volum dels trossos forts: les dues han de sonar igual
        const forts = [];
        for (let f = 0; f + FPS <= n; f += FPS) {
            let s = 0;
            for (let i = f; i < f + FPS; i++) s += baix[i] ** 2 + mig[i] ** 2 + alt[i] ** 2;
            forts.push(Math.sqrt(s / FPS));
        }
        forts.sort((x, y) => x - y);
        const fort = forts.length ? forts[Math.floor(forts.length * .9)] : 0;
        const guany = fort > 1e-4 ? Math.max(.4, Math.min(2.5, .16 / fort)) : 1;
        const res = { bpm: 0, primer: 0, confianca: 0, guany, ondes };
        if (n < FPS * 6) return res;

        // Els atacs: on puja l'energia. El bombo mana.
        const env = new Float32Array(n);
        const suma = (e, pes) => {
            let mit = 0;
            for (const v of e) mit += v;
            mit = mit / n || 1e-9;
            for (let f = 2; f < n; f++) {
                const p = Math.log1p(8 * e[f] / mit) - Math.log1p(8 * e[f - 2] / mit);
                if (p > 0) env[f] += p * pes;
            }
        };
        suma(baix, 1); suma(mig, .45); suma(alt, .3);
        let m = 0;
        for (let f = 0; f < n; f++) m += env[f];
        m /= n;
        if (m < 1e-6) return res;
        const pla = new Float32Array(n);
        for (let f = 0; f < n; f++) pla[f] = env[f] - m;

        // Tempo aproximat: cada quant es repeteix
        const L0 = Math.floor(FPS * 60 / 190), L1 = Math.ceil(FPS * 60 / 62), ac = new Float32Array(L1 * 4 + 2);
        const llarg = Math.min(n, FPS * 150), des = Math.floor((n - llarg) / 2);
        for (let l = L0 - 1; l < ac.length && l < llarg / 2; l++) {
            let s = 0;
            for (let f = des; f < des + llarg - l; f++) s += pla[f] * pla[f + l];
            ac[l] = s / (llarg - l);
        }
        const pic = l => Math.max(ac[l - 1] || 0, ac[l] || 0, ac[l + 1] || 0);
        // Entre un tempo i el seu doble mana el costum: 93 abans que 187
        const pes = bpm => Math.exp(-.5 * (Math.log2(bpm / 107) / .42) ** 2);
        const nota = [];
        for (let l = L0; l <= L1; l++) nota.push((pic(l) + .6 * pic(l * 2) + .4 * pic(l * 4)) * pes(FPS * 60 / l));
        const candidats = [];
        for (let i = 0; i < nota.length; i++) if (nota[i] > 0 && nota[i] >= (nota[i - 1] ?? 0) && nota[i] >= (nota[i + 1] ?? 0)) candidats.push({ bpm: FPS * 60 / (L0 + i), s: nota[i] });
        candidats.sort((x, y) => y.s - x.s).splice(6);
        if (!candidats.length) return res;

        // Els cops: el bombo i la caixa, per la seva força de debò. Els plats i el
        // baix a contratemps, comprimits com a dalt, s'hi posaven al davant.
        const cop = new Float32Array(n);
        for (const [e, q] of [[baix, 1], [mig, .7]]) {
            const puja = new Float32Array(n);
            for (let f = 2; f < n; f++) puja[f] = Math.max(0, e[f] - e[f - 2]);
            const alts = Array.from(puja).sort((x, y) => x - y), sostre = alts[Math.floor(n * .996)] || 1e-9;
            for (let f = 0; f < n; f++) cop[f] += q * Math.min(1.5, puja[f] / sostre);
        }
        let mc = 0;
        for (const v of cop) mc += v;
        mc /= n;
        // Afinat amb tota la cançó: a quina freqüència els atacs van més junts
        const forca = bpm => {
            let t = 0;
            for (const h of [1, 2, 4]) {
                const w = 2 * Math.PI * bpm / 60 * h / FPS, cw = Math.cos(w), sw = Math.sin(w);
                let c = 1, s = 0, re = 0, im = 0;
                for (let f = 0; f < n; f++) {
                    const e = cop[f] - mc;
                    re += e * c; im += e * s;
                    const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc;
                }
                t += Math.hypot(re, im) / h;
            }
            return t;
        };
        const afina = (centre, ample, pas) => {
            let bo = centre, f = -1;
            for (let x = centre - ample; x <= centre + ample; x += pas) { const t = forca(x); if (t > f) { f = t; bo = x; } }
            return { bpm: bo, f };
        };
        // Repetir-se cada tres mitjos cops no és un tempo: allà no hi ha pols, i es veu a `forca`
        let bpm = candidats.map(x => afina(x.bpm, x.bpm * .02, .1)).sort((x, y) => y.f * pes(y.bpm) - x.f * pes(x.bpm))[0].bpm;
        bpm = afina(bpm, .12, .01).bpm;
        // La música feta amb màquina va a números rodons
        const rodo = Math.round(bpm);
        if (Math.abs(bpm - rodo) < .06 && forca(rodo) > .985 * forca(bpm)) bpm = rodo;

        // On cau el cop
        const per = FPS * 60 / bpm;
        const llegeix = x => { const i = Math.floor(x), q = x - i; return i < 0 || i + 1 >= n ? 0 : cop[i] * (1 - q) + cop[i + 1] * q; };
        const graella = o => { let s = 0; for (let x = o; x < n; x += per) s += llegeix(x) + .5 * (llegeix(x - 1) + llegeix(x + 1)); return s; };
        let o = 0, g = -1;
        for (let x = 0; x < per; x += .5) { const s = graella(x); if (s > g) { g = s; o = x; } }
        let tot = 0;
        for (let x = 0; x < 16; x++) tot += graella(per * x / 16);
        res.bpm = Math.round(bpm * 100) / 100;
        res.primer = o * hop / sr;                          // en segons
        res.confianca = Math.min(1, Math.max(0, (g / (tot / 16) - 1) / 4));
        return res;
    }

    /** En un Worker, perquè la pantalla no s'aturi; si no n'hi ha, aquí mateix. */
    function analitzaApart(mono, sr) {
        return new Promise((ok, no) => {
            let url = '', w;
            try {
                url = URL.createObjectURL(new Blob([`const f=${analitza};onmessage=e=>{const r=f(e.data.mono,e.data.sr);postMessage(r,[r.ondes.buffer])}`], { type: 'text/javascript' }));
                w = new Worker(url);
            } catch { return ok(analitza(mono, sr)); }
            const acaba = () => { w.terminate(); URL.revokeObjectURL(url); };
            w.onmessage = e => { acaba(); ok(e.data); };
            w.onerror = () => { acaba(); no(new Error('anàlisi')); };
            w.postMessage({ mono, sr }, [mono.buffer]);
        });
    }

    // ------------------------------------------------------------------ taula
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    /** Els dos a tope al mig; només un a cada punta. */
    const guanyCreuat = x => [Math.min(1, 2 * (1 - x)), Math.min(1, 2 * x)].map(g => Math.sin(g * Math.PI / 2));
    /** Potenciòmetre d'equalitzador: 0 talla, .5 pla, 1 puja 9 dB. */
    const eqDb = v => (v <= .5 ? (v < .01 ? -60 : -30 * (1 - v * 2) ** 1.4) : (v - .5) * 18);
    /** Un sol botó: a l'esquerra es menja els aguts, a la dreta els greus. */
    const filtreDe = v => {
        const x = (v - .5) * 2;
        if (Math.abs(x) < .04) return { tipus: 'allpass', hz: 1000 };
        return x < 0 ? { tipus: 'lowpass', hz: 18000 * Math.pow(90 / 18000, -x) } : { tipus: 'highpass', hz: 20 * Math.pow(7000 / 20, x) };
    };

    const MAX_PITCH = .16;
    const COPS_MESCLA = 16;
    const nouPlat = () => ({
        canco: null, carregant: false, error: '', bpm: 0, primer: 0, confianca: 0, durada: 0, ondes: null, cue: null, punts: Array(8).fill(null),
        cascos: false, slip: false, reves: false, previ: false, midaBucle: 4, pre: .5, vol: 1, baix: .5, mig: .5, alt: .5, filtre: .5, eco: 0, guany: 1, toc: [],
        fx: [.5, .4, .5], fxPosats: [false, false, false], fxTria: 0, fxTemps: .5, fxPads: [], mates: [false, false, false], entrada: null, rodant: false,
    });

    /** Els temps de l'eco, en cops. */
    const TEMPS_ECO = [.25, .5, .75, 1, 2];
    /** El que fa el botó FILTER de cada canal: 0 filtra; la resta, l'efecte que toqui. */
    const FX_TAULA = ['FILTER', 'ECHO', 'REVERB', 'FLANGER', 'NOISE'];

    const MOSTRES = ['KICK', 'CLAP', 'HAT', 'CRASH', 'HORN', 'LASER', 'SIREN', 'RISER'];
    /** Els vuit sons del sampler, fets aquí mateix: no cal baixar res. */
    function faMostra(i, sr) {
        const seg = [.45, .35, .12, 1.8, .9, .45, 1.6, 2][i], x = new Float32Array(Math.floor(seg * sr)), T = 2 * Math.PI;
        let fase = 0, bx = 0;
        const gira = hz => { fase += hz / sr; return fase; }, soroll = () => Math.random() * 2 - 1, serra = f => 2 * (f - Math.floor(f + .5));
        for (let n = 0; n < x.length; n++) {
            const s = n / sr, cua = Math.min(1, (seg - s) / .02), r = soroll();
            bx += (r - bx) * .35;                         // soroll sense els aguts, i el que en queda
            let v = 0;
            if (i === 0) v = Math.sin(T * gira(48 + 170 * Math.exp(-s * 32))) * Math.exp(-s * 7) * 1.1;
            else if (i === 1) v = (r - bx) * (s < .03 ? Math.exp(-(s % .011) * 260) : Math.exp(-(s - .03) * 16)) * .9;
            else if (i === 2) v = (r - bx) * Math.exp(-s * 48) * .7;
            else if (i === 3) v = (r - bx) * Math.exp(-s * 2.6) * .6;
            else if (i === 4) { const f = gira(311 * (s < .05 ? .8 + s * 4 : 1) * (s > .6 ? 1 - (s - .6) * .5 : 1)); v = (serra(f) + serra(f * 1.26) + serra(f * 1.5)) * .28; }
            else if (i === 5) v = serra(gira(2600 * Math.exp(-s * 9) + 90)) * Math.exp(-s * 4) * .55;
            else if (i === 6) v = Math.sin(T * gira(850 + 420 * Math.sin(T * 2.5 * s))) * .45;
            else v = (r * .5 + serra(gira(110 * Math.pow(12, s / seg))) * .25) * Math.pow(s / seg, 1.6);
            x[n] = Math.max(-1, Math.min(1, v * cua));
        }
        return x;
    }

    /**
     * `ctx`: AudioContext. `llegeix(canco)` torna l'ArrayBuffer. `seguent()` dona la
     * propera cançó per a l'automix. `memoria`: { llegeix(id), desa(id, dades) }.
     */
    function creaMotor({ ctx, llegeix, seguent = () => null, memoria = { llegeix: () => null, desa() {} }, onCanvi = () => {}, analitzaCanco = analitzaApart }) {
        const plats = [nouPlat(), nouPlat()];
        const taula = { creuat: .5, auto: false, volum: 1, quantitza: true, cascosMescla: 0, cascosVol: .7, quatre: false, fx: 0, volMostres: .7 };
        let node = null, peces = [], mestre = null, sostre = null, cascos = null, ultim = { t: 0, p: [0, 1].map(() => ({ pos: 0, v: 0, vel: 1, toca: false, ma: false, fi: false, bucle: null })) };
        let mescla = null, torna = null, provat = -9, rellotge = null, encesa = null;
        const canvi = () => onCanvi();
        const envia = (m, tr) => { if (node) node.port.postMessage(m, tr || []); };
        const suau = (param, v, t = .015) => param.setTargetAtTime(v, ctx.currentTime, t);

        /** Es munta el primer cop, amb un toc de l'usuari. */
        function engega() {
            if (!encesa) encesa = munta().catch(e => { encesa = null; throw e; });
            if (ctx.state !== 'running') ctx.resume().catch(() => {});
            return encesa;
        }

        async function munta() {
            const url = URL.createObjectURL(new Blob([CODI_WORKLET], { type: 'text/javascript' }));
            await ctx.audioWorklet.addModule(url);
            URL.revokeObjectURL(url);
            node = new AudioWorkletNode(ctx, 'plats', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 2] });
            node.port.onmessage = e => rep(e.data);
            mestre = ctx.createGain();
            sostre = ctx.createDynamicsCompressor();   // que dues cançons fortes no rebentin
            Object.entries({ threshold: -4, knee: 3, ratio: 16, attack: .002, release: .12 }).forEach(([k, v]) => { sostre[k].value = v; });
            mestre.connect(sostre).connect(ctx.destination);
            // Cascos: el que es preescolta abans del volum, i el tros de sala que es vulgui
            cascos = { previ: ctx.createGain(), sala: ctx.createGain(), vol: ctx.createGain() };
            cascos.previ.connect(cascos.vol); sostre.connect(cascos.sala).connect(cascos.vol);
            peces = [0, 1].map(d => {
                const g = () => ctx.createGain(), f = (type, frequency, Q) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = frequency; if (Q) x.Q.value = Q; return x; };
                const p = { guany: g(), baix: f('lowshelf', 220), mig: f('peaking', 1000, .7), alt: f('highshelf', 3500), filtre: f('allpass', 1000, 1.1), vol: g(), creuat: g(), eco: g(), retard: ctx.createDelay(2), torna: g(), cascos: g(), agulla: ctx.createAnalyser() };
                p.agulla.fftSize = 512;
                p.torna.gain.value = .55; p.eco.gain.value = 0;
                node.connect(p.guany, d);
                p.guany.connect(p.baix).connect(p.mig).connect(p.alt).connect(p.filtre).connect(p.vol).connect(p.creuat).connect(mestre);
                p.vol.connect(p.agulla);
                p.filtre.connect(p.cascos).connect(cascos.previ);
                p.filtre.connect(p.eco).connect(p.retard).connect(p.torna).connect(p.retard);
                p.retard.connect(p.creuat);
                return p;
            });
            [0, 1].forEach(aplica);
            rellotge = setInterval(batec, 40);
        }

        /** Els efectes que no hi són sempre: es munten el primer cop que es demanen. */
        const EFECTES = {
            reverb(p) {
                const sr = ctx.sampleRate, n = Math.floor(sr * 2.2), b = ctx.createBuffer(2, n, sr), c = ctx.createConvolver();
                for (const k of [0, 1]) { const x = b.getChannelData(k); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
                c.buffer = b;
                const g = ctx.createGain(); g.gain.value = 0;
                p.filtre.connect(g).connect(c).connect(p.creuat);
                return g.gain;
            },
            flanger(p) {
                const g = ctx.createGain(), r = ctx.createDelay(.05), o = ctx.createOscillator(), fons = ctx.createGain(), torna = ctx.createGain();
                g.gain.value = 0; r.delayTime.value = .004; o.frequency.value = .22; fons.gain.value = .003; torna.gain.value = .6;
                o.connect(fons).connect(r.delayTime); o.start();
                p.filtre.connect(g).connect(r).connect(p.creuat);
                r.connect(torna).connect(r);
                return g.gain;
            },
            soroll(p) {
                const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0), s = ctx.createBufferSource(), g = ctx.createGain();
                for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
                p.sorollFiltre = ctx.createBiquadFilter(); p.sorollFiltre.type = 'bandpass'; p.sorollFiltre.Q.value = 1.4;
                s.buffer = b; s.loop = true; s.start(); g.gain.value = 0;
                s.connect(p.sorollFiltre).connect(g).connect(p.creuat);
                return g.gain;
            },
        };
        function efecte(p, nom, v) {
            p.fx = p.fx || {};
            if (!p.fx[nom]) { if (v <= 0) return; p.fx[nom] = EFECTES[nom](p); }
            suau(p.fx[nom], v, .03);
        }

        function aplica(d) {
            const p = peces[d], x = plats[d];
            if (!p) return;
            // El botó FILTER de cada canal pot moure un altre efecte: el que s'hagi triat a la taula
            const puja = taula.fx ? Math.abs(x.filtre - .5) * 2 : 0, posat = i => Math.max(x.fxPosats[i] ? x.fx[i] : 0, taula.fx === i + 1 ? puja : 0, x.fxPads.includes(i) ? .8 : 0);
            const f = filtreDe(x.fxPads.includes(3) ? .22 : x.fxPads.includes(4) ? .74 : taula.fx ? .5 : x.filtre), eco = Math.max(x.eco, posat(0));
            suau(p.guany.gain, x.guany * Math.pow(10, (x.pre - .5) * 24 / 20)); suau(p.cascos.gain, x.cascos ? 1 : 0); suau(p.vol.gain, x.vol * x.vol);
            ['baix', 'mig', 'alt'].forEach((b, i) => suau(p[b].gain, x.mates[i] ? -60 : eqDb(x[b])));
            if (p.filtre.type !== f.tipus) p.filtre.type = f.tipus;
            suau(p.filtre.frequency, f.hz, .02);
            suau(p.eco.gain, eco * .8);
            efecte(p, 'reverb', posat(1) * .5); efecte(p, 'flanger', posat(2) * .8);
            efecte(p, 'soroll', taula.fx === 4 && puja > .04 ? puja * puja * .5 : 0);
            if (p.sorollFiltre) suau(p.sorollFiltre.frequency, 300 * Math.pow(30, x.filtre), .03);
            const beat = 60 / ((x.bpm || 120) * (ultim.p[d].vel || 1));
            suau(p.retard.delayTime, Math.min(1.9, beat * TEMPS_ECO[Math.round(x.fxTemps * (TEMPS_ECO.length - 1))]), .05);
            suau(p.creuat.gain, guanyCreuat(taula.creuat)[d]);
            suau(mestre.gain, taula.volum);
            suau(cascos.previ.gain, Math.cos(taula.cascosMescla * Math.PI / 2)); suau(cascos.sala.gain, Math.sin(taula.cascosMescla * Math.PI / 2));
            suau(cascos.vol.gain, taula.cascosVol * taula.cascosVol * 1.5);
        }

        /**
         * Sala als canals 1 i 2, cascos al 3 i 4. El navegador no sap treure'n quatre: els
         * blocs (16 bits entrellaçats, amb 4 bytes al davant) van a `onBloc`. null: torna a l'estèreo.
         */
        let surt4 = null;
        async function quatreCanals(onBloc) {
            await engega();
            if (surt4) { surt4.port.onmessage = null; surt4.disconnect(); surt4 = null; }
            sostre.disconnect(); sostre.connect(cascos.sala); cascos.vol.disconnect();
            taula.quatre = Boolean(onBloc);
            if (!onBloc) { sostre.connect(ctx.destination); if (ctx.setSinkId) await ctx.setSinkId('').catch(() => {}); canvi(); return; }
            const ajunta = ctx.createChannelMerger(4);
            [sostre, cascos.vol].forEach((font, i) => {
                const est = ctx.createGain(), parteix = ctx.createChannelSplitter(2);
                est.channelCount = 2; est.channelCountMode = 'explicit';     // un sol canal també ha d'omplir els dos costats
                font.connect(est).connect(parteix);
                parteix.connect(ajunta, 0, i * 2); parteix.connect(ajunta, 1, i * 2 + 1);
            });
            surt4 = new AudioWorkletNode(ctx, 'surt4', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 4, channelCountMode: 'explicit', channelInterpretation: 'discrete' });
            surt4.port.onmessage = e => onBloc(e.data);
            ajunta.connect(surt4).connect(ctx.destination);                  // en surt silenci: només el fa córrer
            // El mòbil no ha d'obrir la mesa dos cops
            if (ctx.setSinkId) await ctx.setSinkId({ type: 'none' }).catch(() => {});
            canvi();
        }

        function rep(m) {
            const abans = ultim;
            ultim = m;
            if ([0, 1].some(d => ['toca', 'fi', 'vel'].some(k => abans.p[d][k] !== m.p[d][k]) || (abans.p[d].bucle || {}).temps !== (m.p[d].bucle || {}).temps)) canvi();
        }

        /** On és el plat ara mateix, en segons. */
        function pos(d) {
            const p = ultim.p[d];
            return p.pos / ctx.sampleRate + (p.toca || p.ma ? p.v * lim(ctx.currentTime - ultim.t, 0, .1) : 0);
        }

        async function carrega(d, canco, { des = null } = {}) {
            const x = plats[d], meva = (x.meva = (x.meva || 0) + 1);
            if (mescla) aturaMescla();
            Object.assign(x, { carregant: true, error: '', canco });
            canvi();
            try {
                await engega();
                const dades = await llegeix(canco);
                const so = await ctx.decodeAudioData(dades);
                if (meva !== x.meva) return false;
                if (so.duration > 1200) throw Object.assign(new Error('llarga'), { codi: 'djLlarga' });
                const E = so.getChannelData(0), D = so.numberOfChannels > 1 ? so.getChannelData(1) : E, mono = new Float32Array(so.length);
                for (let i = 0; i < mono.length; i++) mono[i] = (E[i] + D[i]) * .5;
                const a = await analitzaCanco(mono, so.sampleRate);
                if (meva !== x.meva) return false;
                const desat = memoria.llegeix(canco.id) || {};
                const bpm = desat.bpm || a.bpm, primer = desat.primer ?? a.primer;
                const cue = desat.cue ?? null, inici = des ?? cue ?? 0;
                Object.assign(x, { carregant: false, sr: ctx.sampleRate, durada: so.duration, gastat: false, ondes: a.ondes, confianca: a.confianca, guany: a.guany, bpm, primer, aMa: Boolean(desat.bpm), cue, punts: Array.from({ length: 8 }, (_, i) => (desat.punts || [])[i] ?? null), toc: [], previ: false, reves: false, entrada: null, rodant: false });
                envia({ k: 'slip', d, on: false }); x.slip = false;
                const canals = so.numberOfChannels > 1 ? [new Float32Array(E), new Float32Array(D)] : [new Float32Array(E)];
                envia({ k: 'carrega', d, canals, bpm, primer: primer * ctx.sampleRate, pos: inici * ctx.sampleRate }, canals.map(c => c.buffer));
                ultim.p[d] = { pos: inici * ctx.sampleRate, v: 0, vel: 1, toca: false, ma: false, fi: false, bucle: null };
                memoria.desa(canco.id, { vist: bpm });         // per ensenyar-lo a la llista
                aplica(d);
                canvi();
                return true;
            } catch (e) {
                if (meva !== x.meva) return false;
                const meu = nouPlat();
                Object.assign(x, meu, { meva, error: e.codi || 'djNoLlegeix' });
                envia({ k: 'treu', d });
                canvi();
                return false;
            }
        }

        const desa = d => { const x = plats[d]; if (x.canco) memoria.desa(x.canco.id, { cue: x.cue, punts: x.punts, bpm: x.aMa ? x.bpm : undefined, primer: x.aMa ? x.primer : undefined }); };
        const graella = d => { const x = plats[d]; x.aMa = true; envia({ k: 'graella', d, bpm: x.bpm, primer: x.primer * ctx.sampleRate }); desa(d); aplica(d); };
        const posaVel = (d, v) => { envia({ k: 'vel', d, v }); ultim.p[d].vel = v; aplica(d); };
        /** El cop més proper, per marcar punts que després entrin a temps. */
        const alCop = (x, s) => (x.bpm && taula.quantitza ? Math.max(0, x.primer + Math.round((s - x.primer) * x.bpm / 60) * 60 / x.bpm) : s);

        // ---- El que es pot fer amb un plat
        const ACCIONS = {
            play(d) {
                const p = ultim.p[d];
                plats[d].gastat = false;
                if (plats[d].previ) { plats[d].previ = false; return; }      // amb el CUE aguantat, es queda sonant
                envia({ k: 'toca', d, on: !p.toca }); p.toca = !p.toca;
            },
            /** El CUE d'una mesa: sonant, torna al punt; al punt, sona mentre s'aguanta; en un altre lloc, el marca. */
            cueMesa(d, on) {
                const x = plats[d], p = ultim.p[d], para = () => { envia({ k: 'toca', d, on: false }); p.toca = false; ves(d, x.cue ?? Math.max(0, x.primer)); };
                if (!on) { if (x.previ) { x.previ = false; para(); } return; }
                if (p.toca) para();
                else if (x.cue !== null && Math.abs(pos(d) - x.cue) < .03) { x.previ = true; envia({ k: 'toca', d, on: true }); p.toca = true; }
                else { x.cue = alCop(x, pos(d)); if (Math.abs(x.cue - pos(d)) > .001) ves(d, x.cue); desa(d); }
            },
            reves(d, on) { plats[d].reves = Boolean(on); envia({ k: 'reves', d, on: Boolean(on) }); },
            slip(d) { plats[d].slip = !plats[d].slip; envia({ k: 'slip', d, on: plats[d].slip }); },
            salt(d, temps) { envia({ k: 'salt', d, temps }); },
            cascos(d) { plats[d].cascos = !plats[d].cascos; aplica(d); },
            midaBucle(d, passos) {
                const x = plats[d];
                x.midaBucle = lim(x.midaBucle * Math.pow(2, passos), .125, 32);
                if (ultim.p[d].bucle) envia({ k: 'bucle', d, temps: x.midaBucle });
            },
            bucleOn(d) { envia({ k: 'bucle', d, temps: ultim.p[d].bucle ? 0 : plats[d].midaBucle }); },
            /** IN i OUT: el bucle va d'on s'ha premut l'un fins on es prem l'altre, a cops sencers si passa d'un. */
            entrada(d) { plats[d].entrada = alCop(plats[d], pos(d)); if (ultim.p[d].bucle) envia({ k: 'bucle', d, temps: 0 }); },
            sortida(d) {
                const x = plats[d], b = ultim.p[d].bucle;
                if (b) { envia({ k: 'bucle', d, temps: 0 }); x.entrada = null; return; }
                if (x.entrada === null) return;
                const cops = (pos(d) - x.entrada) * (x.bpm || 120) / 60, temps = taula.quantitza && cops > .75 ? Math.round(cops) : Math.round(cops * 4) / 4;
                if (temps >= .25) envia({ k: 'bucle', d, temps, a: x.entrada * ctx.sampleRate });
            },
            /** Mentre s'aguanta, el tros es repeteix; en deixar-lo, la cançó és on hauria estat. `v`: cops, o 0. */
            roda(d, v) { ACCIONS.tros(d, v ? { temps: v } : null); },
            /** Un dels vuit cops d'aquesta frase, repetit mentre s'aguanta. */
            tall(d, i) {
                const x = plats[d], cop = 60 / (x.bpm || 120);
                if (i === null || i === undefined || i < 0) { ACCIONS.tros(d, null); return; }
                const b = x.fraseInici ?? x.primer + Math.floor((pos(d) - x.primer) / cop / 8 + .01) * 8 * cop;
                x.fraseInici = b;
                ACCIONS.tros(d, { temps: 1, a: Math.max(0, b + i * cop) * ctx.sampleRate, hi: true });
            },
            tros(d, m) {
                const x = plats[d];
                if (m) { x.rodant = true; envia({ k: 'slip', d, on: true }); envia({ k: 'bucle', d, ...m }); return; }
                if (!x.rodant) return;
                x.rodant = false; x.fraseInici = undefined;
                envia({ k: 'bucle', d, temps: 0 }); envia({ k: 'slip', d, on: x.slip });
            },
            // ---- Efectes: 0 eco, 1 reverb, 2 flanger
            fxTria(d, i) { const x = plats[d], on = x.fxPosats[x.fxTria]; x.fxPosats = [0, 1, 2].map(k => on && k === i); x.fxTria = i; aplica(d); },
            fxOn(d, on) { const x = plats[d], i = x.fxTria; x.fxPosats[i] = on === undefined ? !x.fxPosats[i] : Boolean(on); aplica(d); },
            fxPosa(d, i) { plats[d].fxPosats[i] = !plats[d].fxPosats[i]; aplica(d); },
            fxFons(d, v) { plats[d].fx = [0, 1, 2].map(() => lim(v, 0, 1)); aplica(d); },
            /** Un pad d'efecte, mentre s'aguanta: [quin, si o no]. 3 i 4 són els dos filtres. */
            fxPad(d, [i, on]) { const x = plats[d]; x.fxPads = x.fxPads.filter(k => k !== i).concat(on ? [i] : []); aplica(d); },
            /** Sense greus, sense veu, sense aguts: [greus, mitjos, aguts]. Un segon toc ho torna. */
            mata(d, quins) { const x = plats[d], ja = quins.every((q, i) => Boolean(q) === x.mates[i]); x.mates = quins.map(q => Boolean(q) && !ja); aplica(d); },
            magic(d) { envia({ k: 'quadra', d, max: MAX_PITCH }); torna = torna && torna.d === d ? null : torna; },
            /** Un toc atura; parat, va al punt CUE; un altre, al principi; i un altre, al primer cop. */
            stop(d) {
                const x = plats[d], p = ultim.p[d], ara = pos(d), a = s => Math.abs(ara - s) < .03;
                if (p.toca) { envia({ k: 'toca', d, on: false }); p.toca = false; return; }
                const llocs = [x.cue, 0, x.primer].filter(s => s !== null), i = llocs.findIndex(a);
                ves(d, llocs[(i + 1) % llocs.length]);
            },
            cue(d) { const x = plats[d]; x.cue = ultim.p[d].toca ? alCop(x, pos(d)) : pos(d); desa(d); },
            frena(d) { envia({ k: 'toca', d, on: false, frena: true }); ultim.p[d].toca = false; },
            bucle(d, temps) { const b = ultim.p[d].bucle; envia({ k: 'bucle', d, temps: b && b.temps === temps ? 0 : temps }); },
            punt(d, i) {
                const x = plats[d];
                if (x.punts[i] === null) { x.punts[i] = ultim.p[d].toca ? alCop(x, pos(d)) : pos(d); desa(d); } else ves(d, x.punts[i]);
            },
            treuPunt(d, i) { plats[d].punts[i] = null; desa(d); },
            /** Fora el disc: el plat queda buit, i els mandos on eren. */
            treu(d) {
                Object.assign(plats[d], { canco: null, ondes: null, durada: 0, bpm: 0, primer: 0, cue: null, punts: Array(8).fill(null), guany: 1, toc: [], gastat: false, previ: false, reves: false, slip: false, entrada: null, rodant: false });
                if (torna && torna.d === d) torna = null;
                envia({ k: 'treu', d });
                ultim.p[d] = { pos: 0, v: 0, vel: 1, toca: false, ma: false, fi: false, bucle: null };
                aplica(d);
            },
            /** -1…1 → ±16 % */
            pitch(d, v) { posaVel(d, 1 + lim(v, -1, 1) * MAX_PITCH); },
            ves(d, s) { ves(d, s); },
            ma(d, on) { envia({ k: 'ma', d, on: Boolean(on) }); ultim.p[d].ma = Boolean(on); },
            gir(d, s) { envia({ k: 'gir', d, mostres: s * ctx.sampleRate }); },
            empeny(d, s) { envia({ k: 'empeny', d, mostres: s * ctx.sampleRate }); },
            /** Picar el ritme amb el dit. */
            tap(d) {
                const x = plats[d], ara = ctx.currentTime;
                x.toc = (x.toc.length && ara - x.toc[x.toc.length - 1] < 2 ? x.toc : []).concat(ara).slice(-12);
                if (x.toc.length < 4) return;
                x.bpm = Math.round(60 * (x.toc.length - 1) / (ara - x.toc[0]) / (ultim.p[d].vel || 1) * 100) / 100;
                x.primer = pos(d);
                graella(d);
            },
            doble(d) { const x = plats[d]; if (x.bpm && x.bpm < 130) { x.bpm *= 2; graella(d); } },
            meitat(d) { const x = plats[d]; if (x.bpm > 80) { x.bpm /= 2; graella(d); } },
        };
        [0, 1, 2].forEach(i => { ACCIONS['fx' + i] = (d, v) => { plats[d].fx[i] = lim(v, 0, 1); aplica(d); }; });
        for (const k of ['pre', 'vol', 'baix', 'mig', 'alt', 'filtre', 'eco', 'fxTemps']) ACCIONS[k] = (d, v) => { plats[d][k] = lim(v, 0, 1); aplica(d); };

        function ves(d, s) { const m = lim(s, 0, plats[d].durada) * ctx.sampleRate; envia({ k: 'ves', d, pos: m }); ultim.p[d].pos = m; ultim.t = ctx.currentTime; }

        /** El que no toca la mescla: es pot fer sense prendre el control a l'automix. */
        const DE_FX = ['fx0', 'fx1', 'fx2', 'fxTria', 'fxOn', 'fxPosa', 'fxFons', 'fxPad', 'fxTemps', 'mata'];
        const APART = new Set(['punt', 'treuPunt', 'cue', 'cascos', 'midaBucle', 'pre', ...DE_FX]);
        const SENSE_CANCO = new Set(['pre', 'vol', 'baix', 'mig', 'alt', 'filtre', 'eco', 'cascos', ...DE_FX]);
        /** Una ordre: 'a.play', 'b.bucle' amb 4, 'creuat' amb .5… La mateixa per a la pantalla i la mesa. */
        function fes(ordre, valor) {
            const [qui, que] = ordre.split('.');
            if (qui === 'a' || qui === 'b') {
                const d = qui === 'a' ? 0 : 1;
                if (!ACCIONS[que] || (!SENSE_CANCO.has(que) && (!plats[d].ondes || plats[d].carregant))) return false;
                if (ctx.state !== 'running') ctx.resume().catch(() => {});
                // Tocar el que l'automix està movent és agafar el control
                if (mescla && !APART.has(que)) aturaMescla();
                ACCIONS[que](d, valor);
            } else if (qui === 'creuat') { if (mescla) aturaMescla(); taula.creuat = lim(valor, 0, 1); [0, 1].forEach(aplica); }
            else if (qui === 'volum') { taula.volum = lim(valor, 0, 1); [0, 1].forEach(aplica); }
            else if (qui === 'cascosMescla' || qui === 'cascosVol') { taula[qui] = lim(valor, 0, 1); [0, 1].forEach(aplica); }
            else if (qui === 'volMostres') taula.volMostres = lim(valor, 0, 1);
            else if (qui === 'mostra') { mostra(valor); return true; }
            else if (qui === 'fxTaula') { taula.fx = lim(valor | 0, 0, FX_TAULA.length - 1); [0, 1].forEach(aplica); }
            else if (qui === 'fxFons') { for (const x of plats) x.fx = [0, 1, 2].map(() => lim(valor, 0, 1)); [0, 1].forEach(aplica); }
            else if (qui === 'senseFx') { taula.fx = 0; for (const x of plats) Object.assign(x, { fxPosats: [false, false, false], fxPads: [], mates: [false, false, false] }); [0, 1].forEach(aplica); }
            else if (qui === 'quantitza') taula.quantitza = !taula.quantitza;
            else if (qui === 'automix') mesclaAra();
            else if (qui === 'auto') {
                taula.auto = valor === undefined ? !taula.auto : Boolean(valor);
                if (taula.auto && mana() < 0) mesclaAra();   // no sona res: que comenci la festa
            }
            else if (qui === 'calla') { aturaMescla(); taula.auto = false; [0, 1].forEach(d => { if (ultim.p[d].toca) { envia({ k: 'toca', d, on: false }); ultim.p[d].toca = false; } }); }
            else return false;
            canvi();
            return true;
        }

        // ---- Sampler
        const sons = [];
        /** Un dels vuit sons, per damunt de tot el que sona. */
        function mostra(i) {
            if (!(i >= 0 && i < MOSTRES.length)) return;
            engega().then(() => {
                if (!sons[i]) { const m = faMostra(i, ctx.sampleRate); sons[i] = ctx.createBuffer(1, m.length, ctx.sampleRate); sons[i].getChannelData(0).set(m); }
                const s = ctx.createBufferSource(), g = ctx.createGain();
                s.buffer = sons[i]; g.gain.value = taula.volMostres;
                s.connect(g).connect(mestre);
                s.onended = () => g.disconnect();
                s.start();
            }).catch(() => {});
        }

        // ---- Automix
        /** El plat que porta la festa: el que sona, i si sonen tots dos, el que se sent més. */
        function mana() {
            const [a, b] = ultim.p, g = guanyCreuat(taula.creuat);
            if (!a.toca && !b.toca) return -1;
            if (a.toca !== b.toca) return a.toca ? 0 : 1;
            return g[0] * plats[0].vol >= g[1] * plats[1].vol ? 0 : 1;
        }

        /** Ja ha fet la seva: s'ha acabat, l'automix l'ha deixat enrere, o parada passat el mig. */
        const gastada = d => Boolean(ultim.p[d].fi || plats[d].gastat || (!ultim.p[d].toca && pos(d) > plats[d].durada * .5));

        async function mesclaAra() {
            if (mescla) return;
            const de = mana();
            const nova = d => Boolean(plats[d].ondes) && !gastada(d);
            const a = de < 0 ? (nova(0) || !nova(1) ? 0 : 1) : 1 - de;
            const guard = (mescla = { de, a, prepara: true });
            canvi();
            if (!nova(a)) {
                const c = seguent();
                mescla = null;
                const be = c && await carrega(a, c);
                if (!be) { if (!c) plats[a].error = 'djSenseMes'; canvi(); return; }
                if (de >= 0 && !ultim.p[de].toca && !ultim.p[de].fi) return;
                mescla = guard;
            }
            guard.prepara = false;
            if (de < 0) {                                    // no sonava res: que soni
                mescla = null;
                taula.creuat = a; [0, 1].forEach(aplica);
                ACCIONS.play(a);
                canvi();
                return;
            }
            const x = plats[a], y = plats[de];
            if (x.cue === null && pos(a) < .05) ves(a, Math.max(0, x.primer));
            guard.x0 = ultim.p[a].toca ? taula.creuat : de;     // si ja se sentien totes dues, sense salt
            guard.t0 = ctx.currentTime;
            guard.dur = y.bpm && x.bpm ? COPS_MESCLA * 60 / (y.bpm * (ultim.p[de].vel || 1)) : 8;
            guard.baixA = x.baix; guard.baixDe = y.baix;
            x.baix = 0; x.vol = Math.max(x.vol, .9); aplica(a);
            envia({ k: 'quadra', d: a, max: MAX_PITCH });
            canvi();
        }

        function aturaMescla() {
            if (!mescla) return;
            if (!mescla.prepara) { plats[mescla.a].baix = mescla.baixA; plats[mescla.de].baix = mescla.baixDe; [0, 1].forEach(aplica); }
            mescla = null;
        }

        /** Cada 40 ms: fa avançar la mescla, torna el tempo a lloc i vigila els finals. */
        function batec() {
            if (mescla && !mescla.prepara) {
                const { de, a, x0, t0, dur, baixA, baixDe } = mescla, k = lim((ctx.currentTime - t0) / dur, 0, 1);
                taula.creuat = x0 + (a - x0) * k;
                // Dos baixos alhora fan fang: a mitja mescla se'ls canvien
                const s = lim((k - .4) / .2, 0, 1);
                plats[a].baix = baixA * s; plats[de].baix = baixDe * (1 - s);
                [0, 1].forEach(aplica);
                if (k >= 1 || !ultim.p[de].toca) {
                    taula.creuat = a;
                    plats[a].baix = baixA; plats[de].baix = baixDe;
                    envia({ k: 'toca', d: de, on: false });
                    ultim.p[de].toca = false;
                    plats[de].gastat = true;
                    torna = { d: a, des: ultim.p[a].vel, t0: ctx.currentTime };
                    mescla = null;
                    [0, 1].forEach(aplica);
                }
                canvi();
            } else if (torna) {                              // reset pitch, sense que es noti
                const k = lim((ctx.currentTime - torna.t0) / 12, 0, 1);
                if (!ultim.p[torna.d].toca || mescla) torna = null;
                else { posaVel(torna.d, torna.des + (1 - torna.des) * k); if (k >= 1) torna = null; }
            }
            if (taula.auto && !mescla) {
                const d = mana();
                if (d >= 0 && !plats[1 - d].carregant && !ultim.p[1 - d].toca) {
                    const x = plats[d], queda = (x.durada - pos(d)) / (ultim.p[d].vel || 1), lliure = 1 - d;
                    // La següent, a punt des del principi: en un mòbil obrir-la vol uns segons
                    if (!plats[lliure].tria && (!plats[lliure].ondes || gastada(lliure)) && ctx.currentTime - provat > 2) {
                        provat = ctx.currentTime;
                        const c = seguent();
                        if (c) { carrega(lliure, c); return; }
                    }
                    if (!ultim.p[d].bucle && queda < COPS_MESCLA * 60 / (x.bpm || 120) + 6) mesclaAra();
                } else if (d < 0 && ultim.p.some(p => p.fi) && !plats.some(p => p.carregant)) mesclaAra();
            }
        }

        const mostres = new Float32Array(512);
        /** L'agulla, 0…1. */
        function nivell(d) {
            if (!peces[d]) return 0;
            peces[d].agulla.getFloatTimeDomainData(mostres);
            let m = 0;
            for (const v of mostres) { const q = Math.abs(v); if (q > m) m = q; }
            return Math.min(1, m);
        }

        const bandes = new Uint8Array(256);
        /** L'espectre del que sona a cada canal, en tantes barres com calgui, 0…1. Els greus, a l'esquerra. */
        function espectre(d, barres) {
            if (!peces[d]) { barres.fill(0); return barres; }
            peces[d].agulla.getByteFrequencyData(bandes);
            const n = barres.length, max = Math.min(bandes.length, Math.floor(16000 / (ctx.sampleRate / 2) * bandes.length));
            for (let i = 0; i < n; i++) {
                const a = Math.floor(Math.pow(max, i / n)), b = Math.max(a + 1, Math.floor(Math.pow(max, (i + 1) / n)));
                let m = 0;
                for (let k = a; k < b; k++) if (bandes[k] > m) m = bandes[k];
                barres[i] = lim((m / 255 - .25) / .7, 0, 1);
            }
            return barres;
        }

        return {
            espectre,
            fes, carrega, pos, nivell, plats, taula, engega, quatreCanals, hz: ctx.sampleRate,
            /** Tots dos sonen, a la mateixa velocitat. */
            quadrat: d => ultim.p.every(p => p.toca) && Math.abs(plats[0].bpm * ultim.p[0].vel - plats[1].bpm * ultim.p[1].vel) < .05 && Boolean(plats[d].bpm),
            estat: d => ultim.p[d], sona: () => ultim.p.some(p => p.toca), mesclant: () => Boolean(mescla),
            bpmAra: d => plats[d].bpm * (ultim.p[d].vel || 1),
            tanca() { clearInterval(rellotge); if (node) node.disconnect(); },
        };
    }

    const api = { nucliPlats, analitza, creaMotor, guanyCreuat, eqDb, filtreDe, faMostra, MOSTRES, FX_TAULA, MAX_PITCH };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJMotor = api;
})(typeof window !== 'undefined' ? window : globalThis);
