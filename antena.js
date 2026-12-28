/*
 * ANTENA — el so del DJ, com una emissora
 *
 * AirPlay només s'emporta el que sona en un <audio> amb una adreça. El DJ surt
 * per la Web Audio, i aquest so es queda sempre a l'ordinador. Aquí es
 * comprimeix en AAC a mesura que surt i s'envia al motor del Mac
 * (tracks-engine/emissora.mjs), que el torna a servir com un directe. Un <audio>
 * normal el sona, i aquest sí que va a l'altaveu.
 *
 * Provat amb el WebKit del macOS 26: un WAV sense final no el vol (en busca el
 * final a salts) i el codificador no sap fer ADTS; la capçalera es posa a mà.
 */
(function (root) {
    'use strict';

    const FREQ = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000];
    const BLOC = 1024;            // mostres per bloc: les d'un tros d'AAC
    const CUA_MAX = 1 << 18;      // si el motor s'encalla, no guardem més de 256 KB

    /** Els set bytes que van davant de cada tros d'AAC-LC; null si la freqüència no hi cap. */
    function capAdts(mida, hz, canals) {
        const f = FREQ.indexOf(hz), n = mida + 7;
        if (f < 0) return null;
        return new Uint8Array([0xFF, 0xF1, (1 << 6) | (f << 2) | (canals >> 2), ((canals & 3) << 6) | (n >> 11), (n >> 3) & 255, ((n & 7) << 5) | 0x1F, 0xFC]);
    }

    const potEmetre = r => typeof r.AudioEncoder === 'function' && typeof r.AudioData === 'function';

    /**
     * `rep(bloc)`: Float32Array amb BLOC mostres de l'esquerra i BLOC de la dreta.
     * `envia(bytes)`: una promesa; se n'espera una abans de fer la següent, i així no es desordenen.
     */
    function creaAntena({ envia, hz, onFalla = () => {}, AudioEncoder = root.AudioEncoder, AudioData = root.AudioData }) {
        let cua = [], mida = 0, enviant = false, tancada = false, n = 0;
        const falla = e => { if (!tancada) { tanca(); onFalla(e); } };
        const cod = new AudioEncoder({
            error: falla,
            output(t) {
                if (tancada) return;
                const x = new Uint8Array(t.byteLength + 7);
                x.set(capAdts(t.byteLength, hz, 2)); t.copyTo(x.subarray(7));
                cua.push(x); mida += x.length;
                while (mida > CUA_MAX) mida -= cua.shift().length;
                buida();
            },
        });
        cod.configure({ codec: 'mp4a.40.2', sampleRate: hz, numberOfChannels: 2, bitrate: 256000, bitrateMode: 'constant' });

        async function buida() {
            if (enviant) return;
            enviant = true;
            try {
                while (cua.length && !tancada) {
                    const tot = new Uint8Array(mida); let i = 0;
                    for (const x of cua) { tot.set(x, i); i += x.length; }
                    cua = []; mida = 0;
                    await envia(tot);
                }
            } catch (e) { falla(e); }
            enviant = false;
        }

        function rep(bloc) {
            if (tancada) return;
            const d = new AudioData({ format: 'f32-planar', sampleRate: hz, numberOfFrames: BLOC, numberOfChannels: 2, timestamp: Math.round(n / hz * 1e6), data: bloc });
            n += BLOC;
            try { cod.encode(d); } catch (e) { falla(e); }
            d.close();
        }

        function tanca() {
            if (tancada) return;
            tancada = true; cua = []; mida = 0;
            try { if (cod.state !== 'closed') cod.close(); } catch (e) {}
        }
        return { rep, tanca };
    }

    const Antena = { capAdts, creaAntena, potEmetre, BLOC, FREQ };
    root.Antena = Antena;
    if (typeof module === 'object' && module.exports) module.exports = Antena;
})(typeof globalThis !== 'undefined' ? globalThis : this);
