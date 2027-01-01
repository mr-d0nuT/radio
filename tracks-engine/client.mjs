/**
 * Clean-room Soulseek TCP Client Engine (zero external dependencies).
 * Handles:
 *  - Server TCP session (login, keepalive, peer address lookup, indirect connect)
 *  - Incoming TCP listener for PeerInit (P / F / D) & PierceFirewall handshakes
 *  - Searches (live token results, smart ranking, wishlist scheduler)
 *  - Peer browsing (SharesReply), User Info, Folder grabbing
 *  - Downloads with resume offsets, progress events, partial streaming, and auto-fallback
 *  - Uploads from configured ShareIndex (respecting maxUploadSlots)
 *  - Chat rooms, private messages, friends online status & stats
 */
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
    FrameDecoder,
    ByteReader,
    encodeLogin,
    encodeSetWaitPort,
    encodeGetPeerAddress,
    encodeWatchUser,
    encodeGetUserStatus,
    encodeGetUserStats,
    encodeSetStatus,
    encodeSharedFoldersFiles,
    encodeFileSearch,
    encodeWishlistSearch,
    encodeConnectToPeer,
    encodeCantConnectToPeer,
    encodeJoinRoom,
    encodeLeaveRoom,
    encodeSayInRoom,
    encodeMessageUser,
    encodeMessageAcked,
    encodeRoomList,
    encodePing,
    encodeHaveNoParent,
    encodeAcceptChildren,
    encodeBranchLevel,
    encodeBranchRoot,
    encodePeerInit,
    encodePierceFirewall,
    encodeSharesRequest,
    encodeSharesReply,
    encodeFileSearchResponse,
    encodeUserInfoRequest,
    encodeFolderContentsRequest,
    encodeUserInfoReply,
    encodeTransferRequest,
    encodeTransferReply,
    encodeQueueUpload,
    encodePlaceInQueue,
    encodePlaceInQueueRequest,
    encodeUploadDenied,
    encodeUploadFailed,
    encodeTransferTicket,
    encodeTransferOffset,
    decodeServerMessage,
    decodePeerInit,
    decodePeerMessage,
    decodeDistributedMessage,
    decodeTransferOffset,
    splitVirtualPath,
    TRANSFER_DIR,
    USER_STATUS,
} from './protocol.mjs';
import { groupAndRankResults, nextFallbackPeer, mimeForFile, isAudioFile, scoreResult } from './ranking.mjs';
import { ShareIndex } from './shares.mjs';
import { cercaFontsObertes, esUrlAudioSegura } from './fonts.mjs';

function isLoopbackHost(host) {
    const h = String(host || '').trim().toLowerCase();
    return h === '127.0.0.1' || h === 'localhost' || h === '::1';
}

function safeFileName(name) {
    return String(name || 'track.bin')
        .replace(/[/\\?%*:|"<>]/g, '_')
        .replace(/^\.+/, '_')
        .slice(0, 200);
}

function makeId(seed) {
    return crypto.createHash('sha1').update(`${seed}:${Date.now()}:${Math.random()}`).digest('hex').slice(0, 16);
}

function ensureUniquePath(baseDir, desiredName) {
    const resolvedDir = path.resolve(baseDir);
    fs.mkdirSync(resolvedDir, { recursive: true });
    const safe = safeFileName(desiredName);
    const ext = path.extname(safe);
    const stem = path.basename(safe, ext);
    let candidate = path.join(resolvedDir, safe);
    let i = 1;
    while (fs.existsSync(candidate) && i < 1000) {
        candidate = path.join(resolvedDir, `${stem} (${i})${ext}`);
        i++;
    }
    if (!candidate.startsWith(resolvedDir + path.sep)) {
        throw new Error('Invalid destination path');
    }
    return candidate;
}

export class TracksEngine extends EventEmitter {
    constructor(store, opts = {}) {
        super();
        this.store = store;
        this.shares = new ShareIndex(store.data.sharedDirs);
        this.fetchImpl = opts.fetchImpl || globalThis.fetch;
        this.allowLoopbackHttp = Boolean(opts.allowLoopbackHttp);
        this.openSources = opts.openSources; // undefined = auto (on except loopback mock server), true/false = explicit
        this.httpUrlsByKey = new Map();      // `${username}\0${filename}` -> https URL
        this.parentSocket = null;
        this.connectingParent = false;

        this.status = 'disconnected'; // disconnected | connecting | connected | error
        this.lastError = null;
        this.serverGreeting = '';
        this.publicIp = null;
        this.serverSocket = null;
        this.serverDecoder = new FrameDecoder();
        this.listener = null;
        this.listenPort = 0;
        this.pingTimer = null;
        this.wishlistTimer = null;
        this.haEntrat = false;               // ha estat mai a dins: si no, una baixada que falla no espera res
        this.darrerServidor = 0;             // quan ha dit alguna cosa el servidor
        this.comprova = null;                // s'està mirant si el servidor encara hi és

        this.tokenCounter = Math.floor(Math.random() * 0x0fffffff) + 1000;
        this.peerAddrs = new Map();          // username -> { ip, port, ts }
        this.pendingAddr = new Map();        // username -> [{ resolve, reject, timer }]
        this.peerSockets = new Map();        // username -> net.Socket ('P')
        this.obrint = new Map();             // username -> la connexió 'P' que s'hi està obrint
        this.pendingPierce = new Map();      // token -> { username, connType, resolve, reject, timer }
        this.pendingConnects = new Map();    // username -> [{ resolve, reject, timer }]

        this.searches = new Map();           // token -> { token, query, createdAt, results: [], wishlist?: boolean }
        this.browseWaiters = new Map();      // username -> [{ resolve, reject, timer }]
        this.folderWaiters = new Map();      // token -> { username, folder, resolve, timer }
        this.infoWaiters = new Map();        // username -> [{ resolve, reject, timer }]

        this.downloads = new Map();          // id -> DownloadEntry
        this.downloadsByToken = new Map();   // transferToken -> id
        this.uploads = new Map();            // id -> UploadEntry
        this.uploadQueue = [];               // { username, filename, addedAt }
        this.shareDeniedPeers = new Map();   // username -> timestamp (peers rejecting us for 0 shares/leech)

        this.roomList = [];                  // [{ name, users }]
        this.rooms = new Map();              // roomName -> { name, users: Map<username,status>, messages: [] }
        this.privateMessages = new Map();    // username -> [{ id, from, to, text, timestamp, outgoing }]
        this.friends = new Map();            // username -> { username, status, avgSpeed, files, dirs, country }
    }

    nextToken() {
        this.tokenCounter = (this.tokenCounter + 1) & 0x7fffffff;
        if (this.tokenCounter < 1000) this.tokenCounter = 1000;
        return this.tokenCounter;
    }

    emitState(event, payload) {
        this.emit(event, payload);
    }

    getStatus() {
        return {
            status: this.status,
            lastError: this.lastError,
            username: this.store.data.username,
            serverHost: this.store.data.serverHost,
            serverPort: this.store.data.serverPort,
            listenPort: this.listenPort,
            publicIp: this.publicIp,
            greeting: this.serverGreeting,
            sharedFolders: this.shares.totalFolders,
            sharedFiles: this.shares.totalFiles,
            activeDownloads: [...this.downloads.values()].filter(d => d.state === 'downloading').length,
            activeUploads: [...this.uploads.values()].filter(u => u.state === 'uploading').length,
            joinedRooms: [...this.rooms.keys()],
        };
    }

    rescanShares() {
        this.shares.setDirs(this.store.data.sharedDirs);
        const stats = this.shares.scan();
        if (this.isConnected()) {
            this._sendServer(encodeSharedFoldersFiles(stats.folders, stats.files));
        }
        this.emitState('status', this.getStatus());
        return stats;
    }

    isConnected() {
        return this.status === 'connected' && this.serverSocket && !this.serverSocket.destroyed;
    }

    // ---------- Connection Lifecycle ----------

    async startListener() {
        if (this.listener) return this.listenPort;
        const desired = Number(this.store.data.listenPort) || 0;
        const tryBind = (port) => new Promise((resolve, reject) => {
            const srv = net.createServer(sock => this._handleIncomingSocket(sock));
            srv.once('error', err => reject(err));
            srv.listen(port, '0.0.0.0', () => {
                this.listener = srv;
                this.listenPort = srv.address().port;
                resolve(this.listenPort);
            });
        });
        try {
            return await tryBind(desired);
        } catch {
            return await tryBind(0);
        }
    }

    async connect() {
        const { serverHost, serverPort, username, password } = this.store.data;
        if (!username || !password) {
            this.status = 'error';
            this.lastError = 'MISSING_CREDENTIALS';
            this.emitState('status', this.getStatus());
            throw new Error('Soulseek username and password are required');
        }
        this.disconnect();
        this.shares.setDirs(this.store.data.sharedDirs);
        this.shares.scan();
        await this.startListener();

        this.status = 'connecting';
        this.lastError = null;
        this.serverDecoder = new FrameDecoder();
        this.emitState('status', this.getStatus());

        return new Promise((resolve, reject) => {
            let settled = false;
            const fail = (err) => {
                if (settled) return;
                settled = true;
                this.status = 'error';
                this.lastError = err.message || String(err);
                this.emitState('status', this.getStatus());
                reject(err);
            };

            // Només canviem de port abans d'enviar el nom i la clau.
            const obre = port => {
                const sock = net.createConnection({ host: serverHost, port });
                let iniciada = false, substituida = false;
                this.serverSocket = sock;
                sock.setTimeout(15000);

                sock.once('timeout', () => {
                    sock.destroy(Object.assign(new Error('Connection timeout'), { code: 'ETIMEDOUT' }));
                });

                sock.once('connect', () => {
                    iniciada = true;
                    sock.write(encodeLogin(username, password));
                });

                sock.on('data', chunk => {
                    if (this.serverSocket !== sock) return;
                    this.darrerServidor = Date.now();
                    let frames;
                    try {
                        frames = this.serverDecoder.push(chunk);
                    } catch (err) {
                        sock.destroy();
                        fail(err);
                        return;
                    }
                    for (const frame of frames) try {
                        const msg = decodeServerMessage(frame);
                        if (msg.type === 'LOGIN' && !settled) {
                            settled = true;
                            if (msg.success) {
                                sock.setTimeout(0);
                                this.status = 'connected';
                                this.serverGreeting = msg.greeting || '';
                                this.publicIp = msg.ip || null;
                                this._onLoggedIn();
                                resolve(this.getStatus());
                            } else {
                                this.status = 'error';
                                this.lastError = msg.reason || 'LOGIN_FAILED';
                                this.emitState('status', this.getStatus());
                                sock.destroy();
                                reject(new Error(this.lastError));
                            }
                        } else {
                            this._handleServerMessage(msg);
                        }
                    } catch (err) {
                        // Un missatge que no s'entén se salta: sense això, es tancava el motor sencer
                        if (!settled) { sock.destroy(); fail(err); return; }
                    }
                });

                sock.on('error', err => {
                    if (this.serverSocket !== sock) return;
                    if (!iniciada && !settled && serverHost === 'server.slsknet.org' && port === 2242
                        && ['ECONNREFUSED', 'ETIMEDOUT'].includes(err.code)) { substituida = true; return obre(2416); }
                    fail(err);
                });
                sock.on('close', () => {
                    if (this.serverSocket !== sock) {
                        if (!settled && !substituida) reject(new Error('Connection closed'));
                        return;
                    }
                    fail(new Error('Connection closed'));
                    if (this.serverSocket === sock) {
                        this.serverSocket = null;
                        this._clearTimers();
                        if (this.status !== 'error') {
                            this.status = 'disconnected';
                            this.emitState('status', this.getStatus());
                        }
                        this._aparca();
                    }
                });
            };
            obre(Number(serverPort));
        });
    }

    disconnect() {
        this._clearTimers();
        if (this.parentSocket) {
            try { this.parentSocket.destroy(); } catch {}
            this.parentSocket = null;
        }
        this.connectingParent = false;
        if (this.serverSocket) {
            try { this.serverSocket.destroy(); } catch {}
            this.serverSocket = null;
        }
        for (const s of this.peerSockets.values()) {
            try { s.destroy(); } catch {}
        }
        this.peerSockets.clear();
        this.obrint.clear();
        for (const [, waiter] of this.pendingPierce) {
            clearTimeout(waiter.timer);
            waiter.reject(new Error('Disconnected'));
        }
        this.pendingPierce.clear();
        this.status = 'disconnected';
        this.emitState('status', this.getStatus());
        this._aparca();
    }

    shutdown() {
        this.disconnect();
        if (this.listener) {
            try { this.listener.close(); } catch {}
            this.listener = null;
            this.listenPort = 0;
        }
    }

    _clearTimers() {
        if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
        if (this.wishlistTimer) { clearInterval(this.wishlistTimer); this.wishlistTimer = null; }
    }

    _sendServer(buf) {
        if (this.serverSocket && !this.serverSocket.destroyed) {
            this.serverSocket.write(buf);
            return true;
        }
        return false;
    }

    _onLoggedIn() {
        if (this.listenPort > 0) this._sendServer(encodeSetWaitPort(this.listenPort));
        this._sendServer(encodeSetStatus(USER_STATUS.ONLINE));
        this._sendServer(encodeSharedFoldersFiles(this.shares.totalFolders, this.shares.totalFiles));
        this._sendServer(encodeHaveNoParent(true));
        this._sendServer(encodeAcceptChildren(false));

        // Re-watch saved friends and re-join saved rooms
        for (const u of this.store.data.friends) this.watchFriend(u);
        for (const r of this.store.data.rooms) this.joinRoom(r);

        this.pingTimer = setInterval(() => this._sendServer(encodePing()), 60_000);
        this.wishlistTimer = setInterval(() => this._runWishlistTick(), 12 * 60_000);
        this.haEntrat = true;
        this.emitState('status', this.getStatus());
        this._continuaBaixades();
    }

    // ---------- Quan Soulseek es talla ----------
    // Sense servidor no s'arriba a ningú: si cada baixada ho anés provant, gastaria totes les fonts i acabaria fallada.
    // S'esperen, amb el tros que ja tenen, i en tornar a entrar continuen soles. Les que ja reben el fitxer ni se n'adonen:
    // van d'usuari a usuari.

    _deixaEnEspera(dl) {
        this._closeDownloadHandles(dl);
        dl.torn++;
        dl.espera = true;
        this._setDownloadState(dl, 'queued', { reason: '', queuePlace: 0, speed: 0 });
    }

    _aparca() {
        this.obrint.clear();                 // les que s'obrien ja no arribaran: en tornar, de noves
        if (!this.haEntrat) return;
        for (const dl of this.downloads.values()) {
            if (!dl.espera && !dl.url && (dl.state === 'connecting' || dl.state === 'queued')) this._deixaEnEspera(dl);
        }
    }

    _continuaBaixades() {
        let i = 0;
        for (const dl of this.downloads.values()) {
            if (!dl.espera) continue;
            const t = setTimeout(() => {           // d'una en una, que no surtin totes de cop
                if (!dl.espera || dl.state !== 'queued' || !this.isConnected()) return;
                dl.samePeerRetries = 0;
                this._kickDownload(dl);
            }, 200 * i++);
            if (t.unref) t.unref();
        }
    }

    /** És culpa de la connexió? No ho és si l'altre ha dit que no, si el disc no pot o si la web contesta un error. */
    _potSerXarxa(reason) {
        return !this._isShareBlockReason(reason) && !/ENOSPC|EDQUOT|EACCES|EPERM|EROFS|ENOENT|HTTP \d|too small|blocked|not\s*shared|denied|^queue/i.test(reason);
    }

    /**
     * Si la xarxa cau sense avisar, el servidor sembla que hi sigui. Quan fa estona que calla i una baixada falla, se li pregunta
     * alguna cosa que sempre contesta; si no diu res, la connexió és morta i es tanca.
     */
    _servidorViu() {
        if (!this.isConnected()) return Promise.resolve(false);
        if (Date.now() - this.darrerServidor < (this.silenciMs || 10_000)) return Promise.resolve(true);
        if (!this.comprova) {
            const sock = this.serverSocket, abans = this.darrerServidor;
            this._sendServer(encodeGetPeerAddress(this.store.data.username));
            this.comprova = new Promise(ok => setTimeout(() => {
                this.comprova = null;
                const viu = this.serverSocket === sock && this.darrerServidor > abans;
                if (!viu && this.serverSocket === sock) sock.destroy();
                ok(viu);
            }, this.respostaMs || 6000));
        }
        return this.comprova;
    }

    // ---------- Server Messages ----------

    _handleServerMessage(msg) {
        switch (msg.type) {
            case 'GET_PEER_ADDRESS': {
                this.peerAddrs.set(msg.username, { ip: msg.ip, port: msg.port, ts: Date.now() });
                const list = this.pendingAddr.get(msg.username) || [];
                this.pendingAddr.delete(msg.username);
                for (const w of list) {
                    clearTimeout(w.timer);
                    w.resolve({ ip: msg.ip, port: msg.port });
                }
                break;
            }
            case 'CONNECT_TO_PEER': {
                this._handleConnectToPeer(msg);
                break;
            }
            case 'CANT_CONNECT_TO_PEER': {
                const waiter = this.pendingPierce.get(msg.token);
                if (waiter) {
                    clearTimeout(waiter.timer);
                    this.pendingPierce.delete(msg.token);
                    waiter.reject(new Error(`Peer ${msg.username} unreachable`));
                }
                break;
            }
            case 'FILE_SEARCH': {
                this._handleIncomingSearch(msg.username, msg.token, msg.query);
                break;
            }
            case 'POSSIBLE_PARENTS': {
                this._connectDistributedParent(msg.parents || []);
                break;
            }
            case 'WATCH_USER': {
                if (msg.exists) {
                    const entry = {
                        username: msg.username,
                        status: msg.status,
                        avgSpeed: msg.avgSpeed,
                        files: msg.files,
                        dirs: msg.dirs,
                        country: msg.country,
                    };
                    this.friends.set(msg.username, entry);
                    this.emitState('friend', entry);
                }
                break;
            }
            case 'GET_USER_STATUS': {
                const prev = this.friends.get(msg.username) || { username: msg.username };
                const next = { ...prev, status: msg.status, privileged: msg.privileged };
                this.friends.set(msg.username, next);
                this.emitState('friend', next);
                break;
            }
            case 'GET_USER_STATS': {
                const prev = this.friends.get(msg.username) || { username: msg.username };
                const next = { ...prev, avgSpeed: msg.avgSpeed, files: msg.files, dirs: msg.dirs };
                this.friends.set(msg.username, next);
                this.emitState('friend', next);
                break;
            }
            case 'ROOM_LIST': {
                this.roomList = msg.rooms.sort((a, b) => b.users - a.users);
                this.emitState('room_list', this.roomList);
                break;
            }
            case 'JOIN_ROOM': {
                const usersMap = new Map();
                for (const u of msg.users) {
                    if (typeof u === 'string') usersMap.set(u, USER_STATUS.ONLINE);
                    else usersMap.set(u.username, u.status);
                }
                if (!this.rooms.has(msg.room)) {
                    this.rooms.set(msg.room, { name: msg.room, users: usersMap, messages: [] });
                } else {
                    this.rooms.get(msg.room).users = usersMap;
                }
                this.emitState('room_joined', { room: msg.room, users: [...usersMap.keys()] });
                break;
            }
            case 'LEAVE_ROOM': {
                this.rooms.delete(msg.room);
                this.emitState('room_left', { room: msg.room });
                break;
            }
            case 'USER_JOINED_ROOM': {
                const r = this.rooms.get(msg.room);
                if (r) r.users.set(msg.username, msg.status);
                break;
            }
            case 'USER_LEFT_ROOM': {
                const r = this.rooms.get(msg.room);
                if (r) r.users.delete(msg.username);
                break;
            }
            case 'SAY_IN_CHAT_ROOM': {
                if (this._isBlocked(msg.username)) break;
                const r = this.rooms.get(msg.room) || { name: msg.room, users: new Map(), messages: [] };
                this.rooms.set(msg.room, r);
                const entry = { username: msg.username, message: msg.message, ts: Date.now() };
                r.messages.push(entry);
                if (r.messages.length > 200) r.messages.shift();
                this.emitState('room_message', { room: msg.room, ...entry });
                break;
            }
            case 'MESSAGE_USER': {
                if (this._isBlocked(msg.username)) break;
                this._sendServer(encodeMessageAcked(msg.id));
                const list = this.privateMessages.get(msg.username) || [];
                const entry = {
                    id: msg.id,
                    from: msg.username,
                    to: this.store.data.username,
                    text: msg.message,
                    timestamp: (msg.timestamp || Math.floor(Date.now() / 1000)) * 1000,
                    outgoing: false,
                };
                list.push(entry);
                if (list.length > 200) list.shift();
                this.privateMessages.set(msg.username, list);
                this.emitState('pm', entry);
                break;
            }
            case 'RELOGGED': {
                this.status = 'error';
                this.lastError = 'RELOGGED';
                this.emitState('status', this.getStatus());
                break;
            }
            default:
                break;
        }
    }

    _isBlocked(username) {
        return (this.store.data.blockedUsers || []).some(
            u => u.toLowerCase() === String(username || '').toLowerCase()
        );
    }

    // ---------- Peer Socket Management ----------

    getPeerAddress(username, timeoutMs = 8000) {
        const cached = this.peerAddrs.get(username);
        if (cached && cached.port > 0 && Date.now() - cached.ts < 120_000) {
            return Promise.resolve(cached);
        }
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                const list = this.pendingAddr.get(username) || [];
                this.pendingAddr.set(username, list.filter(w => w.timer !== timer));
                reject(new Error(`Timeout getting address for ${username}`));
            }, timeoutMs);
            const list = this.pendingAddr.get(username) || [];
            list.push({ resolve, reject, timer });
            this.pendingAddr.set(username, list);
            this._sendServer(encodeGetPeerAddress(username));
        });
    }

    _handleIncomingSocket(sock) {
        const decoder = new FrameDecoder();
        let initialized = false;

        const onFirstData = chunk => { try { primeres(chunk); } catch { sock.destroy(); } };
        const primeres = chunk => {
            let first;
            try {
                first = decoder.popOne(chunk);
            } catch {
                sock.destroy();
                return;
            }
            if (!first) return;
            let init;
            try {
                init = decodePeerInit(first);
            } catch {
                sock.destroy();
                return;
            }
            initialized = true;
            sock.removeListener('data', onFirstData);

            if (init.type === 'PIERCE_FIREWALL') {
                const waiter = this.pendingPierce.get(init.token);
                if (!waiter) {
                    sock.destroy();
                    return;
                }
                clearTimeout(waiter.timer);
                this.pendingPierce.delete(init.token);
                if (waiter.connType === 'P') {
                    const restFrames = decoder.push(Buffer.alloc(0));
                    this._attachPeerSocket(waiter.username, sock, decoder, restFrames);
                }
                waiter.resolve({ sock, decoder, restFrames: [] });
                return;
            }
            if (init.type === 'PEER_INIT') {
                if (this._isBlocked(init.username)) {
                    sock.destroy();
                    return;
                }
                if (init.connType === 'P') {
                    const restFrames = decoder.push(Buffer.alloc(0));
                    this._attachPeerSocket(init.username, sock, decoder, restFrames);
                } else if (init.connType === 'F') {
                    this._handleIncomingFileSocket(init.username, sock, decoder.buffer);
                } else if (init.connType === 'D') {
                    const restFrames = decoder.push(Buffer.alloc(0));
                    this._attachDistributedSocket(sock, decoder, restFrames);
                } else {
                    sock.destroy();
                }
            } else {
                sock.destroy();
            }
        };

        sock.on('data', onFirstData);
        sock.on('error', () => {});
        setTimeout(() => {
            if (!initialized && !sock.destroyed) sock.destroy();
        }, 12_000).unref();
    }

    async _handleConnectToPeer(msg) {
        if (this._isBlocked(msg.username)) {
            this._sendServer(encodeCantConnectToPeer(msg.token, msg.username));
            return;
        }
        // El port el diu l'altre: si no pot ser, net.createConnection llança
        if (!(msg.port > 0 && msg.port < 65536)) {
            this._sendServer(encodeCantConnectToPeer(msg.token, msg.username));
            return;
        }
        const sock = net.createConnection({ host: msg.ip, port: msg.port });
        sock.setTimeout(10_000);
        const fail = () => {
            sock.destroy();
            this._sendServer(encodeCantConnectToPeer(msg.token, msg.username));
        };
        sock.once('timeout', fail);
        sock.once('error', fail);
        sock.once('connect', () => {
            sock.setTimeout(0);
            sock.write(encodePierceFirewall(msg.token));
            if (msg.connType === 'P') {
                this._attachPeerSocket(msg.username, sock, new FrameDecoder(), []);
            } else if (msg.connType === 'F') {
                this._handleIncomingFileSocket(msg.username, sock, Buffer.alloc(0));
            } else if (msg.connType === 'D') {
                this._attachDistributedSocket(sock, new FrameDecoder(), []);
            }
        });
    }

    async ensurePeerConnection(username, timeoutMs = 10_000) {
        const existing = this.peerSockets.get(username);
        if (existing && !existing.destroyed) return existing;
        if (!this.isConnected()) {
            throw new Error('Not connected to Soulseek server');
        }
        // Una per usuari: amb dues alhora, la segona tancava la primera i el que s'hi havia demanat es perdia
        const ja = this.obrint.get(username);
        if (ja) return ja;
        const nova = this._obrePeer(username, timeoutMs).finally(() => { if (this.obrint.get(username) === nova) this.obrint.delete(username); });
        this.obrint.set(username, nova);
        return nova;
    }

    async _obrePeer(username, timeoutMs) {
        // Try direct TCP first using server-provided address
        try {
            const addr = await this.getPeerAddress(username, 5000);
            if (addr.ip && addr.port > 0 && addr.ip !== '0.0.0.0') {
                const directSock = await this._connectDirect(username, addr.ip, addr.port, 'P', 5000);
                this._attachPeerSocket(username, directSock, new FrameDecoder(), []);
                return directSock;
            }
        } catch {
            // Fall through to indirect ConnectToPeer
        }

        // Indirect connection (PierceFirewall)
        const token = this.nextToken();
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pendingPierce.delete(token);
                reject(new Error(`Could not connect to peer ${username}`));
            }, timeoutMs);
            this.pendingPierce.set(token, {
                username,
                connType: 'P',
                resolve: ({ sock }) => resolve(sock),
                reject,
                timer,
            });
            this._sendServer(encodeConnectToPeer(token, username, 'P'));
        });
    }

    _connectDirect(username, ip, port, connType, timeoutMs = 6000) {
        return new Promise((resolve, reject) => {
            const token = this.nextToken();
            const sock = net.createConnection({ host: ip, port });
            const timer = setTimeout(() => {
                sock.destroy();
                reject(new Error(`Direct connect timeout to ${username}`));
            }, timeoutMs);
            sock.once('error', err => {
                clearTimeout(timer);
                reject(err);
            });
            sock.once('connect', () => {
                clearTimeout(timer);
                sock.write(encodePeerInit(this.store.data.username, connType, token));
                resolve(sock);
            });
        });
    }

    _attachPeerSocket(username, sock, decoder = new FrameDecoder(), initialFrames = []) {
        const prev = this.peerSockets.get(username);
        if (prev && prev !== sock && !prev.destroyed) {
            try { prev.destroy(); } catch {}
        }
        this.peerSockets.set(username, sock);

        const handleFrames = (frames) => {
            for (const f of frames) {
                let msg;
                try { msg = decodePeerMessage(f); } catch { continue; }
                try { this._handlePeerMessage(username, sock, msg); } catch { sock.destroy(); return; }
            }
        };

        if (initialFrames.length > 0) handleFrames(initialFrames);
        sock.on('data', chunk => {
            try {
                handleFrames(decoder.push(chunk));
            } catch {
                sock.destroy();
            }
        });
        sock.on('close', () => {
            if (this.peerSockets.get(username) === sock) this.peerSockets.delete(username);
        });
        sock.on('error', () => {});
    }

    _attachDistributedSocket(sock, decoder = new FrameDecoder(), initialFrames = [], isParent = false) {
        const handleFrames = (frames) => {
            for (const f of frames) {
                try {
                    const msg = decodeDistributedMessage(f);
                    if (msg.type === 'SEARCH') {
                        this._handleIncomingSearch(msg.username, msg.token, msg.query);
                    } else if (isParent && msg.type === 'BRANCH_LEVEL') {
                        this._sendServer(encodeBranchLevel((msg.level || 0) + 1));
                    } else if (isParent && msg.type === 'BRANCH_ROOT') {
                        if (msg.root) this._sendServer(encodeBranchRoot(msg.root));
                    }
                } catch {}
            }
        };
        if (initialFrames.length > 0) handleFrames(initialFrames);
        sock.on('data', chunk => {
            try { handleFrames(decoder.push(chunk)); } catch { sock.destroy(); }
        });
        if (isParent) {
            sock.on('close', () => {
                if (this.parentSocket === sock) {
                    this.parentSocket = null;
                    if (this.isConnected()) this._sendServer(encodeHaveNoParent(true));
                }
            });
        }
        sock.on('error', () => {});
    }

    async _connectDistributedParent(parents) {
        if (this.parentSocket || this.connectingParent || !Array.isArray(parents) || parents.length === 0) return;
        if (isLoopbackHost(this.store.data.serverHost)) return;
        this.connectingParent = true;
        try {
            for (const p of parents.slice(0, 5)) {
                if (!this.isConnected() || this.parentSocket) break;
                if (!p || !p.ip || !(p.port > 0 && p.port < 65536) || p.ip === '0.0.0.0') continue;
                try {
                    const sock = await this._connectDirect(p.username, p.ip, p.port, 'D', 3500);
                    if (!this.isConnected()) { sock.destroy(); break; }
                    this.parentSocket = sock;
                    this._attachDistributedSocket(sock, new FrameDecoder(), [], true);
                    this._sendServer(encodeHaveNoParent(false));
                    return;
                } catch {
                    // Try next candidate parent
                }
            }
        } finally {
            this.connectingParent = false;
        }
    }

    // ---------- Peer Messages ----------

    _handlePeerMessage(username, sock, msg) {
        switch (msg.type) {
            case 'FILE_SEARCH_RESPONSE': {
                this._onSearchResponse(msg);
                break;
            }
            case 'SHARES_REQUEST': {
                const dirs = this.shares.getSharesReplyDirs();
                sock.write(encodeSharesReply(dirs));
                break;
            }
            case 'SHARES_REPLY': {
                const waiters = this.browseWaiters.get(username) || [];
                this.browseWaiters.delete(username);
                for (const w of waiters) {
                    clearTimeout(w.timer);
                    w.resolve(msg.dirs);
                }
                break;
            }
            case 'FOLDER_CONTENTS_REPLY': {
                const w = this.folderWaiters.get(msg.token);
                if (!w || w.username !== username) break;
                this.folderWaiters.delete(msg.token);
                clearTimeout(w.timer);
                const net = x => x.replace(/\\+$/, '');
                w.resolve((msg.dirs.find(d => net(d.name) === net(w.folder)) || { files: [] }).files);
                break;
            }
            case 'USER_INFO_REQUEST': {
                const activeUploads = [...this.uploads.values()].filter(u => u.state === 'uploading').length;
                sock.write(encodeUserInfoReply({
                    description: this.store.data.description,
                    totalUploads: activeUploads,
                    queueSize: this.uploadQueue.length,
                    slotsFull: activeUploads >= this.store.data.maxUploadSlots,
                }));
                break;
            }
            case 'USER_INFO_REPLY': {
                const waiters = this.infoWaiters.get(username) || [];
                this.infoWaiters.delete(username);
                for (const w of waiters) {
                    clearTimeout(w.timer);
                    w.resolve({
                        username,
                        description: msg.description,
                        totalUploads: msg.totalUploads,
                        queueSize: msg.queueSize,
                        slotsFull: msg.slotsFull,
                    });
                }
                break;
            }
            case 'TRANSFER_REQUEST': {
                if (msg.direction === TRANSFER_DIR.UPLOAD) {
                    // Peer wants to send us a file we queued/requested
                    const dlId = this._findDownloadByPeerFile(username, msg.filename);
                    if (dlId) {
                        const dl = this.downloads.get(dlId);
                        dl.size = msg.size || dl.size;
                        dl.transferToken = msg.token;
                        this.downloadsByToken.set(msg.token, dl.id);
                        this._armConnectingWatchdog(dl);
                        this._setDownloadState(dl, 'connecting', { queuePlace: 0 });
                        sock.write(encodeTransferReply(msg.token, true));
                    } else {
                        sock.write(encodeTransferReply(msg.token, false, 'File not queued.'));
                    }
                } else {
                    // Peer wants to download one of our shared files
                    const shared = this.shares.resolveVirtual(msg.filename);
                    if (!shared) {
                        sock.write(encodeTransferReply(msg.token, false, 'File not shared.'));
                        return;
                    }
                    const activeUploads = [...this.uploads.values()].filter(u => u.state === 'uploading').length;
                    if (activeUploads >= this.store.data.maxUploadSlots) {
                        sock.write(encodeTransferReply(msg.token, false, 'Queued'));
                        return;
                    }
                    sock.write(encodeTransferReply(msg.token, true, shared.size));
                    this._startUpload(username, msg.token, shared);
                }
                break;
            }
            case 'TRANSFER_REPLY': {
                const dlId = this.downloadsByToken.get(msg.token);
                if (!dlId) return;
                const dl = this.downloads.get(dlId);
                if (!dl) return;
                if (msg.allowed) {
                    if (msg.size) dl.size = msg.size;
                    this._openDownloadStream(dl, msg.token).catch(e => this._handleDownloadFailure(dl, e.message));
                } else {
                    const reason = msg.reason || 'Denied';
                    if (/queued/i.test(reason)) {
                        this._onDownloadQueued(dl, dl.queuePlace || 0, reason);
                    } else {
                        this._handleDownloadFailure(dl, reason);
                    }
                }
                break;
            }
            case 'QUEUE_UPLOAD': {
                const shared = this.shares.resolveVirtual(msg.filename);
                if (!shared) {
                    sock.write(encodeUploadDenied(msg.filename, 'File not shared.'));
                    return;
                }
                const already = this.uploadQueue.findIndex(q => q.username === username && q.filename === msg.filename);
                if (already === -1) {
                    this.uploadQueue.push({ username, filename: msg.filename, addedAt: Date.now() });
                }
                const activeUploads = [...this.uploads.values()].filter(u => u.state === 'uploading').length;
                if (activeUploads < this.store.data.maxUploadSlots) {
                    this._processUploadQueue();
                } else {
                    const pos = this.uploadQueue.findIndex(q => q.username === username && q.filename === msg.filename) + 1;
                    sock.write(encodePlaceInQueue(msg.filename, Math.max(1, pos)));
                }
                break;
            }
            case 'PLACE_IN_QUEUE_REQUEST': {
                const idx = this.uploadQueue.findIndex(q => q.username === username && q.filename === msg.filename);
                if (idx >= 0) sock.write(encodePlaceInQueue(msg.filename, idx + 1));
                break;
            }
            case 'PLACE_IN_QUEUE': {
                const dlId = this._findDownloadByPeerFile(username, msg.filename);
                if (dlId) {
                    const dl = this.downloads.get(dlId);
                    this._onDownloadQueued(dl, msg.place, dl.reason || 'Queued');
                }
                break;
            }
            case 'UPLOAD_DENIED': {
                const dlId = this._findDownloadByPeerFile(username, msg.filename);
                if (dlId) this._handleDownloadFailure(this.downloads.get(dlId), msg.reason || 'Upload denied');
                break;
            }
            case 'UPLOAD_FAILED': {
                const dlId = this._findDownloadByPeerFile(username, msg.filename);
                if (dlId) this._handleDownloadFailure(this.downloads.get(dlId), 'Upload failed');
                break;
            }
            default:
                break;
        }
    }

    // ---------- Incoming Share Search ----------

    async _handleIncomingSearch(username, token, query) {
        if (!username || username === this.store.data.username || this._isBlocked(username)) return;
        const files = this.shares.search(query, 50);
        if (files.length === 0) return;
        const activeUploads = [...this.uploads.values()].filter(u => u.state === 'uploading').length;
        try {
            const sock = await this.ensurePeerConnection(username, 5000);
            sock.write(encodeFileSearchResponse({
                username: this.store.data.username,
                token,
                files,
                slotFree: activeUploads < this.store.data.maxUploadSlots,
                avgSpeed: 0,
                queueLen: this.uploadQueue.length,
            }));
        } catch {
            // Peer unreachable — ignore silently
        }
    }

    // ---------- Search API ----------

    _shouldUseOpenSources() {
        if (typeof this.openSources === 'boolean') return this.openSources;
        return !isLoopbackHost(this.store.data.serverHost);
    }

    _rememberHttpUrl(username, filename, url) {
        if (!username || !filename || !url) return;
        if (this.httpUrlsByKey.size > 4000) {
            const first = this.httpUrlsByKey.keys().next().value;
            if (first !== undefined) this.httpUrlsByKey.delete(first);
        }
        this.httpUrlsByKey.set(`${username}\0${filename}`, url);
    }

    startSearch(query, { wishlist = false } = {}) {
        const clean = String(query || '').trim();
        if (!clean) throw new Error('Search query cannot be empty');
        const canOpen = !wishlist && this._shouldUseOpenSources();
        if (!this.isConnected() && !canOpen) throw new Error('Not connected to Soulseek server');
        const token = this.nextToken();
        const search = {
            token,
            query: clean,
            wishlist,
            createdAt: Date.now(),
            results: [],
        };
        if (this.searches.size > 40) {
            const oldest = this.searches.keys().next().value;
            if (oldest !== undefined) this.searches.delete(oldest);
        }
        this.searches.set(token, search);
        if (this.isConnected()) {
            this._sendServer(wishlist ? encodeWishlistSearch(token, clean) : encodeFileSearch(token, clean));
        }
        if (canOpen) {
            this._runOpenSourceSearch(search);
        }
        this.emitState('search_started', { token, query: clean, wishlist });
        return { token, query: clean, wishlist };
    }

    async _runOpenSourceSearch(search) {
        try {
            const items = await cercaFontsObertes(search.query, {
                fetchImpl: this.fetchImpl,
                allowLoopback: this.allowLoopbackHttp,
            });
            if (!items || items.length === 0 || this.searches.get(search.token) !== search) return;
            for (const item of items) {
                this._rememberHttpUrl(item.username, item.filename, item.url);
            }
            const room = Math.max(0, 2400 - search.results.length);
            const slice = items.slice(0, room);
            if (slice.length === 0) return;
            search.results.push(...slice);
            this.emitState('search_results', {
                token: search.token,
                query: search.query,
                added: slice.length,
                totalRaw: search.results.length,
            });
        } catch {
            // Open sources are best-effort and never break Soulseek P2P
        }
    }

    _onSearchResponse(msg) {
        const search = this.searches.get(msg.token);
        if (!search) return;
        const mapped = [];
        for (const f of (msg.files || [])) {
            if (!f || !f.filename || !isAudioFile(f.filename)) continue;
            mapped.push({
                username: msg.username,
                filename: f.filename,
                size: f.size,
                ext: f.ext,
                bitrate: f.bitrate || 0,
                duration: f.duration || 0,
                vbr: Boolean(f.vbr),
                sampleRate: f.sampleRate || 0,
                bitDepth: f.bitDepth || 0,
                slotFree: Boolean(msg.slotFree),
                avgSpeed: msg.avgSpeed || 0,
                queueLen: msg.queueLen || 0,
            });
        }
        if (mapped.length === 0) return;
        search.results.push(...mapped);
        // Cap memory per search while retaining best free-slot / quality peers across large swarms
        if (search.results.length > 2400) {
            search.results.sort((a, b) => scoreResult(b, search.query) - scoreResult(a, search.query));
            search.results.length = 2400;
        }
        const now = Date.now();
        if (!search._lastEmitAt || now - search._lastEmitAt >= 350) {
            search._lastEmitAt = now;
            this.emitState('search_results', {
                token: search.token,
                query: search.query,
                added: mapped.length,
                totalRaw: search.results.length,
            });
        } else if (!search._emitTimer) {
            search._emitTimer = setTimeout(() => {
                search._emitTimer = null;
                search._lastEmitAt = Date.now();
                this.emitState('search_results', {
                    token: search.token,
                    query: search.query,
                    added: 1,
                    totalRaw: search.results.length,
                });
            }, 350);
            if (search._emitTimer.unref) search._emitTimer.unref();
        }
    }

    getSearchResults(token, filters = {}) {
        const search = this.searches.get(Number(token));
        if (!search) return null;
        const targetQuery = String(filters.query || '').trim() || search.query;
        const groups = groupAndRankResults(search.results, {
            query: targetQuery,
            audioOnly: filters.audioOnly !== false,
            format: filters.format || 'all',
            minBitrate: Number(filters.minBitrate) || 0,
            maxBitrate: Number(filters.maxBitrate) || 0,
            freeSlotOnly: Boolean(filters.freeSlotOnly),
        });
        return {
            token: search.token,
            query: search.query,
            createdAt: search.createdAt,
            totalRaw: search.results.length,
            groupCount: groups.length,
            groups: groups.slice(0, Number(filters.limit) || 120),
        };
    }

    listSearches() {
        return [...this.searches.values()]
            .sort((a, b) => b.createdAt - a.createdAt)
            .map(s => ({ token: s.token, query: s.query, createdAt: s.createdAt, totalRaw: s.results.length, wishlist: s.wishlist }));
    }

    // ---------- Browse & User Info ----------

    async browseUser(username, timeoutMs = 20_000) {
        const sock = await this.ensurePeerConnection(username);
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                const list = this.browseWaiters.get(username) || [];
                this.browseWaiters.set(username, list.filter(w => w.timer !== timer));
                reject(new Error(`Browse timeout for ${username}`));
            }, timeoutMs);
            const list = this.browseWaiters.get(username) || [];
            list.push({ resolve, reject, timer });
            this.browseWaiters.set(username, list);
            sock.write(encodeSharesRequest());
        });
    }

    /** Els fitxers d'una sola carpeta, sense demanar tot el que comparteix. */
    async browseFolder(username, folder, timeoutMs = 12_000) {
        const sock = await this.ensurePeerConnection(username);
        return new Promise((resolve, reject) => {
            const token = this.nextToken();
            const timer = setTimeout(() => {
                this.folderWaiters.delete(token);
                reject(new Error(`Folder timeout for ${username}`));
            }, timeoutMs);
            this.folderWaiters.set(token, { username, folder, resolve, timer });
            sock.write(encodeFolderContentsRequest(token, folder));
        });
    }

    async getUserInfo(username, timeoutMs = 12_000) {
        const sock = await this.ensurePeerConnection(username);
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                const list = this.infoWaiters.get(username) || [];
                this.infoWaiters.set(username, list.filter(w => w.timer !== timer));
                reject(new Error(`User info timeout for ${username}`));
            }, timeoutMs);
            const list = this.infoWaiters.get(username) || [];
            list.push({ resolve, reject, timer });
            this.infoWaiters.set(username, list);
            sock.write(encodeUserInfoRequest());
        });
    }

    // ---------- Downloads (with Auto-Fallback & Progressive Streaming) ----------

    enqueueDownload({ username, filename, size = 0, bitrate = 0, duration = 0, url = '', fallbacks = [] }) {
        // Reuse existing active or completed download for the exact same peer+file (only if file still exists)
        for (const existing of this.downloads.values()) {
            if (existing.username === username && existing.filename === filename) {
                const active = existing.state === 'queued' || existing.state === 'connecting' || existing.state === 'downloading';
                const validCompleted = existing.state === 'completed' && existing.localPath && fs.existsSync(existing.localPath);
                if (active || validCompleted) {
                    return this.publicDownload(existing);
                }
            }
        }
        const resolvedUrl = String(url || this.httpUrlsByKey.get(`${username}\0${filename}`) || '');
        if (resolvedUrl) this._rememberHttpUrl(username, filename, resolvedUrl);
        const enrichedFallbacks = Array.isArray(fallbacks) ? fallbacks.map(f => {
            if (!f || typeof f !== 'object') return f;
            const fUrl = f.url || this.httpUrlsByKey.get(`${f.username}\0${f.filename}`) || '';
            if (fUrl) this._rememberHttpUrl(f.username, f.filename, fUrl);
            return fUrl ? { ...f, url: fUrl } : f;
        }) : [];
        const { name, dir } = splitVirtualPath(filename);
        const id = makeId(`${username}:${filename}`);
        const localPath = ensureUniquePath(this.store.data.downloadDir, name);
        const dl = {
            id,
            username,
            filename,
            url: resolvedUrl,
            title: name.replace(/\.[a-z0-9]{2,5}$/i, ''),
            album: dir.split('\\').filter(Boolean).pop() || '',
            localPath,
            mime: mimeForFile(name),
            size: Number(size) || 0,
            downloaded: 0,
            speed: 0,
            bitrate: Number(bitrate) || 0,
            duration: Number(duration) || 0,
            state: 'queued', // queued | connecting | downloading | completed | failed | cancelled
            queuePlace: 0,
            reason: '',
            transferToken: null,
            samePeerRetries: 0,
            triedKeys: new Set([`${username}\0${filename}`]),
            queuedPeers: new Map(),
            requeuedKeys: new Set(),
            fallbacks: enrichedFallbacks,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            espera: false,      // Soulseek s'ha tallat: continuarà quan hi torni
            torn: 0,            // cada intent és un torn: el que digui un de vell no compta
            base: 0,            // el que ja tenia en començar l'intent
            _queuedSince: 0,
            _lastBytes: 0,
            _lastTs: Date.now(),
            _sock: null,
            _stream: null,
            _httpAbort: null,
            _queueTimer: null,
            _queuePollTimer: null,
        };
        this.downloads.set(id, dl);
        this.emitState('download', this.publicDownload(dl));
        this._kickDownload(dl);
        return this.publicDownload(dl);
    }

    publicDownload(dl) {
        return {
            id: dl.id,
            username: dl.username,
            filename: dl.filename,
            title: dl.title,
            album: dl.album,
            mime: dl.mime,
            size: dl.size,
            downloaded: dl.downloaded,
            progress: dl.size > 0 ? Math.min(1, dl.downloaded / dl.size) : 0,
            speed: dl.speed,
            bitrate: dl.bitrate,
            duration: dl.duration,
            state: dl.state,
            queuePlace: dl.queuePlace,
            reason: dl.reason,
            espera: Boolean(dl.espera),
            fallbackCount: Math.max(0, dl.fallbacks.length - dl.triedKeys.size),
            streamUrl: `/api/stream/${dl.id}`,
            createdAt: dl.createdAt,
            updatedAt: dl.updatedAt,
        };
    }

    listDownloads() {
        return [...this.downloads.values()]
            .sort((a, b) => b.createdAt - a.createdAt)
            .map(d => this.publicDownload(d));
    }

    cancelDownload(id) {
        const dl = this.downloads.get(id);
        if (!dl) return null;
        dl.state = 'cancelled';
        dl.espera = false;
        dl.updatedAt = Date.now();
        this._closeDownloadHandles(dl);
        this.emitState('download', this.publicDownload(dl));
        return this.publicDownload(dl);
    }

    retryDownload(id) {
        const dl = this.downloads.get(id);
        if (!dl || dl.state === 'completed') return null;
        this._closeDownloadHandles(dl);
        dl.samePeerRetries = 0;
        dl.reason = '';
        this._kickDownload(dl);
        return this.publicDownload(dl);
    }

    _clearQueueTimers(dl) {
        if (dl._queueTimer) { clearTimeout(dl._queueTimer); dl._queueTimer = null; }
        if (dl._queuePollTimer) { clearInterval(dl._queuePollTimer); dl._queuePollTimer = null; }
    }

    _closeDownloadHandles(dl) {
        this._clearQueueTimers(dl);
        if (dl._httpAbort) { try { dl._httpAbort.abort(); } catch {} dl._httpAbort = null; }
        if (dl._sock) { try { dl._sock.destroy(); } catch {} dl._sock = null; }
        if (dl._stream) { try { dl._stream.end(); } catch {} dl._stream = null; }
    }

    _untriedFallbacks(dl) {
        if (!this.store.data.autoFallback || !Array.isArray(dl.fallbacks) || dl.fallbacks.length === 0) return [];
        const now = Date.now();
        return dl.fallbacks.filter(f => {
            if (!f || !f.username || !f.filename) return false;
            const key = `${f.username}\0${f.filename}`;
            if (dl.triedKeys.has(key)) return false;
            const blockedAt = this.shareDeniedPeers.get(f.username);
            if (blockedAt && now - blockedAt < 30 * 60_000) return false;
            return true;
        });
    }

    _armConnectingWatchdog(dl) {
        this._clearQueueTimers(dl);
        const waitMs = this.connectTimeoutMs || 14_000;
        const startUser = dl.username;
        const startFile = dl.filename;
        dl._queueTimer = setTimeout(() => {
            dl._queueTimer = null;
            if (dl.state === 'cancelled' || dl.state === 'completed' || dl.state === 'failed') return;
            if (dl.username !== startUser || dl.filename !== startFile || dl.downloaded > dl.base) return;
            if (dl.state === 'connecting') {
                this._handleDownloadFailure(dl, 'Peer stalled at 0% (timeout)');
            }
        }, waitMs);
        if (dl._queueTimer.unref) dl._queueTimer.unref();
    }

    _onDownloadQueued(dl, place = 0, reason = 'Queued') {
        if (!dl || dl.state === 'cancelled' || dl.state === 'completed' || dl.espera || dl.downloaded > dl.base) return;
        if (place > 0) dl.queuePlace = place;
        if (!dl._queuedSince) dl._queuedSince = Date.now();
        const key = `${dl.username}\0${dl.filename}`;
        dl.queuedPeers.set(key, {
            username: dl.username,
            filename: dl.filename,
            size: dl.size,
            bitrate: dl.bitrate,
            place: dl.queuePlace > 0 ? dl.queuePlace : 50,
        });
        this._setDownloadState(dl, 'queued', { reason, queuePlace: dl.queuePlace });

        // 1. If we landed in a non-trivial queue (place > 2) and have an untried fallback with a free slot or shorter queue, switch immediately!
        // Amb un bon tros ja baixat, val més esperar aquest: una altra font el tornaria a començar
        const untried = dl.base > 0 ? [] : this._untriedFallbacks(dl);
        if (dl.queuePlace > 2 && untried.some(f => f.slotFree || (Number(f.queueLen) || 0) + 2 < dl.queuePlace)) {
            this._handleDownloadFailure(dl, `Queued #${dl.queuePlace}`);
            return;
        }

        this._clearQueueTimers(dl);
        const startUser = dl.username;
        const startFile = dl.filename;

        // 2. If there are still untried fallbacks, give this peer a short window (15s) to start; if still queued at 0%, probe the next fallback!
        if (untried.length > 0) {
            const probeMs = this.queueProbeMs || 15_000;
            dl._queueTimer = setTimeout(() => {
                dl._queueTimer = null;
                if (dl.state !== 'queued' || dl.downloaded > dl.base || dl.username !== startUser || dl.filename !== startFile) return;
                if (this._untriedFallbacks(dl).length > 0) {
                    this._handleDownloadFailure(dl, dl.queuePlace ? `Queued #${dl.queuePlace}` : 'Queued');
                } else {
                    this._armPatientQueueHold(dl);
                }
            }, probeMs);
            if (dl._queueTimer.unref) dl._queueTimer.unref();
            return;
        }

        // 3. No untried fallbacks left: hold our place in this living peer's queue patiently instead of self-destructing!
        this._armPatientQueueHold(dl);
    }

    _armPatientQueueHold(dl) {
        this._clearQueueTimers(dl);
        const startUser = dl.username;
        const startFile = dl.filename;
        const pollMs = this.queuePollMs || 35_000;
        const maxWaitMs = this.maxQueueWaitMs || 10 * 60_000;
        if (!dl._queuedSince) dl._queuedSince = Date.now();

        dl._queuePollTimer = setInterval(async () => {
            if (dl.state !== 'queued' || dl.downloaded > dl.base || dl.username !== startUser || dl.filename !== startFile) {
                this._clearQueueTimers(dl);
                return;
            }
            if (Date.now() - dl._queuedSince > maxWaitMs) {
                this._clearQueueTimers(dl);
                this._handleDownloadFailure(dl, 'Queue wait timeout');
                return;
            }
            try {
                const sock = await this.ensurePeerConnection(dl.username, 6000);
                if (dl.state === 'queued' && dl.username === startUser) {
                    sock.write(encodeQueueUpload(dl.filename));
                    sock.write(encodePlaceInQueueRequest(dl.filename));
                }
            } catch {
                // Peer went offline while we waited in queue -> fall back or fail
                if (dl.state === 'queued' && dl.username === startUser) {
                    this._handleDownloadFailure(dl, 'Queued peer disconnected');
                }
            }
        }, pollMs);
        if (dl._queuePollTimer.unref) dl._queuePollTimer.unref();
    }

    async _kickDownload(dl) {
        if (dl.state === 'cancelled' || dl.state === 'completed') return;
        const torn = ++dl.torn;
        dl.espera = false;
        dl.base = dl.downloaded;
        dl._queuedSince = 0;
        const directUrl = dl.url || this.httpUrlsByKey.get(`${dl.username}\0${dl.filename}`) || '';
        if (directUrl || String(dl.username || '').startsWith('@')) {
            dl.url = directUrl;
            return this._kickHttpDownload(dl);
        }
        if (this.haEntrat && !this.isConnected()) return this._deixaEnEspera(dl);
        this._setDownloadState(dl, 'connecting', { reason: '' });
        this._armConnectingWatchdog(dl);
        try {
            const sock = await this.ensurePeerConnection(dl.username);
            if (dl.state === 'cancelled' || dl.torn !== torn) return;
            sock.write(encodeQueueUpload(dl.filename));
            const token = this.nextToken();
            dl.transferToken = token;
            this.downloadsByToken.set(token, dl.id);
            sock.write(encodeTransferRequest(TRANSFER_DIR.DOWNLOAD, token, dl.filename));
        } catch (err) {
            if (dl.torn === torn) this._handleDownloadFailure(dl, err.message || 'Peer unreachable');
        }
    }

    async _kickHttpDownload(dl) {
        if (dl.state === 'cancelled' || dl.state === 'completed') return;
        if (!esUrlAudioSegura(dl.url, { allowLoopback: this.allowLoopbackHttp }) || typeof this.fetchImpl !== 'function') {
            this._handleDownloadFailure(dl, 'Invalid or blocked audio URL');
            return;
        }
        this._setDownloadState(dl, 'connecting', { reason: '', queuePlace: 0 });
        const ac = new AbortController();
        dl._httpAbort = ac;
        let stallTimer = null;
        const resetStall = () => {
            if (stallTimer) clearTimeout(stallTimer);
            stallTimer = setTimeout(() => ac.abort(new Error('HTTP transfer stalled (timeout)')), 25_000);
            if (stallTimer.unref) stallTimer.unref();
        };
        resetStall();

        let stream = null;
        try {
            const existingBytes = fs.existsSync(dl.localPath) ? fs.statSync(dl.localPath).size : 0;
            const headers = { 'User-Agent': 'DonutRadio-TracksEngine/1.8' };
            if (existingBytes > 0) headers.Range = `bytes=${existingBytes}-`;

            const res = await this.fetchImpl(dl.url, { signal: ac.signal, headers, redirect: 'follow' });
            if (dl.state === 'cancelled') return;
            if (res.url && !esUrlAudioSegura(res.url, { allowLoopback: this.allowLoopbackHttp })) {
                throw new Error('Blocked HTTP redirect');
            }
            if (!res.ok && res.status !== 206) {
                throw new Error(`HTTP ${res.status}`);
            }

            const resuming = existingBytes > 0 && res.status === 206;
            const startOffset = resuming ? existingBytes : 0;
            const contentLen = Number(res.headers?.get?.('content-length')) || 0;
            if (contentLen > 0) {
                dl.size = startOffset + contentLen;
            }
            dl.downloaded = startOffset;
            dl._lastBytes = startOffset;
            dl._lastTs = Date.now();

            stream = fs.createWriteStream(dl.localPath, { flags: resuming ? 'a' : 'w' });
            dl._stream = stream;
            this._setDownloadState(dl, 'downloading', { reason: '', queuePlace: 0 });

            if (!res.body) throw new Error('Empty HTTP audio body');
            for await (const rawChunk of res.body) {
                if (dl.state === 'cancelled') return;
                resetStall();
                const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
                if (chunk.length === 0) continue;
                const prevBytes = dl.downloaded;
                dl.downloaded += chunk.length;
                if (!stream.write(chunk)) {
                    await new Promise(r => stream.once('drain', r));
                }
                const now = Date.now();
                const crossedStart = (prevBytes < 131072 && dl.downloaded >= 131072)
                    || (prevBytes < 262144 && dl.downloaded >= 262144);
                if (crossedStart || now - dl._lastTs >= 320) {
                    const dt = Math.max(1, now - dl._lastTs);
                    dl.speed = Math.round(((dl.downloaded - dl._lastBytes) / dt) * 1000);
                    dl._lastBytes = dl.downloaded;
                    dl._lastTs = now;
                    dl.updatedAt = now;
                    this.emitState('download', this.publicDownload(dl));
                }
            }

            if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
            dl._httpAbort = null;
            if (dl.state === 'cancelled') return;
            await new Promise((resolve, reject) => stream.end(err => (err ? reject(err) : resolve())));
            dl._stream = null;

            if (dl.downloaded < 8192) {
                throw new Error('HTTP audio file too small');
            }
            dl.size = Math.max(dl.size, dl.downloaded);
            dl.speed = 0;
            this._setDownloadState(dl, 'completed', { reason: '', queuePlace: 0 });
            this.store.addLibraryItem({
                id: dl.id,
                title: dl.title,
                album: dl.album,
                username: dl.username,
                filename: dl.filename,
                localPath: dl.localPath,
                mime: dl.mime,
                size: dl.size,
                bitrate: dl.bitrate,
                duration: dl.duration,
                streamUrl: `/api/stream/${dl.id}`,
                addedAt: Date.now(),
            });
            this.emitState('library', this.store.getLibrary());
            try {
                this.rescanShares();
                this.emitState('status', this.getStatus());
            } catch {}
        } catch (err) {
            if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
            dl._httpAbort = null;
            if (stream) { try { stream.end(); } catch {} dl._stream = null; }
            if (dl.state !== 'cancelled' && dl.state !== 'completed') {
                this._handleDownloadFailure(dl, err.message || 'HTTP download failed');
            }
        }
    }

    async _openDownloadStream(dl, token) {
        const torn = dl.torn;
        let sock;
        try {
            const addr = await this.getPeerAddress(dl.username, 5000);
            sock = await this._connectDirect(dl.username, addr.ip, addr.port, 'F', 6000);
        } catch {
            // Try indirect file socket
            try {
                sock = await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => {
                        this.pendingPierce.delete(token);
                        reject(new Error('File transfer socket timeout'));
                    }, 10_000);
                    this.pendingPierce.set(token, {
                        username: dl.username,
                        connType: 'F',
                        resolve: ({ sock: s }) => resolve(s),
                        reject,
                        timer,
                    });
                    this._sendServer(encodeConnectToPeer(token, dl.username, 'F'));
                });
            } catch (err) {
                if (dl.torn === torn) this._handleDownloadFailure(dl, err.message || 'Could not open file transfer');
                return;
            }
        }
        if (dl.torn !== torn) { sock.destroy(); return; }
        this._receiveFileOnSocket(dl, sock, token);
    }

    _handleIncomingFileSocket(username, sock, leadingBuf) {
        let buf = Buffer.from(leadingBuf || []);
        const processTicket = () => {
            if (buf.length < 4) return false;
            const token = buf.readUInt32LE(0);
            const dlId = this.downloadsByToken.get(token);
            if (!dlId) {
                sock.destroy();
                return true;
            }
            const dl = this.downloads.get(dlId);
            if (!dl || dl.username !== username) {
                sock.destroy();
                return true;
            }
            const rest = buf.subarray(4);
            this._receiveFileOnSocket(dl, sock, token, rest, true);
            return true;
        };
        if (processTicket()) return;
        const onData = chunk => {
            buf = Buffer.concat([buf, chunk]);
            if (processTicket()) sock.removeListener('data', onData);
        };
        sock.on('data', onData);
        sock.on('error', () => {});
    }

    _receiveFileOnSocket(dl, sock, token, leadingData = null, skipTicket = false) {
        if (dl.state === 'cancelled') { sock.destroy(); return; }
        this._clearQueueTimers(dl);
        dl.espera = false;
        dl._sock = sock;
        if (!skipTicket) sock.write(encodeTransferTicket(token));
        const resumeOffset = fs.existsSync(dl.localPath) ? fs.statSync(dl.localPath).size : 0;
        dl.downloaded = resumeOffset;
        sock.write(encodeTransferOffset(resumeOffset));

        const stream = fs.createWriteStream(dl.localPath, { flags: resumeOffset > 0 ? 'a' : 'w' });
        dl._stream = stream;
        dl._lastBytes = resumeOffset;
        dl._lastTs = Date.now();
        let finalized = false;
        stream.on('error', err => {             // disc ple, carpeta esborrada…
            if (finalized || dl.state === 'cancelled') return;
            finalized = true;
            this._closeDownloadHandles(dl);
            this._handleDownloadFailure(dl, err.message);
        });

        // Stall watchdog: if a peer stops sending bytes for 25s, retry cleanly (resume) or fallback
        sock.setTimeout(25_000);
        sock.once('timeout', () => {
            if (finalized || dl.state === 'cancelled') return;
            finalized = true;
            this._closeDownloadHandles(dl);
            this._handleDownloadFailure(dl, 'Transfer stalled (timeout)');
        });

        const finishSuccess = () => {
            if (finalized || dl.state === 'cancelled') return;
            finalized = true;
            sock.setTimeout(0);
            if (dl._sock) { try { dl._sock.destroy(); } catch {} dl._sock = null; }
            stream.end(err => {
                dl._stream = null;
                if (err) { this._handleDownloadFailure(dl, err.message); return; }
                dl.size = Math.max(dl.size, dl.downloaded);
                dl.speed = 0;
                this._setDownloadState(dl, 'completed', { reason: '', queuePlace: 0 });
                this.store.addLibraryItem({
                    id: dl.id,
                    title: dl.title,
                    album: dl.album,
                    username: dl.username,
                    filename: dl.filename,
                    localPath: dl.localPath,
                    mime: dl.mime,
                    size: dl.size,
                    bitrate: dl.bitrate,
                    duration: dl.duration,
                    streamUrl: `/api/stream/${dl.id}`,
                    addedAt: Date.now(),
                });
                this.emitState('library', this.store.getLibrary());
                // Immediately advertise newly downloaded tracks to Soulseek so our share count rises in real time
                try {
                    this.rescanShares();
                    this.emitState('status', this.getStatus());
                } catch {}
            });
        };

        this._setDownloadState(dl, 'downloading', { reason: '', queuePlace: 0 });

        const recordChunk = (chunk) => {
            if (finalized || dl.state === 'cancelled') return;
            const prevBytes = dl.downloaded;
            dl.downloaded += chunk.length;
            stream.write(chunk);
            const now = Date.now();
            const crossedStart = (prevBytes < 131072 && dl.downloaded >= 131072)
                || (prevBytes < 262144 && dl.downloaded >= 262144);
            if (crossedStart || now - dl._lastTs >= 320) {
                const dt = Math.max(1, now - dl._lastTs);
                dl.speed = Math.round(((dl.downloaded - dl._lastBytes) / dt) * 1000);
                dl._lastBytes = dl.downloaded;
                dl._lastTs = now;
                dl.updatedAt = now;
                this.emitState('download', this.publicDownload(dl));
            }
            if (dl.size > 0 && dl.downloaded >= dl.size) {
                finishSuccess();
            }
        };

        if (leadingData && leadingData.length > 0) recordChunk(leadingData);
        sock.on('data', recordChunk);

        sock.on('end', () => {
            if (finalized || dl.state === 'cancelled') return;
            if (dl.downloaded > 0 && (dl.size === 0 || dl.downloaded >= dl.size)) {
                finishSuccess();
            } else {
                finalized = true;
                stream.end();
                dl._sock = null;
                dl._stream = null;
                this._handleDownloadFailure(dl, 'Transfer ended prematurely');
            }
        });
        sock.on('error', err => {
            if (finalized || dl.state === 'cancelled') return;
            finalized = true;
            stream.end();
            dl._sock = null;
            dl._stream = null;
            this._handleDownloadFailure(dl, err.message || 'Transfer socket error');
        });
    }

    _isShareBlockReason(reason) {
        return /(share|leech|ban|0\s*files|no\s*files|nothing\s*shared|not\s*sharing|upload\s*something)/i.test(String(reason || ''));
    }

    _handleDownloadFailure(dl, reason) {
        if (!dl || dl.state === 'cancelled' || dl.state === 'completed' || dl.espera) return;
        if (this.haEntrat && this._potSerXarxa(String(reason || ''))) {
            if (!this.isConnected()) return this._deixaEnEspera(dl);
            if (Date.now() - this.darrerServidor >= (this.silenciMs || 10_000)) {
                const torn = dl.torn;
                this._closeDownloadHandles(dl);
                this._servidorViu().then(viu => {
                    if (dl.torn !== torn || dl.state === 'cancelled') return;
                    if (viu) this._haFallat(dl, reason);
                    else this._deixaEnEspera(dl);
                });
                return;
            }
        }
        this._haFallat(dl, reason);
    }

    _haFallat(dl, reason) {
        // Always close any lingering transfer socket/file stream before retrying or switching peer
        this._closeDownloadHandles(dl);
        const rStr = String(reason || '');
        const shareBlocked = this._isShareBlockReason(rStr);
        if (shareBlocked) {
            this.shareDeniedPeers.set(dl.username, Date.now());
            dl.queuedPeers.delete(`${dl.username}\0${dl.filename}`);
        } else if (/not\s*shared|denied|offline|disconnected|unreachable|queue wait timeout/i.test(rStr)) {
            dl.queuedPeers.delete(`${dl.username}\0${dl.filename}`);
        }

        // Transient mid-transfer drop: retry the SAME peer with resume offset up to 2 times before switching
        const isTransient = !shareBlocked && /(premature|socket|timeout|stalled|reset|upload failed)/i.test(rStr);
        if (isTransient && dl.downloaded > 0 && (dl.samePeerRetries || 0) < 2) {
            dl.samePeerRetries = (dl.samePeerRetries || 0) + 1;
            dl.reason = `Reintentando (${dl.samePeerRetries}/2) desde ${Math.round(dl.downloaded / 1e6)} MB…`;
            dl.updatedAt = Date.now();
            this.emitState('download', this.publicDownload(dl));
            setTimeout(() => {
                if (dl.state !== 'cancelled' && dl.state !== 'completed') this._kickDownload(dl);
            }, 1200).unref();
            return;
        }

        const switchToCandidate = (next, tag) => {
            try { if (dl.localPath && fs.existsSync(dl.localPath)) fs.unlinkSync(dl.localPath); } catch {}
            const { name } = splitVirtualPath(next.filename);
            dl.localPath = ensureUniquePath(this.store.data.downloadDir, name);
            dl.mime = mimeForFile(name);
            dl.username = next.username;
            dl.filename = next.filename;
            dl.url = next.url || this.httpUrlsByKey.get(`${next.username}\0${next.filename}`) || '';
            dl.size = next.size || dl.size;
            dl.bitrate = next.bitrate || dl.bitrate;
            dl.downloaded = 0;
            dl.queuePlace = 0;
            dl.samePeerRetries = 0;
            dl.reason = `Fallback → ${next.username} (${tag})`;
            dl.updatedAt = Date.now();
            this.emitState('download', this.publicDownload(dl));
            this._kickDownload(dl);
        };

        if (this.store.data.autoFallback && dl.fallbacks.length > 0) {
            // Skip any peer that recently denied us for sharing/leech rules
            const now = Date.now();
            for (const f of dl.fallbacks) {
                const blockedAt = this.shareDeniedPeers.get(f.username);
                if (blockedAt && now - blockedAt < 30 * 60_000) {
                    dl.triedKeys.add(`${f.username}\0${f.filename}`);
                }
            }
            const next = nextFallbackPeer(dl.fallbacks, dl.triedKeys);
            if (next) {
                dl.triedKeys.add(`${next.username}\0${next.filename}`);
                switchToCandidate(next, shareBlocked ? 'peer exige compartir' : rStr);
                return;
            }
        }

        // All untried fallbacks exhausted: if an earlier peer actually accepted us into a living upload queue,
        // return to the peer with the shortest queue and wait patiently instead of failing!
        if (this.store.data.autoFallback && dl.queuedPeers && dl.queuedPeers.size > 0) {
            const livingQueued = [...dl.queuedPeers.entries()]
                .filter(([k, q]) => !dl.requeuedKeys.has(k) && !this.shareDeniedPeers.has(q.username))
                .sort((a, b) => (a[1].place || 50) - (b[1].place || 50));
            if (livingQueued.length > 0) {
                const [bestKey, bestQueued] = livingQueued[0];
                dl.requeuedKeys.add(bestKey);
                switchToCandidate(bestQueued, bestQueued.place ? `cola más corta #${bestQueued.place}` : 'en cola');
                return;
            }
        }

        this._setDownloadState(dl, 'failed', { reason: rStr, speed: 0 });
    }

    _setDownloadState(dl, state, extra = {}) {
        Object.assign(dl, extra, { state, updatedAt: Date.now() });
        this.emitState('download', this.publicDownload(dl));
    }

    _findDownloadByPeerFile(username, filename) {
        for (const dl of this.downloads.values()) {
            if (dl.username === username && dl.filename === filename && dl.state !== 'cancelled' && dl.state !== 'completed') {
                return dl.id;
            }
        }
        return null;
    }

    getStreamInfo(id) {
        const dl = this.downloads.get(id);
        if (dl) {
            const inProgress = dl.state === 'downloading' || dl.state === 'connecting' || dl.state === 'queued';
            if (inProgress || (dl.localPath && fs.existsSync(dl.localPath))) {
                return {
                    path: dl.localPath,
                    getPath: () => dl.localPath,
                    getMime: () => dl.mime,
                    mime: dl.mime,
                    expectedSize: dl.size,
                    inProgress,
                    getState: () => dl.state,
                };
            }
        }
        const lib = this.store.getLibraryItem(id);
        if (lib && lib.localPath && fs.existsSync(lib.localPath)) {
            return {
                path: lib.localPath,
                getPath: () => lib.localPath,
                getMime: () => lib.mime || mimeForFile(lib.localPath),
                mime: lib.mime || mimeForFile(lib.localPath),
                expectedSize: lib.size,
                inProgress: false,
                getState: () => 'completed',
            };
        }
        return null;
    }

    // ---------- Uploads (Sharing) ----------

    async _startUpload(username, token, shared) {
        const id = makeId(`up:${username}:${shared.virtualPath}`);
        const entry = {
            id,
            username,
            filename: shared.virtualPath,
            size: shared.size,
            sent: 0,
            state: 'connecting',
            createdAt: Date.now(),
        };
        this.uploads.set(id, entry);
        this.emitState('upload', entry);
        try {
            const addr = await this.getPeerAddress(username, 5000);
            const sock = await this._connectDirect(username, addr.ip, addr.port, 'F', 6000);
            sock.write(encodeTransferTicket(token));
            let offsetBuf = Buffer.alloc(0);
            sock.on('data', chunk => {
                if (offsetBuf.length >= 8) return;
                offsetBuf = Buffer.concat([offsetBuf, chunk]);
                if (offsetBuf.length < 8) return;
                const start = decodeTransferOffset(offsetBuf) || 0;
                if (!(start <= shared.size)) { sock.destroy(new Error('offset')); return; }
                entry.state = 'uploading';
                entry.sent = start;
                const rs = fs.createReadStream(shared.realPath, { start });
                rs.on('data', d => { entry.sent += d.length; });
                rs.on('end', () => {
                    entry.state = 'completed';
                    this.emitState('upload', entry);
                    this._processUploadQueue();
                });
                rs.on('error', () => {
                    entry.state = 'failed';
                    this.emitState('upload', entry);
                    sock.destroy();
                });
                rs.pipe(sock);
            });
            sock.on('error', () => {
                entry.state = 'failed';
                this.emitState('upload', entry);
            });
        } catch {
            entry.state = 'failed';
            this.emitState('upload', entry);
            const peerSock = this.peerSockets.get(username);
            if (peerSock && !peerSock.destroyed) peerSock.write(encodeUploadFailed(shared.virtualPath));
        }
    }

    async _processUploadQueue() {
        const active = [...this.uploads.values()].filter(u => u.state === 'uploading' || u.state === 'connecting').length;
        if (active >= this.store.data.maxUploadSlots || this.uploadQueue.length === 0) return;
        const next = this.uploadQueue.shift();
        const shared = this.shares.resolveVirtual(next.filename);
        if (!shared) return;
        try {
            const sock = await this.ensurePeerConnection(next.username, 5000);
            const token = this.nextToken();
            sock.write(encodeTransferRequest(TRANSFER_DIR.UPLOAD, token, next.filename, shared.size));
        } catch {}
    }

    listUploads() {
        return [...this.uploads.values()].sort((a, b) => b.createdAt - a.createdAt);
    }

    // ---------- Rooms, Chat, Friends, Wishlist ----------

    requestRoomList() {
        this._sendServer(encodeRoomList());
        return this.roomList;
    }

    joinRoom(room) {
        const name = String(room || '').trim();
        if (!name) return;
        if (!this.store.data.rooms.includes(name)) {
            this.store.saveConfig({ rooms: [...this.store.data.rooms, name] });
        }
        this._sendServer(encodeJoinRoom(name, false));
    }

    leaveRoom(room) {
        const name = String(room || '').trim();
        this.store.saveConfig({ rooms: this.store.data.rooms.filter(r => r !== name) });
        this._sendServer(encodeLeaveRoom(name));
        this.rooms.delete(name);
    }

    sayInRoom(room, message) {
        const text = String(message || '').trim();
        if (!room || !text) return;
        this._sendServer(encodeSayInRoom(room, text));
    }

    sendPrivateMessage(username, text) {
        const to = String(username || '').trim();
        const body = String(text || '').trim();
        if (!to || !body) return null;
        this._sendServer(encodeMessageUser(to, body));
        const list = this.privateMessages.get(to) || [];
        const entry = {
            id: Date.now(),
            from: this.store.data.username,
            to,
            text: body,
            timestamp: Date.now(),
            outgoing: true,
        };
        list.push(entry);
        if (list.length > 200) list.shift();
        this.privateMessages.set(to, list);
        this.emitState('pm', entry);
        return entry;
    }

    watchFriend(username) {
        const u = String(username || '').trim();
        if (!u) return;
        if (!this.store.data.friends.includes(u)) {
            this.store.saveConfig({ friends: [...this.store.data.friends, u] });
        }
        if (this.isConnected()) {
            this._sendServer(encodeWatchUser(u));
            this._sendServer(encodeGetUserStatus(u));
            this._sendServer(encodeGetUserStats(u));
        }
    }

    removeFriend(username) {
        this.store.saveConfig({ friends: this.store.data.friends.filter(f => f !== username) });
        this.friends.delete(username);
    }

    addWishlist(query) {
        const q = String(query || '').trim();
        if (!q) return this.store.data.wishlist;
        if (!this.store.data.wishlist.includes(q)) {
            this.store.saveConfig({ wishlist: [...this.store.data.wishlist, q] });
            if (this.isConnected()) this.startSearch(q, { wishlist: true });
        }
        return this.store.data.wishlist;
    }

    removeWishlist(query) {
        this.store.saveConfig({ wishlist: this.store.data.wishlist.filter(q => q !== query) });
        return this.store.data.wishlist;
    }

    _runWishlistTick() {
        if (!this.isConnected()) return;
        for (const q of this.store.data.wishlist) {
            try { this.startSearch(q, { wishlist: true }); } catch {}
        }
    }
}
