/**
 * El so del DJ, com una emissora: la pàgina hi envia AAC (antena.js) i qui escolta
 * el rep com un directe, sense final. Així AirPlay el pot dur a un altaveu.
 */
const ABANS = 2500;                 // ms de so ja passat que es donen de cop, perquè arrenqui de seguida
const ENCALLAT = 2 * 1024 * 1024;   // qui no llegeix, fora
const MUT = 30000;                  // sense res de nou, el directe s'ha acabat

export function creaEmissora() {
    const oients = new Set();
    let passat = [], rellotge = null;

    function rep(tros) {
        const ara = Date.now();
        passat = passat.filter(x => ara - x.quan < ABANS);
        passat.push({ quan: ara, tros });
        for (const res of oients) if (res.writableLength > ENCALLAT) res.destroy(); else res.write(tros);
        clearTimeout(rellotge);
        rellotge = setTimeout(tanca, MUT);
        rellotge.unref();
    }

    function escolta(res) {
        // Sempre 200 i sencer, també si demana un tros: és el que fa una emissora
        res.writeHead(200, { 'Content-Type': 'audio/aac', 'Cache-Control': 'no-store', 'icy-name': 'DJ' });
        res.flushHeaders();
        const ara = Date.now();
        for (const x of passat) if (ara - x.quan < ABANS) res.write(x.tros);
        oients.add(res);
        res.on('close', () => oients.delete(res));
    }

    function tanca() {
        clearTimeout(rellotge);
        for (const res of oients) res.end();
        oients.clear(); passat = [];
    }
    return { rep, escolta, tanca };
}
