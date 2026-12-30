/**
 * Baixa el text d'una pàgina web, perquè la lupa hi busqui cançons (llista-web.js).
 *
 * Una sola pàgina, la que ha enganxat la persona, i dient qui som: si la web no vol programes, no s'insisteix.
 * Mai res de dins de casa: l'adreça es mira un cop resolta, també a cada salt.
 */
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';
import { esIpPrivada } from './fonts.mjs';

const UA = 'Mozilla/5.0 (compatible; DonutRadio/1.8)', MIDA = 5e6, SALTS = 5;
export class ErrorPagina extends Error { constructor(codi) { super(codi); this.codi = codi; } }

export function ipDeFora(ip) {
    const v = net.isIP(ip);
    if (v === 4) return !esIpPrivada(ip) && Number(ip.split('.')[0]) < 224 && !/^(192\.0\.[02]|198\.1[89])\./.test(ip);
    return v === 6 && /^[23]/.test(ip) && !esIpPrivada(ip);
}

/** Només connecta si totes les adreces del nom són de fora. */
function resolSegur(nom, opcions, fet) {
    dns.lookup(nom, { ...opcions, all: true }, (e, adreces) => {
        if (e) return fet(e);
        if (!adreces.length || !adreces.every(a => ipDeFora(a.address))) return fet(new ErrorPagina('adreca'));
        return opcions.all ? fet(null, adreces) : fet(null, adreces[0].address, adreces[0].family);
    });
}

function text(cos, tipus) {
    const cap = cos.subarray(0, 2048).toString('latin1');
    const joc = (/charset=["']?([\w-]+)/i.exec(tipus) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(cap) || [])[1] || 'utf-8';
    try { return new TextDecoder(joc).decode(cos); } catch { return new TextDecoder().decode(cos); }
}

function demana(u, { lookup, senyal }) {
    return new Promise((si, no) => {
        const req = (u.protocol === 'https:' ? https : http).get(u, {
            lookup, signal: senyal, agent: false,
            headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,text/plain;q=.8,application/json;q=.7', 'Accept-Encoding': 'gzip, deflate, br', 'Accept-Language': 'ca,es;q=.8,en;q=.7' },
        }, res => {
            const { statusCode: codi, headers: h } = res;
            if (codi >= 300 && codi < 400 && h.location) { res.destroy(); return si({ salt: h.location }); }
            const tipus = String(h['content-type'] || '');
            const error = [401, 403, 429, 451, 503].includes(codi) ? 'tancada' : codi !== 200 ? 'no' : tipus && !/text\/|xml|json/i.test(tipus) ? 'tipus' : '';
            if (error) { res.destroy(); return no(new ErrorPagina(error)); }
            const obre = { gzip: zlib.createGunzip, 'x-gzip': zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress }[String(h['content-encoding'] || '').toLowerCase()];
            const cos = obre ? res.pipe(obre()) : res, trossos = [];
            let mida = 0, acabat = false;
            const acaba = () => { if (!acabat) { acabat = true; si({ html: text(Buffer.concat(trossos), tipus) }); } };
            // Una de massa llarga es talla: les cançons solen ser abans
            cos.on('data', c => { if (acabat) return; trossos.push(c); mida += c.length; if (mida > MIDA) { acaba(); res.destroy(); } });
            cos.on('end', acaba);
            for (const x of new Set([cos, res])) x.on('error', e => { if (!acabat) no(e); });
        });
        req.on('error', no);
    });
}

/** `{ url, html }`, o un `ErrorPagina`: tancada, no, tipus, adreca. `lookup` només el canvien els tests. */
export async function llegeixPagina(raw, { timeoutMs = 15_000, lookup = resolSegur } = {}) {
    const senyal = AbortSignal.timeout(timeoutMs);
    let u;
    try { u = new URL(String(raw || '')); } catch { throw new ErrorPagina('adreca'); }
    for (let i = 0; i <= SALTS; i++) {
        const nom = u.hostname.replace(/^\[|\]$/g, '');
        // Amb una IP a l'adreça no es resol cap nom: es mira aquí
        if (!/^https?:$/.test(u.protocol) || u.username || u.password || (lookup === resolSegur && (net.isIP(nom) ? !ipDeFora(nom) : esIpPrivada(nom)))) throw new ErrorPagina('adreca');
        let r;
        try { r = await demana(u, { lookup, senyal }); } catch (e) { throw e instanceof ErrorPagina ? e : new ErrorPagina('no'); }
        if (r.html !== undefined) return { url: u.href, html: r.html };
        try { u = new URL(r.salt, u); } catch { throw new ErrorPagina('no'); }
    }
    throw new ErrorPagina('no');
}
