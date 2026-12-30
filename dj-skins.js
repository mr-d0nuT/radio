/*
 * LES TAULES — nou taules de Hercules, la S2 de Traktor i la Party Mix III de Numark, dibuixades peça a peça
 *
 * Cada taula són tres trossos (plat A, mescla, plat B) amb els mandos on són de debò:
 * les coordenades surten de mesurar l'aparell. Aquí no hi ha cap foto: textures, llums
 * i metalls es fan sols. El que fa cada botó és a `creaMans`, i val per a totes.
 */
(function (root) {
    'use strict';

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const L = d => 'ab'[d];
    const C = { vermell: '255,45,48', verd: '40,255,110', blau: '40,140,255', cian: '40,215,255', ambre: '255,150,30', groc: '255,225,60', blanc: '235,242,255', lila: '190,110,255', rosa: '255,90,200', taronja: '255,120,30' };

    // ------------------------------------------------------------------ peces
    const lloc = (x, y, w, h = w) => `--x:${x};--y:${y};--w:${w};--h:${h}`;
    /** Un botó. `que`: el que fa (creaMans.prem). `t`: text. `e`: estil. `led`: el color. */
    const bot = (d, que, x, y, w, h, t = '', { e = 'goma', led = C.blanc, i, llum = '', nom = '', m, alt = '' } = {}) =>
        `<button type="button" class="${e.includes('rodo') ? 'hw-r' : 'hw-e'} hw-b ${e}" style="${lloc(x, y, w, h)};--led:${led}${m ? ';--m:' + m : ''}" data-hw="${que}"${d === '' ? '' : ` data-d="${d}"`}${i === undefined ? '' : ` data-i="${i}"`}${alt ? ` data-alt="${alt}"` : ''}${llum ? ` data-llum="${llum}"` : ''} aria-label="${esc(nom || String(t).replace(/<[^>]*>/g, '') || que)}"><span>${t}</span></button>`;
    const txt = (x, y, t, m = 8, e = '') => `<span class="hw-t ${e}" style="--x:${x};--y:${y};--m:${m}">${t}</span>`;
    const placa = (x, y, w, h, e = '', dins = '') => `<div class="hw-e hw-placa ${e}" style="${lloc(x, y, w, h)}">${dins}</div>`;
    const linia = (x, y, w, h) => `<div class="hw-e hw-linia" style="${lloc(x, y, w, h)}"></div>`;
    const cargol = (...p) => p.map(([x, y, r = 5]) => `<i class="hw-r hw-cargol" style="${lloc(x, y, r * 2)}"></i>`).join('');
    /** Un potenciòmetre. `ordre` buida: hi és, es mou, i aquí no té cap feina. */
    const roda = (x, y, r, ordre, nom = '', { e = '', m = 7, dy = 1.52, led = '' } = {}) =>
        `<div class="hw-r hw-roda ${e}" style="${lloc(x, y, r * 2)}${led ? ';--led:' + led : ''}" ${ordre ? `data-ctl="${ordre}"` : 'data-hw-mut="1"'} data-tipus="roda" role="slider" tabindex="0" aria-label="${esc(nom || ordre)}"><u></u><i></i><b></b></div>${nom ? txt(x, y + r * dy, nom, m) : ''}`;
    /** Un giratori sense límits: gira i es prem. */
    const enc = (d, x, y, r, gira, prem, nom = '', { e = '', led = '', m = 7, dy = 1.52, llum = '' } = {}) =>
        `<div class="hw-r hw-roda hw-enc ${e}" style="${lloc(x, y, r * 2)}${led ? ';--led:' + led : ''}" data-hw-gira="${gira}" data-hw-prem="${prem}"${d === '' ? '' : ` data-d="${d}"`}${llum ? ` data-llum="${llum}"` : ''} role="slider" tabindex="0" aria-label="${esc(nom || gira)}"><u></u><i></i><b></b></div>${nom ? txt(x, y + r * dy, nom, m) : ''}`;
    /** Un botó gros de debò: anell de metall tornejat, corona de leds i una cúpula de vidre que s'encén. */
    const joia = (que, x, y, r, dins, { e = '', led = C.verd, llum = '', nom = '', m = r * .46 } = {}) =>
        `<button type="button" class="hw-r hw-b hw-joia ${e}" style="${lloc(x, y, r * 2)};--led:${led};--m:${m.toFixed(1)}" data-hw="${que}"${llum ? ` data-llum="${llum}"` : ''} aria-label="${esc(nom)}"><span>${dins}</span><i class="j-halo"></i><i class="j-metall"></i><i class="j-corona"></i><i class="j-vidre"><u></u></i><i class="j-lluis"></i>${que === 'auto' ? '<b class="j-compte" aria-hidden="true"><em></em></b>' : ''}</button>`;
    const auto = (x, y, r, led, e = '') => joia('auto', x, y, r, 'AUTO', { e, led, nom: 'AUTO' });
    /** Una cara que canta: la lletra, a sobre de tot. */
    const canta = (x, y, r, e = '') => joia('lletra', x, y, r, CANTA, { e, led: '255,92,205', nom: 'LYRICS', m: r * .82 });
    /**
     * MIX: una fletxa de llum a cada punta del crossfader, del color del plat cap on porta. S'encén la
     * que toca i, amb un toc, hi va. `x`: la vora de fora; `w`: l'amplada; `cy`: l'alçada del crossfader.
     */
    const FLETXES = '<svg viewBox="0 0 30 20" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3l7 7-7 7"/><path d="M12 3l7 7-7 7"/><path d="M20 3l7 7-7 7"/></svg>';
    const mixos = (x, w, ample, cy, { h = 28, e = '' } = {}) => [0, 1].map(d => `<button type="button" class="hw-e hw-b hw-mix ${d ? 'dreta' : 'esquerra'} ${e}" style="${lloc(d ? ample - x - w : x, cy - h / 2, w, h)};--led:${d ? '255,122,92' : '86,196,255'};--m:10" data-hw="ara" data-d="${d}" aria-label="AUTOMIX NOW"><span>${d ? '' : FLETXES}<b>MIX</b>${d ? FLETXES : ''}</span><i class="j-metall"></i><i class="m-vidre"></i><i class="j-lluis"></i></button>`).join('');
    /**
     * L'ENERGIA: quants recursos fa servir AUTO. Un visor de vidre amb les tres paraules en un tambor que gira
     * i tres barres que pugen i salten. Els textos els posa dj.js, en la llengua de l'app. `x`, `y`: el centre.
     */
    const energia = (x, y, w, h = 22) => `<button type="button" class="hw-e hw-b hw-energia" style="${lloc(x - w / 2, y - h / 2, w, h)};--led:255,186,40;--m:10" data-hw="energia" data-llum="sempre" data-n="1" aria-label="CLUB"><span><u class="e-barres"><u></u><u></u><u></u></u><em>${['PRECISE', 'CLUB', 'FESTIVAL'].map((t, i) => `<b style="--i:${i}">${t}</b>`).join('')}</em></span><i class="j-metall"></i><i class="m-vidre"></i><i class="j-lluis"></i></button>`;
    const fad = (x, y0, y1, ordre, { w = 46, cap = 26, e = '' } = {}) =>
        `<div class="hw-v hw-fad ${e}" style="${lloc(x, y0, w, y1 - y0)};--cap:${cap}" data-ctl="${ordre}" data-tipus="vert" role="slider" tabindex="0" aria-label="${ordre.endsWith('pitch') ? 'TEMPO' : 'VOLUME'}"><u></u><i></i></div>`;
    const creuat = (x0, x1, y, { h = 44, cap = 22, e = '' } = {}) =>
        `<div class="hw-h hw-fad horitz ${e}" style="${lloc(x0, y, x1 - x0, h)};--cap:${cap}" data-ctl="creuat" data-tipus="horitz" role="slider" tabindex="0" aria-label="CROSSFADER"><u></u><i></i></div>`;
    /** Una columna de leds. `q`: 0, 1 o 'm' (la sala). */
    const vu = (q, x, y0, y1, n, { w = 5, e = '' } = {}) => `<div class="hw-v hw-vu ${e}" style="${lloc(x, y0, w, y1 - y0)}" data-vu="${q}">${'<u></u>'.repeat(n)}</div>`;
    const led = (x, y, r, color, llum = '', d = '') => `<i class="hw-r hw-led" style="${lloc(x, y, r * 2)};--led:${color}"${llum ? ` data-llum="${llum}"` : ''}${d === '' ? '' : ` data-d="${d}"`}></i>`;
    const fletxa = (d, llum, x, y, w, h, gir, color) => `<i class="hw-r hw-fletxa" style="${lloc(x, y, w)};--gir:${gir}deg;--kh:${(h / w).toFixed(2)};--led:${color}" data-llum="${llum}" data-d="${d}"></i>`;
    const pads = (d, cols, files, x0, y0, dx, dy, w, h, colors, { e = '', nums = true } = {}) => {
        let s = '';
        for (let f = 0; f < files; f++) for (let c = 0; c < cols; c++) {
            const i = f * cols + c, x = Array.isArray(x0) ? x0[c] : x0 + dx * c;
            s += `<button type="button" class="hw-e hw-pad ${e}" style="${lloc(x, y0 + dy * f, w, h)};--led:${colors[i % colors.length]}" data-hw="pad" data-llum="pad" data-d="${d}" data-i="${i}" aria-label="PAD ${i + 1}"><b></b>${nums ? `<span>${i + 1}</span>` : ''}</button>`;
        }
        return s;
    };
    /** El plat. `cara`: la textura que gira. `et`: el radi de l'etiqueta (la portada), en % del plat. */
    const jog = (d, x, y, r, cara, et) => `<div class="hw-r hw-jog dj-disc buit t-${cara}" data-dj-disc="${d}" style="${lloc(x, y, r * 2)};--et:${et}%"><div class="hw-vora"></div><div class="dj-vinil"><img alt="" hidden><b></b></div><div class="hw-llum"></div>${cara === 'visio' ? '<div class="hw-anell"></div>' : ''}<span class="dj-posa"></span></div>`;
    /** L'arc blanc imprès al voltant del plat, amb SEARCH a dins. */
    const cerca = (x, y, w) => `<div class="hw-r hw-cerca" style="${lloc(x, y, w)}"><span>− SEARCH +</span></div>`;
    const CASC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3"/><path d="M5 14.5v5M19 14.5v5" stroke-width="4"/></svg>';
    const PLAY = '<svg viewBox="0 0 34 24" fill="currentColor"><path d="M3 4.5v15L15 12z"/><path d="M17.6 20 20.6 4h1.8l-3 16zM24 5h3v14h-3zM29 5h3v14h-3z"/></svg>';
    const PLAY2 = '<svg viewBox="0 0 30 24" fill="currentColor"><path d="M2 5h3.4v14H2zM8 5h3.4v14H8zM15 4.5v15L28 12z"/></svg>';
    const GUIA = '<svg viewBox="0 0 40 18" fill="currentColor"><path d="M17 14 5 7l12-3zM23 14l12-7-12-3z"/></svg>';
    const CANTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M8.2 21v-3.4C4.9 16.3 2.9 13.5 2.9 10.2 2.9 6 6 3 9.9 3c3.4 0 5.7 2.1 6 5.1l1.4 2.7-1.5.7v1l-2.7.9 2.5 1.2v1.3a1.6 1.6 0 0 1-1.6 1.6h-1.7V21"/><path d="M18.6 11.7a3.4 3.4 0 0 1 0 3.9M21 9.9a6.6 6.6 0 0 1 0 7.5"/></svg>';
    const DISCOS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6h13"/><path d="M3.5 11.8h8"/><path d="M3.5 17.6h6"/><path class="nota" d="M19.5 17.4V9.6l-4 1.2v7.6"/><g fill="currentColor" stroke="none"><circle cx="13.8" cy="18.6" r="2.1"/><circle cx="17.8" cy="17.6" r="2.1"/></g></svg>';
    const LLISTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 6h14M5 10h14M5 14h14M5 18h14"/></svg>';
    const p = (d, k) => L(d) + '.' + k;

    const ARC8 = [C.blau, C.cian, '30,235,140', '90,255,120', '255,60,80', '235,95,255', C.taronja, '255,214,70'];
    const MODES = ['cue', 'bucle', 'tall', 'mostra'];

    // ------------------------------------------------------------- les taules
    const s2mk3 = {
        id: 's2mk3', nom: 'Traktor Kontrol S2 MK3', marca: 'Traktor', reg: /s2\s*mk\s*3|kontrol s2/i, cos: 'mat', led: C.blanc,
        plat: [448, 561], mescla: [304, 561],
        fPlat: d => placa(24, 20, 66, 74, 'capsula') + txt(18, 40, 'TRANSPORT<br>MODE', 6.5, 'esq vermella')
            + txt(210, 20, `<b>TRAKTOR</b> KONTROL S2 &nbsp; DECK ${'AB'[d]}`, 9)
            + bot(d, 'rev', 40, 82, 30, 30, 'REV', { e: 'rodo vora', led: C.vermell, m: 7 }) + bot(d, 'flx', 73, 52, 30, 30, 'FLX', { e: 'rodo vora', led: C.vermell, m: 7 })
            + enc(d, 393, 44, 21, 'llista', 'tria', '') + txt(393, 14, 'BROWSE', 7)
            + bot(d, 'llista', 364, 74, 24, 24, LLISTA, { e: 'vora', nom: 'BROWSE' }) + bot(d, 'carrega', 401, 74, 24, 24, '⤓', { e: 'vora', nom: 'LOAD', m: 13 })
            + jog(d, 209, 219, 157, 'alu', 19)
            + bot(d, 'tap', 38, 328, 30, 30, 'GRID', { e: 'rodo vora', m: 7 })
            + bot(d, 'mut', 358, 336, 58, 28, 'KEYLOCK', { e: 'vora esq', m: 7 }) + bot(d, 'sync', 358, 383, 58, 28, 'SYNC', { e: 'vora esq', m: 7.5 })
            + bot(d, 'shift', 26, 383, 52, 28, 'SHIFT', { e: 'vora', m: 7.5 })
            + enc(d, 120, 397, 21, 'salt', 'stop', '') + txt(120, 430, 'MOVE', 7) + enc(d, 310, 397, 21, 'midaBucle', 'bucle', '', { llum: 'bucle' }) + txt(310, 430, 'LOOP', 7)
            + bot(d, 'mode', 151, 383, 60, 28, 'HOTCUES', { e: 'vora esq', i: 'cue', m: 7.5 }) + bot(d, 'mode', 219, 383, 58, 28, 'SAMPLES', { e: 'vora esq', i: 'mostra', alt: 'bucle', m: 7.5 })
            + bot(d, 'cue', 26, 423, 52, 50, 'CUE', { e: 'vora gran', m: 12 }) + bot(d, 'play', 26, 484, 52, 50, PLAY, { e: 'vora gran', led: C.verd, m: 16 })
            + pads(d, 4, 2, [109, 167, 225, 283], 443, 0, 49, 44, 40, [C.verd, C.blau, C.ambre, C.groc, C.lila, C.cian, C.rosa, C.vermell], { nums: false })
            + placa(362, 418, 48, 128, 'fosca') + fad(386, 426, 538, p(d, 'pitch'), { w: 40, cap: 22 }) + txt(386, 550, 'TEMPO', 6.5),
        fMescla: () => linia(103, 78, 1.6, 145) + linia(201, 78, 1.6, 145) + placa(0, 230, 304, 56, 'fosca') + linia(103, 310, 1.6, 155) + linia(201, 310, 1.6, 155)
            + [0, 1].map(d => { const x = d ? 252 : 52; return roda(x, 38, 16, p(d, 'pre'), 'GAIN') + roda(x, 92, 16, p(d, 'alt'), 'HI') + roda(x, 143, 16, p(d, 'mig'), 'MID') + roda(x, 193, 16, p(d, 'baix'), 'LOW') + roda(x, 256, 21, p(d, 'filtre'), '') + txt(d ? 288 : 16, 256, 'FILTER', 6.5, 'dreta') + fad(x, 318, 422, p(d, 'vol'), { w: 44, cap: 20 }); }).join('')
            + bot('', 'quant', 92, 26, 26, 24, 'QNT', { e: 'vora', m: 7.5 }) + roda(152, 40, 18, 'volum', 'MASTER') + bot('', 'micro', 188, 26, 26, 24, 'MIC', { e: 'vora', m: 7.5 })
            + roda(152, 95, 14, 'volMostres', 'SAMPLE') + roda(152, 145, 15, 'cascosMescla', CASC + ' MIX') + roda(152, 195, 15, 'cascosVol', CASC + ' VOL')
            + bot('', 'fxTaula', 124, 234, 25, 22, '1', { e: 'vora', led: C.vermell, i: 1 }) + bot('', 'fxTaula', 156, 234, 25, 22, '2', { e: 'vora', led: C.verd, i: 2 })
            + bot('', 'fxTaula', 124, 260, 25, 22, '3', { e: 'vora', led: C.blau, i: 3 }) + bot('', 'fxTaula', 156, 260, 25, 22, '4', { e: 'vora', led: C.groc, i: 4 })
            + energia(152, 298, 84, 20) + txt(152, 316, CASC + ' PHONES', 7) + bot(0, 'pfl', 122, 328, 27, 26, 'CUE', { e: 'vora', m: 7.5 }) + bot(1, 'pfl', 156, 328, 27, 26, 'CUE', { e: 'vora', m: 7.5 })
            + vu(0, 113, 376, 466, 6, { e: 'blau' }) + vu(1, 191, 376, 466, 6, { e: 'blau' }) + txt(113, 476, 'A', 7) + txt(191, 476, 'B', 7) + auto(152, 422, 32, C.verd, 'negra') + canta(254, 462, 22, 'negra')
            + creuat(68, 236, 512) + mixos(8, 52, 304, 512),
    };

    const t7 = {
        id: 't7', nom: 'DJControl Inpulse T7', marca: 'Hercules', reg: /inpulse\s*t7/i, cos: 'raspallat', led: C.blanc,
        plat: [558, 701], mescla: [316, 701],
        fPlat: d => cargol([14, 14], [544, 14]) + txt(20, 20, 'DJCONTROL INPULSE T7', 11, 'esq') + `<div class="hw-e hw-buit" style="${lloc(34, 42, 86, 88)}"></div>` + linia(239, 8, 1.6, 12) + linia(400, 74, 12, 1.6)
            + jog(d, 240, 252, 228, 'vinil', 20)
            + enc(d, 505, 48, 25, 'llista', 'tria', '', { e: 'metall anell', led: C.vermell })
            + bot(d, 'llista', 484, 108, 52, 27, 'back', { m: 7.5 }) + bot(d, 'reset', 484, 168, 52, 23, 'range', { m: 7.5 }) + txt(510, 200, 'keylock', 7)
            + placa(488, 212, 44, 258, 'fosca') + fad(510, 220, 462, p(d, 'pitch'), { w: 42, cap: 34, e: 'crom' }) + txt(545, 294, '−', 11) + txt(545, 396, '+', 11) + fletxa(d, 'mes', 545, 318, 8, 13, 0, C.vermell) + fletxa(d, 'menys', 545, 372, 8, 13, 180, C.vermell)
            + placa(0, 488, 558, 28, 'vidre') + txt(28, 502, `deck ${d + 1}`, 14, 'esq fort') + fletxa(d, 'alE', 208, 502, 9, 15, -90, C.blanc) + txt(242, 502, 'beat align', 8, 'verda') + fletxa(d, 'alD', 277, 502, 9, 15, 90, C.blanc) + txt(516, 502, 'tempo', 8, 'verda')
            + placa(0, 516, 558, 185, 'fosca')
            + bot(d, 'shift', 23, 527, 46, 22, 'shift') + bot(d, 'sync', 77, 527, 46, 22, 'sync', { led: C.verd })
            + MODES.map((m, i) => bot(d, 'mode', [140, 201, 262, 323][i], 527, 52, 22, ['hot cue 1', 'loop 2', 'stems 3', 'sampler 4'][i], { i: ['cue', 'bucle', 'mata', 'mostra'][i], alt: ['fx', 'roda', 'tall', 'salt'][i], m: 7.5 }) + txt([166, 227, 288, 349][i], 556, 'mode ' + (i + 5), 6.5)).join('')
            + bot(d, 'cue', 23, 568, 74, 42, 'cue', { e: 'vora gran fos', led: C.vermell, m: 15 }) + bot(d, 'play', 23, 620, 74, 54, PLAY, { e: 'vora gran fos', led: C.verd, m: 17 })
            + pads(d, 4, 2, [140, 201, 262, 323], 566, 0, 60, 53, 51, ARC8)
            + enc(d, 471, 545, 16, 'midaBucle', 'bucle', '', { e: 'metall', llum: 'bucle' }) + txt(471, 570, 'autoloop', 7)
            + bot(d, 'in', 418, 582, 50, 22, 'in') + bot(d, 'out', 482, 582, 50, 22, 'out') + txt(443, 612, '4beat', 6.5)
            + bot(d, 'instrumental', 418, 626, 50, 21, 'instrumental', { m: 6.8 }) + bot(d, 'veu', 482, 626, 50, 21, 'vocal') + bot(d, 'salta', 418, 655, 55, 21, '◂◂', { i: -4 }) + bot(d, 'salta', 477, 655, 55, 21, '▸▸', { i: 4 }) + txt(475, 685, '< parameter >', 6.5),
        fMescla: () => placa(0, 344, 316, 84, 'gris') + placa(0, 428, 316, 273, 'fosca z0') + cargol([14, 16], [302, 16], [14, 334], [302, 334], [14, 436], [302, 436], [14, 684], [302, 684]) + linia(66, 8, 1.4, 334) + linia(248, 8, 1.4, 334) + txt(34, 31, 'MIC', 7.5) + txt(280, 31, 'MASTER', 7.5) + txt(34, 153, 'HEADPHONES', 6.5)
            + roda(34, 72, 15, '', 'mic vol', { e: 'halo', led: C.verd }) + roda(34, 207, 15, 'cascosMescla', 'cue · mix') + roda(34, 272, 15, 'cascosVol', CASC + ' vol')
            + [0, 1].map(d => { const x = d ? 216 : 97; return roda(x, 40, 16, p(d, 'pre'), 'gain') + roda(x, 106, 16, p(d, 'alt'), 'high') + roda(x, 173, 16, p(d, 'mig'), 'mid') + roda(x, 238, 16, p(d, 'baix'), 'low') + roda(x, 303, 20, p(d, 'filtre'), 'filter', { e: 'metall', dy: 1.5 }) + vu(d, d ? 177 : 135, 100, 244, 9, { w: 8, e: 'rodons' }) + bot(d, 'pfl', d ? 254 : 13, 455, 49, 22, CASC, { led: C.ambre, m: 13 }) + fad(d ? 279 : 37, 527, 620, p(d, 'vol'), { w: 58, cap: 28, e: 'crom' }) + `<div class="hw-e hw-pala" style="${lloc(d ? 249 : 11, 355, 54, 62)}"><button type="button" data-hw="fxPala" data-llum="fxOn" data-d="${d}" aria-label="FX"></button></div>` + txt(d ? 276 : 38, 349, 'hold', 6.5) + txt(d ? 276 : 38, 423, 'on', 6.5); }).join('')
            + ['clip', '6', '3', '0', '−3', '−6', '−9', '−12', '−24'].map((t, i) => txt(156, 107 + i * 16.2, t, 6.5)).join('')
            + roda(280, 72, 15, 'volum', 'master') + vu('m', 262, 134, 214, 5, { w: 7, e: 'rodons' }) + vu('m', 296, 134, 214, 5, { w: 7, e: 'rodons' }) + ['clip', '6', '0', '−6', '−12'].map((t, i) => txt(279, 141 + i * 16.4, t, 6)).join('') + bot('', 'pflSala', 256, 262, 48, 22, CASC, { led: C.ambre, m: 13 })
            + bot('', 'ecoMenys', 104, 355, 22, 21, '−', { m: 12 }) + roda(156, 369, 15, 'fxFons', '') + txt(156, 390, 'depth', 6) + bot('', 'ecoMes', 190, 355, 22, 21, '+', { m: 12 })
            + [0, 1].map(d => [0, 1, 2].map(i => bot(d, 'fxTria', [[69, 99, 129], [160, 190, 220]][d][i], 396, 23, 21, String(i + 1), { i, led: C.blanc })).join('') + txt(d ? 201 : 110, 422, 'fx' + (d + 1), 6.5)).join('')
            + bot('', 'guia', 131, 455, 52, 22, GUIA, { led: C.vermell, m: 15 }) + txt(157, 484, 'beatmatch guide', 6.5)
            + `<div class="hw-e hw-commuta" style="${lloc(76, 548, 28, 24)}"></div>` + auto(157, 566, 31, C.cian) + canta(156, 58, 26) + txt(157, 610, 'Hercules', 13, 'marca') + energia(157, 512, 104, 26) + creuat(100, 212, 651, { h: 58, cap: 24, e: 'crom' }) + mixos(24, 66, 316, 651),
    };

    const t10 = {
        id: 't10', nom: 'DJControl T10', marca: 'Hercules', reg: /control\s*t10|\bt10\b/i, cos: 'raspallat', led: C.blanc,
        plat: [592, 583], mescla: [485, 687],
        fPlat: d => cargol([574, 14], [36, 120], [36, 416], [506, 120], [104, 570]) + txt(34, 24, 'Hercules', 18, 'marca esq') + linia(271, 12, 1.6, 16) + linia(449, 96, 14, 1.6)
            + jog(d, 270, 280, 249, 'vinil', 17)
            + enc(d, 533, 50, 24, 'llista', 'tria', '', { e: 'negra anell gran', led: '255,50,110' })
            + bot(d, 'llista', 532, 108, 43, 22, 'back', { m: 7 }) + txt(553, 147, 'keylock', 6.5) + bot(d, 'reset', 532, 154, 43, 18, 'range', { m: 7, led: C.verd })
            + placa(533, 178, 40, 26, 'vidre') + fletxa(d, 'mes', 553, 183.5, 8, 6, 0, C.blanc) + txt(553, 191, 'tempo', 6, 'verda') + fletxa(d, 'menys', 553, 199, 8, 6, 180, C.blanc)
            + placa(532, 212, 42, 200, 'fosca') + fad(553, 220, 404, p(d, 'pitch'), { w: 42, cap: 22, e: 'crom' }) + bot(d, 'reset', 535, 429, 16, 16, '−', { m: 11 }) + bot(d, 'reset', 556, 429, 16, 16, '+', { m: 11 }) + txt(543, 454, '33', 6.5) + txt(564, 454, '45', 6.5)
            + bot(d, 'shift', 23, 462, 38, 16, 'shift', { m: 7 }) + bot(d, 'sync', 66, 462, 38, 16, 'sync', { m: 7, led: C.verd })
            + bot(d, 'cue', 27, 491, 54, 30, 'cue', { e: 'vora gran fos', led: C.vermell, m: 11 }) + bot(d, 'play', 27, 531, 54, 38, PLAY, { e: 'vora gran fos', led: C.verd, m: 13 })
            + fletxa(d, 'alE', 254, 564, 6, 9, -90, C.blanc) + txt(271, 564, 'align', 6.5, 'verda') + fletxa(d, 'alD', 288, 564, 6, 9, 90, C.blanc)
            + txt(497, 497, 'slip release', 6.5) + txt(497, 510, '0&ensp;½&ensp;1&ensp;2&ensp;4', 6.5) + bot(d, 'midaMenys', 473, 521, 20, 18, '◂') + bot(d, 'midaMes', 500, 521, 20, 18, '▸') + bot(d, 'slip', 474, 551, 45, 16, 'slip', { m: 7 })
            + txt(549, 497, 'stems', 6.5) + bot(d, 'veu', 526, 521, 48, 18, 'vocal', { m: 7, led: C.verd }) + bot(d, 'instrumental', 526, 551, 48, 16, 'instrumental', { m: 6.4 }),
        fMescla: () => placa(0, 239, 485, 83, 'negre z0') + `<div class="hw-e hw-malla" style="${lloc(116, 178, 247, 60)}"></div>` + cargol([9, 17], [470, 17], [9, 230], [470, 230], [9, 331], [470, 331], [9, 670], [470, 670]) + linia(20, 57, 81, 1.4) + linia(101, 57, 1.4, 178) + linia(376, 57, 81, 1.4) + linia(376, 57, 1.4, 178) + linia(188, 42, 1.4, 130) + linia(291, 42, 1.4, 130) + txt(64, 62, 'INPUTS', 6, 'fons') + txt(414, 62, 'HEADPHONES', 6, 'fons')
            + [0, 1].map(d => { const x = d ? 330 : 149; return roda(d ? 415 : 64, 27, 14, p(d, 'pre'), 'gain') + roda(x, 27, 14, p(d, 'alt'), 'high') + roda(x, 87, 14, p(d, 'mig'), 'mid') + roda(x, 147, 14, p(d, 'baix'), 'low') + roda(x, 206, 20, p(d, 'filtre'), 'filter', { e: 'metall', dy: 1.45 })
                + placa(d ? 412 : 3, 240, 70, 80, 'marc') + txt(d ? 437 : 41, 246, 'autoloop', 6) + enc(d, d ? 437 : 41, 266, 15, 'midaBucle', 'bucle', '', { e: 'metall', llum: 'bucle' }) + txt(d ? 437 : 41, 289, 'loop move', 6) + bot(d, 'in', d ? 416 : 20, 296, 20, 18, 'in', { m: 7 }) + bot(d, 'out', d ? 440 : 44, 296, 20, 18, 'out', { m: 7 })
                + `<div class="hw-e hw-pala" style="${lloc(d ? 347 : 84, 251, 48, 58)}"><button type="button" data-hw="fxPala" data-llum="fxOn" data-d="${d}" aria-label="FX"></button></div>` + txt(d ? 371 : 108, 246, 'hold', 6) + txt(d ? 371 : 108, 316, 'on', 6)
                + ['hot cue 1', 'loop 2', 'stems 3', 'sampler 4'].map((t, i) => bot(d, 'mode', (d ? [273, 320, 367, 414] : [21, 68, 115, 162])[i], 336, 42, 16, t, { i: ['cue', 'bucle', 'mata', 'mostra'][i], alt: ['fx', 'roda', 'tall', 'salt'][i], m: 6.6 }) + txt((d ? [294, 341, 388, 435] : [42, 89, 136, 183])[i], 359, 'mode ' + (i + 5), 6)).join('')
                + pads(d, 4, 2, d ? [273, 320, 367, 414] : [21, 68, 115, 162], 368, 0, 39, 42, 35, ARC8, { nums: false })
                + txt(d ? 438 : 39, 451, 'parameters', 6) + bot(d, 'salta', d ? 416 : 20, 458, 18, 17, '◂', { i: -4 }) + bot(d, 'salta', d ? 439 : 43, 458, 18, 17, '▸', { i: 4 }) + bot(d, 'pfl', d ? 416 : 20, 490, 45, 19, CASC, { led: C.ambre, m: 12 })
                + fad(d ? 318 : 160, 480, 562, p(d, 'vol'), { w: 58, cap: 28, e: 'crom' }) + `<div class="hw-e hw-commuta" style="${lloc(d ? 273 : 181, 20, 26, 14)}"></div>`; }).join('')
            + roda(240, 27, 13, 'volum', 'master') + roda(240, 73, 13, 'cascosVol', 'booth') + roda(240, 119, 13, 'volMostres', 'sampler') + bot('', 'pflSala', 217, 151, 46, 19, 'sampler', { m: 7 })
            + roda(64, 88, 13, '', 'aux') + roda(64, 147, 13, '', 'mic') + roda(64, 206, 13, '', 'mic tone') + roda(414, 88, 13, 'cascosMescla', CASC + ' mix') + roda(414, 147, 13, 'cascosVol', CASC + ' vol') + bot('', 'pflSala', 392, 197, 46, 20, CASC, { m: 12, led: C.ambre }) + txt(415, 226, 'master', 6.5)
            + ['filter', 'reverb', 'dub echo', 'noise'].map((t, i) => bot('', 'fxTaula', [187, 215, 243, 271][i], 196, 21, 21, '', { i: [0, 2, 1, 4][i], nom: t }) + txt([197, 225, 254, 282][i], 188, t.replace(' ', '<br>'), 5.5)).join('') + txt(240, 229, 'channel fx', 7)
            + bot('', 'ecoMenys', 149, 262, 22, 19, '−', { m: 11 }) + txt(173, 254, 'beat', 6) + bot('', 'ecoMes', 176, 262, 22, 19, '+', { m: 11 }) + roda(241, 266, 14, 'fxFons', '') + bot('', 'tapTots', 284, 262, 45, 19, 'tap', { m: 7.5 })
            + [0, 1].map(d => [0, 1, 2].map(i => bot(d, 'fxTria', 148 + (d * 3 + i) * 34, 292, 21, 19, String(d * 3 + i + 1), { i, m: 8 })).join('')).join('')
            + bot('', 'shift2', 216, 336, 48, 16, 'shift', { m: 7 }) + bot('', 'guia', 216, 368, 48, 19, GUIA, { led: C.vermell, m: 14 }) + txt(240, 399, 'beatmatch<br>guide', 6.5) + auto(239, 438, 25, '255,50,110') + canta(412, 566, 27)
            + placa(212, 477, 54, 100, 'vidre') + txt(239, 471, '1 &nbsp;master&nbsp; 2', 6.5) + vu(0, 220, 482, 572, 11, { w: 4, e: 'rodons' }) + vu('m', 233, 482, 572, 11, { w: 4, e: 'rodons' }) + vu('m', 246, 482, 572, 11, { w: 4, e: 'rodons' }) + vu(1, 259, 482, 572, 11, { w: 4, e: 'rodons' })
            + energia(66, 560, 96, 26) + txt(239, 592, 'INDUXFADER', 6.5) + creuat(192, 286, 633, { h: 54, cap: 18, e: 'crom' }) + txt(64, 632, 'DJCONTROL', 11, 'marca') + txt(424, 632, 'T10', 15, 'fort') + mixos(110, 72, 485, 633),
    };

    const i500 = {
        id: 'i500', nom: 'DJControl Inpulse 500', marca: 'Hercules', reg: /inpulse\s*500/i, cos: 'mat', led: C.blanc,
        plat: [450, 701], mescla: [452, 701],
        fPlat: d => placa(8, 395, 434, 110, 'marc suau') + cargol([438, 12], [438, 340]) + placa(28, 14, 162, 36, 'marc') + bot(d, 'vinil', 37, 22, 42, 21, 'VINYL') + bot(d, 'slip', 88, 22, 42, 21, 'SLIP') + bot(d, 'quant', 139, 22, 42, 21, 'QUANT')
            + txt(376, 48, String(d + 1), 46, 'num') + cerca(217, 250, 420)
            + jog(d, 217, 250, 195, 'inpulse', 15)
            + enc(d, 50, 433, 19, 'midaBucle', 'bucle', '', { e: 'metall', llum: 'bucle' }) + txt(50, 461, 'AUTOLOOP', 6.5) + bot(d, 'in', 27, 471, 27, 20, 'IN', { m: 7.5 }) + bot(d, 'out', 60, 471, 27, 20, 'OUT', { m: 7.5 })
            + fletxa(d, 'alE', 136, 446, 14, 24, -48, C.blanc) + txt(172, 460, 'FWD +', 7) + txt(270, 460, 'REV −', 7) + fletxa(d, 'alD', 306, 446, 14, 24, 48, C.blanc) + txt(221, 460, '┌┬┬┬┐', 9) + txt(221, 477, 'BEAT ALIGN', 8.5, 'verda')
            + bot(d, 'sync', 356, 447, 50, 21, 'SYNC', { led: C.verd }) + txt(380, 487, 'TEMPO', 9, 'verda')
            + placa(8, 508, 434, 186, 'fosca z0') + bot(d, 'shift', 29, 520, 56, 21, 'SHIFT')
            + ['HOT CUE', 'LOOP', 'SLICER', 'SAMPLER'].map((t, i) => bot(d, 'mode', [105, 166, 227, 288][i], 520, 52, 21, t, { i: MODES[i], alt: ['fx', 'roda', 'salt', 'mata'][i], m: 7.5 }) + txt([131, 192, 253, 314][i], 547, 'MODE ' + (i + 5), 6.5, 'negatiu')).join('')
            + bot(d, 'cue', 29, 558, 58, 51, 'CUE', { e: 'vora gran', led: C.taronja, m: 13 }) + bot(d, 'play', 29, 620, 58, 51, PLAY, { e: 'vora gran', led: C.verd, m: 17 })
            + pads(d, 4, 2, [105, 166, 227, 288], 558, 0, 62, 53, 52, ARC8)
            + fad(379, 522, 672, p(d, 'pitch'), { w: 44, cap: 27, e: 'crom' }) + txt(417, 530, '−', 11) + txt(417, 666, '+', 11) + fletxa(d, 'mes', 417, 558, 8, 17, 0, C.vermell) + led(417, 598, 4, C.verd, 'be', d) + fletxa(d, 'menys', 417, 636, 8, 17, 180, C.vermell),
        fMescla: () => placa(82, 359, 288, 78, 'plata') + cargol([13, 11], [440, 11], [13, 408], [440, 408], [13, 688], [440, 688], [356, 230]) + linia(79, 4, 1.4, 700) + linia(373, 4, 1.4, 700)
            + txt(39, 62, 'MIC', 7.5, 'banda') + txt(39, 321, 'AUX', 7.5, 'banda') + txt(407, 62, 'MASTER', 7.5, 'banda') + txt(407, 321, 'HEADPHONES', 7, 'banda')
            + roda(39, 105, 17, '', 'MIC VOL', { e: 'halo', led: C.verd }) + roda(39, 185, 17, '', 'HIGH') + roda(39, 266, 17, '', 'LOW') + roda(39, 360, 17, 'volMostres', 'AUX VOL', { e: 'halo', led: C.verd }) + roda(39, 443, 17, '', 'AUX FILTER')
            + roda(407, 105, 17, 'volum', 'MASTER VOL') + placa(390, 165, 34, 98, 'vidre') + vu('m', 396, 172, 258, 5, { w: 5 }) + vu('m', 418, 172, 258, 5, { w: 5 }) + ['CLIP', '6', '0', '−6', '−24'].map((t, i) => txt(407, 180 + i * 17.5, t, 5.5)).join('') + bot('', 'pflSala', 381, 277, 51, 21, CASC, { led: C.ambre, m: 13 })
            + roda(407, 360, 17, 'cascosMescla', 'CUE · MASTER') + roda(407, 443, 17, 'cascosVol', CASC + ' VOL')
            + bot(0, 'carrega', 144, 17, 46, 21, 'LOAD') + bot(1, 'carrega', 257, 17, 46, 21, 'LOAD') + enc('', 224, 62, 31, 'llista', 'tria', '', { e: 'negra anell gran', led: C.vermell }) + txt(224, 107, 'ENERGY', 7) + energia(224, 128, 88, 24) + txt(224, 156, 'Hercules', 16, 'marca')
            + placa(180, 171, 88, 161, 'vidre') + vu(0, 190, 178, 326, 9, { w: 6 }) + vu(1, 258, 178, 326, 9, { w: 6 }) + ['CLIP', '6', '0', '−6', '−12', '−18', '−24', '−30', '−36'].map((t, i) => txt(224, 186 + i * 16.6, t, 7)).join('')
            + txt(224, 429, 'FILTER / FX', 7, 'negra')
            + [[1, 195, 369], [2, 231, 369], [3, 195, 402], [4, 231, 402]].map(([i, x, y]) => bot('', 'fxTaula', x, y, 23, 21, 'FX' + i, { i, m: 6.5 })).join('')
            + [0, 1].map(d => { const x = d ? 328 : 119; return roda(x, 65, 18, p(d, 'pre'), 'GAIN') + roda(x, 146, 18, p(d, 'alt'), 'HIGH') + roda(x, 228, 18, p(d, 'mig'), 'MID') + roda(x, 308, 18, p(d, 'baix'), 'LOW') + roda(x, 396, 25, p(d, 'filtre'), '', { e: 'metall gran' }) + txt(x, 366, 'FILTER', 6.5, 'negra') + bot(d, 'pfl', d ? 300 : 97, 455, 49, 21, CASC, { led: C.ambre, m: 13 }) + fad(x, 500, 613, p(d, 'vol'), { w: 58, cap: 24, e: 'crom' }) + linia(d ? 284 : 162, 135, 1.2, 190); }).join('') + txt(154, 228, 'EQ', 7, 'fons') + txt(292, 228, 'EQ', 7, 'fons')
            + bot('', 'guia', 199, 455, 50, 21, GUIA, { led: C.vermell, m: 15 }) + txt(224, 485, 'BEATMATCH GUIDE', 6.5) + auto(224, 541, 40, C.verd) + canta(40, 560, 27) + `<div class="hw-e hw-commuta" style="${lloc(203, 596, 38, 26)}"></div>` + creuat(172, 274, 663, { h: 62, cap: 22, e: 'crom' }) + mixos(91, 70, 449, 663),
    };

    const i300 = {
        id: 'i300', nom: 'DJControl Inpulse 300 MK2', marca: 'Hercules', reg: /inpulse\s*300/i, cos: 'mat', led: C.vermell,
        plat: [414, 657], mescla: [283, 657],
        fPlat: d => txt(100, 25, 'FX', 7) + bot(d, 'fxOn', 79, 31, 42, 18, 'ON', { e: 'vora', m: 7.5 }) + roda(165, 41, 18, p(d, 'fxFons'), 'DEPTH') + roda(249, 41, 18, p(d, 'fxTemps'), 'BEAT') + txt(353, 60, String(d + 1), 26, 'num')
            + (d ? txt(404, 15, 'DJC INPULSE 300 MK2', 9, 'dreta') : '') + cerca(202, 254, 366)
            + jog(d, 202, 254, 169, 'negre', 17)
            + bot(d, 'bucle', 61, 414, 24, 24, 'ON', { e: 'rodo vora', m: 7 }) + bot(d, 'in', 25, 437, 33, 17, 'IN', { e: 'vora', m: 7.5 }) + bot(d, 'out', 68, 437, 33, 17, 'OUT', { e: 'vora', m: 7.5 }) + txt(41, 461, '½X', 6.5, 'negatiu') + txt(84, 461, '2X', 6.5, 'negatiu') + txt(62, 471, '— LOOP —', 6.5)
            + bot(d, 'reset', 381, 384, 24, 24, 'V', { e: 'rodo vora', m: 8 }) + txt(383, 402, 'RANGE', 6, 'negatiu') + bot(d, 'slip', 353, 414, 25, 25, 'SLIP', { e: 'rodo vora', m: 6.8 }) + txt(351, 433, 'VINYL', 6, 'negatiu')
            + fletxa(d, 'alE', 163, 442, 13, 22, -48, C.vermell) + txt(207, 451, '┌┬┬┬┐', 8) + txt(207, 462, 'BEAT ALIGN', 7) + fletxa(d, 'alD', 251, 442, 13, 22, 48, C.vermell)
            + bot(d, 'shift', 29, 487, 48, 18, 'SHIFT', { e: 'vora', led: C.blanc, m: 7.5 })
            + ['HOT CUE', 'LOOP', 'SLICER', 'SAMPLER'].map((t, i) => bot(d, 'mode', [89, 150, 211, 271][i], 486, 49, 17, t, { e: 'vora', led: C.blanc, i: MODES[i], alt: ['fx', 'roda', 'salt', 'mata'][i], m: 7 }) + txt([113, 174, 235, 295][i], 508, 'MODE ' + (i + 5), 6, 'negatiu')).join('')
            + bot(d, 'sync', 29, 515, 48, 25, 'SYNC', { e: 'vora' }) + bot(d, 'cue', 29, 554, 48, 27, 'CUE', { e: 'vora' }) + bot(d, 'play', 29, 594, 48, 30, PLAY, { e: 'vora', led: C.verd, m: 14 })
            + pads(d, 4, 2, [89, 150, 211, 271], 515, 0, 61, 50, 51, ['255,48,52'])
            + placa(335, 484, 47, 154, 'fosca') + fad(358, 492, 630, p(d, 'pitch'), { w: 42, cap: 27, e: 'crom' }) + txt(391, 494, '−', 10) + txt(391, 604, '+', 11) + fletxa(d, 'mes', 391, 551, 7, 12, 0, C.vermell) + led(391, 563, 3, C.verd, 'be', d) + fletxa(d, 'menys', 391, 576, 7, 12, 180, C.vermell),
        fMescla: () => linia(1, 6, 1.4, 645) + linia(281, 6, 1.4, 645) + placa(101, 0, 77, 442, 'plata')
            + enc('', 139, 62, 24, 'llista', 'tria', '', { e: 'negra anell', led: '50,110,255' }) + txt(139, 105, 'BROWSER', 7, 'negra') + auto(139, 152, 31, C.blau) + canta(186, 346, 21) + energia(139, 215, 72, 32) + txt(139, 643, 'Hercules', 14, 'marca')
            + roda(139, 274, 18, 'volum', '') + txt(139, 303, 'MASTER', 7, 'negra') + roda(139, 344, 18, 'cascosVol', '') + txt(139, 373, 'HEADPHONES', 7, 'negra') + bot('', 'pflSala', 119, 385, 42, 19, 'MASTER', { e: 'vora', m: 7 }) + bot('', 'guia', 119, 419, 42, 19, GUIA, { e: 'vora', led: C.blanc, m: 13 }) + txt(139, 446, 'BEATMATCH GUIDE', 6)
            + [0, 1].map(d => { const x = d ? 234 : 46; return bot(d, 'carrega', d ? 211 : 21, 13, 47, 17, 'LOAD', { led: C.blanc, m: 7.5 }) + roda(x, 65, 17, p(d, 'pre'), 'GAIN') + roda(x, 124, 17, p(d, 'alt'), 'HIGH') + roda(x, 203, 17, p(d, 'mig'), 'MID') + roda(x, 273, 17, p(d, 'baix'), 'LOW') + roda(x, 344, 17, p(d, 'filtre'), 'FILTER', { e: 'metall banda' }) + bot(d, 'pfl', d ? 213 : 27, 385, 40, 20, CASC, { e: 'vora', m: 12 }) + fad(x, 447, 546, p(d, 'vol'), { w: 54, cap: 22, e: 'crom' }) + linia(d ? 192 : 88, 106, 1.2, 194); }).join('') + txt(88, 103, 'EQ', 6.5, 'fons') + txt(192, 103, 'EQ', 6.5, 'fons')
            + placa(105, 450, 69, 116, 'vidre') + vu(0, 116, 457, 560, 8, { w: 5 }) + vu('m', 131, 457, 560, 8, { w: 5 }) + vu('m', 147, 457, 560, 8, { w: 5 }) + vu(1, 163, 457, 560, 8, { w: 5 })
            + creuat(92, 188, 602, { h: 58, cap: 21, e: 'crom' }) + txt(46, 568, 'INPULSE', 9, 'fort') + txt(234, 568, '300', 11, 'fort') + mixos(12, 70, 280, 602),
    };

    const i200 = {
        id: 'i200', nom: 'DJControl Inpulse 200 MK2', marca: 'Hercules', reg: /inpulse\s*200/i, cos: 'mat', led: C.vermell,
        plat: [364, 643], mescla: [346, 643],
        fPlat: d => txt(50, 60, String(d + 1), 27, 'num') + (d ? txt(350, 20, 'DJCONTROL INPULSE 200 MK2', 9, 'dreta') : '') + cerca(180, 210, 326)
            + jog(d, 180, 210, 152, 'negre2', 15)
            + bot(d, 'bucle', 36, 353, 36, 36, 'LOOP', { e: 'rodo vora', m: 7.5 }) + txt(36, 379, 'VINYL', 6.5, 'negatiu') + bot(d, 'meitat', 18, 390, 37, 21, '1/2', { e: 'vora ple', m: 9 }) + bot(d, 'doble', 63, 390, 37, 21, 'X2', { e: 'vora ple', m: 9 }) + txt(36, 419, 'IN', 6.5, 'negatiu') + txt(81, 419, 'OUT', 6.5, 'negatiu')
            + txt(116, 377, 'FWD +', 7) + fletxa(d, 'alE', 145, 398, 14, 25, -48, C.vermell) + txt(184, 392, 'BEAT ALIGN', 7) + txt(184, 407, '┌┬┬┬┐', 9) + fletxa(d, 'alD', 223, 398, 14, 25, 48, C.vermell) + txt(255, 377, 'REV −', 7)
            + bot(d, 'shift', 30, 437, 64, 17, 'SHIFT', { e: 'clar', led: C.blanc }) + bot(d, 'mode', 110, 437, 75, 17, 'HOT CUE', { e: 'clar', led: C.blanc, i: 'cue', alt: 'fx' }) + bot(d, 'mode', 190, 437, 74, 17, 'STEMS', { e: 'clar', led: C.blanc, i: 'mata', alt: 'mostra' }) + txt(126, 463, '—FX', 7.5) + txt(212, 463, '—SAMPLER', 7.5)
            + bot(d, 'sync', 26, 472, 71, 36, 'SYNC', { e: 'vora', m: 11 }) + bot(d, 'cue', 26, 524, 71, 43, 'CUE', { e: 'vora', led: C.taronja, m: 12 }) + bot(d, 'play', 26, 580, 71, 45, PLAY, { e: 'vora', led: C.verd, m: 18 })
            + pads(d, 2, 2, [109, 192], 471, 0, 82, 72, 72, ['255,48,50'])
            + txt(310, 427, 'TEMPO', 9, 'fort') + placa(284, 440, 52, 186, 'fosca') + fad(310, 448, 618, p(d, 'pitch'), { w: 48, cap: 32, e: 'crom' }) + txt(350, 458, '−', 11) + txt(350, 578, '+', 13) + fletxa(d, 'mes', 350, 502, 8, 13, 0, C.vermell) + led(350, 517, 4, C.verd, 'be', d) + fletxa(d, 'menys', 350, 533, 8, 13, 180, C.vermell),
        fMescla: () => linia(1, 6, 1.4, 630) + linia(344, 6, 1.4, 630) + placa(118, 0, 110, 480, 'plata')
            + enc('', 172, 80, 37, 'llista', 'tria', '', { e: 'negra anell', led: '150,120,255' }) + txt(172, 134, 'BROWSER', 8, 'negra') + auto(172, 173, 29, '150,110,255') + canta(238, 336, 25)
            + roda(172, 241, 28, 'volum', '') + txt(172, 279, 'MASTER', 8, 'negra') + roda(172, 325, 28, 'cascosVol', '') + txt(172, 362, 'HEADPHONES', 8, 'negra') + bot('', 'pflSala', 140, 371, 65, 30, 'MASTER', { e: 'vora', m: 9.5 }) + bot('', 'guia', 140, 427, 65, 28, GUIA, { e: 'vora', led: C.blanc, m: 18 }) + txt(172, 464, 'BEATMATCH GUIDE', 6.5, 'negra')
            + [0, 1].map(d => { const x = d ? 299 : 48; return bot(d, 'carrega', d ? 268 : 18, 14, 60, 25, 'LOAD', { led: C.blanc, m: 10 }) + roda(x, 78, 23, p(d, 'pre'), 'GAIN', { m: 7.5 }) + roda(x, 160, 23, p(d, 'alt'), 'HIGH', { m: 7.5 }) + roda(x, 242, 23, p(d, 'baix'), 'LOW', { m: 7.5 }) + roda(x, 324, 23, p(d, 'filtre'), 'FILTER', { e: 'metall banda', m: 7.5 }) + bot(d, 'pfl', d ? 268 : 18, 370, 60, 29, CASC, { e: 'vora', m: 17 }) + fad(x, 442, 582, p(d, 'vol'), { w: 58, cap: 24 }) + linia(d ? 244 : 101, 124, 1.3, 168); }).join('') + txt(101, 208, 'EQ', 7.5, 'fons') + txt(244, 208, 'EQ', 7.5, 'fons')
            + txt(173, 508, 'Hercules', 27, 'marca') + energia(173, 549, 96, 28) + creuat(108, 238, 606, { h: 62, cap: 24 }) + mixos(14, 80, 345, 606, { h: 32 }),
    };

    const visio = {
        id: 'visio', nom: 'DJControl Jogvision', marca: 'Hercules', reg: /jog\s*vision/i, cos: 'raspallat', led: C.blau,
        plat: [398, 602], mescla: [276, 602],
        fPlat: d => { const X = (x, w = 0) => (d ? 398 - x - w : x), S = d ? 0 : 1; return cargol([10, 10], [388, 10])
            + fad(X(34), 38, 160, p(d, 'pitch'), { w: 60, cap: 26, e: 'gran' }) + txt(X(34), 28, '−', 11) + txt(X(34), 170, '+', 11)
            + bot(d, 'fxOn', X(75, 35), 24, 35, 28, 'FX', { e: 'tecla' }) + txt(X(92), 62, 'OFF=LOOP ON=FX', 5.2)
            + placa(d ? 60 : 124, 10, 214, 62, 'marc')
            + [['FX1', 'LOOP<br>X ½', 'meitat'], ['FX2', 'LOOP<br>ON', 'bucle'], ['FX3', 'LOOP<br>X 2', 'doble'], ['AIR FX', 'AIR FX', 'aire']].map(([a, t, q], i) => { const x = (S ? [132, 189, 234, 283] : [70, 122, 173, 223])[i]; return bot(d, q, x, 25, 38, 28, t, { e: 'tecla', m: 6.4 }) + txt(x + 19, 17, a, 6, 'etiqueta'); }).join('')
            + roda(X(361), 44, 19, p(d, 'fxFons'), '') + txt(X(361), 16, 'DRY ▸ WET', 5.8) + txt(X(361), 72, 'LOOP: SIZE', 5.8) + bot(d, 'fxSeg', X(346, 32), 84, 32, 27, 'MULTI<br>FX', { e: 'tecla', m: 5.8 })
            + bot(d, 'mut', X(73, 32), 75, 32, 26, 'KEY-<br>LOCK', { e: 'tecla', m: 6 }) + txt(X(89), 109, 'SLIP', 6, 'negatiu')
            + jog(d, X(206), 267, 168, 'visio', 21)
            + `<div class="hw-r hw-rastre ${S ? '' : 'mirall'}" style="${lloc(X(206), 267, 364)}" data-llum="toca" data-d="${d}"></div>` + txt(X(345), 452, 'TRACK', 6.5, S ? 'puja' : 'baixa')
            + txt(X(28), 372, '1 = CUES 1-4<br>2 = SAMPLES<br>3 = LOOP<br>4 = FX', 5.6) + bot(d, 'modeSeg', X(28, 36), 401, 36, 27, 'MODE', { e: 'tecla', m: 7 })
            + pads(d, 2, 2, S ? [17, 85] : [257, 325], 447, 0, 67, 56, 56, S ? [C.vermell, C.ambre, C.blau, C.groc] : [C.verd, C.rosa, C.cian, C.lila], { e: 'fort' })
            + bot(d, 'shift', S ? 155 : 15, 491, 42, 34, 'SHIFT', { e: 'tecla contorn', m: 7.5 }) + bot(d, 'sync', S ? 212 : 71, 495, 34, 29, 'SYNC', { e: 'tecla', m: 7 }) + bot(d, 'cue', S ? 262 : 122, 491, 48, 36, 'CUE', { e: 'tecla', m: 11 }) + bot(d, 'play', S ? 328 : 188, 491, 49, 36, PLAY2, { e: 'tecla', m: 13 })
            + txt(S ? 229 : 88, 533, 'SYNC OFF', 5.6, 'etiqueta') + txt(S ? 286 : 146, 535, '❙◂', 6, 'etiqueta') + txt(S ? 352 : 212, 535, 'STUTTER', 5.6, 'etiqueta') + (S ? '' : txt(100, 572, 'DJCONTROL JOGVISION', 9, 'fort')); },
        fMescla: () => placa(0, 0, 276, 572, 'relleu') + txt(137, 16, 'AIR CONTROL: FILTER', 6.8) + placa(113, 31, 48, 17, 'negre')
            + [0, 1, 2].map(i => led(56 + i * 19, 39, 6, C.cian, 'aire' + i, 0) + led(182 + i * 19, 39, 6, C.cian, 'aire' + i, 1)).join('')
            + txt(137, 66, 'Hercules', 17, 'marca') + auto(137, 121, 37, C.cian, 'negra') + canta(228, 564, 22, 'negra') + txt(137, 180, 'BROWSER<br><i>FOLDER / TRACK</i>', 6.5) + enc('', 137, 226, 30, 'llista', 'tria', '', { e: 'crom' })
            + bot(0, 'carrega', 99, 290, 35, 27, 'LOAD<br>A', { e: 'tecla', m: 6.5 }) + bot(1, 'carrega', 146, 290, 35, 27, 'LOAD<br>B', { e: 'tecla', m: 6.5 }) + txt(137, 324, 'FOLDER EXPAND', 6)
            + [0, 1].map(d => { const x = d ? 221 : 54; return txt(x, 53, 'TREBLE', 6.8) + roda(x, 80, 18, p(d, 'alt'), '') + txt(x, 136, 'MEDIUM', 6.8) + roda(x, 163, 18, p(d, 'mig'), '') + txt(x, 220, 'BASS', 6.8) + roda(x, 248, 18, p(d, 'baix'), '') + bot(d, 'pfl', d ? 195 : 44, 291, 34, 27, CASC, { e: 'tecla', m: 13 }) + fad(x, 338, 464, p(d, 'vol'), { w: 52, cap: 22, e: 'gran' }) + vu(d, d ? 252 : 24, 340, 464, 8, { w: 4 }); }).join('')
            + txt(137, 343, 'BEATS', 6.5) + [0, 1].map(d => [0, 1, 2, 3].map(i => `<i class="hw-e hw-led quadrat" style="${lloc(101 + i * 19, d ? 366 : 352, 14, 8)};--led:${d ? C.cian : C.vermell}" data-llum="cop${i}" data-d="${d}"></i>`).join('')).join('')
            + bot('', 'vinil', 97, 395, 33, 27, 'VINYL', { e: 'tecla', m: 7 }) + bot('', 'quant', 146, 395, 33, 27, 'QUANT', { e: 'tecla', m: 7 }) + bot('', 'llista', 97, 437, 82, 27, 'VIEW', { e: 'tecla', m: 7 })
            + creuat(88, 186, 513, { h: 54, cap: 18, e: 'gran' }) + energia(137, 556, 96, 27) + mixos(13, 64, 275, 513),
    };

    const digits = '<svg viewBox="0 0 60 60" class="hw-digits" aria-hidden="true">' + [0, 30].map(x => [['a', 6, 6, 16, 4], ['f', 3, 9, 4, 18], ['b', 21, 9, 4, 18], ['g', 6, 28, 16, 4], ['e', 3, 33, 4, 18], ['c', 21, 33, 4, 18], ['d', 6, 50, 16, 4]].map(([n, a, b, w, h]) => `<rect data-s="${n}" x="${x + a}" y="${b}" width="${w}" height="${h}" rx="1.6"/>`).join('')).map((s, i) => `<g data-x="${i}">${s}</g>`).join('') + '</svg>';
    const p32 = {
        id: 'p32', nom: 'P32 DJ', marca: 'Hercules', reg: /\bp32\b/i, cos: 'mat', led: C.blau, sensePlat: true,
        plat: [376, 659], mescla: [227, 659],
        fPlat: d => { const x0 = d ? [56, 132, 208, 283] : [27, 102, 176, 250], xl = d ? 323 : 59, xf = d ? 129 : 240, mx = d ? 6 : 340; return placa(d ? 283 : 18, 26, 76, 100, 'marc') + placa(d ? 210 : 102, 24, 56, 106, 'negre') + placa(d ? 60 : 175, 28, 142, 98, 'marc')
            + txt(d ? 238 : 130, 34, 'LOOP SIZE', 5.6) + `<div class="hw-e hw-pantalleta" style="${lloc(d ? 215 : 107, 48, 46, 56)}" data-mida="${d}">${digits}</div>`
            + enc(d, xl, 72, 25, 'midaBucle', 'bucle', '', { e: 'blanca', llum: 'bucle' }) + txt(xl, 34, 'LOOP / <em>TEMPO</em>', 5.6) + txt(xl, 116, 'ACTIVE / <em>RESET</em>', 6) + roda(xf, 72, 30, p(d, 'filtre'), '', { e: 'blanca anellplata' }) + txt(xf, 18, 'FILTER', 6.5) + txt(xf, 121, 'ON / OFF', 6)
            + txt(x0[1] + 34, 141, 'FX AMOUNT', 6.5) + txt(x0[3] + 34, 141, 'TEMPO', 6.5)
            + ['fx0', 'fx1', 'fx2', 'pitch'].map((k, i) => placa(x0[i], 148, 68, 102, 'marc') + roda(x0[i] + 34, 181, 19, p(d, k), '', { e: 'blanca' }) + bot(d, i < 3 ? 'fxPosa' : 'reset', x0[i] + 3, 224, 62, 22, i < 3 ? 'ON' : 'RESET', { e: 'contorn', led: C.taronja, i, m: 8 })).join('') + txt(x0[1] + 72, 261, 'PERFORMANCE', 6)
            + pads(d, 4, 4, x0, 270, 0, 75, 68, 67, d ? ['170,90,255'] : ['255,40,70', '255,40,70', '255,40,70', '255,60,110'], { e: 'llet', nums: false })
            + ['HOT CUE', 'LOOP', 'SLICER', 'SAMPLER'].map((t, i) => bot(d, 'mode', mx, [271, 347, 422, 496][i], 30, 67, t, { e: 'contorn vertical', i: MODES[i], m: 8 })).join('')
            + placa(d ? 0 : 0, 572, 376, 87, 'esglao') + bot(d, 'shift', x0[0], 585, 68, 44, 'SHIFT', { e: 'contorn vermellplat', led: C.vermell, m: 11 }) + bot(d, 'sync', x0[1], 585, 68, 44, 'SYNC', { e: 'contorn doble', m: 11 }) + bot(d, 'cue', x0[2], 585, 68, 44, 'CUE', { e: 'contorn doble', led: C.vermell, m: 11 }) + bot(d, 'play', x0[3], 585, 68, 44, PLAY2, { e: 'contorn', led: C.taronja, m: 16 }) + txt(x0[1] + 34, 591, 'MASTER', 5.6, 'clara') + txt(x0[2] + 34, 591, '❙◂', 6, 'clara'); },
        fMescla: () => enc('', 112, 57, 26, 'llista', 'tria', '', { e: 'blanca anellplata' }) + auto(112.5, 145, 27, C.vermell, 'negra quadre') + canta(112.5, 470, 27, 'negra quadre') + bot('', 'slipTots', 91, 196, 43, 54, 'SLIP', { e: 'contorn', m: 10 }) + energia(113, 297, 54, 50)
            + [0, 1].map(d => { const x = d ? 177 : 49; return placa(d ? 143 : 14, 116, 69, 66, 'marc') + placa(d ? 143 : 14, 190, 69, 66, 'marc') + placa(d ? 143 : 14, 264, 69, 66, 'marc') + bot(d, 'carrega', d ? 154 : 4, 58, 69, 34, 'LOAD', { led: C.blanc, m: 9.5 }) + roda(x, 142, 19, p(d, 'alt'), '', { e: 'blanca' }) + txt(x, 173, 'HIGH', 6.5) + roda(x, 216, 19, p(d, 'mig'), '', { e: 'blanca' }) + txt(x, 247, 'MID', 6.5) + roda(x, 290, 19, p(d, 'baix'), '', { e: 'blanca' }) + txt(x, 321, 'LOW', 6.5) + bot(d, 'pfl', d ? 144 : 15, 373, 68, 30, CASC, { e: 'contorn', m: 15 }) + placa(d ? 143 : 15, 418, 69, 150, 'fosca') + fad(x, 426, 562, p(d, 'vol'), { w: 58, cap: 26, e: 'blanc' }); }).join('')
            + bot('', 'volMenys', 15, 332, 68, 32, 'VOL −', { m: 9.5 }) + bot('', 'volMes', 144, 332, 68, 32, 'VOL +', { m: 9.5 }) + placa(0, 572, 227, 87, 'esglao') + creuat(64, 163, 616, { h: 58, cap: 22, e: 'blanc' }) + mixos(7, 50, 227, 607) + txt(32, 641, 'Hercules', 9, 'marca') + txt(196, 641, 'P32', 10, 'fort caixeta'),
    };

    const ultra = {
        id: 'ultra', nom: 'DJControl Mix Ultra', marca: 'Hercules', reg: /control\s*mix/i, cos: 'blanc', led: C.cian,
        plat: [424, 651], mescla: [340, 651],
        fPlat: d => { const x0 = d ? [103, 180, 256, 332] : [108, 184, 260, 337], xt = d ? 20 : 24; return (d ? txt(400, 36, 'DJCONTROL MIX ULTRA', 12, 'dreta') : txt(28, 44, 'Hercules', 20, 'marca esq')) + led(d ? 58 : 365, 39, 5, d ? C.cian : C.verd, 'sempre') + txt(d ? 58 : 365, 56, d ? 'bluetooth' : 'battery', 8)
            + fad(d ? 366 : 57, 86, 316, p(d, 'pitch'), { w: 66, cap: 44, e: 'ultra' }) + txt(d ? 366 : 57, 76, '−', 10) + txt(d ? 366 : 57, 326, '+', 11) + txt(d ? 366 : 57, 341, 'tempo', 9)
            + jog(d, d ? 176 : 252, 202, 151, 'ultra', 15)
            + placa(0, 383, 424, 33, 'gris') + txt(26, 401, `deck ${d + 1}`, 13, 'esq fort')
            + bot(d, 'shift', xt, 445, 68, 21, 'shift', { e: 'neon', led: C.blanc, m: 8.5 }) + bot(d, 'sync', xt, 486, 68, 20, 'sync', { e: 'neon', led: C.vermell, m: 8.5 }) + bot(d, 'cue', xt, 517, 68, 49, 'cue', { e: 'neon', led: C.vermell, m: 9 }) + bot(d, 'play', xt, 577, 68, 49, PLAY, { e: 'neon', led: C.verd, m: 17 })
            + ['hot-cue', 'loop', 'fx', 'Neural Mix'].map((t, i) => bot(d, 'mode', x0[i], 445, 67, 20, t, { e: 'neon', led: '90,150,255', i: ['cue', 'bucle', 'fx', 'mata'][i], alt: ['salt', 'roda', 'tall', 'mostra'][i], m: 8.5 }) + txt(x0[i] + 33, 475, ['pitch play', 'bounce loop', 'slicer', 'sampler'][i], 8, 'cursiva')).join('')
            + pads(d, 4, 2, x0, 484, 0, 76, 68, 68, ['20,165,255'], { e: 'clar' }); },
        fMescla: () => linia(1, 0, 1, 651) + linia(338, 0, 1, 651) + placa(2, 291, 336, 93, 'gris')
            + [0, 1].map(d => { const x = d ? 285 : 54; return roda(x, 48, 24, p(d, 'alt'), 'high / gain', { e: 'taronja', m: 8.5, dy: 1.8 }) + roda(x, 146, 24, p(d, 'mig'), 'mid', { e: 'taronja', m: 8.5 }) + roda(x, 241, 24, p(d, 'baix'), 'low', { e: 'taronja', m: 8.5 }) + roda(x, 335, 29, p(d, 'filtre'), '', { e: 'collblanc' }) + txt(x, 376, 'filter', 8.5) + bot(d, 'pfl', d ? 211 : 128, 336, 29, 29, CASC, { e: 'rodo gel', led: C.cian, m: 15 }) + txt(d ? 211 : 128, 360, String(d + 1), 8) + fad(x, 398, 552, p(d, 'vol'), { w: 66, cap: 42, e: 'ultra' }) + bot(d, 'carrega', d ? 211 : 127, 39, 27, 27, String(d + 1), { e: 'rodo', led: C.blanc, m: 8.5, nom: 'LOAD ' + (d + 1) }); }).join('')
            + enc('', 169, 90, 28, 'llista', 'tria', 'browser', { e: 'collblanc', m: 8.5, dy: 1.45 }) + auto(169, 174, 32, '255,130,20') + canta(232, 102, 24) + txt(121, 164, '♪', 12) + txt(217, 164, '♫', 12) + txt(121, 184, '♫', 12) + txt(217, 184, '♪', 12) + roda(169, 241, 24, 'volum', 'master', { e: 'taronja', m: 8.5 })
            + energia(169, 424, 108, 32) + txt(169, 482, 'Hercules', 28, 'marca') + creuat(104, 234, 598, { h: 66, cap: 34, e: 'ultra' }) + mixos(14, 76, 338, 598, { h: 32 }),
    };

    const star = {
        id: 'star', nom: 'DJControl Starlight', marca: 'Hercules', reg: /star\s*light/i, cos: 'mat', led: C.blau,
        plat: [469, 344], mescla: [200, 344],
        fPlat: d => { const S = !d, xp = S ? [310, 389] : [14, 93], tx = S ? 50 : 418, bx = S ? [38, 119, 199] : [201, 283, 363]; return txt(S ? 78 : 392, 21, S ? 'Hercules' : 'STARLIGHT', S ? 19 : 12, S ? 'marca esq' : 'fort')
            + fad(tx, 48, 198, p(d, 'pitch'), { w: 58, cap: 38, e: 'gran' }) + txt(S ? 14 : 454, 40, '−', 11) + txt(S ? 14 : 454, 192, '+', 11) + txt(tx, 214, 'TEMPO', 8, 'fort')
            + `<div class="hw-r hw-halo" style="${lloc(S ? 182 : 287, 130, 232)}" data-llum="toca" data-d="${d}"></div>` + jog(d, S ? 182 : 287, 130, 98, 'star', 25) + txt(S ? 275 : 199, 40, `((${d + 1}))`, 14, 'num') + txt(S ? 122 : 224, 240, 'FWD +', 6, 'puja') + txt(S ? 240 : 346, 240, 'REV −', 6, 'baixa')
            + bot(d, 'pfl', xp[S ? 0 : 1], 21, 58, 30, CASC, { e: 'vora', m: 15 }) + (S ? txt(339, 59, 'CUE MASTER', 5.8, 'negatiu') : txt(122, 59, 'CUE + MIX', 5.8, 'negatiu')) + (S ? bot(d, 'shift', 310, 69, 58, 24, 'SHIFT', { e: 'clar', led: C.blanc, m: 9 }) : bot(d, 'vinil', 93, 69, 58, 24, 'VINYL', { e: 'vora', m: 9 }))
            + (S ? roda(419, 58, 25, 'volum', 'MASTER', { m: 7 }) : roda(49, 58, 25, 'cascosVol', 'HEADPHONES', { m: 7 }))
            + bot(d, 'mode', xp[0], 122, 66, 20, 'HOT CUE', { e: 'vora', led: C.blanc, i: 'cue', alt: 'fx', m: 9 }) + bot(d, 'mode', xp[1], 122, 66, 20, 'LOOP', { e: 'vora', led: C.blanc, i: 'bucle', alt: 'mostra', m: 9 }) + txt(xp[0] + 12, 150, '−FX', 6.5, 'fort') + txt(xp[1] + 26, 150, '−SAMPLER', 6.5, 'fort')
            + pads(d, 2, 2, xp, 158, 0, 80, 66, 66, ['30,130,255'], { e: 'contorn' })
            + bot(d, 'sync', bx[0], 274, 68, 36, 'SYNC', { e: 'vora capsE', led: C.vermell, m: 11 }) + bot(d, 'cue', bx[1], 274, 68, 36, 'CUE', { e: 'vora', led: C.vermell, m: 12 }) + bot(d, 'play', bx[2], 274, 68, 36, PLAY, { e: 'vora capsD', led: C.verd, m: 16 }) + ['OFF', '❙◂', 'STUTTER'].map((t, i) => txt(bx[i] + 34, 319, t, 6, 'negatiu')).join(''); },
        // La de debò no té cap botó per a la llista ni per a AUTO: hi van a sota, un a cada banda
        fMescla: () => linia(99, 32, 1.4, 158) + txt(100, 9, 'BASS / FILTER', 6.8) + bot('', 'basFiltre', 100, 27, 23, 23, '', { e: 'rodo ple', led: C.blanc, nom: 'BASS / FILTER' })
            + [0, 1].map(d => { const x = d ? 150 : 48; return roda(x, 74, 24, p(d, 'vol'), 'VOLUME', { m: 7 }) + roda(x, 152, 24, p(d, 'baix'), 'BASS / FILTER', { m: 7, e: 'basfiltre' }); }).join('') + creuat(62, 138, 231, { h: 58, cap: 22 }) + mixos(5, 50, 200, 231)
            + joia('llista', 32, 303, 27, DISCOS, { e: 'negra discos', led: C.ambre, llum: 'sempre', nom: 'BROWSE', m: 20 }) + auto(168, 303, 27, C.blau, 'negra') + canta(166, 26, 17, 'negra') + energia(100, 303, 74, 26),
    };

    /** Un led petit que diu en quin mode són els pads. */
    const ledMode = (d, x, y, m) => `<i class="hw-r hw-led pla" style="${lloc(x, y, 15)};--led:${C.vermell}" data-llum="ledMode" data-d="${d}" data-i="${m}"></i>`;
    /**
     * Les mateixes peces, col·locades de tres maneres: la de la foto, una d'ampla per al mòbil ajagut i una d'estreta per al mòbil dret.
     * mida: [ample, alt] · titol, plat [x, y, radi], modes: [x led, y led, x nom, y nom] dels cinc, ratlles entre ells, …: x, y, w, h.
     */
    const FORMES_PARTY = {
        foto: {
            plat: [410, 640], mescla: [282, 640], titol: [[10, 14], [400, 14]], disc: [205, 206, 200], am: 6.5,
            modes: [[112, 419, 112, 432], [175, 419, 175, 432], [207, 419, 207, 432], [239, 419, 239, 432], [302, 419, 302, 432]], ratlles: [[122, 418.4, 42, 1.2], [186, 418.4, 42, 1.2], [250, 418.4, 42, 1.2]],
            alinea: [[352, 394], [374, 394], [396, 394], [350, 383], [398, 383], [374, 407]],
            sync: [10, 445, 66, 32], mode: [82, 445, 66, 32], shift: [115, 484], veu: [154, 445, 90, 32], instr: [250, 445, 92, 32],
            cue: [10, 494, 66, 64], play: [10, 566, 66, 64], ratlla: [81, 496, 1.2, 132], pads: [[87, 152, 217, 282], 494, 72, 60, 64], tempo: [375, 432, 622, 56, 48], pc: [[350, 432], [350, 622]],
            alt: [41, 40], mig: [41, 122], baix: [41, 204], filtre: [41, 288], r: [21, 20], dy: 1.55, load: [98, 104, 38, 131], pfl: [98, 344, 40], vol: [42, 346, 540, 58, 28],
            main: [141, 40, 20], bt: [141, 82], browse: [141, 184, 34], auto: [141, 278, 36], canta: [91, 40, 22], level: [141, 400, 20], energia: [141, 468, 116, 32], mixa: [98, 492, 86, 32], numark: [141, 542, 17], creuat: [70, 212, 591, 56, 26], mix: [5, 60, 591, 38], vores: [[1, 4, 1.6, 632], [279.4, 4, 1.6, 632]],
        },
        ampla: {
            plat: [372, 360], mescla: [270, 360], titol: [[6, 9], [240, 9]], disc: [122, 122, 117], am: 8,
            modes: [[256, 142, 266, 142], [256, 158, 266, 158], [256, 174, 266, 174], [256, 190, 266, 190], [256, 206, 266, 206]], ratlles: [[255.4, 149, 1.2, 2], [255.4, 165, 1.2, 2], [255.4, 181, 1.2, 2]],
            alinea: [[254, 228], [278, 228], [302, 228], [254, 219], [302, 219], [278, 241]],
            sync: [247, 6, 62, 28], mode: [247, 39, 62, 28], shift: [278, 72], veu: [247, 78, 62, 26], instr: [247, 108, 62, 26],
            cue: [6, 249, 66, 50], play: [6, 304, 66, 50], ratlla: [76, 251, 1.2, 101], pads: [[81, 154, 227, 300], 249, 55, 68, 50], tempo: [342, 14, 236, 50, 40], pc: [[322, 8], [322, 242]],
            alt: [27, 24], mig: [27, 78], baix: [27, 132], filtre: [27, 186], r: [17, 14], dy: 1.6, load: [111, 72, 32, 95], pfl: [27, 240, 36], vol: [73, 10, 254, 42, 26],
            main: [113, 24, 13], bt: [135, 10], browse: [135, 125, 22], auto: [135, 190, 29], canta: [211, 277, 19], level: [157, 24, 13], energia: [135, 239, 80, 28], mixa: [99, 258, 72, 28], numark: [135, 294, 11], creuat: [66, 204, 326, 54, 26], mix: [4, 58, 326, 46], vores: [[1, 4, 1.6, 352], [267.4, 4, 1.6, 352]],
        },
        estreta: {
            plat: [200, 478], mescla: [374, 274], titol: [[4, 8], [196, 8]], disc: [100, 101, 97], am: 7,
            modes: [[17, 209, 17, 221], [48, 209, 48, 221], [77, 209, 77, 221], [106, 209, 106, 221], [137, 209, 137, 221]], ratlles: [[24, 208.4, 17, 1.2], [55, 208.4, 15, 1.2], [84, 208.4, 15, 1.2]],
            alinea: [[166, 209], [178, 209], [190, 209], [165, 199], [191, 199], [178, 221]],
            sync: [5, 233, 70, 34], mode: [79, 233, 70, 34], shift: [114, 273], veu: [5, 280, 70, 34], instr: [79, 280, 70, 34],
            cue: [5, 321, 70, 42], play: [79, 321, 70, 42], ratlla: [5, 368, 144, 1.2], pads: [[5, 42, 79, 116], 374, 51, 34, 48], tempo: [175, 246, 460, 46, 44], pc: [[175, 236], [175, 470]],
            alt: [30, 30], mig: [80, 30], baix: [30, 93], filtre: [80, 93], r: [19, 15], dy: 1.6, load: [80, 150, 38, 176], pfl: [30, 150, 38], vol: [127, 8, 212, 44, 28],
            main: [55, 192, 14], bt: [187, 9], browse: [187, 113, 23], auto: [187, 47, 32], canta: [287, 195, 15], level: [319, 192, 14], energia: [187, 166, 75, 30], mixa: [151, 185, 72, 27], numark: [187, 217, 9], creuat: [76, 298, 246, 50, 26], mix: [5, 66, 246, 46], vores: [[1, 4, 1.6, 266], [371.4, 4, 1.6, 266]],
        },
    };
    const NOMS_MODE = ['HOT CUE', 'LOOPS', 'FX', 'SAMPLE', 'STEMS'], QUIN_MODE = ['cue', 'bucle', '', 'mostra', 'mata'];
    const platParty = (d, F) => {
        const t = F.titol[d], [x, y, r] = F.disc, a = F.alinea, llista = F.modes[0][2] !== F.modes[0][0], [px, py, dy, w, h] = F.pads, [tx, t0, t1, tw, cap] = F.tempo;
        return txt(t[0], t[1], d ? 'III' : 'PARTY MIX', 11, d ? 'fort dreta' : 'fort esq') + jog(d, x, y, r, 'party', 11)
            + F.modes.map((m, i) => (QUIN_MODE[i] ? ledMode(d, m[0], m[1], QUIN_MODE[i]) : led(m[0], m[1], 2, C.blanc)) + txt(m[2], m[3], NOMS_MODE[i], F.am, llista ? 'esq' : '')).join('') + F.ratlles.map(l => linia(...l)).join('')
            + led(...a[0], 4.5, C.blanc, 'alE', d) + led(...a[1], 5, C.verd, 'be', d) + led(...a[2], 4.5, C.blanc, 'alD', d) + txt(...a[3], 'FWD', 6) + txt(...a[4], 'REV', 6) + txt(...a[5], 'BEAT ALIGN', 7)
            + bot(d, 'sync', ...F.sync, 'SYNC', { e: 'vora', m: 11 }) + bot(d, 'modeShift', ...F.mode, 'MODE', { led: C.blanc, m: 11 }) + txt(...F.shift, '— SHIFT', 7) + bot(d, 'veu', ...F.veu, 'ACAPELLA', { e: 'vora', m: 10.5 }) + bot(d, 'instrumental', ...F.instr, 'INSTRUMENTAL', { e: 'vora', m: 10.5 })
            + bot(d, 'cue', ...F.cue, 'CUE', { e: 'vora', led: C.vermell, m: 15 }) + bot(d, 'play', ...F.play, PLAY, { e: 'vora', led: C.blanc, m: 22 }) + linia(...F.ratlla)
            + pads(d, 4, 2, px, py, 0, dy, w, h, ['255,52,44'], { e: 'contorn', nums: false })
            + fad(tx, t0, t1, p(d, 'pitch'), { w: tw, cap }) + txt(...F.pc[0], '−%', 8) + txt(...F.pc[1], '+%', 8);
    };
    const mesclaParty = F => {
        const W = F.mescla[0], [r, rf] = F.r, m = { m: 9, dy: F.dy }, [x0, x1, cy, ch, cc] = F.creuat, [mx, mw, my, mh] = F.mix;
        return F.vores.map(l => linia(...l)).join('') + [0, 1].map(d => {
            const X = x => (d ? W - x : x), rod = ([x, y, w]) => [X(x), y, w, w];
            return roda(X(F.alt[0]), F.alt[1], r, p(d, 'alt'), 'HIGH', m) + roda(X(F.mig[0]), F.mig[1], r, p(d, 'mig'), 'MID', m) + roda(X(F.baix[0]), F.baix[1], r, p(d, 'baix'), 'LOW', m) + roda(X(F.filtre[0]), F.filtre[1], rf, p(d, 'filtre'), 'FILTER', { e: 'anellblanc', ...m })
                + bot(d, 'carrega', ...rod(F.load), String(d + 1), { e: 'rodo', led: C.blanc, m: 15, nom: 'LOAD ' + (d + 1) }) + txt(X(F.load[0]), F.load[3], 'LOAD', 8)
                + bot(d, 'pfl', ...rod(F.pfl), CASC, { e: 'rodo vora', m: 18, nom: 'CUE ' + (d + 1) })
                + fad(X(F.vol[0]), F.vol[1], F.vol[2], p(d, 'vol'), { w: F.vol[3], cap: F.vol[4] });
        }).join('')
            + roda(...F.main, 'volum', 'MAIN', m) + led(...F.bt, 3.4, C.blau) + enc('', ...F.browse, 'llista', 'tria', 'BROWSE', { e: 'negra anell', led: '225,20,24', m: 9, dy: 1.42 })
            + auto(...F.auto, C.vermell) + canta(...F.canta) + roda(...F.level, 'cascosVol', 'LEVEL', m) + energia(...F.energia)
            + bot('', 'mixa', ...F.mixa, 'FADE FX', { e: 'vora', led: C.vermell, m: 12 }) + txt(F.numark[0], F.numark[1], 'Numark', F.numark[2], 'fort')
            + creuat(x0, x1, cy, { h: ch, cap: cc }) + mixos(mx, mw, W, my, { h: mh });
    };
    const forma = F => ({ plat: F.plat, mescla: F.mescla, fPlat: d => platParty(d, F), fMescla: () => mesclaParty(F) });
    const party3 = {
        id: 'party3', midi: true, nom: 'Party Mix III', marca: 'Numark', reg: /party\s*mix/i, cos: 'mat', led: C.vermell,
        ...forma(FORMES_PARTY.foto), ampla: forma(FORMES_PARTY.ampla), estreta: forma(FORMES_PARTY.estreta),
    };

    const TAULES = [s2mk3, party3, t7, t10, i500, i300, i200, visio, p32, ultra, star];
    const ORIGINAL = 'original';
    const taulaDe = id => TAULES.find(t => t.id === id) || null;
    /** Quina taula és un aparell, pel nom que diu tenir. '' si no la tenim dibuixada. */
    const idDe = nom => (TAULES.find(t => t.reg.test(String(nom || ''))) || {}).id || '';
    /** És una taula de DJ, encara que no la tinguem. */
    const esTaula = ({ nom = '', fabricant = 0 }) => fabricant === 0x06F8 || Boolean(idDe(nom)) || /dj\s?control|dj\s?console|traktor|hercules|numark/i.test(nom);

    const costat = (t, d) => `<div class="hw-tros plat" data-plat="${d}" data-w="${t.plat[0]}" data-h="${t.plat[1]}">${t.fPlat(d)}</div>`;
    const htmlTaula = t => `<div class="hw-cos ${t.cos} hw-${t.id}" data-taula="${t.id}" style="--casa:${t.led}">${costat(t, 0)}<div class="hw-tros mescla" data-w="${t.mescla[0]}" data-h="${t.mescla[1]}">${t.fMescla()}</div>${costat(t, 1)}</div>`;

    /**
     * De les peces petites, quina ha volgut tocar un dit que ha caigut just al costat: la més propera
     * que tingui el centre a `marge` píxels o menys. Les grans no creixen. -1 si no n'hi ha cap.
     */
    function aprop(rects, x, y, marge = 22) {
        let i = -1, millor = marge;
        rects.forEach((r, k) => {
            if (!r.width || Math.max(r.width, r.height) > marge * 2) return;
            const lluny = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2);
            if (lluny <= millor) { millor = lluny; i = k; }
        });
        return i;
    }

    /**
     * Fins on pot créixer un botó que ha quedat petit, sense trepitjar cap `peca` ni sortir de w × h (px).
     * Un de rodó ho segueix sent si pot i, si a dalt i a baix no hi ha lloc, s'allarga. Es pot moure una mica.
     * `alts`: l'alçada que es busca; `amples`: les que es proven (si no n'hi ha, rodó o allargat); `dx`: quant es pot moure de costat.
     * Torna el centre i la mida, o null si ja està bé com és.
     */
    function creix(b, peces, w, h, { alts = 46, amples = null, dx = [0] } = {}) {
        const x0 = (b.x0 + b.x1) / 2, y0 = (b.y0 + b.y1) / 2, w0 = b.x1 - b.x0, h0 = b.y1 - b.y0;
        if (h0 >= alts) return null;
        const hiCap = (x, y, W, H, rodo) => {
            if (x - W / 2 < 3 || x + W / 2 > w - 3 || y - H / 2 < 3 || y + H / 2 > h - 3) return false;
            return peces.every(p => {
                const lx = Math.max(p.x0 - x, 0, x - p.x1), ly = Math.max(p.y0 - y, 0, y - p.y1);
                return rodo ? Math.hypot(lx, ly) >= W / 2 + 2 : lx >= W / 2 + 2 || ly >= H / 2 + 2;
            });
        };
        let millor = null, nota = h0 * 2 + Math.min(w0, amples ? amples[0] : alts) + 1;
        for (const mx of dx.flatMap(q => (q ? [q, -q] : [0]))) for (let dy = -16; dy <= 16; dy += 2) for (let H = alts; H >= h0; H -= 2) {
            for (const W of amples || [H, H * 1.4, H * 1.7, H * 2].filter(W => W <= Math.max(64, H))) {
                const n = H * 2 + Math.min(W, amples ? W : alts) - Math.abs(dy) * .7 - Math.abs(mx) * .2;
                if (n > nota && hiCap(x0 + mx, y0 + dy, W, H, !amples && W === H)) { nota = n; millor = { x: x0 + mx, y: y0 + dy, w: W, h: H }; }
            }
        }
        return millor;
    }

    /** La manera de col·locar les peces que omple millor un lloc de w × h: la d'una taula que en tingui més d'una, o la de sempre. */
    const formaDe = (t, w, h) => (t.ampla && w / h > 2.3 ? 'ampla' : t.estreta && w / h < .66 && w < 560 ? 'estreta' : '');
    /** Recol·loca les peces d'una taula ja dibuixada, sense tornar-la a fer: són les mateixes i en el mateix ordre. Torna si ha canviat. */
    function recolloca(cos, t, w, h) {
        const nom = formaDe(t, w, h);
        if ((cos.dataset.forma || '') === nom) return false;
        cos.dataset.forma = nom;
        const F = nom ? t[nom] : t, motlle = document.createElement('div');
        [[F.plat, F.fPlat(0)], [F.mescla, F.fMescla()], [F.plat, F.fPlat(1)]].forEach(([mida, html], i) => {
            const tros = cos.children[i];
            tros.dataset.w = mida[0]; tros.dataset.h = mida[1];
            motlle.innerHTML = html;
            [...motlle.children].forEach((nou, k) => {
                const e = tros.children[k];
                for (const v of ['--x', '--y', '--w', '--h', '--m', '--cap']) { const x = nou.style.getPropertyValue(v); if (x) e.style.setProperty(v, x); }
                if (e.matches('.hw-t')) e.className = nou.className;
            });
        });
        cos._mesurat = false;
        return true;
    }

    /** El que mesura una taula de costat, amb la mescla al mig, a mida d'alçada 1. */
    const proporcio = t => 2 * t.plat[0] / t.plat[1] + t.mescla[0] / t.mescla[1];

    /**
     * Posa la taula a l'espai que hi ha. Tot s'escala igual; si en sobra a un costat, les
     * peces se separen una mica (mai es deformen els plats ni els botons rodons). Dret, si a
     * l'esquerra de la mescla hi queden `vora` píxels o més, es deixen lliures: `racó` diu quins.
     */
    function encaixa(cos, w, h, dret = w < h, vora = 0) {
        const [a, m, b] = cos.children, dada = e => [Number(e.dataset.w), Number(e.dataset.h)];
        const posa = (e, u, kx, ky) => { const [W, H] = dada(e), s = e.style; s.setProperty('--u', u.toFixed(4) + 'px'); s.setProperty('--ux', (u * kx).toFixed(4) + 'px'); s.setProperty('--uy', (u * ky).toFixed(4) + 'px'); s.width = (W * u * kx).toFixed(1) + 'px'; s.height = (H * u * ky).toFixed(1) + 'px'; };
        const [pw, ph] = dada(a), [mw, mh] = dada(m), lim = (x, i, s) => Math.max(i, Math.min(s, x));
        cos.classList.toggle('dret', dret);
        if (!dret) {
            const R = 2 * pw / ph + mw / mh, H = Math.min(h, w / R), kx = lim(w / (R * H), 1, 1.42), ky = lim(h / H, 1, 1.22);
            posa(a, H / ph, kx, ky); posa(b, H / ph, kx, ky); posa(m, H / mh, kx, ky);
            return { w: R * H * kx, h: H * ky };
        }
        // Dret: els dos plats de costat i la mescla a sota; si el plat és molt ample, un sobre l'altre
        const g = 6, ample = pw / ph > 1.15, cw = ample ? w : (w - g) / 2, up = cw / pw, base = up * ph * (ample ? 2 : 1), sobra = h - g * (ample ? 2 : 1);
        const hp = lim(sobra * .58, Math.min(base, sobra * .62), base * 1.3), kp = Math.min(1, hp / base), uP = up * kp;
        posa(a, uP, cw / (pw * uP), hp / (base * kp)); posa(b, uP, cw / (pw * uP), hp / (base * kp));
        // Al telèfon la mescla s'eixampla fins a omplir-lo; en una tauleta, estirada quedaria deforme: es queda com és, al mig
        const hm = sobra - hp, um = Math.min(w / mw, hm / mh);
        const kx = lim(w / (mw * um), 1, w < 684 ? 3.2 : 1.25), lliure = w - mw * um * kx - g;
        posa(m, um, kx, lim(hm / (mh * um), 1, 1.35));
        return { w, h, raco: vora > 0 && lliure >= vora ? { w: lliure, h: hm } : null };
    }

    // ------------------------------------------------------------------ mans
    const BUCLES = [.25, .5, 1, 2, 4, 8, 16, 32], RODES = [.125, .25, .5, .75, 1, 1.5, 2, 4], SALTS = [-1, -2, -4, -8, 1, 2, 4, 8];
    const MATES = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0], [0, 0, 0]];
    const CICLE = ['cue', 'mostra', 'bucle', 'fx'], CICLE_MODE = ['cue', 'bucle', 'fx', 'mostra', 'mata'];

    /**
     * El que fa cada botó de les taules. `fes(ordre, valor)`: el motor. `motor()`: el seu
     * estat, o null si encara no n'hi ha. `llista(que, v)`: la llista de cançons.
     * `sense()`: s'ha tocat una peça que aquí no té feina.
     */
    function creaMans({ fes, motor = () => null, llista = () => {}, sense = () => {}, canvi = () => {}, energia = () => {}, lletra = () => {}, ambLletra = () => 0, senseFx = () => false }) {
        const sampler = new Set(), mode = ['cue', 'cue'], shift = [false, false], premuts = new Set(), aguanta = [false, false], m = { guia: true, vinil: true, basFiltre: false, aire: [false, false] };
        let usat = false, ja = false;                     // el SHIFT que hi ha premut: si s'ha fet servir, i si ja era encès
        const plat = d => { const x = motor(); return x ? x.plats[d] : null; };
        /** El que AUTO té apretat en aquest plat, i el mode que els pads ensenyen: el seu mentre hi toca, si no, el de la mà. */
        const gest = d => {
            const x = motor(), g = x && x.gest && d !== null && d !== undefined ? x.gest(d) : null;
            // Les taules sense botons d'efecte els porten als pads: allà es veu l'eco, o la sala, que sona
            if (!x || !x.gest || (g && g.mode) || !senseFx() || !x.fxVist || d === null || d === undefined) return g;
            const { posats } = x.fxVist(d), pads = new Set([0, 1, 2].filter(i => posats[i] && !x.plats[d].fxPosats[i]));
            return pads.size ? { botons: new Set(), noms: {}, mida: 0, ...g, mode: 'fx', pads } : g;
        };
        const modeAra = d => { const g = gest(d); return (g && g.mode) || mode[d]; };
        const comenca = new Map();                        // pad → amb quin mode s'ha premut: el mateix ha de valer en deixar-lo
        const temps = i => TEMPS[Math.max(0, Math.min(TEMPS.length - 1, i))];
        const TEMPS = [0, .25, .5, .75, 1];

        function pad(d, i, on) {
            const q = L(d) + '.', s = shift[d] || shift[1 - d];
            const id = 'ui-' + d + '-' + i;
            // En deixar el dit, mana el mode que hi havia en prémer.
            if (!on && sampler.delete(id)) { fes('mostra', [i, false, id]); return; }
            let que = on ? modeAra(d) : comenca.get(id) || mode[d];
            if (on && que === 'bucle' && (aguanta[0] || aguanta[1])) que = 'salt';
            if (on) comenca.set(id, que); else comenca.delete(id);
            if (i > 7) { i -= 8; que = que === 'cue' ? 'bucle' : que === 'bucle' ? 'salt' : que === 'tall' ? 'roda' : 'fx'; }     // les dues files de sota de la P32
            if (que === 'tall') { if (on) fes(q + 'tall', i); else if (![...premuts].some(k => k.startsWith(`pad,${d},`))) fes(q + 'tall', -1); return; }
            if (que === 'roda') { fes(q + 'roda', on ? RODES[i] : 0); return; }
            if (que === 'fx') {
                if (i < 5) fes(q + 'fxPad', [i, on]);
                else if (i === 5) fes(q + 'reves', on);
                else if (i === 6) fes(q + 'roda', on ? .25 : 0);
                else if (on) fes(q + 'frena');
                return;
            }
            if (!on) return;
            if (que === 'cue') fes(q + (s ? 'treuPunt' : 'punt'), i);
            else if (que === 'bucle') fes(q + 'bucle', BUCLES[i]);
            else if (que === 'salt') fes(q + 'salt', SALTS[i]);
            else if (que === 'mostra') { sampler.add(id); fes('mostra', [i, true, id]); }
            else if (que === 'mata') fes(q + 'mata', MATES[i]);
        }

        /** Un botó, en prémer-lo i en deixar-lo. `d`: el plat, o null. Torna false si no hi havia cançó. */
        function prem(que, d, i, on, alt = '') {
            const k = [que, d, i].join(), q = L(d || 0) + '.', s = d === null ? shift[0] || shift[1] : shift[d] || shift[1 - d];
            if (on) premuts.add(k); else premuts.delete(k);
            canvi();
            // SHIFT s'aguanta amb un dit; amb un toc sol es queda encès fins al toc següent (amb ratolí no n'hi ha dos)
            if (que === 'shift' || que === 'shift2') {
                const quins = que === 'shift' ? [d] : [0, 1];
                if (on) { ja = shift[quins[0]]; usat = false; for (const x of quins) shift[x] = true; } else if (ja || usat) for (const x of quins) shift[x] = false;
                return true;
            }
            // El MODE de la Party Mix: un toc canvia què fan els pads; aguantat, és el SHIFT
            if (que === 'modeShift') {
                if (on) { shift[d] = aguanta[d] = true; usat = false; } else { shift[d] = aguanta[d] = false; if (!usat) mode[d] = CICLE_MODE[(CICLE_MODE.indexOf(mode[d]) + 1) % CICLE_MODE.length]; }
                return true;
            }
            if (on) usat = true;
            if (que === 'pad') { pad(d, Number(i), on); return true; }
            if (que === 'cue') { return on && s ? fes(q + 'ves', 0) : fes(q + 'cueMesa', on); }
            if (que === 'rev') return fes(q + 'reves', on);
            if (que === 'fxPala') { if (on) fes(q + 'fxOn'); return true; }
            if (!on) return true;
            const amb = aguanta[0] || aguanta[1];        // el que el MODE aguantat afegeix a la Party Mix
            switch (que) {
            case 'play': return fes(q + (s ? 'frena' : 'play'));
            case 'sync': return fes(q + (s ? 'pitch' : 'magic'), s ? 0 : undefined);
            case 'mode': { const nou = s && alt ? alt : i === mode[d] && alt ? alt : i; mode[d] = nou; return true; }
            case 'modeSeg': mode[d] = CICLE[(CICLE.indexOf(mode[d]) + 1) % CICLE.length]; return true;
            case 'slip': case 'flx': return fes(q + 'slip');
            case 'slipTots': fes('a.slip'); fes('b.slip'); return true;
            case 'tap': return fes(q + 'tap');
            case 'tapTots': fes('a.tap'); fes('b.tap'); return true;
            case 'reset': return fes(q + 'pitch', 0);
            case 'pfl': if (amb) return d ? fes('quantitza') : prem('pflSala', null, undefined, true);
                return fes(q + 'cascos');
            case 'pflSala': return fes('cascosMescla', motor() && motor().taula.cascosMescla > .4 ? 0 : 1);
            case 'in': return s ? fes(q + 'midaBucle', -1) : fes(q + 'entrada');
            case 'out': return s ? fes(q + 'midaBucle', 1) : fes(q + 'sortida');
            case 'bucle': return fes(q + 'bucleOn');
            case 'meitat': case 'midaMenys': return s && que === 'meitat' ? fes(q + 'entrada') : fes(q + 'midaBucle', -1);
            case 'doble': case 'midaMes': return s && que === 'doble' ? fes(q + 'sortida') : fes(q + 'midaBucle', 1);
            case 'salta': return fes(q + 'salt', Number(i));
            case 'stop': return fes(q + 'stop');
            case 'veu': return amb ? fes(q + 'slip') : fes(q + 'mata', MATES[5]);
            case 'instrumental': return amb ? fes(q + 'reves', !(plat(d) || {}).reves) : fes(q + 'mata', MATES[1]);
            // FADE FX: la mescla amb efectes la fa AUTO. Amb SHIFT, l'encén i l'apaga
            case 'mixa': return fes(s ? 'auto' : 'automix');
            case 'fxOn': return fes(q + 'fxOn');
            case 'fxPosa': return fes(q + 'fxPosa', Number(i));
            case 'fxTria': return fes(q + 'fxTria', Number(i));
            case 'fxSeg': return fes(q + 'fxTria', ((plat(d) || { fxTria: 0 }).fxTria + 1) % 3);
            case 'aire': m.aire[d] = !m.aire[d]; return fes(q + 'fxPad', [3, m.aire[d]]);
            case 'ecoMenys': case 'ecoMes': { const x = plat(0), v = temps(TEMPS.indexOf(x ? x.fxTemps : .5) + (que === 'ecoMes' ? 1 : -1)); fes('a.fxTemps', v); fes('b.fxTemps', v); return true; }
            case 'fxTaula': { const x = motor(), v = Number(i); return fes('fxTaula', x && x.taula.fx === v ? 0 : v); }
            case 'quant': return fes('quantitza');
            case 'auto': return fes('auto');
            case 'energia': return energia();
            case 'lletra': return lletra();
            // Enmig d'una mescla, la fletxa que ja corre la deixa fer; l'altra diu STOP
            case 'ara': { const x = motor(); return x && x.mesclant && x.mesclant() && x.vaCap() === d ? true : fes('automix'); }
            case 'volMes': case 'volMenys': return fes('volum', (motor() ? motor().taula.volum : 1) + (que === 'volMes' ? .1 : -.1));
            case 'guia': m.guia = !m.guia; return true;
            case 'vinil': m.vinil = !m.vinil; return true;
            case 'basFiltre': m.basFiltre = !m.basFiltre; return true;
            case 'carrega': llista(amb ? 'obre' : 'carrega', d); return true;
            case 'llista': llista('obre', d); return true;
            case 'tria': if (amb) return energia();
                llista('tria', d); return true;
            default: sense(); return true;
            }
        }

        /** Un giratori sense límits: `passos` amunt o avall. */
        function gira(que, d, passos) {
            canvi(); usat = true;
            if (que === 'llista') llista('mou', passos);
            else if (que === 'salt') fes(L(d) + '.salt', passos * (shift[d] ? 4 : 1));
            else fes(L(d) + '.' + que, passos);
        }

        /** Quins efectes sonen i quin es té a la mà: els de la mà i els d'AUTO. */
        const fx = d => { const x = motor(); return x.fxVist ? x.fxVist(d) : { posats: x.plats[d].fxPosats, tria: x.plats[d].fxTria }; };
        const fase = d => (motor().cop(d) % 1 + 1) % 1;

        /** El dit d'AUTO és a sobre d'aquest botó ara mateix. */
        function toca(que, d, i) {
            if (que === 'sample') return [0, 1].some(k => { const g = gest(k); return Boolean(g && g.mode === 'mostra' && g.pads.has(Number(i))); });
            const g = gest(d);
            if (!g) return false;
            if (que === 'pad') return g.pads.has(Number(i));
            return g.botons.has(que);
        }

        /**
         * Com ha d'estar un llum: 0 apagat, 1 encès, 2 fent pampallugues, 3 a mitja llum.
         * `alt`: el mode que hi ha sota el mateix botó.
         */
        function llum(que, d, i, alt = '') {
            const x = motor(), y = d === null || !x ? null : x.plats[d], e = d === null || !x ? null : x.estat(d), ple = Boolean(y && y.ondes);
            if (premuts.has([que, d, i].join()) || toca(que, d, i)) return 1;
            switch (que) {
            case 'sempre': case 'energia': return 1;
            case 'lletra': return ambLletra();
            case 'toca': return e && e.toca ? 1 : 0;
            case 'play': return !ple ? 0 : e.toca ? 1 : 2;
            case 'cue': return !ple ? 0 : y.previ || (!e.toca && y.cue !== null && Math.abs(x.pos(d) - y.cue) < .03) ? 1 : 3;
            case 'sync': return x && x.quadrat(d) ? 1 : 0;
            case 'shift': return shift[d] ? 1 : 0;
            case 'shift2': return shift[0] && shift[1] ? 1 : 0;
            case 'mode': { const ara = modeAra(d); return ara === i ? 1 : alt && ara === alt ? 2 : 0; }
            case 'modeSeg': return CICLE.indexOf(modeAra(d)) ? 1 : 0;
            case 'modeShift': return shift[d] ? 1 : 0;
            case 'ledMode': return ({ fx: ['bucle', 'mostra'], tall: ['bucle'], salt: ['bucle'], roda: ['bucle'] }[modeAra(d)] || [modeAra(d)]).includes(i) ? 1 : 0;
            case 'mixa': return x && x.mesclant && x.mesclant() ? 1 : 0;
            case 'slip': case 'flx': return y && y.slip ? 1 : 0;
            case 'slipTots': return x && x.plats.some(q => q.slip) ? 1 : 0;
            case 'rev': return y && y.reves ? 1 : 0;
            case 'pfl': return y && y.cascos ? 1 : 0;
            case 'pflSala': return x && x.taula.cascosMescla > .4 ? 1 : 0;
            case 'bucle': return e && e.bucle ? 1 : 0;
            case 'in': return e && e.bucle ? 1 : y && y.entrada !== null ? 2 : 0;
            case 'out': return e && e.bucle ? 1 : 0;
            case 'meitat': case 'doble': return e && e.bucle ? 1 : 3;
            case 'veu': return y && y.mates.join() === 'true,false,true' ? 1 : 0;
            case 'instrumental': return y && y.mates.join() === 'false,true,false' ? 1 : 0;
            case 'fxOn': return y && fx(d).posats[fx(d).tria] ? 1 : 0;
            case 'fxPosa': return y && fx(d).posats[i] ? 1 : 0;
            case 'fxTria': return (y ? fx(d).tria : 0) === Number(i) ? 1 : 0;
            case 'fxSeg': return y && fx(d).tria ? 1 : 0;
            case 'fxTaula': return (x ? x.taula.fx : 0) === Number(i) || (x && x.fxTaulaVist && x.fxTaulaVist().includes(Number(i))) ? 1 : 0;
            case 'aire': return m.aire[d] ? 1 : 0;
            case 'aire0': case 'aire1': case 'aire2': return m.aire[d] || (y && Math.abs((x.vist ? x.vist(d, 'filtre') : y.filtre) - .5) * 6.5 > Number(que[4]) + .4) ? 1 : 0;
            case 'quant': return !x || x.taula.quantitza ? 1 : 0;
            case 'auto': return !x || x.taula.auto ? 1 : 0;
            case 'ara': { const cap = x && x.vaCap ? x.vaCap() : -1; return cap < 0 || cap === d ? 1 : 0; }
            case 'guia': return m.guia ? 1 : 0;
            case 'vinil': return m.vinil ? 1 : 0;
            case 'basFiltre': return m.basFiltre ? 1 : 0;
            case 'carrega': return y && y.carregant ? 2 : 0;
            case 'pad': return llumPad(d, Number(i), x, y, e, ple);
            }
            if (/^cop\d$/.test(que)) return ple && y.bpm && e.toca && Math.floor((x.cop(d) % 4 + 4) % 4) === Number(que[3]) ? 1 : 0;
            // La guia: què falta perquè els dos plats vagin junts
            if (!m.guia || !x || !ple || !x.plats[1 - d].bpm || !y.bpm || !x.estat(1 - d).toca) return 0;
            const dif = x.bpmAra(d) - x.bpmAra(1 - d);
            if (que === 'be') return Math.abs(dif) < .05 ? 1 : 0;
            if (que === 'menys') return dif < -.05 ? 1 : 0;        // va lent: cap al +
            if (que === 'mes') return dif > .05 ? 1 : 0;
            if (que === 'alE' || que === 'alD') {
                if (!e.toca) return 0;
                let f = fase(d) - fase(1 - d);
                if (f > .5) f -= 1; else if (f < -.5) f += 1;
                return Math.abs(f) > .03 && (que === 'alE') === f < 0 ? 1 : 0;
            }
            return 0;
        }

        function llumPad(d, i, x, y, e, ple) {
            let que = modeAra(d);
            if (i > 7) { i -= 8; que = que === 'cue' ? 'bucle' : que === 'bucle' ? 'salt' : que === 'tall' ? 'roda' : 'fx'; }
            if (que === 'mostra') return 3;
            if (que === 'mata') return y && y.mates.some(Boolean) && MATES[i].every((v, k) => Boolean(v) === y.mates[k]) ? 1 : 3;
            if (!ple) return 0;
            if (que === 'cue') return (x.punts ? x.punts(d) : y.punts)[i] !== null ? 1 : 0;
            if (que === 'bucle') return e.bucle && e.bucle.temps === BUCLES[i] ? 1 : 3;
            return 3;
        }

        return { prem, gira, llum, toca, gest, modeAra, mode, estat: m, shiftAra: d => (d === undefined ? shift[0] || shift[1] : shift[d]), usa: () => { usat = true; }, /** S'ha canviat de taula: res no es queda premut. */ deixa() { usat = true; for (const k of [...premuts]) { const [q, d, i] = k.split(','); prem(q, d === '' ? null : Number(d), i === '' ? undefined : i, false); } shift[0] = shift[1] = false; if (m.aire.some(Boolean)) { ['a', 'b'].forEach(p => fes(p + '.fxPad', [3, false])); m.aire = [false, false]; } } };
    }

    // --------------------------------------------------------------- rètols
    const BO = 7, JUST = 6;                               // px: la mida que es busca, i la més petita que encara es llegeix
    const xoca = (a, b) => Math.min(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

    /**
     * Col·loca els rètols com en un mapa. `grups`: del més important al que menys, cadascun amb
     * `ids` que van junts (tots o cap: una columna amb mitja retolació fa pena). De cada rètol:
     * x, y (px), k (amplada a 1 px de lletra), mida (la de la taula de debò), ancora (0 esquerra,
     * .5 centre, 1 dreta), gir. `peces`: rectangles que no es poden trepitjar més del que ja ho
     * fan a la taula de debò. Torna, per a cada rètol, { fs, dx, dy } o null si no hi cap.
     */
    function colloca(rets, grups, peces, w, h) {
        const surt = new Array(rets.length).fill(null), posats = [];
        const caixa = (r, fs, dx, dy) => {
            let W = r.k * fs, H = fs * (r.alt || .78 + ((r.linies || 1) - 1) * 1.12);
            if (r.gir) { const c = Math.abs(Math.cos(r.gir)), s = Math.abs(Math.sin(r.gir)); [W, H] = [W * c + H * s, W * s + H * c]; }
            const x0 = r.x + dx - W * r.ancora, y0 = r.y + dy - H / 2;
            return { x0, x1: x0 + W, y0, y1: y0 + H };
        };
        const dins = (b, m) => b.x0 >= m.x0 && b.x1 <= m.x1 && b.y0 >= m.y0 && b.y1 <= m.y1, tot = { x0: 1, y0: 1, x1: w - 1, y1: h - 1 };
        /** El grup sencer a la mida `m`: `q` diu cap on es mou, o 'costat' (al costat de la seva roda). */
        const prova = (ids, base, m, q) => {
            const nous = [];
            let pena = 0;
            for (const i of ids) {
                const r = rets[i], fs = Math.max(m * r.mida / base, Math.min(m, JUST)), ara = caixa(r, r.mida, 0, 0), marc = r.marc || tot;
                let dx = 0, dy = 0;
                if (q === 'costat') {
                    if (!r.roda) return null;
                    const cap = r.x < w / 2 ? 1 : -1, x = cap > 0 ? r.roda.x1 + 3 : r.roda.x0 - 3;
                    dx = x - (r.x - r.k * fs * r.ancora + (cap > 0 ? 0 : r.k * fs)); dy = (r.roda.y0 + r.roda.y1) / 2 - r.y;
                } else dy = q * Math.max(1.5, fs - r.mida);
                let b = caixa(r, fs, dx, dy);
                if (q !== 'costat') {                     // si surt de la peça, cap endins
                    const cap = b.x0 < marc.x0 + 1 ? marc.x0 + 1 - b.x0 : b.x1 > marc.x1 - 1 ? marc.x1 - 1 - b.x1 : 0;
                    if (Math.abs(cap) > fs * 1.6) return null;
                    dx += cap; b = caixa(r, fs, dx, dy);
                }
                if (!dins(b, marc)) return null;
                for (const p of [...posats, ...nous.map(n => n.b)]) if (xoca(b, { x0: p.x0 - 2, x1: p.x1 + 2, y0: p.y0 - .6, y1: p.y1 + .6 }) > 0) return null;
                for (const p of peces) {
                    const x = xoca(b, p);
                    // Una etiqueta amb fons o un text fosc sobre plata, trepitjats, es veuen trencats
                    if (r.net !== undefined && x > r.net) return null;
                    if (x <= 0) continue;
                    if (p.mogut) return null;            // un botó que ha crescut el taparia a mitges
                    if (q === 'costat' || x > Math.max(.6, xoca(ara, p) + .6)) return null;
                    pena += x;
                }
                nous.push({ i, b, fs, dx, dy });
            }
            return { nous, pena };
        };
        const tria = ids => {
            const base = Math.max(...ids.map(i => rets[i].mida));
            if (base >= BO + 1) return (prova(ids, base, base, 0) || { nous: ids.map(i => ({ i, b: caixa(rets[i], rets[i].mida, 0, 0), fs: rets[i].mida, dx: 0, dy: 0 })).filter(n => !peces.some(p => p.mogut && xoca(n.b, p) > 0)) }).nous;
            for (const m of base >= BO ? [base] : base >= JUST ? [BO, base] : [BO, 6.5, JUST]) {
                let millor = null;
                for (const q of [0, .5, 1, -.5, -1]) { const p = prova(ids, base, m, q); if (p && (!millor || p.pena < millor.pena - .4)) millor = p; }
                millor = millor || prova(ids, base, m, 'costat');
                if (millor) return millor.nous;
            }
            return null;
        };
        // El que queda sota d'un botó que ha crescut va a part: no arrossega la resta de la seva columna
        const sota = i => peces.some(p => p.mogut && xoca(caixa(rets[i], rets[i].mida, 0, 0), p) > 0);
        for (const ids of grups.flatMap(g => [g.filter(i => !sota(i)), ...g.filter(sota).map(i => [i])]).filter(g => g.length)) {
            const r = tria(ids);
            if (r) for (const n of r) { posats.push(n.b); surt[n.i] = { fs: n.fs, dx: n.dx, dy: n.dy }; }
        }
        return surt;
    }

    /** Qui va junt: mateixa mida i estil, i a la mateixa columna o a la mateixa fila. Primer els més grossos. */
    function agrupa(rets) {
        const grups = [], fets = new Set();
        const pes = r => (r.num ? 1000 : 0) + (r.pom ? 100 : 0) + (r.fort ? 50 : 0) - (r.adorn ? 200 : 0) + r.m;
        const per = new Map();
        for (const eix of ['x0', 'y0']) rets.forEach((r, i) => { const c = [eix, r.clau, r.m, Math.round(r[eix] / 3)].join('|'); per.set(c, [...(per.get(c) || []), i]); });
        for (const tot of [...per.values()].sort((a, b) => b.length - a.length)) {
            const g = tot.filter(i => !fets.has(i));
            if (g.length > 1) { grups.push(g); g.forEach(i => fets.add(i)); }
        }
        rets.forEach((r, i) => { if (!fets.has(i)) grups.push([i]); });
        return grups.sort((a, b) => pes(rets[b[0]]) - pes(rets[a[0]]));
    }

    /**
     * Els rètols de la taula, a la mida que es puguin llegir. En una pantalla gran es queden com
     * a la de debò; en una de petita creixen fins on hi caben i, els que no hi caben, no hi són.
     */
    function rotula(cos) {
        const v = (e, n) => parseFloat(e.style.getPropertyValue(n)) || 0, num = 4;
        if (!cos._mesurat) {
            // Quant ocupa cada text a 10 px de lletra. Si el mòbil engreixa les lletres, també es descompta aquí
            const p = document.createElement('i');
            p.style.cssText = 'position:absolute;visibility:hidden;font:100px/1 sans-serif;white-space:nowrap';
            p.textContent = 'H'; cos.appendChild(p);
            const engreix = Math.max(.5, p.offsetHeight / 100 || 1);
            p.remove();
            cos.style.setProperty('--kt', (num / engreix).toFixed(4));
            const tots = [...cos.querySelectorAll('.hw-t,.hw-b span')];
            cos.querySelectorAll('.hw-energia').forEach(e => e.classList.remove('pila'));
            tots.forEach(e => { e.classList.remove('amagat'); e.style.setProperty('--fs', '10px'); if (e.parentElement.classList.contains('mut')) e.parentElement.classList.remove('mut'); });
            tots.forEach(e => { e._k = e.offsetWidth / num / 10 * (e.classList.contains('marca') ? .72 : 1); e._h = e.offsetHeight / num / 10; });
            cos._mesurat = true;
        }
        for (const tros of cos.children) {
            const o = tros.getBoundingClientRect(), u = v(tros, '--u'), ux = v(tros, '--ux'), uy = v(tros, '--uy');
            // Primer els botons grossos: si la pantalla és petita, ocupen el lloc que tinguin lliure al voltant
            const joies = [...tros.querySelectorAll('.hw-joia,.hw-mix,.hw-energia')];
            joies.forEach(e => { e.classList.remove('allargat'); for (const k of ['left', 'top', 'width', 'height']) e.style[k] = ''; });
            for (const j of joies) {
                const caixa = e => { const r = e.getBoundingClientRect(), m = e.matches('.hw-roda') ? r.width * .1 : e.matches('.marc') ? (ux > uy * 1.2 ? -3 : -8) : 0; return { x0: r.left - o.left - m, x1: r.right - o.left + m, y0: r.top - o.top - m, y1: r.bottom - o.top + m }; };
                const c = caixa(j), w0 = c.x1 - c.x0, mix = !j.matches('.hw-joia'), dosi = j.matches('.hw-energia');
                const pren = mes => creix(c, [...tros.querySelectorAll('.hw-b,.hw-pad,.hw-roda,.hw-fad,.hw-vu,.hw-pala,.hw-commuta,.hw-linia' + mes)].filter(e => e !== j).map(caixa), o.width, o.height,
                    dosi ? { alts: 30, amples: [104, 92, 80, 70, 60, 50, 46, 42, w0] } : mix ? { alts: 32, amples: [72, 64, 58, 52, 46, 40, w0], dx: [0, 3, 6, 9, 12] } : {});
                let n = pren(dosi ? ',.hw-placa.marc' : '');
                // En una taula diminuta, val més trepitjar la ratlla d'un marc que no poder-ho llegir
                if (dosi && (n ? n.w : w0) < 44) n = pren('') || n;
                if (!n) continue;
                if (!mix) j.classList.toggle('allargat', n.w > n.h);
                Object.assign(j.style, { left: (n.x - n.w / 2).toFixed(1) + 'px', top: (n.y - n.h / 2).toFixed(1) + 'px', width: n.w.toFixed(1) + 'px', height: n.h.toFixed(1) + 'px' });
            }
            const peces = [...tros.querySelectorAll('.hw-b,.hw-pad,.hw-roda,.hw-fad,.hw-vu,.hw-led,.hw-fletxa,.hw-pala,.hw-buit,.hw-linia,.hw-commuta,.hw-malla,.hw-pantalleta,.hw-jog')].map(e => {
                const r = e.getBoundingClientRect(), k = e.matches('.hw-jog') ? r.width * .1 : 0;
                return { x0: r.left - o.left + k, x1: r.right - o.left - k, y0: r.top - o.top + k, y1: r.bottom - o.top - k, mogut: joies.includes(e) && Boolean(e.style.width) };
            });
            const caixes = q => [...tros.querySelectorAll(q)].map(e => { const r = e.getBoundingClientRect(); return { x0: r.left - o.left, x1: r.right - o.left, y0: r.top - o.top, y1: r.bottom - o.top }; });
            const rodes = caixes('.hw-roda'), plates = caixes('.hw-placa').sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0));
            // Els marcs dibuixats no són peces, però una ratlla per sota d'un text l'embruta
            for (const p of caixes('.hw-placa.marc')) peces.push({ ...p, x1: p.x0 + 1 }, { ...p, x0: p.x1 - 1 });
            const es = [...tros.querySelectorAll('.hw-t')], rets = es.map(e => {
                const c = e.classList, m = v(e, '--m'), x0 = v(e, '--x'), y0 = v(e, '--y');
                const x = x0 * ux, y = y0 * uy, r = rodes.find(r => Math.abs((r.x0 + r.x1) / 2 - x) < 3 && Math.abs((r.y0 + r.y1) / 2 - y) < (r.y1 - r.y0) * 1.1);
                return { x0, y0, m, x, y, roda: r, marc: plates.find(p => x > p.x0 && x < p.x1 && y - m * u * .39 > p.y0 && y + m * u * .39 < p.y1), k: e._k, linies: Math.max(1, Math.round(e._h / 1.12)), alt: c.contains('negatiu') || c.contains('etiqueta') || c.contains('caixeta') ? e._h : 0,
                    net: c.contains('negatiu') || c.contains('etiqueta') ? 1 : c.contains('negra') && !r ? -.5 : undefined, mida: m * u, ancora: c.contains('esq') ? 0 : c.contains('dreta') ? 1 : .5, gir: c.contains('puja') || c.contains('baixa') ? .663 : 0,
                    clau: e.className.replace(/amagat/g, '').trim(), num: c.contains('num'), fort: c.contains('fort'), adorn: c.contains('marca') || c.contains('negatiu') || c.contains('etiqueta') || e.textContent.startsWith('┌'), pom: Boolean(e.previousElementSibling && e.previousElementSibling.matches('.hw-roda')) };
            });
            colloca(rets, agrupa(rets), peces, o.width, o.height).forEach((r, i) => {
                const s = es[i].style;
                es[i].classList.toggle('amagat', !r);
                if (!r) return;
                s.setProperty('--fs', r.fs.toFixed(2) + 'px'); s.setProperty('--dx', r.dx.toFixed(1) + 'px'); s.setProperty('--dy', r.dy.toFixed(1) + 'px');
            });
            // El text de dins dels botons: tots els d'una mateixa mena, igual de grossos
            const mena = new Map();
            for (const b of tros.querySelectorAll('.hw-b')) {
                const s = b.firstElementChild;
                if (!s || !s._k) continue;
                if (b.matches('.hw-energia')) {           // les barres al costat de la paraula o, si hi va més gran, a sobre
                    const W = b.offsetWidth - 6, H = b.offsetHeight, costat = Math.min(W * .88 / s._k, H * .5), pila = Math.min(W * .88 / (s._k - 1.9), H * .36), alt = pila > costat * 1.05;
                    b.classList.toggle('pila', alt); s.style.setProperty('--fs', (alt ? pila : costat).toFixed(2) + 'px');
                    continue;
                }
                if (b.matches('.hw-joia,.hw-mix')) {      // el text, a la mida de la cúpula o del vidre
                    const W = b.offsetWidth, H = b.offsetHeight, mix = b.matches('.hw-mix'), fs = Math.min(Math.max(mix ? H * .4 : (v(b, '--m') / v(b, '--w')) * H, 8), W * (mix ? .8 : .5) / s._k, H * .5 / s._h);
                    b.classList.toggle('mut', fs < 5); s.style.setProperty('--fs', fs.toFixed(2) + 'px');
                    if (!mix) b.style.setProperty('--fn', (Math.min(W, H) * .43).toFixed(1) + 'px');      // el compte enrere d'AUTO
                    continue;
                }
                const W = v(b, '--w') * (b.classList.contains('hw-r') ? u * .92 : ux), H = (b.classList.contains('hw-r') ? W : v(b, '--h') * uy), m = v(b, '--m') || 8;
                const cap = Math.min((b.classList.contains('esq') ? W - 7 * u : W * .92) / s._k, H * .9 / s._h), clau = [b.className.replace(/\b(on|mig|prem|mut)\b/g, '').trim(), m, b.style.getPropertyValue('--w'), b.style.getPropertyValue('--h'), s.querySelector('svg') ? 1 : 0].join('|');
                const g = mena.get(clau) || { cap: 1e9, mida: m * u, es: [] };
                g.cap = Math.min(g.cap, cap); g.es.push(b); mena.set(clau, g);
            }
            for (const g of mena.values()) {
                const fs = Math.min(Math.max(g.mida, BO), g.cap);
                for (const b of g.es) { b.classList.toggle('mut', fs < 5.4 && fs < g.mida * .98); b.firstElementChild.style.setProperty('--fs', fs.toFixed(2) + 'px'); }
            }
            for (const p of tros.querySelectorAll('.hw-pad>span')) {
                const H = v(p.parentElement, '--h') * uy, mida = (p.parentElement.classList.contains('contorn') ? 11 : 6.5) * u;
                p.style.setProperty('--fs', Math.max(mida, Math.min(BO, H * .4)).toFixed(2) + 'px');
            }
        }
    }

    const api = { TAULES, ORIGINAL, taulaDe, idDe, esTaula, htmlTaula, formaDe, recolloca, aprop, creix, encaixa, colloca, agrupa, rotula, proporcio, creaMans };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJSkins = api;
})(typeof window !== 'undefined' ? window : globalThis);
