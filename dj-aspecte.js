/*
 * L'ASPECTE DE LES TAULES — metalls, gomes, llums i la franja d'ones
 *
 * Cap imatge: les textures es pinten un sol cop en un llenç i l'estil les fa servir.
 * Les mides van en unitats de cada tros de taula: --u, i --ux/--uy si l'espai s'estira.
 */
(function (root) {
    'use strict';
    const Ritme = root.DJRitme || (typeof require !== 'undefined' ? require('./dj-ritme.js') : null);

    // --------------------------------------------------------------- textures
    const fetes = {};
    const nouLlenc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    const posaVar = (nom, c, tipus = 'image/png') => { document.documentElement.style.setProperty(nom, `url(${c.toDataURL(tipus, .9)})`); };

    /** Gra de plàstic i metall raspallat: soroll amb transparència, per posar damunt de qualsevol color. */
    function materials() {
        if (fetes.materials) return;
        fetes.materials = true;
        let [c, g] = nouLlenc(128, 128), d = g.createImageData(128, 128);
        for (let i = 0; i < d.data.length; i += 4) { const v = Math.random(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > .5 ? 255 : 0; d.data[i + 3] = Math.pow(Math.abs(v - .5) * 2, 3) * 26; }
        g.putImageData(d, 0, 0); posaVar('--t-gra', c);
        [c, g] = nouLlenc(512, 128);
        for (let y = 0; y < 128; y++) for (let k = 0; k < 9; k++) {
            const x = Math.random() * 512, w = 60 + Math.random() * 380, clar = Math.random() > .48;
            g.fillStyle = `rgba(${clar ? '255,255,255' : '0,0,0'},${(Math.random() * (clar ? .045 : .13)).toFixed(3)})`;
            g.fillRect(x, y, w, 1); g.fillRect(x - 512, y, w, 1);
        }
        posaVar('--t-rasp', c);
        // Els solcs, transparents, per posar damunt de la portada: així encara és un vinil
        [c, g] = nouLlenc(720, 720);
        for (let r = 14; r < 359; r += 1.6) {
            const talla = Math.sin(r * .043) + Math.sin(r * .017 + 2) > 1.72, clar = Math.random() > .5;
            g.strokeStyle = talla ? 'rgba(0,0,0,.3)' : `rgba(${clar ? '255,255,255' : '0,0,0'},${(.04 + Math.random() * (clar ? .09 : .2)).toFixed(3)})`;
            g.lineWidth = 1.1; g.beginPath(); g.arc(360, 360, r, 0, Math.PI * 2); g.stroke();
        }
        posaVar('--t-solcs', c);
    }

    const T = Math.PI * 2;
    /** La cara que gira de cada plat. La llum no hi és: és quieta, i va a sobre (.hw-llum). */
    function cara(nom) {
        if (fetes[nom]) return;
        fetes[nom] = true;
        const N = 720, R = N / 2, [c, g] = nouLlenc(N, N);
        const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(R, R, r * R, 0, T); g.fill(); };
        const anell = (r, w, s) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(R, R, r * R, 0, T); g.stroke(); };
        const radial = (...p) => { const x = g.createRadialGradient(R, R, 0, R, R, R); p.forEach(([a, k]) => x.addColorStop(a, k)); return x; };
        /** Els solcs: cada volta, una mica diferent, i els silencis entre cançons. */
        const solcs = (de, a, base = 14, amp = 16) => { for (let r = de * R; r < a * R; r += 1.15) { const talla = Math.sin(r * .043) + Math.sin(r * .017 + 2) > 1.72; const v = base + (talla ? 14 : Math.random() * amp); g.strokeStyle = `rgb(${v},${v},${v + 1.5})`; g.lineWidth = 1.2; g.beginPath(); g.arc(R, R, r, 0, T); g.stroke(); } };
        const marca = (de, a, w, k = '#f4f6fa') => { g.fillStyle = k; g.fillRect(R - w / 2, R - a * R, w, (a - de) * R); };
        const dents = (n, de, a, clar, fosc, biaix = 0) => { for (let i = 0; i < n; i++) { const p = i / n * T, q = (i + .55) / n * T; g.beginPath(); g.moveTo(R + Math.cos(p) * de * R, R + Math.sin(p) * de * R); g.lineTo(R + Math.cos(p + biaix) * a * R, R + Math.sin(p + biaix) * a * R); g.lineTo(R + Math.cos(q + biaix) * a * R, R + Math.sin(q + biaix) * a * R); g.lineTo(R + Math.cos(q) * de * R, R + Math.sin(q) * de * R); g.fillStyle = i % 2 ? clar : fosc; g.fill(); } };
        if (nom === 'vinil') {                            // el plat d'un giradiscos: estroboscopi, vinil i la feltre
            disc(1, radial([0, '#1a1b1d'], [.86, '#1a1b1d'], [.87, '#3d3f43'], [.885, '#101113'], [.985, '#1c1d20'], [1, '#6b6e74']));
            const punts = (r, n, w, h) => { for (let i = 0; i < n; i++) { g.save(); g.translate(R, R); g.rotate(i / n * T); g.translate(0, -r * R); const x = g.createLinearGradient(-w, -h, w, h); x.addColorStop(0, '#fff'); x.addColorStop(1, '#9a9da4'); g.fillStyle = x; g.beginPath(); g.moveTo(0, -h); g.lineTo(w, h); g.lineTo(-w, h); g.fill(); g.restore(); } };
            punts(.96, 180, 3.6, 4.6); punts(.925, 168, 3.2, 3.6); punts(.897, 150, 2.4, 2.6);
            disc(.868, '#08080a'); solcs(.43, .85); anell(.862, 2, '#2c2d31');
            disc(.42, radial([0, '#3a3b3f'], [.4, '#26272a'], [.42, '#1a1b1d'])); anell(.415, 1.4, '#55575c');
            for (const r of [.4, .385]) for (let i = 0; i < 90; i++) { g.fillStyle = '#7d8087'; g.beginPath(); g.arc(R + Math.cos(i / 90 * T) * r * R, R + Math.sin(i / 90 * T) * r * R, 1.3, 0, T); g.fill(); }
            marca(.02, .5, 5);
        } else if (nom === 'inpulse') {                   // Inpulse 500: vora de goma amb talls, i el disc entre dues línies blanques
            disc(1, radial([0, '#1b1c1f'], [.8, '#1b1c1f'], [.82, '#2d2f33'], [.95, '#141518'], [1, '#08090a']));
            dents(26, .84, .99, 'rgba(255,255,255,.055)', 'rgba(0,0,0,.45)', .16);
            disc(.8, '#0c0c0e'); solcs(.36, .775); anell(.78, 4.5, '#eceef2'); disc(.345, '#0a0a0c'); anell(.35, 4, '#eceef2'); marca(.36, .46, 7);
        } else if (nom === 'negre' || nom === 'negre2') { // Inpulse 300 i 200: caragol de goma i vinil
            disc(1, radial([0, '#151618'], [.84, '#151618'], [.86, '#26272b'], [.96, '#101113'], [1, '#050506']));
            dents(22, .87, .985, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.4)', .22);
            disc(.85, '#0a0a0c'); solcs(.38, .83, 12, 20);
            if (nom === 'negre') { anell(.835, 5, '#f2f4f8'); disc(.375, '#0a0a0c'); anell(.38, 4.5, '#f2f4f8'); } else { anell(.845, 9, '#8f9299'); anell(.845, 2, '#e6e8ec'); disc(.34, '#0b0b0d'); }
            marca(.39, .5, 7);
        } else if (nom === 'alu') {                       // S2 MK3: alumini tornejat dins d'un anell dentat
            disc(1, '#0b0c0d'); dents(150, .86, .985, '#2b2d31', '#0d0e10', .05); anell(.862, 5, '#060607');
            disc(.85, '#9a9ca1');
            for (let r = 3; r < .85 * R; r += 1) { const v = 142 + Math.random() * 34; g.strokeStyle = `rgba(${v},${v},${v + 3},.75)`; g.lineWidth = 1.1; g.beginPath(); g.arc(R, R, r, 0, T); g.stroke(); }
            anell(.846, 2.5, '#d9dbe0'); g.strokeStyle = '#55575c'; g.lineWidth = 10; anell(.47, 11, '#4b4d52');
            for (const a of [-.6, 2.54]) { g.save(); g.translate(R, R); g.rotate(a); g.fillStyle = '#4b4d52'; g.fillRect(-.47 * R, -9, .94 * R, 18); g.restore(); }
            marca(.72, .84, 8, '#26272a');
        } else if (nom === 'visio') {                     // Jogvision: vora estroboscòpica, alumini i la pantalla al mig
            disc(1, '#0c0d0e');
            for (const [r, n] of [[.965, 110], [.915, 104], [.868, 98]]) for (let i = 0; i < n; i++) { g.save(); g.translate(R, R); g.rotate((i + (r > .9 && r < .95 ? .5 : 0)) / n * T); g.fillStyle = i % 2 ? '#9fa3ab' : '#5d6068'; g.beginPath(); g.arc(0, -r * R, 4.6, 0, T); g.fill(); g.restore(); }
            disc(.83, '#8d9095'); for (let r = .5 * R; r < .83 * R; r += 1) { const v = 128 + Math.random() * 38; g.strokeStyle = `rgba(${v},${v},${v + 4},.8)`; g.lineWidth = 1.1; g.beginPath(); g.arc(R, R, r, 0, T); g.stroke(); }
            anell(.828, 3, '#d5d8dd'); marca(.73, .82, 8, '#1d1e21');
            disc(.5, radial([0, '#050607'], [.48, '#0b0c0e'], [.5, '#33353a']));
        } else if (nom === 'party') {                     // Party Mix III: goma dentada, un cèrcol de plata i la corona de punts
            disc(1, radial([0, '#0e0f11'], [.84, '#0e0f11'], [.87, '#2a2b2f'], [.95, '#131417'], [1, '#050506'])); dents(64, .88, .985, 'rgba(255,255,255,.07)', 'rgba(0,0,0,.45)', .02);
            anell(.862, 11, '#9a9da5'); anell(.862, 4, '#f4f6fa'); disc(.845, radial([0, '#0b0c0e'], [.8, '#08090b'], [1, '#121316']));
            for (const [r, n, b] of [[.315, 40, 6], [.262, 40, 3.6]]) for (let i = 0; i < n; i++) { const a = i / n * T, clar = 150 + 105 * Math.abs(Math.cos(a * 1.5 + .5)); g.fillStyle = `rgb(${clar},${clar},${clar})`; g.beginPath(); g.arc(R + Math.cos(a) * r * R, R + Math.sin(a) * r * R, b, 0, T); g.fill(); }
        } else if (nom === 'ultra') {                     // Mix Ultra: vinil amb la vora trenada
            disc(1, '#101012'); dents(24, .84, .995, '#232327', '#060607', .3); disc(.845, '#0a0a0b'); solcs(.32, .835, 14, 22); anell(.843, 2, '#3a3b40'); disc(.31, '#fbbf24'); anell(.31, 2, '#7a5a0a'); marca(.7, .82, 7, '#fbbf24');
        } else {                                          // Starlight: goma lluent i un cercle blanc
            disc(1, radial([0, '#0b0b0d'], [.78, '#0b0b0d'], [.8, '#24252a'], [.9, '#0d0e10'], [1, '#040405'])); solcs(.52, .75, 11, 8); anell(.775, 6, '#f6f8fc'); anell(.43, 1.5, '#2c2d31'); marca(.54, .7, 9);
        }
        posaVar('--c-' + nom, c, 'image/jpeg');
    }

    // ------------------------------------------------------------------- ones
    const TROS = 8, PX = 2, ALT = 128;                    // segons de cada tros pintat, píxels per columna, alçada
    const TINTES = [
        [['#0a2cff', '#1e8bff', '#5cc4ff'], ['#12b4ff', '#6fe6ff', '#c9f7ff'], ['#d4f6ff', '#ffffff', '#ffffff'], '40,120,255'],
        [['#ff1408', '#ff4a1f', '#ff8a4a'], ['#ff8a12', '#ffc04a', '#ffe6a6'], ['#ffeec4', '#ffffff', '#ffffff'], '255,70,30'],
    ];
    /** La franja de dalt: cada cançó es pinta a trossos un sol cop, i després només es fa lliscar. */
    function creaOnes() {
        const cau = [new Map(), new Map()], de = [null, null];
        function tros(d, ondes, k) {
            if (de[d] !== ondes) { de[d] = ondes; cau[d].clear(); }
            const m = cau[d];
            if (m.has(k)) return m.get(k);
            if (m.size > 6) m.delete(m.keys().next().value);
            const n = ondes.length / 3, cols = TROS * 100, [c, g] = nouLlenc(cols * PX, ALT), i0 = k * cols, tinta = TINTES[d];
            const v = (i, b) => (i < 0 || i >= n ? 0 : ondes[i * 3 + b] / 255);
            [.97, .66, .36].forEach((alt, b) => {
                const cam = f => { g.beginPath(); g.moveTo(0, ALT); for (let i = 0; i <= cols; i++) { const h = Math.max(v(i0 + i, b), (v(i0 + i - 1, b) + v(i0 + i + 1, b)) * .42); g.lineTo(i * PX, ALT - Math.pow(h, 1.15) * alt * (ALT - 6) * f); } g.lineTo(cols * PX, ALT); g.closePath(); };
                const x = g.createLinearGradient(0, ALT, 0, ALT * (1 - alt));
                tinta[b].forEach((t, i) => x.addColorStop(i / 2, t));
                g.fillStyle = x; g.globalAlpha = [.92, .88, .95][b];
                if (b === 0) { g.shadowColor = `rgba(${tinta[3]},.9)`; g.shadowBlur = 9; }
                cam(1); g.fill();
                g.shadowBlur = 0; g.globalAlpha = .55; g.strokeStyle = tinta[b][2]; g.lineWidth = 1; g.stroke();
            });
            // Ratlles finíssimes, com les d'una pantalla de debò
            g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.32)';
            for (let x = 0; x < cols * PX; x += 4) g.fillRect(x, 0, 1, ALT);
            m.set(k, c);
            return c;
        }

        /** `plats`: [{ ondes, ara, vel, bpm, mapa, frase, cue, punts, bucle: { a, b } en segons }], o null si és buit. */
        return function pinta(g, w, h, dpr, plats, segons, colors) {
            const mig = Math.round(h / 2), fons = g.createLinearGradient(0, 0, 0, h);
            fons.addColorStop(0, '#04060d'); fons.addColorStop(.5, '#0b1020'); fons.addColorStop(1, '#0a0406');
            g.globalAlpha = 1; g.fillStyle = fons; g.fillRect(0, 0, w, h);
            plats.forEach((p, d) => {
                if (!p) return;
                const pps = w / segons / p.vel, x0 = w / 2 - p.ara * pps, y0 = d ? mig : 0, H = d ? h - mig : mig, C = TINTES[d][3];
                if (p.bucle) {
                    const a = x0 + p.bucle.a * pps, b = x0 + p.bucle.b * pps;
                    g.fillStyle = `rgba(${C},.28)`; g.fillRect(a, y0, b - a, H);
                    g.fillStyle = '#fff'; g.fillRect(a, y0, 1.5 * dpr, H); g.fillRect(b - 1.5 * dpr, y0, 1.5 * dpr, H);
                }
                const cops = Ritme.copsEntre(p, -x0 / pps, (w - x0) / pps);
                for (const [s, q] of cops) {
                    g.fillStyle = ['rgba(255,255,255,.12)', 'rgba(255,255,255,.34)', 'rgba(255,214,0,.6)'][q];
                    g.fillRect(x0 + s * pps, y0, dpr, H);
                }
                g.save();
                if (d) { g.translate(0, h); g.scale(1, -1); }
                const total = Math.ceil(p.ondes.length / 300 / TROS);
                for (let k = Math.max(0, Math.floor(-x0 / pps / TROS)); k < total; k++) {
                    const x = x0 + k * TROS * pps;
                    if (x > w) break;
                    g.drawImage(tros(d, p.ondes, k), x, d ? 0 : mig - H, TROS * pps + .6, H);
                }
                g.restore();
                // El cop, marcat allà on les dues ones es toquen
                for (const [s, u] of cops) {
                    g.fillStyle = u ? '#fff' : `rgba(${C},1)`;
                    g.fillRect(x0 + s * pps - (u ? dpr : 0), d ? mig : mig - (u ? 6 : 4) * dpr, (u ? 3 : 1.5) * dpr, (u ? 6 : 4) * dpr);
                }
                const bandera = (s, color, t) => {
                    if (s === null) return;
                    const x = x0 + s * pps;
                    if (x < -20 * dpr || x > w + 4) return;
                    const a = 11 * dpr, y = d ? h - a : 0;
                    g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 7 * dpr; g.fillRect(x - dpr / 2, y0, 1.5 * dpr, H); g.shadowBlur = 0;
                    g.beginPath(); g.moveTo(x, y); g.lineTo(x + a, y); g.lineTo(x + a + 4 * dpr, y + a / 2); g.lineTo(x + a, y + a); g.lineTo(x, y + a); g.fill();
                    g.fillStyle = '#0b0b10'; g.font = `800 ${9 * dpr}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + a * .55, y + a / 2 + dpr * .4);
                };
                bandera(p.cue, '#fbbf24', 'C');
                p.punts.forEach((s, i) => bandera(s, colors[i], String(i + 1)));
            });
            // El que ja ha sonat queda una mica a l'ombra
            const o = g.createLinearGradient(0, 0, w / 2, 0);
            o.addColorStop(0, 'rgba(2,3,8,.72)'); o.addColorStop(1, 'rgba(2,3,8,.3)');
            g.fillStyle = o; g.fillRect(0, 0, w / 2, h);
            const f = g.createLinearGradient(w * .88, 0, w, 0); f.addColorStop(0, 'rgba(2,3,8,0)'); f.addColorStop(1, 'rgba(2,3,8,.65)'); g.fillStyle = f; g.fillRect(w * .88, 0, w * .12, h);
            g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(0, mig - dpr / 2, w, dpr); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, mig + dpr / 2, w, dpr / 2);
            // L'agulla: una llum vermella amb el centre blanc
            const x = w / 2, l = g.createLinearGradient(x - 9 * dpr, 0, x + 9 * dpr, 0);
            l.addColorStop(0, 'rgba(255,40,60,0)'); l.addColorStop(.5, 'rgba(255,40,60,.55)'); l.addColorStop(1, 'rgba(255,40,60,0)');
            g.fillStyle = l; g.fillRect(x - 9 * dpr, 0, 18 * dpr, h);
            g.fillStyle = '#ff2d46'; g.fillRect(x - 1.5 * dpr, 0, 3 * dpr, h); g.fillStyle = '#fff'; g.fillRect(x - .5 * dpr, 0, dpr, h);
            for (const [y, s] of [[0, 1], [h, -1]]) { g.fillStyle = '#ff2d46'; g.beginPath(); g.moveTo(x - 6 * dpr, y); g.lineTo(x + 6 * dpr, y); g.lineTo(x, y + s * 7 * dpr); g.fill(); }
        };
    }

    /** L'equalitzador gràfic d'un canal: columnes de leds, amb la punta que cau a poc a poc. */
    function creaEspectre() {
        const n = 14, files = 9, barres = new Float32Array(n), puntes = [new Float32Array(n), new Float32Array(n)], era = ['', ''], fons = ['', ''];
        /** Tots els leds d'un canal, encesos i apagats, pintats un sol cop: a cada fotograma només se'n copia el tros que toca. */
        function leds(d, w, h) {
            if (fons[d] && fons[d].w === w && fons[d].h === h) return fons[d];
            const a = w / n, b = h / files, fa = alfa => {
                const c = root.document.createElement('canvas'), g = c.getContext('2d');
                c.width = w; c.height = h; g.globalAlpha = alfa;
                for (let i = 0; i < n; i++) for (let f = 0; f < files; f++) {
                    g.fillStyle = f > files - 2 ? '#ff3344' : f > files - 4 ? '#ffc53d' : d ? '#ff8a4a' : '#3ddcff';
                    g.fillRect(i * a + a * .1, h - (f + 1) * b + b * .16, a * .8, b * .68);
                }
                return c;
            };
            return (fons[d] = { w, h, ences: fa(1), apagat: fa(.13) });
        }
        return function pinta(c, d, llegeix) {
            // Mesurar-lo a cada fotograma obliga a recol·locar tota la taula: amb un cop per segon n'hi ha prou
            const ara = performance.now(), m = c._mida && ara - c._mida.quan < 1000 ? c._mida : (c._mida = { quan: ara, W: c.clientWidth, H: c.clientHeight });
            const dpr = Math.min(root.devicePixelRatio || 1, 2), w = Math.round(m.W * dpr), h = Math.round(m.H * dpr);
            if (!w || !h) { c._mida = null; return; }
            llegeix(barres);
            let clau = w + 'x' + h;
            for (let i = 0; i < n; i++) { puntes[d][i] = Math.max(barres[i], puntes[d][i] - .018); clau += Math.ceil(barres[i] * files) + '.' + Math.ceil(puntes[d][i] * files) + ','; }
            if (era[d] === clau && c.width === w) return;
            era[d] = clau;
            if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
            const g = c.getContext('2d'), a = w / n, b = h / files, { ences, apagat } = leds(d, w, h);
            const tros = (i, de, fins) => { const x = Math.round(i * a), y = Math.round(h - fins * b), W = Math.round((i + 1) * a) - x, H = Math.round(h - de * b) - y; if (W > 0 && H > 0) g.drawImage(ences, x, y, W, H, x, y, W, H); };
            g.clearRect(0, 0, w, h); g.drawImage(apagat, 0, 0);
            for (let i = 0; i < n; i++) {
                const on = Math.ceil(barres[i] * files), punta = Math.ceil(puntes[d][i] * files);
                if (on) tros(i, 0, on);
                if (punta > on) { g.globalAlpha = .85; tros(i, punta - 1, punta); g.globalAlpha = 1; }
            }
        };
    }

    // ------------------------------------------------------------------ estil
    const U = (n, v = 'u') => `calc(${n}*var(--${v}))`;
    const ESTIL = `
.hw-cos{position:relative;display:flex;margin:auto;flex:none;--txt:rgba(233,237,245,.84);--fosc:#0b0c0e;--base:#1a1b1f;color:var(--txt);--kt:4;font-family:"Avenir Next Condensed","Roboto Condensed",sans-serif-condensed,"Helvetica Neue",Arial,sans-serif;border-radius:14px;box-shadow:0 0 0 1px #000,0 1px 0 1px rgba(255,255,255,.17),0 26px 60px 6px rgba(0,0,0,.85),0 6px 12px rgba(0,0,0,.7)}
.hw-tros{position:relative;flex:none;overflow:hidden;contain:layout paint;background-color:var(--base);background-image:linear-gradient(172deg,rgba(255,255,255,.12),rgba(255,255,255,.03) 24%,rgba(0,0,0,.0) 55%,rgba(0,0,0,.36)),var(--t-gra);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 -1px 0 #000}
.hw-cos:not(.dret)>.hw-tros:first-child{border-radius:14px 0 0 14px}.hw-cos:not(.dret)>.hw-tros:last-child{border-radius:0 14px 14px 0}
.hw-cos.dret{width:100%;height:100%;flex-wrap:wrap;gap:6px;justify-content:center;align-content:center;box-shadow:none}
.hw-cos.dret>.hw-tros{border-radius:11px;box-shadow:0 0 0 1px #000,inset 0 1px 0 rgba(255,255,255,.2),0 8px 20px rgba(0,0,0,.7)}
.hw-cos.dret>.hw-tros.mescla{order:3}#dj.costat .hw-cos.dret{justify-content:flex-end;align-content:flex-start}
.hw-cos.raspallat>.hw-tros{background-image:linear-gradient(168deg,rgba(255,255,255,.16),rgba(255,255,255,.02) 22%,rgba(255,255,255,.07) 46%,rgba(0,0,0,.1) 62%,rgba(0,0,0,.42)),var(--t-rasp);--base:#25262a}
.hw-cos.blanc{--txt:#26282d;--base:#e9ebee}
.hw-cos.blanc>.hw-tros{background-image:linear-gradient(170deg,#fff,rgba(255,255,255,.2) 40%,rgba(120,125,140,.16)),var(--t-gra)}
.hw-e,.hw-r,.hw-v,.hw-h,.hw-t{position:absolute;box-sizing:border-box}
.hw-e{left:${U('var(--x)', 'ux')};top:${U('var(--y)', 'uy')};width:${U('var(--w)', 'ux')};height:${U('var(--h)', 'uy')}}
.hw-r{left:calc(var(--x)*var(--ux) - var(--w)*var(--u)/2);top:calc(var(--y)*var(--uy) - var(--w)*var(--u)/2);width:${U('var(--w)')};height:${U('var(--w)')};border-radius:50%}
.hw-v{left:calc(var(--x)*var(--ux) - var(--w)*var(--u)/2);top:${U('var(--y)', 'uy')};width:${U('var(--w)')};height:${U('var(--h)', 'uy')}}
.hw-h{left:${U('var(--x)', 'ux')};top:calc(var(--y)*var(--uy) - var(--h)*var(--u)/2);width:${U('var(--w)', 'ux')};height:${U('var(--h)')}}
/* Android no deixa cap lletra per sota de 8 px: s'escriuen quatre cops més grosses i s'encongeixen */
.hw-t{left:calc(var(--x)*var(--ux) + var(--dx,0px));top:calc(var(--y)*var(--uy) + var(--dy,0px));transform:translate(-50%,-50%) scale(.25);font-size:calc(var(--fs,var(--m)*var(--u))*var(--kt));line-height:1.12;text-align:center;white-space:nowrap;letter-spacing:.03em;font-weight:500;pointer-events:none;color:var(--txt);text-shadow:0 0 .22em var(--base),0 0 .22em var(--base),0 0 .3em var(--base)}
.hw-t svg{display:inline-block;width:1.25em;height:1.25em;vertical-align:-.25em}
/* Els rètols dels plats, sobre les plaques i sota el disc */
.hw-tros:not(.hw-mescla) .hw-t{z-index:1}
.hw-t.esq{transform:translate(0,-50%) scale(.25);transform-origin:0 50%;text-align:left}.hw-t.dreta{transform:translate(-100%,-50%) scale(.25);transform-origin:100% 50%}
.hw-cos .hw-t.amagat,.hw-cos .hw-b.mut span,.hw-cos .hw-pad.mut>span{display:none}
.hw-t.fort{font-weight:800}.hw-t.num{font-weight:800;color:#f5f7fb}.hw-t.cursiva{font-style:italic}
.hw-t.marca{font-weight:500;letter-spacing:-.05em;transform:translate(-50%,-50%) scale(.18,.25)}.hw-t.marca.esq{transform:translate(0,-50%) scale(.18,.25);transform-origin:0 50%}
.hw-t.blanca{color:#fff;text-shadow:0 4px 8px rgba(0,0,0,.45)}.hw-t.negra{color:#15161a;text-shadow:none}.hw-t.clara{color:#fff}
.hw-t.vermella,.hw-t em{color:#ff5a5a;font-style:normal}
.hw-t.verda{color:#4dffb0;text-shadow:0 0 ${U(24)} rgba(60,255,170,.75)}
.hw-t.negatiu,.hw-t.etiqueta{text-shadow:none}.hw-t.negatiu{background:rgba(228,232,240,.86);color:#111;padding:0 .45em;font-weight:700;border-radius:4px}
.hw-t.etiqueta{background:#6fb4ea;color:#0b1420;padding:0 .4em;font-weight:700}
.hw-t.fons{background:var(--base);padding:0 .35em}
.hw-t.banda{letter-spacing:.08em;border-bottom:4px solid rgba(255,255,255,.4);padding:0 .8em .25em}
.hw-t.puja{transform:translate(-50%,-50%) rotate(-38deg) scale(.25)}.hw-t.baixa{transform:translate(-50%,-50%) rotate(38deg) scale(.25)}
.hw-t.caixeta{border:6px solid currentColor;padding:.1em .3em}
.hw-linia{background:rgba(235,238,245,.5)}
.hw-cargol{background:radial-gradient(circle,#050506 0 22%,transparent 24%),conic-gradient(from 20deg,#0c0c0e,#4a4c52 14%,#121316 30%,#3a3c41 52%,#0c0c0e 70%,#55575d 86%,#0c0c0e);box-shadow:0 0 0 1px #000,0 1px 1px rgba(255,255,255,.18)}
.blanc .hw-cargol{filter:brightness(1.8)}

/* AUTO, i la llista a la Starlight: metall tornejat, corona de leds i una cúpula de vidre. --cop: el bombo que sona, d'1 a 0 */
.hw-b.hw-joia{--cop:0;--m1:#4c4f56;--m2:#eef0f4;--m3:#8d9198;--m4:#3a3d43;background:none;box-shadow:0 ${U(3)} ${U(8)} ${U(1)} rgba(0,0,0,.72);isolation:isolate;z-index:3}
.hw-b.hw-joia.negra{--m1:#17181b;--m2:#83878f;--m3:#33353a;--m4:#0a0b0d}
.hw-b.hw-joia.quadre{border-radius:22%}.hw-b.hw-joia.allargat{border-radius:99px}.hw-b.hw-joia.allargat.quadre{border-radius:8px}
.hw-joia i,.hw-joia u{position:absolute;display:block;border-radius:inherit;pointer-events:none}
.hw-joia .j-halo{inset:-44%;z-index:-1;border-radius:50%;background:radial-gradient(circle closest-side,rgba(var(--led),.9) 50%,rgba(var(--led),.32) 70%,transparent);opacity:calc(var(--k)*(.3 + var(--cop)*.7));transform:scale(calc(.84 + var(--cop)*.18));will-change:transform,opacity}
.hw-joia .j-metall{inset:0;background:conic-gradient(from 18deg,var(--m1),var(--m2) 7%,var(--m3) 14%,var(--m4) 25%,var(--m3) 35%,var(--m2) 41%,var(--m3) 50%,var(--m4) 60%,var(--m2) 72%,var(--m3) 80%,var(--m1) 90%,var(--m1));box-shadow:0 0 0 ${U(1)} #050506,inset 0 ${U(.9)} ${U(.8)} rgba(255,255,255,.7),inset 0 ${U(-1.2)} ${U(1.6)} rgba(0,0,0,.75)}
.hw-joia .j-metall::before{content:'';position:absolute;inset:0;border-radius:inherit;background:repeating-conic-gradient(rgba(0,0,0,.55) 0 1.6deg,rgba(255,255,255,.26) 1.6deg 3.2deg,transparent 3.2deg 4deg);-webkit-mask:radial-gradient(circle closest-side,transparent 89%,#000 91%);mask:radial-gradient(circle closest-side,transparent 89%,#000 91%)}
.hw-joia.quadre .j-metall::before{display:none}
.hw-joia .j-metall::after{content:'';position:absolute;inset:9.5%;border-radius:inherit;background:linear-gradient(165deg,#08090b,var(--m3) 60%,var(--m2))}
.hw-joia .j-corona{inset:12%;overflow:hidden;background:#040405;box-shadow:inset 0 ${U(1)} ${U(3)} #000}
.hw-joia .j-corona::before{content:'';position:absolute;left:50%;top:50%;width:150%;aspect-ratio:1;margin:-75% 0 0 -75%;border-radius:50%;background:conic-gradient(rgba(var(--led),.14) 0 30%,rgba(var(--led),.55) 66%,rgb(var(--led)) 90%,#fff 99%,rgba(var(--led),.14));opacity:calc(.2 + var(--k)*.8);animation:jgira 2.6s linear infinite paused;will-change:transform}
.hw-joia .j-corona::after{content:'';position:absolute;inset:0;background:repeating-conic-gradient(from -2.5deg,#050507 0 5deg,transparent 5deg 15deg)}
.hw-joia .j-vidre{inset:22%;overflow:hidden;background:radial-gradient(circle at 50% 26%,color-mix(in srgb,rgb(var(--led)) 42%,#3a3c43),color-mix(in srgb,rgb(var(--led)) 20%,#0d0d10) 62%,#040405);box-shadow:0 0 0 ${U(1.2)} #070709,0 ${U(1.4)} ${U(3)} ${U(.6)} rgba(0,0,0,.85),inset 0 ${U(-2)} ${U(4)} rgba(0,0,0,.6)}
.hw-joia .j-vidre u{inset:0;background:radial-gradient(circle at 50% 54%,color-mix(in srgb,rgb(var(--led)) 22%,#fff) 0,color-mix(in srgb,rgb(var(--led)) 58%,#fff) 34%,rgb(var(--led)) 62%,color-mix(in srgb,rgb(var(--led)) 55%,#000));opacity:calc(var(--k)*(.7 + var(--cop)*.3));will-change:opacity}
.hw-joia .j-lluis{inset:22%;z-index:2;overflow:hidden;background:radial-gradient(ellipse 60% 30% at 50% 15%,rgba(255,255,255,.88),rgba(255,255,255,.16) 72%,transparent 76%),radial-gradient(ellipse 56% 12% at 50% 95%,rgba(255,255,255,.34),transparent)}
.hw-joia .j-lluis::after{content:'';position:absolute;inset:-10%;background:linear-gradient(108deg,transparent 40%,rgba(255,255,255,.8) 50%,transparent 60%);transform:translateX(-130%)}
.hw-b.hw-joia span{z-index:1;font-weight:800;letter-spacing:.03em;color:rgba(255,255,255,.82);text-shadow:0 0 .3em rgba(0,0,0,.8)}
.hw-b.hw-joia.on span{color:#08090c;text-shadow:0 .05em .02em rgba(255,255,255,.6)}
.hw-joia.on .j-corona::before{animation-play-state:running}
.hw-joia.on .j-lluis::after{animation:jllisca 5.2s ease-in-out infinite}
.hw-joia.on:not(.viu) .j-vidre u{animation:jrespira 2.8s ease-in-out infinite}
.hw-joia.on:not(.viu) .j-halo{animation:jhalo 2.8s ease-in-out infinite}
.hw-joia.mescla .j-corona::before{background:conic-gradient(rgb(var(--a)),rgba(var(--a),.12) 46%,rgb(var(--b)) 50%,rgba(var(--b),.12) 96%,rgb(var(--a)));animation-duration:.75s;animation-direction:reverse}
/* El compte enrere: la cúpula fa de pantalla fosca, el nombre s'encén i la corona és el temps que queda */
.hw-joia .j-compte{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;font-weight:800;font-size:var(--fn,20px);line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.hw-joia .j-compte em{display:block;font-style:normal;color:color-mix(in srgb,rgb(var(--led)) 30%,#fff);text-shadow:0 0 .12em rgb(var(--led)),0 0 .4em rgb(var(--led)),0 0 .9em rgba(var(--led),.7)}
.hw-joia .j-compte em[data-n="1"]{font-size:1.2em}.hw-joia .j-compte em[data-n="3"]{font-size:.72em}
.hw-b.hw-joia.compta>span{opacity:0}.hw-joia.compta .j-compte{opacity:1;transform:scale(calc(1 + var(--cop)*.09))}
.hw-joia.compta .j-vidre{background:radial-gradient(circle at 50% 62%,color-mix(in srgb,rgb(var(--led)) 30%,#07080a),#050507 72%)}
.hw-joia.compta .j-vidre u{animation:none;opacity:calc(var(--cop)*.16)}.hw-joia.compta .j-lluis{opacity:.28}
.hw-joia.compta .j-corona::before{animation:none;opacity:1;background:conic-gradient(rgb(var(--led)) 0 calc(var(--tros)*1turn - 9deg),#fff calc(var(--tros)*1turn),rgba(var(--led),.1) calc(var(--tros)*1turn) 1turn)}
.hw-b.hw-joia.c-prop{--led:255,186,24!important}.hw-b.hw-joia:is(.c-ja,.c-ultim){--led:255,46,40!important}
.hw-joia:is(.c-ja,.c-ultim) .j-compte em{color:#fff;text-shadow:0 0 .1em #300,0 0 .35em rgb(var(--led)),0 0 .9em rgb(var(--led))}
.hw-joia.c-ja .j-compte{opacity:calc(.3 + var(--cop)*.9);transform:scale(calc(1 + var(--cop)*.16))}
.hw-joia.c-ultim .j-compte{opacity:calc(.25 + var(--cop)*1.2);transform:scale(calc(1.05 + var(--cop)*.3))}
.hw-joia:is(.c-ja,.c-ultim) .j-vidre u{opacity:calc(var(--cop)*.5)}.hw-joia.c-ultim .j-vidre u{opacity:calc(var(--cop)*.85)}
.hw-joia.c-ultim .j-corona::before{background:conic-gradient(#fff 0 calc(var(--tros)*1turn),rgba(var(--led),.16) 0)}
.hw-joia.c-mix .j-compte em{font-size:.66em;letter-spacing:.02em}
.hw-joia.c-mix .j-corona::before{animation:jgira .75s linear infinite reverse}
.hw-joia.c-mix.mescla .j-corona::before{background:conic-gradient(rgb(var(--a)),rgba(var(--a),.12) 46%,rgb(var(--b)) 50%,rgba(var(--b),.12) 96%,rgb(var(--a)))}
.hw-joia.discos svg path{animation:jfila 2.4s ease-in-out infinite}.hw-joia.discos svg path:nth-of-type(2){animation-delay:.22s}.hw-joia.discos svg path:nth-of-type(3){animation-delay:.44s}.hw-joia.discos svg path.nota{animation:none}
.hw-b.hw-joia:active,.hw-b.hw-joia.prem,.hw-b.hw-joia.toc{transform:scale(.965);filter:none;box-shadow:0 ${U(1)} ${U(3)} rgba(0,0,0,.85)}
.hw-joia:active .j-vidre,.hw-joia.prem .j-vidre,.hw-joia:active .j-lluis,.hw-joia.prem .j-lluis,.hw-joia.toc .j-vidre,.hw-joia.toc .j-lluis{transform:translateY(${U(1)}) scale(.94)}
.hw-joia.prem .j-halo,.hw-joia.toc .j-halo{animation:none!important;opacity:.95;transform:scale(1.1)}
/* MIX, a les puntes del crossfader: vidre fumat amb les lletres il·luminades per darrere, del color del plat on va */
.hw-b:is(.hw-mix,.hw-energia){border-radius:${U(6)};background:none;box-shadow:0 ${U(2)} ${U(5)} ${U(.6)} rgba(0,0,0,.7);isolation:isolate;z-index:3;--m1:#17181b;--m2:#878b93;--m3:#383a40;--m4:#0a0b0d}
.hw-b.hw-mix.esquerra{border-radius:99px ${U(6)} ${U(6)} 99px}.hw-b.hw-mix.dreta{border-radius:${U(6)} 99px 99px ${U(6)}}
:is(.hw-mix,.hw-energia) i{position:absolute;display:block;border-radius:inherit;pointer-events:none}
:is(.hw-mix,.hw-energia) .j-metall{inset:0;background:linear-gradient(178deg,var(--m2),var(--m3) 22%,var(--m1) 55%,var(--m4) 78%,var(--m3));box-shadow:0 0 0 ${U(1)} #050506,inset 0 ${U(.8)} ${U(.6)} rgba(255,255,255,.55),inset 0 ${U(-1)} ${U(1.4)} rgba(0,0,0,.8),0 0 ${U(16)} rgba(var(--led),calc(var(--k)*.6))}
:is(.hw-mix,.hw-energia) .m-vidre{inset:max(2px,${U(2.8)});background:radial-gradient(ellipse 80% 120% at 50% 60%,rgba(var(--led),calc(var(--k)*.55)),transparent 78%),linear-gradient(180deg,#1b1c21,#060608 58%,#0f1013);box-shadow:0 0 0 ${U(.8)} #000,inset 0 ${U(1)} ${U(3)} #000,inset 0 0 0 ${U(1)} rgba(var(--led),calc(.14 + var(--k)*.6))}
:is(.hw-mix,.hw-energia) .j-lluis{inset:max(2px,${U(2.8)});background:linear-gradient(180deg,rgba(255,255,255,.3),rgba(255,255,255,.07) 42%,transparent 43%)}
.hw-b.hw-mix span{z-index:1;display:flex;align-items:center;gap:.28em;font-weight:800;letter-spacing:.04em;color:rgba(var(--led),calc(.5 + var(--k)*.5))}
.hw-mix span b{font-weight:800;min-width:1.9em;text-align:center}.hw-mix span svg{height:.92em}.hw-mix.esquerra svg{transform:scaleX(-1)}
.hw-b.hw-mix.on span{color:color-mix(in srgb,rgb(var(--led)) 52%,#fff);text-shadow:0 0 .35em rgb(var(--led)),0 0 .9em rgba(var(--led),.8)}
.hw-mix path{opacity:.5}.hw-mix.on path{animation:mcorre 1.5s linear infinite}.hw-mix.on path:nth-child(2){animation-delay:.18s}.hw-mix.on path:nth-child(3){animation-delay:.36s}
.hw-mix.corre path{animation-duration:.5s!important}.hw-mix.corre path:nth-child(2){animation-delay:.08s}.hw-mix.corre path:nth-child(3){animation-delay:.16s}
.hw-b.hw-mix.para{--led:255,58,58!important;--k:.8}.hw-mix.para svg{display:none}
.hw-mix.para .m-vidre{background:radial-gradient(ellipse 80% 130% at 50% 55%,#ff5a5a,#d0121c 60%,#6d040b)}.hw-b.hw-mix.para span{color:#fff;text-shadow:0 .04em .12em rgba(60,0,0,.9)}
.hw-b:is(.hw-mix,.hw-energia):active,.hw-b:is(.hw-mix,.hw-energia).prem,.hw-b:is(.hw-mix,.hw-energia).toc{transform:translateY(${U(1)}) scale(.97);filter:brightness(1.25);box-shadow:0 ${U(.6)} ${U(2)} rgba(0,0,0,.9)}
/* L'ENERGIA: un visor amb les tres paraules en un tambor, i tres barres que salten més com més amunt */
.hw-b.hw-energia{border-radius:${U(7)}}
.hw-b.hw-energia[data-n="0"]{--led:88,214,255!important;--k:.62;--n:0}.hw-b.hw-energia[data-n="1"]{--k:.85;--n:1}.hw-b.hw-energia[data-n="2"]{--led:255,64,150!important;--n:2}
.hw-b.hw-energia span{z-index:1;display:flex;align-items:center;justify-content:center;gap:.4em;font-weight:800;letter-spacing:.03em;color:color-mix(in srgb,rgb(var(--led)) 46%,#fff);text-shadow:0 0 .35em rgb(var(--led)),0 0 .9em rgba(var(--led),.7)}
.hw-energia em{display:grid;font-style:normal;height:1.3em;line-height:1.3em;overflow:hidden;perspective:4em}
.hw-energia b{grid-area:1/1;text-align:center;font-weight:inherit;--on:calc(var(--i) - var(--n));opacity:0;transform:translateY(calc(var(--on)*1.2em)) rotateX(calc(var(--on)*-70deg));transition:transform .42s cubic-bezier(.3,1.5,.5,1),opacity .3s}
.hw-energia[data-n="0"] b:nth-child(1),.hw-energia[data-n="1"] b:nth-child(2),.hw-energia[data-n="2"] b:nth-child(3){opacity:1}
.hw-energia .e-barres{display:flex;align-items:flex-end;gap:.16em;height:1em;width:1.5em;text-decoration:none}
.hw-energia .e-barres u{flex:1;height:100%;border-radius:.1em;transform-origin:50% 100%;background:rgb(var(--led));box-shadow:0 0 .4em rgba(var(--led),.9);animation:ebarra 1.5s ease-in-out infinite alternate}
.hw-energia .e-barres u:nth-child(1){height:46%}.hw-energia .e-barres u:nth-child(2){height:72%;animation-delay:-.5s}.hw-energia .e-barres u:nth-child(3){animation-delay:-.9s}
.hw-energia[data-n="1"] .e-barres u{animation-duration:.6s}.hw-energia[data-n="2"] .e-barres u{animation-duration:.24s}
.hw-energia[data-n="0"] .e-barres u:nth-child(n+2),.hw-energia[data-n="1"] .e-barres u:nth-child(3){animation:none;transform:none;background:rgba(255,255,255,.17);box-shadow:none}
.hw-energia[data-n="2"] .e-barres u:nth-child(1){--led:70,200,255}.hw-energia[data-n="2"] .e-barres u:nth-child(2){--led:255,214,50}
.hw-energia.viu .e-barres u{animation:none;transform:scaleY(calc(.5 + var(--cop)*.5))}
.hw-energia[data-n="2"] .m-vidre{background:linear-gradient(100deg,rgba(60,190,255,.55),rgba(150,70,255,.5) 25%,rgba(255,40,140,.6) 50%,rgba(255,180,40,.5) 75%,rgba(60,190,255,.55)) 0 0/300% 100%,#08080b;animation:efesta 3.2s linear infinite}
.hw-energia[data-n="2"].viu .m-vidre{filter:brightness(calc(.75 + var(--cop)*.8))}
.hw-energia.pila span{flex-direction:column;gap:.12em}.hw-energia.pila .e-barres{width:2.6em;height:.95em}
@keyframes ebarra{0%{transform:scaleY(.5)}100%{transform:scaleY(1)}}
@keyframes efesta{to{background-position:-300% 0,0 0}}
@keyframes mcorre{0%,60%,100%{opacity:.28}18%{opacity:1}}
@keyframes jgira{to{transform:rotate(1turn)}}
@keyframes jllisca{0%,58%{transform:translateX(-130%)}86%,100%{transform:translateX(130%)}}
@keyframes jrespira{0%,100%{opacity:.66}50%{opacity:1}}
@keyframes jhalo{0%,100%{opacity:.3;transform:scale(.86)}50%{opacity:.72;transform:scale(.98)}}
@keyframes jfila{0%,45%,100%{opacity:1}20%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.hw-joia *,.hw-joia *::before,.hw-joia *::after,.hw-mix path,.hw-energia *{animation:none!important;transition:none!important}}

/* Panells */
.hw-placa{border-radius:${U(4)}}
.hw-placa.marc{border:1px solid rgba(235,238,245,.34)}.hw-placa.marc.suau{border-color:rgba(255,255,255,.05);background:rgba(0,0,0,.2);box-shadow:inset 0 1px 6px rgba(0,0,0,.6)}
.hw-placa.fosca{background:linear-gradient(180deg,#0c0d0f,#141518);box-shadow:inset 0 2px 7px #000,0 1px 0 rgba(255,255,255,.09);border-radius:${U(3)}}
.hw-placa.z0{border-radius:0;background:linear-gradient(180deg,rgba(0,0,0,.62),rgba(0,0,0,.42))}
.hw-placa.negre{background:linear-gradient(165deg,#1a1b1e,#030304 40%,#070708);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),inset 0 0 10px #000;border-radius:${U(3)}}.hw-placa.negre.z0{border-radius:0}
.hw-placa.vidre{background:linear-gradient(105deg,rgba(255,255,255,.13),rgba(255,255,255,.02) 32%,transparent 33%),#050507;box-shadow:inset 0 0 8px #000,0 1px 0 rgba(255,255,255,.12);border-radius:${U(3)}}
.hw-placa.plata{background:linear-gradient(172deg,rgba(255,255,255,.65),transparent 30%,rgba(0,0,0,.2)),linear-gradient(180deg,#b3b6bb,#8b8e94),var(--t-gra);background-blend-mode:normal;box-shadow:inset 0 1px 0 #fff8,inset 0 -1px 0 #0006,0 1px 4px rgba(0,0,0,.6);border-radius:${U(2)}}
.hw-placa.plata::after{content:'';position:absolute;inset:0;background:var(--t-rasp);opacity:.8;border-radius:inherit}
.hw-placa.gris{background:linear-gradient(180deg,rgba(255,255,255,.13),rgba(255,255,255,.05));box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 2px 6px rgba(0,0,0,.4);border-radius:0}
.blanc .hw-placa.gris{background:linear-gradient(180deg,#d3d6db,#dfe1e5);box-shadow:inset 0 1px 0 #b9bcc2,inset 0 -1px 0 #c6c9ce}
.hw-placa.capsula{background:rgba(0,0,0,.36);border-radius:99px;transform:rotate(-43deg) scale(1.02,.5);box-shadow:inset 0 1px 4px #000}
.hw-placa.relleu{background:var(--t-rasp),linear-gradient(90deg,#0c0d0f,#2c2e33 5%,#1d1e22 14%,#1d1e22 86%,#2c2e33 95%,#0c0d0f);border-radius:0 0 ${U(5)} ${U(5)};box-shadow:0 3px 9px #000}
.hw-placa.esglao{border-radius:0;background:linear-gradient(180deg,#000 0 2%,#26272b 5%,#101114 60%,#0a0a0c);box-shadow:0 -1px 0 rgba(255,255,255,.14)}
.hw-buit{border-radius:22%;background:#0e0f11;box-shadow:inset 0 3px 10px #000,0 1px 0 rgba(255,255,255,.2);clip-path:polygon(26% 0,74% 0,100% 26%,100% 74%,74% 100%,26% 100%,0 74%,0 26%)}
.hw-malla{background:radial-gradient(circle,rgba(255,255,255,.34) 0 28%,transparent 32%) 0 0/${U(3.4)} ${U(3.4)},rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12)}
.hw-commuta{background:linear-gradient(90deg,transparent 55%,#50535a 56% 78%,transparent 79%),linear-gradient(#050506,#16171a);border-radius:${U(3)};border:1px solid rgba(255,255,255,.3);box-shadow:inset 0 1px 4px #000}
.hw-cerca span{position:absolute;left:50%;bottom:50%;height:200%;transform-origin:50% 100%;transform:translateX(-50%) rotate(38.5deg) scale(.25);font-size:calc(3.1cqw*var(--kt));line-height:1;padding-top:2.8%;font-weight:800;letter-spacing:.1em;color:#15161a;white-space:nowrap}
.hw-cerca{container-type:size;-webkit-mask:radial-gradient(circle closest-side,transparent 94%,#000 94.6%);mask:radial-gradient(circle closest-side,transparent 94%,#000 94.6%);background:conic-gradient(from 12deg,#e9ecf1 0 2deg,transparent 0 4deg,#e9ecf1 0 7deg,transparent 0 9deg,#e9ecf1 0 44deg,transparent 0 46deg,#e9ecf1 0 49deg,transparent 0 51deg,#e9ecf1 0 53deg,transparent 0)}

/* Llums: --k diu quanta n'hi ha */
.hw-tros [data-llum],.hw-b,.hw-pad{--k:0}
.hw-tros .mig{--k:.34}.hw-tros .on{--k:1}
.hw-led{background:radial-gradient(circle at 50% 42%,rgba(255,255,255,calc(var(--k)*.95)) 0 24%,rgba(var(--led),calc(.16 + var(--k)*.84)) 56%,rgba(var(--led),calc(.08 + var(--k)*.7)) 100%),#0a0a0c;box-shadow:0 0 0 ${U(.8)} #000,0 ${U(.8)} 0 ${U(.8)} rgba(255,255,255,.14),0 0 ${U(6)} rgba(var(--led),calc(var(--k)*1)),0 0 ${U(18)} rgba(var(--led),calc(var(--k)*.65))}
.hw-led.quadrat{border-radius:${U(1.5)}}
.hw-fletxa{border-radius:0;height:calc(var(--w)*var(--kh)*var(--u));top:calc(var(--y)*var(--uy) - var(--w)*var(--kh)*var(--u)/2);transform:rotate(var(--gir))}
.hw-fletxa::before{content:'';position:absolute;inset:0;clip-path:polygon(50% 0,100% 100%,0 100%);background:rgba(var(--led),calc(.24 + var(--k)*.76))}
.hw-fletxa.on{filter:drop-shadow(0 0 ${U(3)} rgb(var(--led))) drop-shadow(0 0 ${U(9)} rgba(var(--led),.8))}
.hw-fletxa.on::before{background:linear-gradient(0deg,#fff,rgb(var(--led)) 70%)}

/* Botons */
.hw-b{display:grid;place-items:center;padding:0;border:0;touch-action:none;cursor:pointer;color:var(--txt);font:500 ${U('var(--m,8)')}/1.05 inherit;font-family:inherit;font-size:${U('var(--m,8)')};line-height:1.05;letter-spacing:.02em;text-align:center;border-radius:${U(2.5)};background:linear-gradient(178deg,#3b3d42,#232428 16%,#17181b 82%,#0a0a0c);box-shadow:0 0 0 ${U(1)} #050506,0 ${U(2)} ${U(3)} ${U(.6)} rgba(0,0,0,.75),inset 0 ${U(.8)} 0 rgba(255,255,255,.22),inset 0 ${U(-1.4)} ${U(2)} rgba(0,0,0,.65)}
.hw-b.hw-r{border-radius:50%}
.hw-b::before{content:'';position:absolute;inset:${U(-5)}}
.hw-b span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.25);font-size:calc(var(--fs,var(--m,8)*var(--u))*var(--kt));pointer-events:none;color:rgba(255,255,255,calc(.78 + var(--k)*.22));white-space:nowrap}
.hw-b svg{display:block;height:1em;width:auto}
.hw-b:active,.hw-b.prem,.hw-b.toc{transform:translateY(${U(.8)});filter:brightness(.86);box-shadow:0 0 0 ${U(1)} #050506,0 ${U(.4)} ${U(1)} rgba(0,0,0,.8),inset 0 ${U(1.5)} ${U(4)} rgba(0,0,0,.8)}
.hw-b.goma::after{content:'';position:absolute;left:26%;right:26%;bottom:${U(2)};height:${U(1.6)};border-radius:9px;background:rgba(var(--led),calc(.16 + var(--k)*.84));box-shadow:0 0 ${U(4)} rgba(var(--led),var(--k)),0 0 ${U(12)} rgba(var(--led),calc(var(--k)*.7))}
.hw-b.goma span{margin-top:-3%}
.hw-b.vora,.hw-b.contorn{background:linear-gradient(170deg,#1d1e22,#08080a 45%,#0e0f11);box-shadow:0 0 0 ${U(1)} #000,inset 0 0 0 ${U(1.7)} rgba(var(--led),calc(.42 + var(--k)*.58)),inset 0 0 ${U(9)} rgba(var(--led),calc(var(--k)*.55)),0 0 ${U(5)} rgba(var(--led),calc(var(--k)*.85)),0 0 ${U(19)} rgba(var(--led),calc(var(--k)*.55))}
.hw-b.vora span{color:rgba(var(--led),calc(.66 + var(--k)*.34));text-shadow:0 0 ${U(5)} rgba(var(--led),var(--k)),0 0 ${U(12)} rgba(var(--led),calc(var(--k)*.7));font-weight:600}
.hw-b.vora.on span{color:color-mix(in srgb,rgb(var(--led)) 55%,#fff)}
.hw-b.vora.gran{border-radius:${U(4)}}
.hw-b.vora.esq span{left:${U(4)};top:${U(4)};transform-origin:0 0;transform:scale(.25)}
.hw-b.fos{box-shadow:0 0 0 ${U(1)} #000,inset 0 0 0 ${U(1.7)} rgba(222,226,235,.72),inset 0 0 ${U(14)} rgba(var(--led),calc(var(--k)*.5)),0 0 ${U(9)} rgba(var(--led),calc(var(--k)*.6))}
.hw-b.ple.vora{background:linear-gradient(170deg,rgba(var(--led),calc(.2 + var(--k)*.65)),rgba(var(--led),calc(.1 + var(--k)*.5)))}
.hw-b.capsE{border-radius:99px ${U(5)} ${U(5)} 99px}.hw-b.capsD{border-radius:${U(5)} 99px 99px ${U(5)}}
.hw-b.clar{background:linear-gradient(178deg,rgba(255,255,255,calc(.5 + var(--k)*.5)),rgba(214,219,228,calc(.46 + var(--k)*.54)));box-shadow:0 0 0 ${U(1)} #000,inset 0 0 0 ${U(1.4)} rgba(20,21,25,.55),0 0 ${U(7)} rgba(var(--led),calc(var(--k)*.9)),0 0 ${U(20)} rgba(var(--led),calc(var(--k)*.55))}
.hw-b.clar span{color:#0d0e11;font-weight:700}
.hw-b.tecla{border-radius:${U(3)};background:linear-gradient(180deg,#2c2e33,#0c0d0f 14%,#141519 60%,#060607);--led:70,150,255}
.hw-b.tecla span{font-weight:700;color:#eef1f7;margin-top:-5%}
.hw-b.tecla::after{content:'';position:absolute;left:17%;right:17%;bottom:${U(3)};height:${U(3)};border-radius:${U(1)};background:linear-gradient(90deg,rgba(var(--led),calc(.3 + var(--k)*.7)),rgba(255,255,255,calc(var(--k)*.9)) 50%,rgba(var(--led),calc(.3 + var(--k)*.7)));box-shadow:0 0 ${U(5)} rgba(var(--led),calc(.15 + var(--k)*.85)),0 0 ${U(16)} rgba(var(--led),calc(var(--k)*.8))}
.hw-b.tecla.contorn{box-shadow:0 0 0 ${U(3)} rgba(110,185,245,.95),0 ${U(3)} ${U(6)} ${U(3)} #000,inset 0 ${U(.8)} 0 rgba(255,255,255,.22)}
.hw-b.contorn{border-radius:${U(7)};box-shadow:0 0 0 ${U(1)} #000,inset 0 0 0 ${U(3)} color-mix(in srgb,rgb(var(--led)) calc(var(--k)*100%),#8a8e96),inset 0 0 ${U(12)} rgba(var(--led),calc(var(--k)*.75)),0 0 ${U(9)} rgba(var(--led),calc(var(--k)*.95)),0 0 ${U(26)} rgba(var(--led),calc(var(--k)*.6))}
.hw-b.contorn span{color:color-mix(in srgb,rgb(var(--led)) calc(var(--k)*70%),#d9dde5);font-weight:600;letter-spacing:.06em}
.hw-b.vertical span{writing-mode:vertical-rl;letter-spacing:.14em}
.hw-b.vermellplat{background:linear-gradient(180deg,#ff5a5e,#c81f28 55%,#a0131c)}.hw-b.vermellplat span{color:#fff}
.hw-b.doble{background:linear-gradient(180deg,#e03039 0 34%,#101114 35%)}.hw-b.doble span{margin-top:9%;color:#eef1f6}
.hw-b.neon{border-radius:${U(2)};background:linear-gradient(175deg,#26272d,#0c0c10);box-shadow:0 0 0 ${U(2.4)} rgba(var(--led),calc(.55 + var(--k)*.45)),0 0 ${U(7)} ${U(1.6)} rgba(var(--led),calc(.4 + var(--k)*.6)),0 0 ${U(20)} ${U(1)} rgba(var(--led),calc(.12 + var(--k)*.6))}
.hw-b.neon span{color:color-mix(in srgb,rgb(var(--led)) calc(20% + var(--k)*30%),#fff);text-shadow:0 0 ${U(5)} rgba(var(--led),calc(.3 + var(--k)*.7))}
.hw-b.gel{background:radial-gradient(circle at 50% 38%,rgba(255,255,255,calc(.35 + var(--k)*.6)),rgba(var(--led),calc(.35 + var(--k)*.65)) 62%);box-shadow:0 0 0 ${U(1)} rgba(0,0,0,.25),0 0 ${U(8)} rgba(var(--led),calc(var(--k)*.95)),0 0 ${U(24)} rgba(var(--led),calc(var(--k)*.7)),inset 0 ${U(-2)} ${U(4)} rgba(0,0,0,.22)}.hw-b.gel span{color:#fff}
.hw-b.cromat{background:conic-gradient(from 30deg,#666a71,#f5f6f8 12%,#7d8188 25%,#e6e8eb 40%,#5e6168 55%,#f0f1f4 68%,#7a7d84 82%,#666a71);box-shadow:0 0 0 ${U(2)} #3c3e44,0 ${U(3)} ${U(6)} rgba(0,0,0,.5),0 0 ${U(12)} rgba(var(--led),var(--k))}.hw-b.cromat span{color:#1c1d21}
.hw-b.rodo.ple{background:radial-gradient(circle,rgba(255,255,255,calc(.42 + var(--k)*.58)) 0 42%,rgba(200,215,240,calc(.35 + var(--k)*.55)) 70%,#33353b);box-shadow:0 0 0 ${U(2)} #08080a,0 0 ${U(12)} rgba(var(--led),var(--k)),0 0 ${U(30)} rgba(var(--led),calc(var(--k)*.6))}

/* Pads de silicona, amb la llum a dins */
.hw-pad{--led:255,255,255;padding:0;border:0;touch-action:none;cursor:pointer;border-radius:${U(4)};background:radial-gradient(ellipse 62% 58% at 50% 52%,rgba(255,255,255,calc(var(--k)*.82)),rgba(var(--led),calc(var(--k)*.95)) 58%,transparent 100%),linear-gradient(180deg,rgba(var(--led),calc(.2 + var(--k)*.8)),rgba(var(--led),calc(.13 + var(--k)*.72))),var(--t-gra),#1c1d21;box-shadow:0 0 0 ${U(1.6)} #020203,0 ${U(2)} ${U(3)} ${U(1.6)} rgba(0,0,0,.65),0 0 ${U(11)} ${U(1)} rgba(var(--led),calc(var(--k)*.8)),0 0 ${U(34)} rgba(var(--led),calc(var(--k)*.5)),inset 0 ${U(1.4)} ${U(1)} rgba(255,255,255,calc(.16 + var(--k)*.4)),inset 0 ${U(-3)} ${U(5)} rgba(0,0,0,.4),inset 0 0 ${U(7)} rgba(0,0,0,.3)}
.hw-pad>b{position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(158deg,rgba(255,255,255,.2),transparent 36%)}
.hw-pad>span{position:absolute;right:9%;bottom:5%;transform-origin:100% 100%;transform:scale(.25);line-height:1;font-weight:700;font-size:calc(var(--fs,6.5*var(--u))*var(--kt));color:rgba(0,0,0,calc(.25 + var(--k)*.5));pointer-events:none}
.hw-pad:active,.hw-pad.prem,.hw-pad.toc{transform:scale(.965);filter:brightness(1.16)}
.hw-pad.llet{border-radius:${U(6)};background:radial-gradient(ellipse 60% 56% at 50% 50%,rgba(255,255,255,calc(.35 + var(--k)*.5)),rgba(var(--led),calc(var(--k)*.92)) 64%,rgba(var(--led),var(--k)) 100%),linear-gradient(180deg,#d9dbe2,#aeb1ba)}
.hw-pad.fort{border:${U(1.2)} solid rgba(0,0,0,.7)}
.hw-pad.contorn{background:linear-gradient(160deg,#1f2126,#08080a 50%,#0f1013);box-shadow:0 0 0 ${U(1.2)} #000,inset 0 0 0 ${U(2.4)} rgba(var(--led),calc(.25 + var(--k)*.75)),inset 0 0 ${U(12)} rgba(var(--led),calc(.12 + var(--k)*.6)),0 0 ${U(8)} rgba(var(--led),calc(.1 + var(--k)*.9)),0 0 ${U(26)} rgba(var(--led),calc(var(--k)*.65))}
.hw-pad.contorn>span{left:9%;right:auto;top:7%;bottom:auto;transform-origin:0 0;font-size:calc(var(--fs,11*var(--u))*var(--kt));color:rgba(var(--led),calc(.5 + var(--k)*.5))}
.hw-pad.clar{background:radial-gradient(ellipse 80% 76% at 50% 55%,rgba(150,225,255,calc(var(--k)*.95)),transparent),linear-gradient(180deg,rgb(var(--led)),rgb(12,140,232));opacity:1;filter:saturate(calc(.55 + var(--k)*.55)) brightness(calc(.72 + var(--k)*.42));box-shadow:0 0 0 ${U(1)} rgba(0,60,120,.6),0 ${U(2)} ${U(4)} rgba(0,40,90,.35),0 0 ${U(18)} rgba(var(--led),calc(.2 + var(--k)*.75)),inset 0 ${U(1.6)} ${U(2)} rgba(255,255,255,.55),inset 0 ${U(-3)} ${U(6)} rgba(0,40,110,.35)}

/* Potenciòmetres */
.hw-roda{--v:.5;touch-action:none;cursor:ns-resize;filter:drop-shadow(0 ${U(4)} ${U(3)} rgba(0,0,0,.72))}
.hw-roda::before{content:'';position:absolute;inset:${U(-7)};border-radius:50%}
.hw-roda u{position:absolute;inset:-25%;border-radius:50%;background:repeating-conic-gradient(from 223.6deg,rgba(236,240,247,.85) 0 2.8deg,transparent 2.8deg 27deg);-webkit-mask:radial-gradient(circle closest-side,transparent 86%,#000 87%),conic-gradient(from 222deg,#000 0 276deg,transparent 0);-webkit-mask-composite:source-in;mask:radial-gradient(circle closest-side,transparent 86%,#000 87%),conic-gradient(from 222deg,#000 0 276deg,transparent 0);mask-composite:intersect}
.blanc .hw-roda u{background:repeating-conic-gradient(from 223.6deg,rgba(30,32,38,.7) 0 2.8deg,transparent 2.8deg 27deg)}
.hw-roda i,.hw-roda b{position:absolute;inset:0;border-radius:50%}
.hw-roda i{background:linear-gradient(#fff,#e9ecf2) 50% 5%/11% 35% no-repeat,radial-gradient(circle closest-side,#2f3136 0 60%,#191a1d 70%,#050506 72% 76%,transparent 77%),repeating-conic-gradient(#3e4147 0 5deg,#0b0c0e 7deg 13deg,#3e4147 15deg);transform:rotate(calc(-135deg + var(--v)*270deg))}
.hw-roda b{pointer-events:none;background:radial-gradient(circle at 36% 24%,rgba(255,255,255,.4),transparent 42%),radial-gradient(circle at 64% 84%,rgba(0,0,0,.5),transparent 55%);box-shadow:inset 0 0 0 ${U(.7)} rgba(0,0,0,.8),inset 0 ${U(1)} ${U(1)} rgba(255,255,255,.3)}
.hw-roda.metall i{background:linear-gradient(#0c0d0f,#0c0d0f) 50% 3%/9% 30% no-repeat,radial-gradient(circle closest-side,transparent 0 66%,#0a0a0c 68% 74%,transparent 76%),repeating-conic-gradient(#3e4147 0 5deg,#0b0c0e 7deg 13deg,#3e4147 15deg)}
.hw-roda.metall b{background:conic-gradient(from 25deg,#73767d,#f7f8fa 9%,#8a8d94 20%,#dfe1e5 34%,#64676e 48%,#fbfcfd 60%,#7e8188 72%,#e8eaed 86%,#73767d);-webkit-mask:radial-gradient(circle closest-side,#000 64%,transparent 67%);mask:radial-gradient(circle closest-side,#000 64%,transparent 67%);box-shadow:none}
.hw-roda.metall:not(.hw-enc)::after,.hw-roda.collblanc:not(.hw-enc)::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:50%;background:linear-gradient(#0c0d0f,#0c0d0f) 50% 18%/7% 28% no-repeat;transform:rotate(calc(-135deg + var(--v)*270deg))}
.hw-roda.banda u{background:conic-gradient(from 225deg,rgba(236,240,247,.92) 0 38deg,transparent 0 44deg,rgba(236,240,247,.92) 0 74deg,transparent 0 196deg,rgba(236,240,247,.92) 0 226deg,transparent 0 232deg,rgba(236,240,247,.92) 0 270deg,transparent 0)}
.hw-roda.blanca i{background:linear-gradient(#fff,#fff) 50% 2%/17% 34% no-repeat,repeating-conic-gradient(#33353b 0 6deg,#0a0b0c 8deg 14deg,#33353b 16deg)}
.hw-roda.blanca b{background:radial-gradient(circle at 40% 30%,#fff,#dfe2e8 52%,#a9adb6);-webkit-mask:radial-gradient(circle closest-side,#000 46%,transparent 49%);mask:radial-gradient(circle closest-side,#000 46%,transparent 49%);box-shadow:none}
.hw-roda.anellplata u{inset:-30%;background:repeating-conic-gradient(#c9ccd2 0 1.6deg,#4d5057 1.6deg 4deg);-webkit-mask:radial-gradient(circle closest-side,transparent 80%,#000 81%);mask:radial-gradient(circle closest-side,transparent 80%,#000 81%)}
.hw-roda.taronja i{background:linear-gradient(#ffa52a,#ff8a00) 50% 3%/10% 42% no-repeat,radial-gradient(circle closest-side,#2a2b2f 0 62%,#141517 74%,transparent 75%),repeating-conic-gradient(#33353a 0 8deg,#0c0d0e 11deg 18deg,#33353a 21deg)}
.hw-roda.taronja{box-shadow:0 ${U(2.5)} 0 ${U(1)} #ef8a10;filter:drop-shadow(0 ${U(4)} ${U(4)} rgba(0,0,0,.35))}
.hw-roda.collblanc{filter:drop-shadow(0 ${U(4)} ${U(5)} rgba(0,0,0,.4))}
.hw-roda.collblanc i{background:radial-gradient(circle closest-side,#1c1d20 0 62%,#050506 64% 67%,transparent 68%),conic-gradient(from 10deg,#fff,#d6d9de 20%,#fff 40%,#c9ccd2 62%,#fff 82%,#fff)}
.hw-roda.collblanc::after{background:linear-gradient(#fff,#e4e7ec) 50% 18%/9% 34% no-repeat!important}
.hw-roda.halo::after{content:'';position:absolute;inset:-20%;border-radius:50%;pointer-events:none;box-shadow:0 0 0 ${U(3)} rgba(var(--led),.9) inset,0 0 ${U(10)} rgba(var(--led),.85),0 0 ${U(24)} rgba(var(--led),.45);z-index:-1}
.hw-enc{cursor:grab}.hw-enc u{display:none}
.hw-enc i{background:radial-gradient(circle closest-side,#303238 0 62%,#17181b 74%,transparent 76%),repeating-conic-gradient(#45484f 0 5deg,#0b0c0e 7deg 13deg,#45484f 15deg);transform:rotate(calc(var(--g,0)*1deg))}
.hw-enc.metall i{background:repeating-conic-gradient(#5a5d64 0 5deg,#0f1012 7deg 13deg,#5a5d64 15deg)}
.hw-enc.anellplata u{display:block}
.hw-enc.negra b{background:radial-gradient(circle at 50% 12%,rgba(255,255,255,.4),transparent 34%),radial-gradient(circle closest-side,#1b1c1f 0 60%,#33353a 72%,#0e0f11 84%);box-shadow:inset 0 0 0 ${U(1.4)} #55585f,inset 0 ${U(-4)} ${U(8)} #000}
.hw-enc.crom i{background:conic-gradient(from 10deg,#7a7d83,#fff 14%,#8b8e95 28%,#f3f4f6 46%,#6f727a 60%,#fff 76%,#7a7d83)}
.hw-enc.crom b{background:radial-gradient(circle at 42% 28%,#fff,#d8dbe0 34%,#8f939b 72%,#c9ccd2);inset:13%;box-shadow:inset 0 0 ${U(5)} rgba(0,0,0,.35)}
.hw-enc.anell::after{content:'';position:absolute;inset:-22%;z-index:-1;border-radius:50%;pointer-events:none;background:radial-gradient(circle closest-side,transparent 80%,rgba(255,255,255,.75) 87%,rgb(var(--led)) 90% 97%,transparent);box-shadow:0 0 ${U(13)} rgba(var(--led),.85),0 0 ${U(34)} rgba(var(--led),.5)}

/* Faders */
.hw-fad{--v:.5;touch-action:none;cursor:ns-resize}
.hw-fad.horitz{cursor:ew-resize}
.hw-fad::before{content:'';position:absolute;left:50%;top:0;bottom:0;width:${U(6)};margin-left:${U(-3)};border-radius:${U(3)};background:#000;box-shadow:inset 0 ${U(2)} ${U(3)} #000,0 0 0 ${U(1)} #26282d,0 ${U(1)} 0 ${U(1)} rgba(255,255,255,.2)}
.hw-fad u{position:absolute;left:4%;right:4%;top:5%;bottom:5%;background:repeating-linear-gradient(180deg,rgba(232,236,244,.72) 0 1px,transparent 1px calc((100% - 1px)/10));-webkit-mask:linear-gradient(90deg,#000 0 27%,transparent 27% 73%,#000 73%);mask:linear-gradient(90deg,#000 0 27%,transparent 27% 73%,#000 73%)}
.blanc .hw-fad u{background:repeating-linear-gradient(180deg,rgba(30,32,38,.65) 0 1px,transparent 1px calc((100% - 1px)/10))}
.hw-fad>i{position:absolute;left:7%;right:7%;height:${U('var(--cap)')};top:calc((1 - var(--v))*(100% - var(--cap)*var(--u)));border-radius:${U(3)};background:linear-gradient(180deg,#5b5e65,#2c2e32 8%,#17181b 38%,#f6f7f9 45% 55%,#0d0e10 62%,#26282c 90%,#0a0a0c);box-shadow:0 0 0 ${U(.8)} #000,0 ${U(6)} ${U(7)} rgba(0,0,0,.75),inset 0 ${U(1)} 0 rgba(255,255,255,.4)}
.hw-fad.crom>i{background:linear-gradient(90deg,rgba(0,0,0,.4),transparent 12% 88%,rgba(0,0,0,.45)),linear-gradient(180deg,#d9dce1,#8d9098 10%,#e9ebee 26%,#696c73 42%,#0b0c0e 46% 54%,#a7aab1 58%,#53565d 80%,#1b1c1f)}
.hw-fad.gran>i{border-radius:${U(4)};background:linear-gradient(180deg,#4b4e55,#18191c 12%,#26282d 40%,#fff 47% 53%,#08080a 57%,#1d1e22 86%,#3a3c42)}
.hw-fad.blanc>i{background:linear-gradient(180deg,#3a3c42,#0e0f11 30%,#fff 34%,#e4e7ec 62%,#0e0f11 66%,#26282c);--txt:#fff}
.hw-fad.ultra>i{border-radius:${U(4)};background:linear-gradient(180deg,#53565d,#232427 9%,#101113 34%,#1c1d20 45%,#ff9a1a 47% 53%,#101113 56%,#2a2b2f 82%,#0a0a0b);box-shadow:0 0 0 ${U(1.5)} #3a3c41,0 ${U(5)} ${U(8)} rgba(0,0,0,.45),inset 0 ${U(1)} 0 rgba(255,255,255,.45)}
.hw-fad.horitz::before{left:0;right:0;top:50%;bottom:auto;width:auto;margin:${U(-3)} 0 0;height:${U(6)}}
.hw-fad.horitz u{left:5%;right:5%;top:8%;bottom:8%;background:repeating-linear-gradient(90deg,rgba(232,236,244,.72) 0 1px,transparent 1px calc((100% - 1px)/8));-webkit-mask:linear-gradient(180deg,#000 0 32%,transparent 32% 68%,#000 68%);mask:linear-gradient(180deg,#000 0 32%,transparent 32% 68%,#000 68%)}
.blanc .hw-fad.horitz u{background:repeating-linear-gradient(90deg,rgba(30,32,38,.65) 0 1px,transparent 1px calc((100% - 1px)/8))}
.hw-fad.horitz>i{top:4%;bottom:4%;right:auto;height:auto;width:${U('var(--cap)')};left:calc(var(--v)*(100% - var(--cap)*var(--u)));background:linear-gradient(90deg,#5b5e65,#2c2e32 8%,#17181b 38%,#f6f7f9 45% 55%,#0d0e10 62%,#26282c 90%,#0a0a0c)}
.hw-fad.horitz.crom>i{background:linear-gradient(180deg,rgba(0,0,0,.35),transparent 12% 88%,rgba(0,0,0,.45)),linear-gradient(90deg,#d9dce1,#8d9098 10%,#e9ebee 26%,#696c73 42%,#0b0c0e 46% 54%,#a7aab1 58%,#53565d 80%,#1b1c1f)}
.hw-fad.horitz.blanc>i{background:linear-gradient(90deg,#26282c,#fff 30%,#dfe2e8 66%,#26282c)}
.hw-fad.horitz.ultra>i{background:linear-gradient(90deg,#53565d,#232427 9%,#101113 34%,#1c1d20 45%,#ff9a1a 47% 53%,#101113 56%,#2a2b2f 82%,#0a0a0b)}

/* Agulles de leds */
.hw-vu{will-change:transform;display:grid;grid-auto-rows:minmax(0,1fr);gap:${U(2.4)};pointer-events:none}
.hw-vu u{--led:40,255,120;--k:0;border-radius:${U(1)};background:rgba(var(--led),.14);box-shadow:0 0 0 ${U(.6)} #000}
.hw-vu.rodons{justify-items:center;align-items:center}.hw-vu.rodons u{width:${U(6)};height:${U(6)};border-radius:50%}
.hw-vu u:nth-child(-n+3){--led:255,170,40}.hw-vu u:first-child{--led:255,40,48}
.hw-vu.blau u{--led:60,150,255}.hw-vu.blau u:first-child{--led:255,50,56}
.hw-vu u.on{background:radial-gradient(circle,#fff,rgb(var(--led)) 62%);box-shadow:0 0 ${U(4)} rgb(var(--led)),0 0 ${U(12)} rgba(var(--led),.7)}

/* La palanca dels efectes (T7 i T10) */
.hw-pala{border-radius:${U(4)};background:linear-gradient(180deg,#030304,#141518);box-shadow:inset 0 ${U(3)} ${U(8)} #000,0 0 0 ${U(1.4)} rgba(255,255,255,.18)}
.hw-pala button{position:absolute;left:10%;right:10%;top:8%;height:58%;border:0;border-radius:${U(3)};touch-action:none;cursor:pointer;--led:255,255,255;transition:top .09s;background:linear-gradient(90deg,rgba(0,0,0,.35),transparent 14% 86%,rgba(0,0,0,.4)),linear-gradient(180deg,#eceef1,#9a9da4 14%,#f7f8f9 38%,#777a82 52%,#111215 56% 60%,#8d9098 66%,#3b3d43);box-shadow:0 ${U(5)} ${U(8)} #000,inset 0 ${U(1)} 0 #fff}
.hw-pala button.on{top:34%}
.hw-pala:has(.on){box-shadow:inset 0 ${U(3)} ${U(8)} #000,0 0 0 ${U(1.6)} rgba(var(--casa),.9),0 0 ${U(16)} rgba(var(--casa),.55)}

/* Plats */
.hw-jog.dj-disc{position:absolute;width:${U('var(--w)')};height:${U('var(--w)')};transition:none;z-index:2;box-shadow:0 0 0 ${U(1.5)} #000,0 ${U(10)} ${U(22)} ${U(2)} rgba(0,0,0,.8),0 ${U(2)} ${U(4)} #000}
.hw-jog.sona{box-shadow:0 0 0 ${U(1.5)} #000,0 ${U(10)} ${U(22)} ${U(2)} rgba(0,0,0,.8),0 0 ${U(26)} rgba(var(--c),.34)}
.hw-jog.ma{box-shadow:0 0 0 ${U(1.5)} #000,0 ${U(10)} ${U(22)} ${U(2)} rgba(0,0,0,.8),0 0 0 ${U(3)} rgba(255,255,255,.75),0 0 ${U(34)} rgba(var(--c),.75)}
.hw-jog::after{display:none}
.hw-vora{position:absolute;inset:0;border-radius:50%;background:#0c0d0f}
.hw-jog .dj-vinil{background:center/100% 100% no-repeat #0b0b0d}
.hw-jog .dj-vinil::before{z-index:3;inset:0;background:radial-gradient(circle,#fafbfc 0 .9%,#8c9098 1.6%,#1a1b1e 1.9% 2.5%,transparent 2.6%)}
.hw-jog .dj-vinil img,.hw-jog .dj-vinil>b{inset:calc(50% - var(--et));width:calc(var(--et)*2);height:calc(var(--et)*2);box-shadow:0 0 0 ${U(1.4)} rgba(0,0,0,.8)}
.hw-jog .dj-vinil>b{font-size:calc(var(--w)*var(--u)*.17);font-family:system-ui,sans-serif;background:radial-gradient(circle at 36% 30%,rgba(var(--c),.95),rgba(var(--c),.42))}
.hw-jog.buit .dj-vinil>b,.hw-jog.buit .dj-vinil img{display:none}
.hw-jog .dj-posa{inset:26%;padding:4%;font-size:max(9px,${U(11)});line-height:1.1;background:rgba(5,6,9,.74);z-index:4;color:#fff}
.hw-jog.fora .hw-llum,.hw-jog.fora::before,.hw-jog.fora .hw-anell{display:none}.hw-jog.fora .hw-vora{background:radial-gradient(circle closest-side,#e4e6ea 0 2%,#0b0b10 2.4% 5%,#26272c 5.4% 60%,#17181c 60.5% 97%,#0b0b10)}
.hw-llum{position:absolute;inset:0;border-radius:50%;pointer-events:none;z-index:2}
${['vinil', 'inpulse', 'negre', 'negre2', 'alu', 'visio', 'ultra', 'star', 'party'].map(n => `.t-${n} .dj-vinil{background-image:var(--c-${n})}`).join('')}
.t-vinil .hw-llum,.t-negre .hw-llum,.t-negre2 .hw-llum,.t-ultra .hw-llum,.t-star .hw-llum,.t-party .hw-llum{background:conic-gradient(from 18deg,transparent 0 4%,rgba(255,255,255,.2) 9%,rgba(255,255,255,.05) 13%,transparent 18% 46%,rgba(255,255,255,.05) 50%,rgba(255,255,255,.16) 57%,rgba(255,255,255,.04) 62%,transparent 67% 88%,rgba(255,255,255,.07) 93%,transparent 97%);-webkit-mask:radial-gradient(circle closest-side,transparent calc(var(--et)*2),#000 calc(var(--et)*2 + 2%));mask:radial-gradient(circle closest-side,transparent calc(var(--et)*2),#000 calc(var(--et)*2 + 2%))}
.t-vinil .hw-llum{box-shadow:inset 0 ${U(2)} ${U(3)} rgba(255,255,255,.5),inset 0 ${U(-3)} ${U(6)} #000}
.t-inpulse .hw-vora{background:conic-gradient(from 200deg,#17181b,#5d6067 8%,#e8eaee 18%,#6d7078 28%,#2a2c30 42%,#8f929a 54%,#f0f2f5 62%,#565960 72%,#1c1d20 86%,#17181b)}
.t-inpulse .dj-vinil{inset:4.5%}
/* Party Mix III: el cèrcol vermell que volta la goma, i les ratlles que parteixen la taula */
.t-party .hw-vora{background:radial-gradient(circle closest-side,#0a0a0c 93%,#5c0507 93.6%,#e0151b 95.5%,#c10d12 98%,#4a0305)}.t-party .dj-vinil,.t-party .hw-llum{inset:3.4%}
.hw-party3 .mescla>.hw-linia{background:linear-gradient(#7d080c,#e0151b 30%,#c10d12 70%,#7d080c);box-shadow:0 0 ${U(5)} rgba(224,21,27,.55)}
.hw-roda.anellblanc::before{content:'';position:absolute;inset:-36%;border-radius:50%;border:${U(1.6)} solid rgba(240,243,250,.85);pointer-events:none}
.hw-apren{outline:3px solid #ffd23c!important;outline-offset:3px;animation:hwapren .7s ease-in-out infinite alternate;z-index:9!important}@keyframes hwapren{to{outline-color:#fff;filter:brightness(1.7)}}
.t-inpulse .hw-llum{inset:4.5%;background:conic-gradient(from 8deg,transparent 0 5%,rgba(255,255,255,.2) 10%,transparent 17% 52%,rgba(255,255,255,.13) 59%,transparent 66%),radial-gradient(circle closest-side,transparent 76%,rgba(0,0,0,.5) 82%,transparent 90%);box-shadow:inset 0 0 ${U(9)} #000}
.t-alu .hw-llum{background:conic-gradient(from 205deg,transparent,rgba(255,255,255,.95) 8%,transparent 17%);-webkit-mask:radial-gradient(circle closest-side,transparent 86.6%,#000 87.4%);mask:radial-gradient(circle closest-side,transparent 86.6%,#000 87.4%)}
.t-alu::before,.t-visio::before{content:'';position:absolute;z-index:2;inset:7.6%;border-radius:50%;pointer-events:none;mix-blend-mode:hard-light;background:conic-gradient(from 12deg,rgba(20,21,24,.72),rgba(255,255,255,.78) 7%,rgba(60,62,68,.5) 16%,rgba(235,237,240,.6) 26%,rgba(24,25,28,.74) 37%,rgba(255,255,255,.62) 47%,rgba(40,41,46,.6) 56%,rgba(255,255,255,.8) 66%,rgba(52,54,60,.5) 77%,rgba(225,228,232,.55) 87%,rgba(20,21,24,.72));-webkit-mask:radial-gradient(circle closest-side,transparent calc(var(--et)*2.36),#000 calc(var(--et)*2.36 + 1%));mask:radial-gradient(circle closest-side,transparent calc(var(--et)*2.36),#000 calc(var(--et)*2.36 + 1%))}
.t-visio::before{inset:8.6%;-webkit-mask:radial-gradient(circle closest-side,transparent 55%,#000 56%);mask:radial-gradient(circle closest-side,transparent 55%,#000 56%)}
.t-alu.carrega::before,.t-visio.carrega::before{animation:none;border:0}
/* Amb cançó, la portada omple tot el vinil; a la vista només en queda la vora de debò de cada plat */
${Object.entries({ vinil: 43.2, inpulse: 38.7, negre: 41.5, negre2: 41.6, alu: 42.3, visio: 41.4, ultra: 42, star: 38.4, party: 41.6 }).map(([n, r]) => `.t-${n}:not(.buit){--et:${r}%!important}`).join('')}
.hw-jog:not(.buit) .dj-vinil::after{content:'';display:block;position:absolute;z-index:3;inset:auto;left:49.4%;top:calc(50% - var(--et) + 1%);width:1.2%;height:8%;border-radius:9px;background:#fff;box-shadow:0 0 0 ${U(.5)} rgba(0,0,0,.55)}
.hw-jog:not(.buit) .dj-vinil>b{text-shadow:0 2px 8px rgba(0,0,0,.5)}
.hw-jog:not(.buit):not(.carrega)::before{display:none}
.hw-jog:not(.buit) .hw-llum{-webkit-mask:none;mask:none}
.hw-jog:not(.buit):not(.t-inpulse) .hw-llum{background:conic-gradient(from 18deg,transparent 0 4%,rgba(255,255,255,.3) 9%,rgba(255,255,255,.07) 13%,transparent 18% 46%,rgba(255,255,255,.06) 50%,rgba(255,255,255,.24) 57%,rgba(255,255,255,.05) 62%,transparent 67% 88%,rgba(255,255,255,.1) 93%,transparent 97%)}
.hw-jog:not(.buit) .hw-llum::before{content:'';position:absolute;inset:calc(50% - var(--et));border-radius:50%;background:radial-gradient(circle closest-side,transparent 80%,rgba(0,0,0,.4) 100%),var(--t-solcs) center/100% 100%}
.hw-anell{position:absolute;inset:27%;z-index:3;border-radius:50%;pointer-events:none;background:conic-gradient(rgba(70,225,255,.14) 0 30%,rgba(70,225,255,.95) 92%,#fff 100%);-webkit-mask:radial-gradient(circle closest-side,transparent 85%,#000 86% 98%,transparent),repeating-conic-gradient(#000 0 9deg,transparent 9deg 12deg);-webkit-mask-composite:source-in;mask:radial-gradient(circle closest-side,transparent 85%,#000 86% 98%,transparent),repeating-conic-gradient(#000 0 9deg,transparent 9deg 12deg);mask-composite:intersect}
.t-visio:not(.buit) .hw-anell{inset:8.8%;-webkit-mask-image:radial-gradient(circle closest-side,transparent 93%,#000 93.6% 99%,transparent),repeating-conic-gradient(#000 0 5deg,transparent 5deg 7.5deg);mask-image:radial-gradient(circle closest-side,transparent 93%,#000 93.6% 99%,transparent),repeating-conic-gradient(#000 0 5deg,transparent 5deg 7.5deg)}
.hw-rastre{pointer-events:none;-webkit-mask:radial-gradient(circle closest-side,transparent 96%,#000 97%);mask:radial-gradient(circle closest-side,transparent 96%,#000 97%);background:conic-gradient(from 126deg,rgba(60,255,120,calc(.2 + var(--k)*.8)) 0 26deg,transparent 0)}
.hw-rastre.mirall{background:conic-gradient(from 208deg,rgba(60,255,120,calc(.2 + var(--k)*.8)) 0 26deg,transparent 0)}
.hw-halo{pointer-events:none;background:radial-gradient(circle closest-side,transparent 80%,rgba(40,90,255,calc(.25 + var(--k)*.65)) 85%,transparent)}
.hw-pantalleta{display:grid;place-items:center}.hw-digits{width:92%;height:92%;overflow:visible}
.hw-digits rect{fill:#2a1503}.hw-digits rect.on{fill:#ffa01e;filter:drop-shadow(0 0 3px #ff8a00) drop-shadow(0 0 8px rgba(255,130,0,.8))}

/* La pantalla de dalt */
.hw-pantalla{grid-area:panta;min-width:0;min-height:0;display:grid;grid-template:"ia ona ra" minmax(0,1fr) "ib ona rb" minmax(0,1fr)/minmax(120px,var(--info,max(17%,218px))) minmax(0,1fr) auto;gap:0 7px;padding:4px 7px;position:relative;border-radius:11px;background:linear-gradient(180deg,#1a1c22,#08090c 12%,#05060a);box-shadow:0 0 0 1px #000,0 0 0 2px #2b2e36,0 0 0 3px #000,inset 0 0 22px #000,0 8px 22px rgba(0,0,0,.65)}
.hw-pantalla::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(103deg,rgba(255,255,255,.075) 0 24%,rgba(255,255,255,.02) 24.2% 41%,transparent 41.2%)}
#dj.hw [data-plat="0"]{--c:var(--a)}#dj.hw [data-plat="1"]{--c:var(--b)}
.hw-info{display:flex;align-items:center;gap:7px;min-width:0;padding-left:7px;border-left:3px solid rgb(var(--c));margin:2px 0}
.hw-info:nth-of-type(1){grid-area:ia}
.hw-info .dj-nom small.ve{color:#ffd600;font-weight:600}.hw-info .dj-nom small.ve.ara{color:#4ade80}
.hw-mescla{display:none}
.hw-info.mescla .dj-nom{position:relative;align-self:stretch}.hw-info.mescla .dj-nom>:is(b,small){visibility:hidden}
.hw-info.mescla .hw-mescla{position:absolute;inset:0;display:grid;place-items:center;container-type:size;pointer-events:none}
#dj .hw-mescla>b{display:block;overflow:visible;white-space:normal;text-align:center;text-wrap:balance;font-weight:900;line-height:1.02;letter-spacing:-.015em;color:#4ade80;text-shadow:0 .04em .1em #000,0 0 .3em rgba(34,197,94,.75),0 0 .8em rgba(34,197,94,.45);font-size:max(min(calc(95cqw/var(--l1)),88cqh),min(calc(95cqw/var(--l2)),47cqh),min(calc(95cqw/var(--l3)),32cqh));will-change:transform,opacity;opacity:calc(.62 + var(--cop,1)*.38);transform:scale(calc(.94 + var(--cop,1)*.06))}
@media (prefers-reduced-motion:reduce){#dj .hw-mescla>b{opacity:1;transform:none}}
.hw-pantalla>.hw-info[data-plat="0"]{grid-area:ia}.hw-pantalla>.hw-info[data-plat="1"]{grid-area:ib}
.hw-pantalla>.hw-ritme[data-plat="0"]{grid-area:ra}.hw-pantalla>.hw-ritme[data-plat="1"]{grid-area:rb}
.hw-ritme{display:flex;align-items:center;gap:7px;min-width:0}
.hw-esp{position:static!important;width:74px!important;height:min(78%,46px)!important;flex:none}
#dj.hw .dj-bpm b{text-shadow:0 0 12px rgba(var(--c),.7)}
.hw-ona{grid-area:ona;display:grid;grid-template-rows:minmax(8px,13%) minmax(0,1fr) minmax(8px,13%);gap:2px;min-width:0;min-height:0}
.hw-ona .dj-tot{height:100%;border-radius:3px;background:#020308}.hw-ona>[data-plat]{min-height:0;min-width:0}
#dj.hw :is(.dj-ones canvas,.hw-esp){will-change:transform}
#dj.hw .dj-ones{grid-area:auto;border-radius:5px;border-color:#000;box-shadow:inset 0 0 14px #000,0 0 0 1px rgba(255,255,255,.08)}
.hw-mini.dj-disc{width:auto;height:88%;aspect-ratio:1;flex:none;box-shadow:0 0 0 1.5px rgba(var(--c),.7)}
.hw-mini .dj-posa{display:none!important}.hw-mini .dj-vinil>b{font-size:14px}

/* La barra de dalt només hi és si cal: amb una mesa endollada, o sense la capçalera de l'app (llavors, una columna al costat de les ones) */
#dj.hw .dj-barra{display:none}#dj.hw.amb-mesa .dj-barra{display:flex}
#dj.hw{grid-template:"panta" var(--hp,92px) "taula" minmax(0,1fr)/minmax(0,1fr);gap:8px;background:radial-gradient(ellipse 70% 60% at 50% 0,rgba(74,92,150,.34),transparent),linear-gradient(180deg,#0c0d13,#050507)}
#dj.hw.amb-mesa{grid-template:"barra" 34px "panta" var(--hp,92px) "taula" minmax(0,1fr)/minmax(0,1fr)}
#dj.hw.amb-busca{grid-template:"panta" var(--hp,92px) "busca" 40px "taula" minmax(0,1fr)/minmax(0,1fr)}
#dj.hw.amb-busca.amb-mesa{grid-template:"barra" 34px "panta" var(--hp,92px) "busca" 40px "taula" minmax(0,1fr)/minmax(0,1fr)}
#dj.hw.amb-busca .dj-busca{display:block;grid-area:busca;justify-self:center;align-self:center;width:var(--lw,320px);max-width:100%;min-width:0;position:relative;z-index:21}#dj.hw.amb-busca .dj-busca .prisma{margin:0 6px}
#dj.hw.amb-llista{grid-template:"panta" var(--hp,92px) "taula" var(--ht,50%) "l" minmax(0,1fr)/minmax(0,1fr)}
#dj.hw.amb-llista.amb-mesa{grid-template:"barra" 38px "panta" var(--hp,92px) "taula" var(--ht,50%) "l" minmax(0,1fr)/minmax(0,1fr)}
#dj.hw .dj-llista{position:absolute;inset:6px 8px;z-index:20;display:none;background:rgba(14,14,24,.97)}
#dj.hw.tria .dj-llista{display:flex}
#dj.hw.amb-llista .dj-llista{position:static;display:flex;background:rgba(255,255,255,.045)}
#dj.hw:not(.amb-llista) .dj-tanca{display:inline-flex!important}
#dj.hw.amb-llista .dj-tanca{display:none!important}
.hw-lloc{grid-area:taula;min-width:0;min-height:0;display:grid;place-items:center;overflow:visible}
@media (orientation:landscape) and (max-height:560px),(orientation:landscape) and (pointer:coarse){
  #dj.hw,#dj.hw.amb-mesa{grid-template:"barra panta" var(--hp,76px) "taula taula" minmax(0,1fr)/46px minmax(0,1fr)}
  #dj.hw.amb-llista,#dj.hw.amb-llista.amb-mesa{grid-template:"barra panta" var(--hp,76px) "taula taula" var(--ht,50%) "l l" minmax(0,1fr)/46px minmax(0,1fr)}
  #dj.hw.amb-busca,#dj.hw.amb-busca.amb-mesa{grid-template:"barra panta" var(--hp,76px) "busca busca" 40px "taula taula" minmax(0,1fr)/46px minmax(0,1fr)}
  #dj.hw.amb-mesa{grid-template-columns:92px minmax(0,1fr)!important}
  #dj.hw .dj-barra,#dj.hw.amb-mesa .dj-barra{display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(0,1fr);gap:5px}#dj.hw.amb-mesa .dj-barra{grid-template-columns:1fr 1fr}
  #dj.hw .dj-barra::after{display:none}
  #dj.hw.amb-lupa{grid-template-columns:92px minmax(0,1fr)!important}#dj.hw.amb-lupa .dj-barra{grid-template-columns:1fr 1fr}
  #dj.hw.amb-lupa .dj-lupa{display:inline-flex}#dj.hw.amb-lupa:not(.amb-mesa) .dj-lupa{grid-column:1/-1}
  #dj.hw .dj-barra .btn-led{width:100%;height:100%;min-width:0;min-height:0;padding:0;margin:0;font-size:10px;letter-spacing:0}
}
@media (orientation:landscape) and (max-height:560px){
  #dj.hw{gap:7px;padding-top:5px;padding-bottom:calc(5px + env(safe-area-inset-bottom))}
  .hw-pantalla{--info:26%}.hw-info .dj-nom b{font-size:11.5px;letter-spacing:-.01em}
  .hw-pantalla{padding:3px 6px;gap:0 6px}.hw-esp{width:52px!important}
  #dj.hw .dj-bpm{min-width:44px}
}
@media (orientation:portrait) and (max-width:699px){
  #dj.hw{grid-template:"panta" 112px "taula" minmax(0,1fr)/minmax(0,1fr)}#dj.hw.amb-mesa{grid-template:"barra" 32px "panta" 112px "taula" minmax(0,1fr)/minmax(0,1fr)}
  #dj.hw.amb-busca{grid-template:"panta" 112px "busca" 38px "taula" minmax(0,1fr)/minmax(0,1fr)}#dj.hw.amb-busca.amb-mesa{grid-template:"barra" 32px "panta" 112px "busca" 38px "taula" minmax(0,1fr)/minmax(0,1fr)}
  #dj.hw.amb-busca .dj-busca{width:100%}#dj.hw.amb-busca .dj-busca .prisma{margin:0 5px}
  .hw-pantalla{grid-template:"ia ra" 24px "ona ona" minmax(0,1fr) "ib rb" 24px/minmax(0,1fr) auto;gap:2px 6px;padding:4px 6px}
  .hw-info{margin:0}.hw-info .dj-nom{display:flex;gap:7px;align-items:baseline}.hw-info .dj-nom b{flex:0 1 auto}.hw-info .dj-nom small{flex:1 0 auto}.hw-info .dj-nom small.ve{flex:1 1 auto;min-width:46%}
  .hw-esp{height:20px!important;width:44px!important}.hw-info .dj-nom b{font-size:12.5px;letter-spacing:-.01em}#dj.hw .dj-bpm{display:flex;gap:5px;align-items:baseline;min-width:0}
}
@media (min-height:700px) and (min-width:700px){.hw-esp{width:104px!important}.hw-pantalla{padding:6px 10px;gap:0 12px}}

@media (orientation:portrait) and (min-width:700px){.hw-pantalla{--info:23%}.hw-info .dj-nom b{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.15}}
#dj.hw.costat .dj-llista{display:flex;inset:auto auto 8px 8px;width:var(--rw);height:var(--rh);background:rgba(255,255,255,.045)}
#dj.hw.costat .dj-tanca{display:none!important}
#dj.hw:not(.amb-llista):not(.costat) .dj-gran{display:none}#dj.hw:is(.amb-llista,.costat) .dj-gran{display:inline-flex}
#dj.hw.gran:is(.amb-llista,.costat) .dj-llista{position:absolute;grid-area:1/1/-1/-1;inset:8px 12px;width:auto;height:auto;z-index:20;background:rgba(14,14,24,.97)}

/* Triar taula */
.dj-taules{position:fixed;inset:0;z-index:9998;display:flex;flex-direction:column;gap:10px;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:rgba(6,7,11,.94);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#fff}
.dj-taules header{display:flex;align-items:center;gap:10px}.dj-taules header b{flex:1;font-size:17px}
.dj-taules .graella{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:14px;align-content:start;padding:4px}
.dj-taula{display:flex;flex-direction:column;gap:7px;padding:9px;border-radius:14px;text-align:left;cursor:pointer;background:linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.03));box-shadow:0 0 0 1px rgba(255,255,255,.13);min-width:0}
.dj-taula.ara{box-shadow:0 0 0 2px #ffd600,0 0 24px rgba(255,214,0,.4)}
.dj-taula .mostra{height:128px;display:grid;place-items:center;overflow:hidden;pointer-events:none;border-radius:8px;background:radial-gradient(ellipse at 50% 0,#2a2f42,#0a0b10 75%)}
.dj-taula .hw-cos{box-shadow:0 8px 18px #000;border-radius:5px}.dj-taula .hw-tros{border-radius:0}
.dj-taula>b{font-size:14px;line-height:1.15}.dj-taula>small{font-size:11px;color:rgba(255,255,255,.55)}
.dj-taula .primera{display:flex;gap:8px;align-items:center;justify-content:center;width:100%}
.dj-taula .primera s{width:74px;height:74px;border-radius:50%;background:radial-gradient(circle,#0b0b10 0 5%,#d4d4d8 6% 9%,rgba(var(--c),.85) 10% 62%,#111 63%);box-shadow:0 0 0 2px rgb(var(--c)),0 0 18px rgba(var(--c),.6)}
.dj-taula .primera u{width:46px;height:84px;border-radius:7px;background:linear-gradient(#e4e4e7,#a1a1aa) 30% 18%/9px 7px no-repeat,linear-gradient(#e4e4e7,#a1a1aa) 70% 30%/9px 7px no-repeat,rgba(255,255,255,.1);box-shadow:0 0 0 1px rgba(255,255,255,.2)}
`;

    const api = { ESTIL, materials, cara, creaOnes, creaEspectre };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJAspecte = api;
})(typeof window !== 'undefined' ? window : globalThis);
