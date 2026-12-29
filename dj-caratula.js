/*
 * DJ, LA CARÀTULA — per a les cançons que no en porten cap
 *
 * Un dibuix fet amb el nom: la mateixa cançó té sempre el mateix, i dues de diferents gairebé mai no s'assemblen. És pensat per
 * anar rodó a sobre d'un disc: el que importa queda lluny de les cantonades i del forat del mig. Torna un SVG, sense baixar res.
 */
(function (root) {
    'use strict';
    // fons fosc, fons viu, i tres llums
    const COLORS = [
        ['#12002e', '#5b0f8b', '#ff2e88', '#ffb300', '#22e1ff'], ['#001433', '#0a4bb5', '#00e5ff', '#7cff6b', '#fff35c'], ['#2a0010', '#b3124a', '#ff6a3d', '#ffd23f', '#ff4fd8'],
        ['#001f1c', '#00806b', '#2bffc6', '#d7ff3e', '#36b9ff'], ['#1a0a00', '#a83a00', '#ff8a00', '#ffe14d', '#ff3d6e'], ['#0b0b3b', '#3a2bd6', '#8f7bff', '#ff5edb', '#5cf2ff'],
        ['#1b0024', '#8a0f7a', '#ff49c0', '#ff9d5c', '#a6fff2'], ['#04121f', '#14506e', '#ff5a36', '#ffe8c2', '#29d3ff'],
    ];
    const net = s => String(s || '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
    function daus(s) { let a = 2166136261; for (const c of String(s)) a = Math.imul(a ^ c.codePointAt(0), 16777619); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

    /** «Artista - Títol (mescla)» → { qui, que }: sense el número de pista, l'extensió ni el que hi ha entre parèntesis. */
    function parteix(titol, sub = '') {
        const t = String(titol || '').replace(/\.(flac|mp3|m4a|aac|ogg|opus|wav|aiff?)$/i, '').replace(/_/g, ' ').replace(/^\s*[A-D]?\d{1,3}\s*[-.)]\s*/, '').trim(), i = t.search(/\s[-–—]\s/);
        const [qui, que] = i > 0 ? [t.slice(0, i), t.slice(i + 3)] : [sub, t], sol = que.replace(/\s*[([].*$/, '').trim();
        return { qui: String(qui || '').trim(), que: sol || que.trim() || t };
    }
    /** El títol en una, dues o tres ratlles tan iguals com es pugui. */
    function ratlles(s) {
        const p = s.toUpperCase().split(/\s+/).filter(Boolean);
        let bo = [p.join(' ')];
        const cost = l => Math.max(...l.map(x => x.length)) + 2.2 * l.length;
        for (let i = 1; i < p.length; i++) {
            const dos = [p.slice(0, i).join(' '), p.slice(i).join(' ')]; if (cost(dos) < cost(bo)) bo = dos;
            for (let j = i + 1; j < p.length; j++) { const tres = [p.slice(0, i).join(' '), p.slice(i, j).join(' '), p.slice(j).join(' ')]; if (cost(tres) < cost(bo)) bo = tres; }
        }
        return bo.map(x => (x.length > 20 ? x.slice(0, 19) + '…' : x));
    }

    const DIBUIXOS = {
        /** El sol que es pon darrere d'una graella. */
        sol(c, d) {
            const y = 250 + d() * 30, r = 128 + d() * 24; let s = `<circle cx="256" cy="${y}" r="${r * 1.5}" fill="url(#h)"/><g clip-path="url(#k)"><circle cx="256" cy="${y}" r="${r}" fill="url(#s)"/>`;
            for (let i = 0; i < 7; i++) s += `<rect x="60" y="${y + 6 + i * i * 2.6 + i * 9}" width="392" height="${3 + i * 1.7}" fill="${c[1]}"/>`;
            s += `</g><rect y="340" width="512" height="172" fill="${c[0]}"/><g stroke="${c[4]}" stroke-width="2.2" opacity=".85">`;
            for (let i = -9; i <= 9; i++) s += `<path d="M${256 + i * 17} 340L${256 + i * 95} 512"/>`;
            for (let i = 0; i < 7; i++) s += `<path d="M0 ${340 + i * i * 3.9}H512"/>`;
            for (let i = 0; i < 38; i++) s += `<circle cx="${d() * 512}" cy="${d() * 210}" r="${.7 + d() * 1.8}" fill="#fff" stroke="none" opacity="${.35 + d() * .6}"/>`;
            return s + '</g>';
        },
        /** L'ona de la cançó, en rodona. */
        corona(c, d) {
            let s = `<circle cx="256" cy="256" r="230" fill="url(#h)"/><g stroke-linecap="round" stroke-width="6.4">`; const f = [2, 3, 5, 9].map(n => [n + Math.floor(d() * 2), d() * 7, .4 + d()]), N = 108;
            for (let i = 0; i < N; i++) {
                const a = i / N * Math.PI * 2, v = f.reduce((t, [n, p, q]) => t + q * Math.sin(n * a + p), 0) / 2.6, l = 26 + 64 * Math.abs(v) + 16 * d(), x = Math.cos(a), y = Math.sin(a), k = 150;
                s += `<path d="M${(256 + x * k).toFixed(1)} ${(256 + y * k).toFixed(1)}L${(256 + x * (k + l)).toFixed(1)} ${(256 + y * (k + l)).toFixed(1)}" stroke="${c[2 + Math.floor((Math.sin(a + f[0][1]) + 1) * 1.49)]}"/>`;
            }
            return s + `</g><circle cx="256" cy="256" r="138" fill="${c[0]}" opacity=".82"/><circle cx="256" cy="256" r="138" fill="none" stroke="${c[3]}" stroke-width="3"/>`;
        },
        /** Taques de llum que es barregen. */
        lava(c, d) {
            let s = '<g style="mix-blend-mode:screen">';
            for (let i = 0; i < 7; i++) s += `<circle cx="${70 + d() * 372}" cy="${70 + d() * 372}" r="${70 + d() * 110}" fill="${c[2 + i % 3]}" opacity="${.5 + d() * .3}" filter="url(#b)"/>`;
            s += '</g><g fill="none" stroke="#fff" opacity=".5">'; const x = 130 + d() * 250, y = 120 + d() * 270;
            for (let i = 1; i < 15; i++) s += `<circle cx="${x}" cy="${y}" r="${i * i * 1.9 + i * 9}" stroke-width="${2.6 - i * .13}"/>`;
            return s + '</g>';
        },
        /** Raigs i una ratlla de llamp. */
        raigs(c, d) {
            const n = 14 + Math.floor(d() * 8) * 2, g = d() * 360; let s = `<g transform="rotate(${g} 256 256)">`;
            for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + .5) / n * 2 * Math.PI; s += `<path d="M256 256L${256 + 380 * Math.cos(a)} ${256 + 380 * Math.sin(a)}L${256 + 380 * Math.cos(b)} ${256 + 380 * Math.sin(b)}Z" fill="${c[2 + i % 3]}" opacity=".78"/>`; }
            return s + `</g><circle cx="256" cy="256" r="176" fill="${c[0]}"/><circle cx="256" cy="256" r="176" fill="url(#h)"/><circle cx="256" cy="256" r="166" fill="none" stroke="${c[3]}" stroke-width="5" stroke-dasharray="${2 + d() * 20} 9"/>`;
        },
    };

    /** L'SVG de la caràtula, quadrat. */
    function svg(titol, sub = '') {
        const { qui, que } = parteix(titol, sub), d = daus((qui + '|' + que).toLowerCase()), c = COLORS[Math.floor(d() * COLORS.length)], noms = Object.keys(DIBUIXOS), quin = noms[Math.floor(d() * noms.length)], l = ratlles(que);
        const ample = quin === 'corona' || quin === 'raigs' ? 268 : 330, fs = Math.min(74 - 9 * (l.length - 1), ample / (Math.max(...l.map(x => x.length)) * .63)), y0 = 236 - 24 - (l.length - 1) * fs * .96, lletra = `font-family="'Avenir Next Condensed','Roboto Condensed','Arial Narrow',system-ui,sans-serif" text-anchor="middle"`;
        const artista = qui.length > 26 ? qui.slice(0, 25) + '…' : qui, fq = Math.min(34, 300 / Math.max(6, artista.length) / .62);
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><radialGradient id="f" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></radialGradient><radialGradient id="h"><stop offset="0" stop-color="${c[2]}" stop-opacity=".75"/><stop offset="1" stop-color="${c[2]}" stop-opacity="0"/></radialGradient><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[3]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-color="#fff"/><stop offset="1" stop-color="${c[3]}"/></linearGradient><clipPath id="k"><rect width="512" height="340"/></clipPath><filter id="b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="26"/></filter><filter id="o" x="-20%" y="-40%" width="140%" height="190%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="${c[0]}" flood-opacity=".95"/></filter></defs><rect width="512" height="512" fill="url(#f)"/>${DIBUIXOS[quin](c, d)}`
            + `<g ${lletra} filter="url(#o)"><g font-size="${fs.toFixed(1)}" font-weight="900" letter-spacing="-.5" fill="url(#t)" stroke="${c[0]}" stroke-width="${(fs * .12).toFixed(1)}" stroke-linejoin="round" paint-order="stroke">${l.map((x, i) => `<text x="256" y="${(y0 + i * fs * .96).toFixed(1)}">${net(x)}</text>`).join('')}</g>`
            + (artista ? `<text x="256" y="${(300 + fq * .4).toFixed(1)}" font-size="${fq.toFixed(1)}" font-weight="700" letter-spacing="1" fill="#fff" stroke="${c[0]}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${net(artista)}</text>` : '') + '</g></svg>';
    }
    const url = (titol, sub) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(titol, sub));

    /** La versió de la llista: només colors, perquè n'hi pot haver centenars a la vista i una tauleta els ha de pintar sense suar. */
    function mini(titol, sub = '') {
        const { qui, que } = parteix(titol, sub), d = daus((qui + '|' + que).toLowerCase()), c = COLORS[Math.floor(d() * COLORS.length)], x = Math.floor(15 + d() * 70), y = Math.floor(15 + d() * 70);
        return `radial-gradient(circle at ${x}% ${y}%,${c[3]} 0 12%,${c[2]} 34%,transparent 62%),linear-gradient(${Math.floor(d() * 360)}deg,${c[0]},${c[1]} 60%,${c[4]})`;
    }

    const api = { mini, svg, url, parteix, ratlles };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJCaratula = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
