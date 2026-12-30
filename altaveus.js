/*
 * ALTAVEUS — fer sonar la ràdio en un altaveu de la WiFi
 *
 * Sonos i els altaveus i televisors DLNA entenen el mateix idioma: UPnP.
 * Es busquen amb un crit a la xarxa (SSDP) i es manen amb peticions SOAP.
 * Una pàgina web no pot fer ni una cosa ni l'altra, així que aquest fitxer no
 * toca mai la xarxa directament: rep un "transport" que sap fer-ho. Dins de
 * l'app d'Android el dona el connector natiu; a les proves, Node.
 *
 *   transport.ssdp(targets, timeoutMs) → [{ ip, location, st, server, usn }]
 *   transport.http({ url, method, headers, body, timeoutMs }) → { status, body }
 *
 * Tot el que hi ha aquí és JavaScript pla, sense dependències, perquè el
 * mateix fitxer serveixi a la pàgina i a les proves.
 */
(function (root) {
    'use strict';

    // ---------- XML a mà ----------
    // Els documents UPnP són senzills i sempre iguals. Llegir-los amb
    // expressions regulars ens estalvia DOMParser, que Node no té, i fa que
    // les proves passin pel mateix codi que s'executa a l'app.

    function escapaXml(s) {
        return String(s == null ? '' : s)
            .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    }

    function desescapa(s) {
        return String(s || '')
            .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
            .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
            .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    }

    /** Text de la primera etiqueta amb aquest nom, sigui quin sigui el prefix. */
    function etiqueta(xml, nom) {
        const m = new RegExp('<(?:[\\w-]+:)?' + nom + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + nom + '>').exec(xml);
        return m ? desescapa(m[1].trim()) : undefined;
    }

    function atributs(tros) {
        const out = {};
        const re = /([\w:-]+)="([^"]*)"/g;
        let m;
        while ((m = re.exec(tros))) out[m[1]] = desescapa(m[2]);
        return out;
    }

    function absoluta(url, base) {
        try { return new URL(url, base).href; } catch (e) { return undefined; }
    }

    // ---------- Descripció d'un aparell ----------

    const SERVEIS = [
        ['avTransport', /:service:AVTransport:/],
        ['rendering', /:service:RenderingControl:/],
        ['grupRendering', /:service:GroupRenderingControl:/],
        ['topologia', /:service:ZoneGroupTopology:/]
    ];

    function parseDescripcio(xml, location) {
        const fabricant = etiqueta(xml, 'manufacturer') || '';
        const esSonos = /sonos/i.test(fabricant);
        const base = etiqueta(xml, 'URLBase') || location;
        const serveis = {};
        const re = /<service>([\s\S]*?)<\/service>/g;
        let m;
        while ((m = re.exec(xml))) {
            const tipus = etiqueta(m[1], 'serviceType') || '';
            const control = etiqueta(m[1], 'controlURL');
            if (!control) continue;
            for (const [clau, patro] of SERVEIS) {
                if (patro.test(tipus) && !serveis[clau]) serveis[clau] = absoluta(control, base);
            }
        }
        return {
            udn: (etiqueta(xml, 'UDN') || '').replace(/^uuid:/, ''),
            nom: (esSonos && etiqueta(xml, 'roomName')) || etiqueta(xml, 'friendlyName') || '',
            model: etiqueta(xml, 'modelName') || '',
            fabricant,
            esSonos,
            location,
            serveis
        };
    }

    // ---------- Topologia de Sonos ----------
    // Sonos no es tria per aparells sinó per sales: una barra amb subwoofer i
    // dos altaveus de darrere és una sola sala, i dues sales agrupades sonen
    // com una. Només es parla amb el coordinador de cada grup.

    function parseTopologia(xml) {
        let estat = xml;
        if (/&lt;ZoneGroup/.test(xml)) {
            const m = /<ZoneGroupState>([\s\S]*?)<\/ZoneGroupState>/.exec(xml);
            estat = desescapa(m ? m[1] : xml);
        }
        const grups = [];
        const reGrup = /<ZoneGroup\b([^>]*)>([\s\S]*?)<\/ZoneGroup>/g;
        let g;
        while ((g = reGrup.exec(estat))) {
            const coord = atributs(g[1]).Coordinator;
            const membres = [];
            const reMembre = /<ZoneGroupMember\b([^>]*?)\s*(?:\/>|>[\s\S]*?<\/ZoneGroupMember>)/g;
            let mm;
            while ((mm = reMembre.exec(g[2]))) membres.push(atributs(mm[1]));
            const visibles = membres.filter(x => x.Invisible !== '1');
            const cap = membres.find(x => x.UUID === coord);
            if (!visibles.length || !cap) continue;
            const noms = [];
            [cap, ...visibles].forEach(x => {
                if (x.Invisible !== '1' && x.ZoneName && !noms.includes(x.ZoneName)) noms.push(x.ZoneName);
            });
            let ip = '';
            try { ip = new URL(cap.Location).hostname; } catch (e) {}
            grups.push({
                id: coord,
                nom: noms.join(' + '),
                membres: noms,
                uuids: membres.map(x => x.UUID),
                ipCoordinador: ip,
                locationCoordinador: cap.Location
            });
        }
        return grups;
    }

    // ---------- Com se li dona una URL a l'altaveu ----------

    /*
     * Provat en un Sonos Beam (S31, programari 97.1) el 2026-12-05:
     *
     *   x-rincon-mp3radio://https://…   MP3 https, MP3 només-https (port 8443),
     *                                   AAC .aac, AAC d'Icecast sense extensió i
     *                                   HLS .m3u8: TOTS sonen. És el bo.
     *   x-rincon-mp3radio://host/…      va per http: perfecte per a les http,
     *                                   però si el servidor només parla https, no.
     *   https://… tal qual              MP3 sí (més lent), AAC .aac i HLS no.
     *   aac://https://…                 AAC sí; amb HLS torna l'error 800.
     *   Episodis                        la URL tal qual, i el salt (Seek) funciona.
     *
     * Els altaveus DLNA genèrics només entenen http(s): per a ells, les
     * variants x-rincon i aac fallen de seguida i es passa a la URL normal.
     */
    function variantsUri(url, opcions) {
        const episodi = !!(opcions && opcions.episodi);
        const m = /^(https?):\/\/(.*)$/i.exec(url || '');
        if (!m) return [url];
        const https = m[1].toLowerCase() === 'https';
        const senseEsquema = m[2];
        const http = 'http://' + senseEsquema;
        const aac = /aac/i.test(url) && !/\.m3u8/i.test(url);
        const llista = episodi
            ? [url, http]
            : ['x-rincon-mp3radio://' + (https ? url : senseEsquema)]
                .concat(aac ? ['aac://' + url] : [])
                .concat([url])
                .concat(https ? ['x-rincon-mp3radio://' + senseEsquema, http] : []);
        return llista.filter((u, i) => llista.indexOf(u) === i);
    }

    function mimeDe(uri) {
        if (/\.m3u8/i.test(uri)) return 'application/vnd.apple.mpegurl';
        if (/aac/i.test(uri)) return 'audio/aac';
        return 'audio/mpeg';
    }

    /** Metadades DIDL-Lite: perquè l'app de Sonos i la tele ensenyin el nom. */
    function didl({ titol, logo, uri, episodi }) {
        const classe = episodi ? 'object.item.audioItem.musicTrack' : 'object.item.audioItem.audioBroadcast';
        return '<DIDL-Lite xmlns:dc="http://purl.org/dc/elements/1.1/"'
            + ' xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"'
            + ' xmlns:r="urn:schemas-rinconnetworks-com:metadata-1-0/"'
            + ' xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/">'
            + '<item id="R:0/0/0" parentID="R:0/0" restricted="true">'
            + '<dc:title>' + escapaXml(titol) + '</dc:title>'
            + '<upnp:class>' + classe + '</upnp:class>'
            + (logo ? '<upnp:albumArtURI>' + escapaXml(logo) + '</upnp:albumArtURI>' : '')
            + '<res protocolInfo="http-get:*:' + mimeDe(uri) + ':*">' + escapaXml(uri) + '</res>'
            + (episodi ? '' : '<desc id="cdudn" nameSpace="urn:schemas-rinconnetworks-com:metadata-1-0/">SA_RINCON65031_</desc>')
            + '</item></DIDL-Lite>';
    }

    // ---------- Hores ----------

    function hmsASegons(s) {
        const p = String(s || '').split(':').map(Number);
        if (p.length !== 3 || p.some(isNaN)) return 0;
        return p[0] * 3600 + p[1] * 60 + p[2];
    }

    function segonsAHms(n) {
        n = Math.max(0, Math.floor(n || 0));
        const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
        return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    // ---------- Errors ----------

    class AltaveuError extends Error {
        constructor(codi, upnp) {
            super(codi === 'upnp' ? 'UPnP ' + upnp : 'Altaveu inabastable');
            this.codi = codi;       // 'inabastable' | 'upnp'
            this.upnp = upnp;
        }
    }

    const espera = ms => new Promise(r => setTimeout(r, ms));

    /** Els Sonos sempre tenen els serveis al mateix lloc. */
    function serveisSonos(location) {
        const o = new URL(location).origin;
        return {
            avTransport: o + '/MediaRenderer/AVTransport/Control',
            rendering: o + '/MediaRenderer/RenderingControl/Control',
            grupRendering: o + '/MediaRenderer/GroupRenderingControl/Control',
            topologia: o + '/ZoneGroupTopology/Control'
        };
    }

    function altaveuSonos(grup, model) {
        return {
            id: grup.id, nom: grup.nom, model: model || 'Sonos', tipus: 'sonos',
            membres: grup.membres, serveis: serveisSonos(grup.locationCoordinador)
        };
    }

    // ---------- El comandament ----------

    function crea(transport, opcions) {
        const interval = (opcions && opcions.interval) || 500;
        const esperaMax = (opcions && opcions.esperaMax) || 10000;
        const limitTotal = (opcions && opcions.limitTotal) || 45000;

        async function soap(url, servei, accio, args, timeoutMs) {
            const cos = Object.keys(args || {}).map(k => '<' + k + '>' + escapaXml(args[k]) + '</' + k + '>').join('');
            const body = '<?xml version="1.0" encoding="utf-8"?>'
                + '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">'
                + '<s:Body><u:' + accio + ' xmlns:u="urn:schemas-upnp-org:service:' + servei + ':1">' + cos
                + '</u:' + accio + '></s:Body></s:Envelope>';
            let r;
            try {
                r = await transport.http({
                    url, method: 'POST', body, timeoutMs: timeoutMs || 5000,
                    headers: {
                        'Content-Type': 'text/xml; charset="utf-8"',
                        'SOAPACTION': '"urn:schemas-upnp-org:service:' + servei + ':1#' + accio + '"'
                    }
                });
            } catch (e) {
                throw new AltaveuError('inabastable');
            }
            if (r.status >= 400 || /<(?:\w+:)?Fault\b/.test(r.body || '')) {
                throw new AltaveuError('upnp', parseInt(etiqueta(r.body || '', 'errorCode') || '0', 10) || r.status);
            }
            return r.body || '';
        }

        const av = (a, accio, args, t) => soap(a.serveis.avTransport, 'AVTransport', accio, Object.assign({ InstanceID: 0 }, args), t);
        const esGrup = a => a.tipus === 'sonos' && a.membres && a.membres.length > 1 && a.serveis.grupRendering;

        async function topologia(url) {
            return parseTopologia(await soap(url, 'ZoneGroupTopology', 'GetZoneGroupState', {}));
        }

        /** Algú ha tocat els grups des de l'app de Sonos: tornem a trobar qui mana. */
        async function refaCoordinador(a) {
            const grup = (await topologia(a.serveis.topologia)).find(g => g.uuids.includes(a.id));
            if (!grup) return false;
            Object.assign(a, altaveuSonos(grup, a.model));
            return true;
        }

        /**
         * Una URL bona pot trigar 7 segons a sonar (https tal qual, al Beam);
         * una de dolenta passa de TRANSITIONING a STOPPED en 2 o 3. Esperem
         * molt, però plegar en veure que l'altaveu ja s'ha rendit.
         */
        async function esperaSona(a, esCancelat) {
            const inici = Date.now();
            let transicio = false;
            while (Date.now() - inici < esperaMax) {
                if (esCancelat()) return false;
                const e = etiqueta(await av(a, 'GetTransportInfo'), 'CurrentTransportState');
                if (e === 'PLAYING') return true;
                if (e === 'TRANSITIONING') transicio = true;
                else if (e === 'STOPPED' && (transicio || Date.now() - inici > 3000)) return false;
                await espera(interval);
            }
            return false;
        }

        async function cerca({ timeoutMs = 3000 } = {}) {
            const respostes = await transport.ssdp(
                ['urn:schemas-upnp-org:device:ZonePlayer:1', 'urn:schemas-upnp-org:device:MediaRenderer:1'], timeoutMs);
            const locations = [];
            (respostes || []).forEach(r => { if (r.location && !locations.includes(r.location)) locations.push(r.location); });

            const descripcions = (await Promise.all(locations.map(async loc => {
                try {
                    const r = await transport.http({ url: loc, method: 'GET', timeoutMs: 2500 });
                    return r.status < 400 ? parseDescripcio(r.body, loc) : null;
                } catch (e) { return null; }
            }))).filter(Boolean);

            const out = [];
            // Sonos: n'hi ha prou de preguntar-ne un per saber totes les sales.
            const sonos = descripcions.filter(d => d.esSonos && d.serveis.topologia);
            for (const d of sonos) {
                try {
                    const models = {};
                    sonos.forEach(x => { models[x.udn] = x.model; });
                    (await topologia(d.serveis.topologia)).forEach(g => out.push(altaveuSonos(g, models[g.id])));
                    break;
                } catch (e) { /* aquest no respon: provem el següent */ }
            }
            const vistos = new Set();
            descripcions.forEach(d => {
                if (d.esSonos || !d.serveis.avTransport || vistos.has(d.udn)) return;
                vistos.add(d.udn);
                out.push({ id: d.udn, nom: d.nom, model: d.model, tipus: 'dlna', membres: [d.nom], serveis: d.serveis });
            });
            return out;
        }

        async function reprodueix(a, { urls, titol, logo, episodi, inici = 0, esCancelat = () => false }) {
            let refet = false;
            const provades = new Set();
            const fi = Date.now() + limitTotal;
            for (const url of urls || []) {
                // Les variants x-rincon i aac només les entén Sonos.
                const variants = variantsUri(url, { episodi: episodi || a.tipus !== 'sonos' });
                for (let i = 0; i < variants.length; i++) {
                    const uri = variants[i];
                    if (esCancelat()) return { ok: false, motiu: 'cancelat' };
                    // Cap URI dues vegades, i un límit per a tota la cadena.
                    if (provades.has(uri)) continue;
                    if (Date.now() > fi) return { ok: false, motiu: 'rebutjat' };
                    provades.add(uri);
                    try {
                        await av(a, 'SetAVTransportURI', { CurrentURI: uri, CurrentURIMetaData: didl({ titol, logo, uri, episodi }) });
                        if (esCancelat()) return { ok: false, motiu: 'cancelat' };
                        await av(a, 'Play', { Speed: 1 }, 10000);
                        if (await esperaSona(a, esCancelat)) {
                            if (esCancelat()) return { ok: false, motiu: 'cancelat' };
                            if (episodi && inici > 0) { try { await salta(a, inici); } catch (e) {} }
                            return { ok: true, uri };
                        }
                    } catch (e) {
                        if (e.codi === 'inabastable') return { ok: false, motiu: 'inabastable' };
                        if (e.upnp === 800 && a.tipus === 'sonos' && !refet) {
                            refet = true;
                            try { if (await refaCoordinador(a)) { provades.delete(uri); i--; continue; } } catch (e2) {}
                        }
                    }
                    if (esCancelat()) return { ok: false, motiu: 'cancelat' };
                }
            }
            return { ok: false, motiu: 'rebutjat' };
        }

        const pausa = a => av(a, 'Pause').then(() => {});
        const continua = a => av(a, 'Play', { Speed: 1 }).then(() => {});
        const atura = a => av(a, 'Stop').then(() => {});

        async function volum(a) {
            const cos = esGrup(a)
                ? await soap(a.serveis.grupRendering, 'GroupRenderingControl', 'GetGroupVolume', { InstanceID: 0 })
                : await soap(a.serveis.rendering, 'RenderingControl', 'GetVolume', { InstanceID: 0, Channel: 'Master' });
            return parseInt(etiqueta(cos, 'CurrentVolume') || '0', 10);
        }

        async function posaVolum(a, n) {
            const v = Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
            if (esGrup(a)) await soap(a.serveis.grupRendering, 'GroupRenderingControl', 'SetGroupVolume', { InstanceID: 0, DesiredVolume: v });
            else await soap(a.serveis.rendering, 'RenderingControl', 'SetVolume', { InstanceID: 0, Channel: 'Master', DesiredVolume: v });
        }

        async function estat(a) {
            const [ti, mi, pi] = await Promise.all([av(a, 'GetTransportInfo'), av(a, 'GetMediaInfo'), av(a, 'GetPositionInfo')]);
            return {
                estat: etiqueta(ti, 'CurrentTransportState') || 'STOPPED',
                uri: etiqueta(mi, 'CurrentURI') || '',
                posicio: hmsASegons(etiqueta(pi, 'RelTime')),
                durada: hmsASegons(etiqueta(pi, 'TrackDuration'))
            };
        }

        const salta = (a, segons) => av(a, 'Seek', { Unit: 'REL_TIME', Target: segonsAHms(segons) }).then(() => {});

        return { cerca, reprodueix, pausa, continua, atura, volum, posaVolum, estat, salta };
    }

    // ---------- Què vol dir el que respon l'altaveu ----------

    /**
     * Tradueix el resultat de reprodueix() o una consulta d'estat a allò que
     * ha de fer la pàgina:
     *   'sona'        tot bé
     *   'pausa'       l'han pausat o aturat (des d'aquí o des de l'app de Sonos)
     *   'rebutjat'    l'altaveu respon però no pot amb aquesta emissora
     *   'inabastable' l'altaveu no respon: tornem al dispositiu
     *   'perdut'      ara hi sona una altra cosa: deixem de manar-lo
     *   'cancelat'    una cadena vella que ja no compta
     */
    function decideixEstat({ resultat, estat, uriEnviada, enPausa } = {}) {
        if (resultat) return resultat.ok ? 'sona' : resultat.motiu;
        if (!estat) return 'inabastable';
        // En pausa, molts DLNA i el Chromecast obliden la URI després d'un Stop.
        if (uriEnviada && estat.uri !== uriEnviada && !(enPausa && !estat.uri)) return 'perdut';
        if (estat.estat === 'PLAYING' || estat.estat === 'TRANSITIONING') return 'sona';
        return 'pausa';
    }

    /** En tornar a obrir l'app: només si encara sona el que hi vam posar. */
    function potReenganxar(guardat, estat) {
        return !!(guardat && guardat.uri && estat && estat.uri === guardat.uri
            && (estat.estat === 'PLAYING' || estat.estat === 'TRANSITIONING'));
    }

    /**
     * A la web normal (sense app) no es pot buscar res: només obrir el
     * selector del sistema. Safari porta AirPlay (també Chrome a l'iPhone, que
     * és WebKit); Chrome porta Chromecast. Edge, Electron i els WebView
     * d'Android no tenen un Cast fiable: sense botó.
     */
    function selectorPerNavegador({ ua, airplay, chrome }) {
        if (airplay) return 'airplay';
        if (chrome && /Chrome\/\d/.test(ua) && !/Edg\/|OPR\/|Electron\/|; wv\)/.test(ua)) return 'cast';
        return null;
    }

    // ---------- App d'Android: notificació i tecles ----------

    /** El que ha de dir la notificació del mòbil sobre el que sona ara. */
    function dadesNotificacio({ estacio, sona, sala, textos }) {
        if (!estacio) return null;
        return {
            titol: estacio.name || '',
            subtitol: sala ? textos.altOn.replace('{sala}', sala) : (estacio.country || textos.live),
            logo: estacio.favicon || '',
            sona: !!sona,
            remot: !!sala
        };
    }

    /** El mateix, quan el que sona és el DJ: sense notificació, Android el pot aturar amb la pantalla apagada. */
    function dadesNotificacioDJ({ canco, sona }) {
        const { titol = '', sub = '' } = canco || {};
        return { titol: titol || 'DJ', subtitol: sub ? 'DJ · ' + sub : 'DJ', logo: '', canco: '', emissora: null, sona: !!sona, remot: false };
    }

    /** Cada toc de tecla mou el volum de l'altaveu 5 punts, com a Spotify. */
    function volumPerTecla(volum, delta) {
        if (volum === null || volum === undefined) return null;
        return Math.min(100, Math.max(0, volum + 5 * delta));
    }

    /**
     * Els botons de la notificació i dels auriculars diuen "play" o "pausa", no
     * "canvia": si ja som on demanen, no s'ha de tornar a commutar.
     */
    function accioBotoMedia(accio, sona) {
        if (accio === 'play') return sona ? null : 'commuta';
        if (accio === 'pausa') return sona ? 'commuta' : null;
        if (accio === 'seguent' || accio === 'anterior') return accio;
        return null;
    }

    /** Amb el DJ, els mateixos botons són ordres per als plats. No hi ha cançó anterior: ja s'ha barrejat. */
    function accioBotoDJ(accio, sona) {
        if (accio === 'play') return sona ? null : 'segueix';
        if (!sona) return null;
        return { pausa: 'calla', seguent: 'seguent' }[accio] || null;
    }

    // ---------- Android Auto ----------
    //
    // L'app passa al cotxe les preferides, la graella, els podcasts i els
    // baixats (connector, cotxe()), i el que sona amb la notificació. Tot amb
    // la mateixa forma: { tipus, id, nom, logo, subtitol, url, baixada, fonts }
    // (tipus: 'e' emissora, 'p' episodi, 'c' canal de podcast, 's' cançó de Spotyseek).

    const esHttp = u => typeof u === 'string' && /^https?:\/\/./i.test(u);
    const idEpisodi = url => 'ep-' + String(url || '').slice(-40);
    const nomBaixada = b => (typeof b === 'string' && /^[0-9a-f]{16}$/.test(b)) ? b : '';

    /** Una emissora (o un episodi que sona) per al cotxe; null si no pot sonar. */
    function emissoraCotxe(estacio, fonts, baixada) {
        if (!estacio || !estacio.stationuuid || !esHttp(estacio.url_resolved)) return null;
        if (deSpotyseek(estacio)) return cancoCotxe({ id: String(estacio.stationuuid).slice(4), titol: estacio.name, portada: estacio.favicon, url: estacio.url_resolved });
        const f = (fonts || [estacio.url_resolved]).filter((u, i, a) => esHttp(u) && a.indexOf(u) === i);
        return {
            tipus: estacio.episodi ? 'p' : 'e', id: String(estacio.stationuuid), nom: estacio.name || '',
            logo: estacio.favicon || '', subtitol: estacio.country || '', url: estacio.url_resolved,
            baixada: nomBaixada(baixada), fonts: f.length ? f : [estacio.url_resolved]
        };
    }

    const deSpotyseek = st => String((st && st.stationuuid) || '').startsWith('trk-');

    /** Una cançó de la Biblioteca. «Artista - Títol» va en dues ratlles, que és com ho ensenya el cotxe. */
    function cancoCotxe({ id, titol, portada, url }) {
        if (!id || !esHttp(url)) return null;
        const t = String(titol || ''), i = t.indexOf(' - ');
        return { tipus: 's', id: String(id), nom: i > 0 ? t.slice(i + 3) : t, subtitol: i > 0 ? t.slice(0, i) : '',
                 logo: esHttp(portada) ? portada : '', url, baixada: '', fonts: [] };
    }

    /**
     * La Biblioteca per al cotxe, amb els mateixos grups que el DJ (tracks.js, perDJ.grups). Les cançons hi van
     * un sol cop i les llistes només en diuen els ids. `marcades`: les que s'han triat per al DJ.
     */
    function musicaCotxe({ grups = [], carpetes = [], marcades = [], url = () => '' } = {}) {
        const cancons = new Map(), llistes = [];
        const posa = c => { const x = cancons.has(c.id) || cancons.size >= 2000 ? null : cancoCotxe({ ...c, url: c.url || url(c.id) }); if (x) cancons.set(c.id, x); };
        for (const g of [...grups, ...carpetes]) g.items.forEach(posa);
        const llista = (id, nom, ids, logo = '') => { const hi = ids.filter(x => cancons.has(x)); if (hi.length) llistes.push({ id, nom, logo: esHttp(logo) ? logo : '', ids: hi }); };
        for (const g of grups) if (g.id !== 'totes') llista(g.id, g.nom || '', g.items.map(c => c.id), g.portada);
        for (const g of carpetes) llista(g.arrel, g.nom || '', g.items.map(c => c.id));
        llista('marcades', '', marcades);
        return { cancons: [...cancons.values()], llistes };
    }

    /** Una preferida de podcasts: un canal (que s'obre al cotxe) o un episodi solt. */
    function podcastCotxe(x, baixada) {
        if (!x) return null;
        if (x.episodi) {
            return emissoraCotxe({ stationuuid: idEpisodi(x.url), name: x.name, url_resolved: x.url,
                                   country: x.artist || '', favicon: x.art || '', episodi: true }, null, baixada);
        }
        if (!x.id || !esHttp(x.feed)) return null;
        return { tipus: 'c', id: String(x.id), nom: x.name || '', logo: x.art || '', subtitol: x.artist || '',
                 url: x.feed, baixada: '', fonts: [] };
    }

    /**
     * La pestanya de podcasts del cotxe: primer els preferits (♥) i després la
     * mateixa llista que la pestanya de podcasts de l'app. Sense cap ♥, abans
     * només hi havia els baixats. Cent com a molt, que és el que el cotxe desa.
     */
    function podcastsCotxe({ preferits, cataleg, baixadaId } = {}) {
        const id = baixadaId || (() => '');
        const vistos = new Set(), out = [];
        (preferits || []).map(x => podcastCotxe(x, id(x))).concat((cataleg || []).map(x => podcastCotxe(x, id(x))))
            .forEach(p => { if (p && !vistos.has(p.id) && out.length < 100) { vistos.add(p.id); out.push(p); } });
        return out;
    }

    /** Un episodi baixat: sona del fitxer del mòbil, i si no, d'internet. */
    function baixadaCotxe(b) {
        if (!b) return null;
        return emissoraCotxe({ stationuuid: idEpisodi(b.url), name: b.titol || '', url_resolved: b.url,
                               country: b.podcast || '', favicon: b.art || '', episodi: true }, null, b.id);
    }

    /** El que s'ha triat al cotxe, com una emissora de la web (la mateixa, si és una preferida). */
    function estacioDeCotxe(d, preferides) {
        if (!d || !d.id || !esHttp(d.url)) return null;
        if (d.tipus === 'p') {
            return { stationuuid: d.id, name: d.nom || '', url_resolved: d.url, country: d.subtitol || '',
                     favicon: d.logo || '', episodi: true };
        }
        const ja = (preferides || []).find(s => s && s.stationuuid === d.id);
        if (ja) return ja;
        return { stationuuid: d.id, name: d.nom || '', favicon: d.logo || '', country: d.subtitol || '', url_resolved: d.url };
    }

    /** Les preferides amb el que s'hi ha tocat al cotxe mentre la web era tancada. */
    function aplicaPendentsCotxe(preferides, pendents, max) {
        const llista = (preferides || []).slice();
        if (!pendents) return llista;
        (pendents.treure || []).forEach(t => {
            const i = llista.findIndex(s => s && t && s.stationuuid === t.id);
            if (i > -1) llista.splice(i, 1);
        });
        (pendents.afegir || []).forEach(a => {
            if (a && a.tipus === 's') return;             // les cançons tenen les seves preferides
            const st = estacioDeCotxe(a, []);
            if (!st || llista.length >= max || llista.some(s => s && s.stationuuid === st.stationuuid)) return;
            llista.push(st);
        });
        return llista;
    }

    const Altaveus = {
        crea, AltaveuError, decideixEstat, potReenganxar, selectorPerNavegador,
        dadesNotificacio, dadesNotificacioDJ, volumPerTecla, accioBotoMedia, accioBotoDJ,
        emissoraCotxe, cancoCotxe, musicaCotxe, podcastCotxe, podcastsCotxe, baixadaCotxe, estacioDeCotxe, aplicaPendentsCotxe,
        parseDescripcio, parseTopologia, variantsUri, didl, escapaXml, desescapa, hmsASegons, segonsAHms
    };

    root.Altaveus = Altaveus;
    if (typeof module === 'object' && module.exports) module.exports = Altaveus;
})(typeof globalThis !== 'undefined' ? globalThis : this);
