/**
 * HTTP REST + Range Audio Streaming + WebSocket server for tracks-engine.
 * Zero external dependencies, CORS-enabled (so radio's Web Audio equalizer works),
 * protected with constant-time Bearer / ?token= auth.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { WsHub } from './ws.mjs';
import { fetchPublicMusicLink } from './spotify.mjs';
import { llegeixPagina, ErrorPagina } from './pagina.mjs';
import * as carpetes from './carpetes.mjs';
import { creaEmissora } from './emissora.mjs';
import { creaMuda } from './muda.mjs';

function timingSafeEqualStr(a, b) {
    const ba = Buffer.from(String(a || ''), 'utf8');
    const bb = Buffer.from(String(b || ''), 'utf8');
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
}

function setCors(res, req) {
    const origin = req.headers.origin || '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
}

function isLoopbackRemote(req) {
    const addr = String(req.socket?.remoteAddress || '');
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function isTrustedLoopbackOrigin(origin) {
    if (!origin) return false;
    return origin === 'https://mr-d0nut.github.io'
        || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
}

function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
    return new Promise((resolve, reject) => {
        let total = 0;
        const chunks = [];
        req.on('data', c => {
            total += c.length;
            if (total > maxBytes) {
                reject(new Error('Body too large'));
                req.destroy();
                return;
            }
            chunks.push(c);
        });
        req.on('end', () => {
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw ? JSON.parse(raw) : {});
            } catch {
                reject(new Error('Invalid JSON'));
            }
        });
        req.on('error', reject);
    });
}

function extractToken(req, url) {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
    return url.searchParams.get('token') || '';
}

function streamGrowingFile(req, res, info) {
    // Progressive live stream while Soulseek download is still writing to disk.
    // Waits patiently if file is not created yet (connecting/queued/fallback),
    // follows path changes on peer fallback, and tails newly appended bytes
    // until download completes/stops so playback never hits a premature EOF.
    const mime = (info.getMime ? info.getMime() : info.mime) || 'audio/mpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Accept-Ranges', 'none');
    res.writeHead(200);

    let currentPath = info.getPath ? info.getPath() : info.path;
    let pos = 0;
    let closed = false;
    let reading = false;
    let idleSince = Date.now();
    let timer = null;

    const cleanup = () => {
        closed = true;
        if (timer) { clearInterval(timer); timer = null; }
    };
    const finish = () => {
        if (closed) return;
        cleanup();
        res.end();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);

    const pump = () => {
        if (closed || reading) return;
        const latestPath = info.getPath ? info.getPath() : info.path;
        if (latestPath !== currentPath) {
            currentPath = latestPath;
            pos = 0;
            idleSince = Date.now();
        }
        let size = 0;
        let exists = false;
        try {
            if (currentPath && fs.existsSync(currentPath)) {
                size = fs.statSync(currentPath).size;
                exists = true;
            }
        } catch {}
        if (exists && size > pos) {
            idleSince = Date.now();
            reading = true;
            const rs = fs.createReadStream(currentPath, { start: pos, end: size - 1 });
            pos = size;
            rs.on('data', chunk => {
                if (!closed) res.write(chunk);
            });
            rs.on('error', () => { reading = false; finish(); });
            rs.on('end', () => {
                reading = false;
                if (closed) return;
                const st = info.getState ? info.getState() : 'completed';
                if (st === 'completed' || st === 'failed' || st === 'cancelled') {
                    let latest = pos;
                    try { latest = fs.statSync(currentPath).size; } catch {}
                    if (latest > pos) pump();
                    else finish();
                }
            });
            return;
        }
        const st = info.getState ? info.getState() : 'completed';
        if (st === 'completed' || st === 'failed' || st === 'cancelled') {
            return finish();
        }
        if (Date.now() - idleSince > 20_000) {
            return finish();
        }
    };

    pump();
    timer = setInterval(pump, 150);
}

/** Si el fitxer desapareix o no es deixa llegir, es talla la resposta i prou. */
const aboca = (rs, res) => { rs.on('error', () => res.destroy()).pipe(res); };

function serveAudioStream(req, res, info) {
    if (info.inProgress) {
        return streamGrowingFile(req, res, info);
    }
    const stat = fs.statSync(info.path);
    const total = stat.size;
    const range = req.headers.range;

    res.setHeader('Content-Type', info.mime || 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');

    if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!m) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` });
            return res.end();
        }
        const start = m[1] ? Number(m[1]) : 0;
        const availableEnd = Math.max(0, stat.size - 1);
        const end = m[2] ? Math.min(Number(m[2]), availableEnd) : availableEnd;
        if (start > end || start >= stat.size) {
            res.writeHead(416, { 'Content-Range': `bytes */${total}` });
            return res.end();
        }
        res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': end - start + 1,
        });
        aboca(fs.createReadStream(info.path, { start, end }), res);
        return;
    }

    res.writeHead(200, { 'Content-Length': stat.size });
    aboca(fs.createReadStream(info.path), res);
}

const STATIC_MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.css': 'text/css',
    '.m3u': 'audio/x-mpegurl',
};

export function createTracksServer({ engine, store, staticDir = null, triaCarpeta, pc = null }) {
    const ws = new WsHub();
    const emissora = creaEmissora();
    const muda = creaMuda({ store, engine, onFet: () => ws.broadcast('library', store.getLibrary()), ...(triaCarpeta && { tria: triaCarpeta }) });
    // El tauler s'obre en aquest ordinador: només per a qui hi és al davant
    const potMudar = req => isLoopbackRemote(req) && Boolean(triaCarpeta || ['darwin', 'win32'].includes(process.platform));

    const forwardEvents = [
        'status', 'search_started', 'search_results', 'download',
        'upload', 'library', 'room_list', 'room_joined', 'room_left',
        'room_message', 'pm', 'friend',
    ];
    for (const ev of forwardEvents) {
        engine.on(ev, data => ws.broadcast(ev, data));
    }

    const isAuthorized = (req, url) => {
        const expected = store.data.apiToken;
        if (!expected) return true;
        const provided = extractToken(req, url);
        if (provided && timingSafeEqualStr(provided, expected)) return true;
        // Seamless zero-token pairing on the local machine from the official Radio app origin
        if (isLoopbackRemote(req) && isTrustedLoopbackOrigin(req.headers.origin)) return true;
        return false;
    };

    const server = http.createServer(async (req, res) => {
        setCors(res, req);
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            return res.end();
        }
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const pathname = decodeURIComponent(url.pathname);

        // Public health probe
        if (pathname === '/health' && req.method === 'GET') {
            return sendJson(res, 200, { ok: true, service: 'tracks-engine', status: engine.status, emissora: true });
        }

        // Automatic loopback pairing for the official web app (no manual token copy-paste!)
        if (pathname === '/api/bootstrap' && req.method === 'GET') {
            if (isLoopbackRemote(req) && isTrustedLoopbackOrigin(req.headers.origin)) {
                return sendJson(res, 200, { ok: true, token: store.data.apiToken });
            }
            return sendJson(res, 403, { error: 'Forbidden origin' });
        }

        // API routes require token auth
        if (pathname.startsWith('/api/')) {
            if (!isAuthorized(req, url)) {
                return sendJson(res, 401, { error: 'Unauthorized: invalid or missing API token' });
            }
            try {
                // Status & Config
                if (pathname === '/api/status' && req.method === 'GET') {
                    return sendJson(res, 200, engine.getStatus());
                }
                if (pathname === '/api/config' && req.method === 'GET') {
                    return sendJson(res, 200, { ...store.publicConfig(), muda: potMudar(req), noms: true, esborra: true, ordenada: Boolean(store.data.ordenada) });
                }
                if (pathname === '/api/config' && req.method === 'PUT') {
                    const body = await readJsonBody(req);
                    const updated = store.saveConfig(body);
                    if (body.sharedDirs) engine.rescanShares();
                    return sendJson(res, 200, { ...updated, muda: potMudar(req), noms: true, esborra: true, ordenada: Boolean(store.data.ordenada) });
                }

                // L'app per a Windows, quan n'arriba una de nova: que aquesta plegui. Només des del mateix ordinador
                if (pathname === '/api/plega' && req.method === 'POST' && pc) {
                    if (!isLoopbackRemote(req)) return sendJson(res, 403, { error: 'Local only' });
                    res.on('finish', () => pc.plega());
                    return sendJson(res, 200, { ok: true, versio: pc.versio });
                }

                // Connection
                if (pathname === '/api/connect' && req.method === 'POST') {
                    const status = await engine.connect();
                    return sendJson(res, 200, status);
                }
                if (pathname === '/api/disconnect' && req.method === 'POST') {
                    engine.disconnect();
                    return sendJson(res, 200, engine.getStatus());
                }
                if (pathname === '/api/shares/rescan' && req.method === 'POST') {
                    return sendJson(res, 200, engine.rescanShares());
                }
                if (pathname === '/api/shares/add-music' && req.method === 'POST') {
                    const musicDir = path.join(os.homedir(), 'Music');
                    const cur = Array.isArray(store.data.sharedDirs) ? store.data.sharedDirs : [];
                    const next = cur.includes(musicDir) ? cur : [...cur, musicDir];
                    store.saveConfig({ sharedDirs: next });
                    const stats = engine.rescanShares();
                    return sendJson(res, 200, { ...stats, sharedDirs: next });
                }

                // Public playlist / album / track link importer (Spotify, Bandcamp, MusicBrainz, YouTube, SoundCloud)
                if ((pathname === '/api/spotify/parse' || pathname === '/api/link/parse') && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    const list = await fetchPublicMusicLink(body.url);
                    return sendJson(res, 200, list);
                }

                // Una pàgina qualsevol, perquè la web hi busqui cançons
                if (pathname === '/api/pagina' && req.method === 'POST') {
                    const { url } = await readJsonBody(req);
                    try { return sendJson(res, 200, await llegeixPagina(url)); } catch (e) {
                        if (!(e instanceof ErrorPagina)) throw e;
                        return sendJson(res, 422, { error: 'pagina-' + e.codi });
                    }
                }

                // Search
                if (pathname === '/api/search' && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    return sendJson(res, 200, engine.startSearch(body.query, { wishlist: Boolean(body.wishlist) }));
                }
                if (pathname === '/api/searches' && req.method === 'GET') {
                    return sendJson(res, 200, { searches: engine.listSearches() });
                }
                const searchMatch = /^\/api\/search\/(\d+)$/.exec(pathname);
                if (searchMatch && req.method === 'GET') {
                    const results = engine.getSearchResults(searchMatch[1], {
                        query: url.searchParams.get('q') || '',
                        audioOnly: url.searchParams.get('audioOnly') !== '0',
                        format: url.searchParams.get('format') || 'all',
                        minBitrate: url.searchParams.get('minBitrate') || 0,
                        maxBitrate: url.searchParams.get('maxBitrate') || 0,
                        freeSlotOnly: url.searchParams.get('freeSlotOnly') === '1',
                        limit: url.searchParams.get('limit') || 120,
                    });
                    if (!results) return sendJson(res, 404, { error: 'Search not found' });
                    return sendJson(res, 200, results);
                }

                // Browse & User Info
                const browseMatch = /^\/api\/browse\/([^/]+)$/.exec(pathname);
                if (browseMatch && req.method === 'GET') {
                    const dirs = await engine.browseUser(browseMatch[1]);
                    return sendJson(res, 200, { username: browseMatch[1], dirs });
                }
                const folderMatch = /^\/api\/folder\/([^/]+)$/.exec(pathname);
                if (folderMatch && req.method === 'GET') {
                    const dir = url.searchParams.get('dir') || '';
                    if (!dir) return sendJson(res, 400, { error: 'dir required' });
                    return sendJson(res, 200, { username: folderMatch[1], dir, files: await engine.browseFolder(folderMatch[1], dir) });
                }
                const infoMatch = /^\/api\/user\/([^/]+)\/info$/.exec(pathname);
                if (infoMatch && req.method === 'GET') {
                    const info = await engine.getUserInfo(infoMatch[1]);
                    return sendJson(res, 200, info);
                }

                // Downloads & Uploads
                if (pathname === '/api/downloads' && req.method === 'GET') {
                    return sendJson(res, 200, { downloads: engine.listDownloads() });
                }
                if (pathname === '/api/downloads' && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    if (!body.username || !body.filename) {
                        return sendJson(res, 400, { error: 'username and filename are required' });
                    }
                    return sendJson(res, 201, engine.enqueueDownload(body));
                }
                const dlCancelMatch = /^\/api\/downloads\/([^/]+)$/.exec(pathname);
                if (dlCancelMatch && req.method === 'DELETE') {
                    const resDl = engine.cancelDownload(dlCancelMatch[1]);
                    return resDl ? sendJson(res, 200, resDl) : sendJson(res, 404, { error: 'Download not found' });
                }
                const dlRetryMatch = /^\/api\/downloads\/([^/]+)\/retry$/.exec(pathname);
                if (dlRetryMatch && req.method === 'POST') {
                    const resDl = engine.retryDownload(dlRetryMatch[1]);
                    return resDl ? sendJson(res, 200, resDl) : sendJson(res, 404, { error: 'Download not found' });
                }
                if (pathname === '/api/uploads' && req.method === 'GET') {
                    return sendJson(res, 200, { uploads: engine.listUploads() });
                }

                // Library & Audio Streaming (Range + CORS)
                if (pathname === '/api/library' && req.method === 'GET') {
                    return sendJson(res, 200, { items: store.getLibrary() });
                }
                // Les llistes, les mateixes a l'app i a cada navegador (llistes-comunes.js diu com s'ajunten)
                if (pathname === '/api/llistes' && req.method === 'GET') {
                    return sendJson(res, 200, store.getLlistes());
                }
                if (pathname === '/api/llistes' && req.method === 'PUT') {
                    const body = await readJsonBody(req, 32 * 1024 * 1024);
                    const desat = store.saveLlistes(body.llistes, body.base);
                    if (!desat) return sendJson(res, 200, { ...store.getLlistes(), conflicte: true });
                    ws.broadcast('llistes', { rev: desat.rev });
                    if (store.data.ordenada) muda.ordena();
                    return sendJson(res, 200, { rev: desat.rev });
                }
                // El nom d'una cançó a la Biblioteca, també al seu arxiu
                if (pathname === '/api/library/noms' && req.method === 'POST') {
                    const { noms } = await readJsonBody(req, 8 * 1024 * 1024), nous = store.posaNoms(noms);
                    if (nous) { ws.broadcast('library', store.getLibrary()); muda.ordena(50); }
                    return sendJson(res, 200, { nous });
                }
                // Una llista sencera, amb els arxius. D'un en un, cada cançó feia desar i repassar tota la Biblioteca, i avisar-ne
                if (pathname === '/api/library/esborra' && req.method === 'POST') {
                    const { ids } = await readJsonBody(req);
                    if (!Array.isArray(ids)) return sendJson(res, 400, { error: 'ids is required' });
                    const tretes = store.removeLibraryItems(ids);
                    for (const x of tretes) if (x.localPath) await fs.promises.unlink(x.localPath).catch(() => {});
                    if (tretes.length) ws.broadcast('library', store.getLibrary());
                    return sendJson(res, 200, { ids: tretes.map(x => x.id) });
                }
                const libDelMatch = /^\/api\/library\/([^/]+)$/.exec(pathname);
                if (libDelMatch && req.method === 'DELETE') {
                    const removed = store.removeLibraryItem(libDelMatch[1]);
                    if (!removed) return sendJson(res, 404, { error: 'Item not found' });
                    if (url.searchParams.get('deleteFile') === '1' && removed.localPath) {
                        try { fs.unlinkSync(removed.localPath); } catch {}
                    }
                    ws.broadcast('library', store.getLibrary());
                    return sendJson(res, 200, { removed });
                }
                const streamMatch = /^\/api\/stream\/([^/]+)$/.exec(pathname);
                if (streamMatch && req.method === 'GET') {
                    const info = engine.getStreamInfo(streamMatch[1]);
                    if (!info) return sendJson(res, 404, { error: 'Audio file not ready' });
                    return serveAudioStream(req, res, info);
                }

                // El DJ per AirPlay: només des del mateix ordinador
                if (pathname === '/api/emissora' && (req.method === 'POST' || req.method === 'GET')) {
                    if (!isLoopbackRemote(req)) return sendJson(res, 403, { error: 'Local only' });
                    if (req.method === 'GET') return emissora.escolta(res);
                    const trossos = [];
                    let mida = 0;
                    for await (const t of req) {
                        if ((mida += t.length) > 1024 * 1024) return sendJson(res, 413, { error: 'Too large' });
                        trossos.push(t);
                    }
                    if (mida) emissora.rep(Buffer.concat(trossos));
                    res.writeHead(204);
                    return res.end();
                }

                // Les carpetes de cançons de l'app per a Mac: només des del mateix ordinador, i només les triades
                if ((pathname === '/api/carpeta' || pathname === '/api/carpeta/fitxer') && req.method === 'GET') {
                    const dir = url.searchParams.get('dir') || '';
                    if (!isLoopbackRemote(req) || !carpetes.esTriada(store.dataDir, dir)) return sendJson(res, 403, { error: 'Folder not chosen' });
                    if (pathname === '/api/carpeta') return sendJson(res, 200, { cancons: await carpetes.cancons(dir) });
                    const f = carpetes.fitxer(dir, url.searchParams.get('cami') || '');
                    return f ? serveAudioStream(req, res, f) : sendJson(res, 404, { error: 'Audio file not found' });
                }

                // Portar la Biblioteca a una altra carpeta: se n'obre el tauler i es va preguntant com va
                if (pathname === '/api/muda' && (req.method === 'POST' || req.method === 'GET')) {
                    if (!potMudar(req)) return sendJson(res, 403, { error: 'Local only' });
                    if (req.method === 'GET') return sendJson(res, 200, muda.estat());
                    const { lang, noms } = await readJsonBody(req, 8 * 1024 * 1024);
                    return sendJson(res, 200, muda.tria(lang, noms));
                }

                // Rooms / Chat / PM
                if (pathname === '/api/rooms' && req.method === 'GET') {
                    engine.requestRoomList();
                    return sendJson(res, 200, {
                        joined: [...engine.rooms.values()].map(r => ({
                            name: r.name,
                            userCount: r.users.size,
                            messages: r.messages.slice(-50),
                        })),
                        available: engine.roomList,
                    });
                }
                const roomJoinMatch = /^\/api\/rooms\/([^/]+)\/join$/.exec(pathname);
                if (roomJoinMatch && req.method === 'POST') {
                    engine.joinRoom(roomJoinMatch[1]);
                    return sendJson(res, 200, { ok: true });
                }
                const roomLeaveMatch = /^\/api\/rooms\/([^/]+)\/leave$/.exec(pathname);
                if (roomLeaveMatch && req.method === 'POST') {
                    engine.leaveRoom(roomLeaveMatch[1]);
                    return sendJson(res, 200, { ok: true });
                }
                const roomMsgMatch = /^\/api\/rooms\/([^/]+)\/messages$/.exec(pathname);
                if (roomMsgMatch && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    engine.sayInRoom(roomMsgMatch[1], body.message);
                    return sendJson(res, 200, { ok: true });
                }
                if (pathname === '/api/pm' && req.method === 'GET') {
                    const threads = [...engine.privateMessages.entries()].map(([user, msgs]) => ({ username: user, messages: msgs }));
                    return sendJson(res, 200, { threads });
                }
                if (pathname === '/api/pm' && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    const entry = engine.sendPrivateMessage(body.username, body.message);
                    return entry ? sendJson(res, 201, entry) : sendJson(res, 400, { error: 'username and message required' });
                }

                // Friends
                if (pathname === '/api/friends' && req.method === 'GET') {
                    return sendJson(res, 200, {
                        friends: store.data.friends.map(u => engine.friends.get(u) || { username: u, status: 0 }),
                    });
                }
                if (pathname === '/api/friends' && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    if (!body.username) return sendJson(res, 400, { error: 'username required' });
                    engine.watchFriend(body.username);
                    return sendJson(res, 201, { friends: store.data.friends });
                }
                const friendDelMatch = /^\/api\/friends\/([^/]+)$/.exec(pathname);
                if (friendDelMatch && req.method === 'DELETE') {
                    engine.removeFriend(friendDelMatch[1]);
                    return sendJson(res, 200, { friends: store.data.friends });
                }

                // Wishlist
                if (pathname === '/api/wishlist' && req.method === 'GET') {
                    return sendJson(res, 200, { wishlist: store.data.wishlist });
                }
                if (pathname === '/api/wishlist' && req.method === 'POST') {
                    const body = await readJsonBody(req);
                    return sendJson(res, 201, { wishlist: engine.addWishlist(body.query) });
                }
                if (pathname === '/api/wishlist' && req.method === 'DELETE') {
                    const body = await readJsonBody(req);
                    return sendJson(res, 200, { wishlist: engine.removeWishlist(body.query) });
                }

                return sendJson(res, 404, { error: 'API route not found' });
            } catch (err) {
                return sendJson(res, 500, { error: err.message || String(err) });
            }
        }

        // Optional static serving of radio app
        if (staticDir) {
            const root = path.resolve(staticDir);
            const target = path.normalize(path.join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname));
            const rel = path.relative(root, target);
            const escapes = rel.startsWith('..') || path.isAbsolute(rel);
            const touchesHidden = rel.split(path.sep).some(p => p.startsWith('.') && p.length > 1);
            if (escapes || touchesHidden) {
                res.writeHead(403);
                return res.end();
            }
            if (fs.existsSync(target) && fs.statSync(target).isFile()) {
                const ext = path.extname(target);
                res.writeHead(200, {
                    'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
                    'Cache-Control': 'no-store',
                });
                // When tracks-engine serves Ràdio directly (same origin), inject the
                // local API token so the user never has to copy-paste URLs or tokens.
                if (ext === '.html' && path.basename(target) === 'index.html') {
                    let page = fs.readFileSync(target, 'utf8');
                    // El token, només a qui ve per IP o localhost: un domini forà que
                    // apunti aquí (DNS rebinding) no se'l pot endur.
                    const propi = /^(localhost|\d+\.\d+\.\d+\.\d+|\[[\da-f:]+\])(:\d+)?$/i.test(req.headers.host || '');
                    const boot = JSON.stringify({ sameOrigin: true, token: propi ? store.data.apiToken : '' })
                        .replace(/</g, '\\u003c');
                    // A Windows la finestra és del navegador: aquest fil diu al motor que encara és oberta (pc/motor.mjs)
                    const viva = pc && propi ? `window.__RADIO_PC__=${JSON.stringify({ versio: pc.versio })};(function v(){var w=new WebSocket('ws://'+location.host+'/ws?token='+encodeURIComponent(__TRACKS_BOOTSTRAP__.token));w.onclose=function(){setTimeout(v,3000)}})();` : '';
                    const tag = `<script>window.__TRACKS_BOOTSTRAP__=${boot};${viva}</script></head>`;
                    page = page.includes('</head>') ? page.replace('</head>', tag) : `${tag}${page}`;
                    return res.end(page);
                }
                return aboca(fs.createReadStream(target), res);
            }
        }

        res.writeHead(404);
        res.end('Not found');
    });

    server.on('upgrade', (req, socket, head) => {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        if (url.pathname !== '/ws' || !isAuthorized(req, url)) {
            socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
            socket.destroy();
            return;
        }
        ws.handleUpgrade(req, socket, head);
    });

    return {
        server,
        ws,
        muda,
        close: () => new Promise(resolve => {
            ws.closeAll();
            server.close(() => resolve());
            if (server.closeAllConnections) server.closeAllConnections();
        }),
    };
}
