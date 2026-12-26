/*
 * VISUALS — cinc maneres clàssiques de dibuixar el so a l'equalitzador
 *
 * Un homenatge als visuals dels reproductors d'escriptori d'abans: l'analitzador
 * de barres amb els pics que cauen, el foc, l'oscil·loscopi, el remolí que es
 * menja el seu propi rastre i una constel·lació de punts que gira.
 *
 * Com salut.js, aquest fitxer no toca la pàgina: rep el context del canvas i el
 * que ha de dibuixar (bandes, greus, forma d'ona) i es prova amb Node.
 */
(function (root) {
    'use strict';

    const ESTILS = ['classic', 'foc', 'oscil', 'remoli', 'constel'];

    // ---------- Peces pures ----------

    /** Verd a baix (0), groc al mig (0,5) i vermell a dalt (1). */
    function colorAlcada(f) {
        f = Math.max(0, Math.min(1, +f || 0));
        const r = f < 0.5 ? Math.round(40 + (f / 0.5) * 215) : 255;
        const g = f < 0.5 ? 230 : Math.round(230 - ((f - 0.5) / 0.5) * 200);
        return 'rgb(' + r + ',' + g + ',20)';
    }

    const ESPERA_PIC = 300;          // ms que el pic s'aguanta dalt
    const GRAVETAT = 0.000003;       // per ms²: de dalt a baix en poc menys d'un segon

    /** El pic d'una barra: puja de cop, s'aguanta un moment i cau accelerant. */
    function mouPic(p, nivell, dt) {
        p = p || { v: 0, espera: 0, vel: 0 };
        if (nivell >= p.v) return { v: nivell, espera: ESPERA_PIC, vel: 0 };
        if (p.espera > 0) return { v: p.v, espera: p.espera - dt, vel: 0 };
        const vel = p.vel + GRAVETAT * dt;
        return { v: Math.max(nivell, p.v - vel * dt), espera: 0, vel };
    }

    /**
     * Una forma d'ona feta a partir de l'espectre, per quan no es pot llegir la
     * de debò (la majoria d'emissores no deixen). Cada tram de l'espectre és una
     * sinusoide amb la seva força; les fases avancen amb el temps. Sense so, plana.
     */
    const TRAMS = 12;
    function onaDeLEspectre(freq, t, out) {
        const n = freq.length, N = out.length;
        const util = Math.max(TRAMS, Math.floor(n * 0.62));
        const amp = new Float32Array(TRAMS);
        let suma = 0;
        for (let k = 0; k < TRAMS; k++) {
            const de = Math.floor(Math.pow(k / TRAMS, 1.7) * util);
            const fins = Math.max(de + 1, Math.floor(Math.pow((k + 1) / TRAMS, 1.7) * util));
            let s = 0;
            for (let i = de; i < fins; i++) s += freq[i];
            amp[k] = s / (fins - de) / 255;
            suma += amp[k];
        }
        if (suma <= 0) { out.fill(128); return out; }
        const forca = Math.min(1, (suma / TRAMS) * 1.8);
        for (let i = 0; i < N; i++) {
            let v = 0;
            for (let k = 0; k < TRAMS; k++) {
                if (!amp[k]) continue;
                const cicles = 2 * Math.pow(1.45, k);
                const fase = k * 1.7 + t * (0.002 + 0.0007 * k);
                v += amp[k] * Math.sin(2 * Math.PI * cicles * i / N + fase);
            }
            out[i] = Math.max(0, Math.min(255, Math.round(128 + 118 * forca * (v / suma))));
        }
        return out;
    }

    /**
     * Guany automàtic de l'ona: una veu a volum normal amb prou feines es
     * mouria. Amb l'envolupant (puja de cop, baixa a poc a poc) la portem cap
     * al 85 % de l'alçada, com a molt 4 vegades més gran.
     */
    function guanyOna(estat, ona) {
        let pic = 0;
        for (let i = 0; i < ona.length; i += 4) {
            const a = Math.abs(ona[i] - 128);
            if (a > pic) pic = a;
        }
        pic /= 128;
        const env = estat.envolupant || 0;
        estat.envolupant = pic > env ? pic : env * 0.97 + pic * 0.03;
        return Math.min(4, 0.85 / Math.max(0.2125, estat.envolupant));
    }
    const dinsUn = x => Math.max(-1, Math.min(1, x));

    // ---------- Dibuix ----------

    /** Temps des del fotograma anterior d'aquest estil, sense salts enormes. */
    function pas(d) {
        const e = d.estat;
        const dt = e.darrer ? Math.max(0, Math.min(100, d.ara - e.darrer)) : 20;
        e.darrer = d.ara;
        return dt;
    }

    /** El degradat verd-groc-vermell de baix a dalt, guardat per mida. */
    function degradat(ctx, d, base, maxH) {
        const e = d.estat;
        if (!e.grad || e.gradCtx !== ctx || e.gradBase !== base || e.gradH !== maxH) {
            const g = ctx.createLinearGradient(0, base, 0, base - maxH);
            g.addColorStop(0, colorAlcada(0));
            g.addColorStop(0.5, colorAlcada(0.5));
            g.addColorStop(1, colorAlcada(1));
            e.grad = g; e.gradCtx = ctx; e.gradBase = base; e.gradH = maxH;
        }
        return e.grad;
    }

    /**
     * Quantes barres i de quin gruix. En una pantalla ampla no se'n posen més
     * de MAX_BARRES: es fan més gruixudes, sempre de píxels sencers perquè
     * totes siguin iguals, fins a omplir l'amplada.
     */
    const MAX_BARRES = 160;
    function midaBarres(ample, petit) {
        const pasMin = petit ? 4 : 5;
        const pas = Math.max(pasMin, Math.ceil((ample + 1) / MAX_BARRES));
        const gap = pas >= 10 ? 2 : 1;
        return { bw: pas - gap, gap, n: Math.max(12, Math.min(MAX_BARRES, Math.floor((ample + gap) / pas))) };
    }

    /**
     * Un raig del ventall: d'on surt (x, comptada des del mig) i cap on va
     * (dx, dy fan 1, o sigui que no s'aixafa). `t` va de 0 a 1, d'esquerra a dreta.
     *
     * Obert com un cercle, el ventall només pot fer dues vegades l'alçada de la
     * franja. En lloc d'estirar-lo, els raigs surten repartits per tota la base i
     * s'inclinen cap enfora: a la vora, l'últim arriba just al marge. Quan la
     * franja és tan alta com ampla, tots surten del mateix punt, com sempre.
     */
    function raigVentall(t, mig, maxH, obertura, gir) {
        const u = 2 * t - 1;
        const inclina = 0.6 + 0.4 * Math.min(1, maxH / mig);
        const base = Math.max(0, mig - maxH * Math.sin(inclina * Math.PI / 2));
        const ang = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, u * inclina * obertura / 2 + gir));
        return { x: u * base, dx: Math.sin(ang), dy: -Math.cos(ang) };
    }

    /**
     * L'analitzador de barres. 'classic': el color depèn de l'alçada (el vermell
     * només surt quan la barra arriba a dalt). 'foc': el degradat va lligat al
     * cim de cada barra, que sempre és el més calent.
     */
    function barres(ctx, d, foc) {
        const { w, h, petit } = d;
        const dt = pas(d);
        const pad = petit ? 6 : 18;
        const ample = Math.max(40, w - pad * 2);
        const { bw, gap, n } = midaBarres(ample, petit);
        const x0 = Math.round(pad + (ample - (n * (bw + gap) - gap)) / 2);
        const base = h - 2, maxH = Math.max(8, h - 4);
        const segH = Math.max(2, Math.min(4, Math.round(bw * 0.4))), segGap = 1;

        let pics = d.estat.pics;
        if (!pics || pics.length !== n) {
            pics = d.estat.pics = [];
            for (let i = 0; i < n; i++) pics.push({ v: 0, espera: 0, vel: 0 });
        }

        ctx.fillStyle = degradat(ctx, d, base, maxH);
        const nivells = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const nivell = Math.max(0, Math.min(1, d.banda(i, n)));
            nivells[i] = nivell;
            pics[i] = mouPic(pics[i], nivell, dt);
            const alt = Math.round(nivell * maxH);
            if (alt < 1) continue;
            const x = x0 + i * (bw + gap), dalt = base - alt;
            if (foc) {
                // El mateix degradat, desplaçat perquè el seu vermell caigui al cim.
                ctx.save();
                ctx.translate(0, maxH - alt);
                ctx.fillRect(x, base - maxH, bw, alt);
                ctx.restore();
            } else {
                ctx.fillRect(x, dalt, bw, alt);
            }
        }

        // Els segments: retallem una ratlla fina cada pocs píxels.
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000';
        for (let y = base - segH; y > base - maxH - segGap; y -= segH + segGap) ctx.fillRect(0, y, w, segGap);
        ctx.globalCompositeOperation = 'source-over';

        // Els pics, per damunt.
        ctx.fillStyle = 'rgba(225, 225, 235, 0.92)';
        const ph = petit ? 1 : 2;
        for (let i = 0; i < n; i++) {
            if (pics[i].v <= 0.01) continue;
            const y = base - Math.round(pics[i].v * maxH) - ph;
            ctx.fillRect(x0 + i * (bw + gap), Math.max(0, y), bw, ph);
        }
    }

    /** On comença a dibuixar l'ona: la primera pujada pel mig, perquè no tremoli. */
    function disparador(ona) {
        const mig = ona.length >> 1;
        for (let i = 1; i < mig; i++) if (ona[i - 1] < 128 && ona[i] >= 128) return i;
        return 0;
    }

    /** L'oscil·loscopi: la forma d'ona com una línia, groga al mig i verda als extrems. */
    function oscil(ctx, d) {
        const { w, h, petit, ona } = d;
        pas(d);
        const pad = petit ? 4 : 10;
        const ample = Math.max(20, w - pad * 2);
        const cy = h / 2, alt = Math.max(4, h / 2 - 3);
        const guany = guanyOna(d.estat, ona);
        const inici = disparador(ona);
        const mostres = Math.min(ona.length - inici, ona.length >> 1);
        const punts = Math.max(16, Math.min(mostres, Math.floor(ample / 2)));

        const g = ctx.createLinearGradient(0, cy - alt, 0, cy + alt);
        g.addColorStop(0, 'rgb(60, 230, 70)');
        g.addColorStop(0.5, 'rgb(255, 225, 40)');
        g.addColorStop(1, 'rgb(60, 230, 70)');
        ctx.strokeStyle = g;
        ctx.lineWidth = petit ? 1.2 : 1.8;
        ctx.shadowColor = 'rgba(255, 220, 60, 0.7)';
        ctx.shadowBlur = petit ? 3 : 7;
        ctx.beginPath();
        for (let j = 0; j < punts; j++) {
            const v = ona[inici + Math.floor(j * mostres / punts)];
            const x = pad + j * ample / (punts - 1);
            const y = cy + dinsUn(((v - 128) / 128) * guany) * alt;
            if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    /**
     * El remolí: cada fotograma és l'anterior una mica ampliat, girat i esvaït,
     * amb l'ona d'ara a sobre. Dues memòries a mitja resolució que es van
     * passant el relleu: més lleuger al mòbil, i el desenfocament hi escau.
     */
    function remoli(ctx, d) {
        const { w, h, petit, ona, bass } = d;
        const e = d.estat;
        const dt = pas(d);
        const bw = Math.max(2, Math.round(w / 2)), bh = Math.max(2, Math.round(h / 2));
        if (!e.a || e.bw !== bw || e.bh !== bh) {
            e.a = d.creaCanvas(bw, bh); e.b = d.creaCanvas(bw, bh);
            e.bw = bw; e.bh = bh;
            e.gir = e.gir || 1; e.previ = 0; e.to = e.to || 0;
        }
        const ant = e.a, nou = e.b, c = nou.getContext('2d');

        // Un cop de greus fort fa canviar el sentit del gir.
        if (bass > 0.55 && bass > e.previ + 0.12) e.gir = -e.gir;
        e.previ = bass;
        e.to = (e.to + dt * 0.06) % 360;

        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, bw, bh);
        c.save();
        c.globalAlpha = 0.9;
        c.translate(bw / 2, bh / 2);
        c.rotate(0.01 * e.gir * (0.5 + bass));
        const zoom = 1.015 + 0.04 * bass;
        c.scale(zoom, zoom);
        c.translate(-bw / 2, -bh / 2);
        c.drawImage(ant, 0, 0);
        c.restore();

        // L'ona d'ara, d'un color que va rodant.
        const cy = bh / 2, alt = Math.max(2, bh / 2 - 2);
        const guany = guanyOna(e, ona);
        c.strokeStyle = 'hsl(' + e.to.toFixed(0) + ', 100%, ' + (55 + bass * 20).toFixed(0) + '%)';
        c.lineWidth = petit ? 0.8 : 1.2;
        c.beginPath();
        const punts = Math.max(16, Math.min(ona.length >> 1, bw));
        for (let j = 0; j < punts; j++) {
            const v = ona[Math.floor(j * (ona.length >> 1) / punts)];
            const x = j * bw / (punts - 1);
            const y = cy + dinsUn(((v - 128) / 128) * guany) * alt * (0.6 + 0.4 * bass);
            if (j === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();

        e.a = nou; e.b = ant;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(nou, 0, 0, w, h);
    }

    /**
     * La constel·lació: una doble hèlix de punts que gira. Cada columna s'obre
     * amb la seva banda i els seus punts hi creixen i s'hi encenen; un cop de
     * bombo l'eixampla tota de cop i l'empeny a girar més de pressa.
     */
    function constel(ctx, d) {
        const { w, h, petit, ara, bass } = d;
        const e = d.estat;
        const dt = pas(d);
        const pad = petit ? 6 : 16;
        const ample = Math.max(20, w - pad * 2);
        const n = petit ? 40 : Math.max(40, Math.min(140, Math.floor(ample / 9)));
        const cy = h / 2, radi = Math.max(3, h / 2 - (petit ? 3 : 5));

        // El cop: els greus per sobre del que feien fa un moment. Un baix fort
        // però constant no compta, només l'empenta; i s'esvaeix en pocs dècims.
        if (e.bassMit === undefined) e.bassMit = bass;
        const empenta = Math.max(0, Math.min(1, (bass - e.bassMit) * 4));
        e.cop = Math.max((e.cop || 0) * Math.exp(-dt / 220), empenta);
        e.bassMit += (bass - e.bassMit) * Math.min(1, dt / 400);
        e.angle = ((e.angle || 0) + dt * 0.0016 * (1 + bass * 1.5 + e.cop * 3)) % (Math.PI * 2);
        const obre = 1 + 0.5 * e.cop;
        // Amb el cop pot passar una mica del marge de sempre, fins a tocar la vora.
        const sostre = h / 2 - (petit ? 1.5 : 2.5);

        const punts = [];
        for (let j = 0; j < n; j++) {
            const nivell = Math.max(0, Math.min(1, d.banda(j, n)));
            // rangBanda deixa el nivell de sempre a mitja alçada i la música
            // hi balla al voltant: estirem aquest tros perquè es vegi.
            const c = Math.max(0, Math.min(1, 0.5 + (nivell - 0.5) * 1.5));
            const r = Math.min(sostre, radi * (0.06 + 0.9 * c) * obre);
            const x = pad + (n === 1 ? ample / 2 : j * ample / (n - 1));
            for (const fil of [0, Math.PI]) {
                const th = j * 0.35 + e.angle + fil;
                punts.push({ x, y: cy + Math.sin(th) * r, z: Math.cos(th), j, c });
            }
        }
        // Primer els del fons, després els del davant.
        punts.sort((p, q) => p.z - q.z);
        const to0 = (ara * 0.02) % 360;
        for (const p of punts) {
            const prop = (p.z + 1) / 2;
            ctx.globalAlpha = Math.min(1, 0.25 + 0.6 * prop + 0.25 * p.c);
            const llum = Math.min(85, 45 + prop * 20 + p.c * 25 + e.cop * 8);
            ctx.fillStyle = 'hsl(' + ((to0 + p.j / n * 140) % 360).toFixed(0) + ', 100%, ' + llum.toFixed(0) + '%)';
            ctx.beginPath();
            const mida = (petit ? 0.8 : 1.3) + prop * (petit ? 0.9 : 2) + p.c * (petit ? 0.9 : 1.6) + e.cop * (petit ? 0.5 : 1);
            ctx.arc(p.x, p.y, mida, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    const DIBUIXOS = {
        classic: (ctx, d) => barres(ctx, d, false),
        foc: (ctx, d) => barres(ctx, d, true),
        oscil, remoli, constel
    };

    /**
     * Dibuixa un estil. d = { w, h, petit, ara, bass, banda(i, n) → 0..1, ona,
     * estat, creaCanvas(w, h) }; `estat` és propi de cada canvas i estil.
     */
    function dibuixa(estil, ctx, d) {
        const f = DIBUIXOS[estil];
        if (!f) return;
        ctx.save();
        try { f(ctx, d); } finally { ctx.restore(); }
    }

    const Visuals = { ESTILS, colorAlcada, mouPic, onaDeLEspectre, guanyOna, raigVentall, dibuixa };

    root.Visuals = Visuals;
    if (typeof module === 'object' && module.exports) module.exports = Visuals;
})(typeof globalThis !== 'undefined' ? globalThis : this);
