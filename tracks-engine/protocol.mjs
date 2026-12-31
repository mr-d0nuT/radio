/**
 * Clean-room Soulseek binary protocol codec (zero dependencies).
 * Implements little-endian framing, Server/Peer/PeerInit/Distributed
 * message encoders/decoders, MD5 login hash, and zlib payload helpers.
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

// ---------- Opcodes ----------

export const SERVER_MSG = Object.freeze({
    LOGIN: 1,
    SET_WAIT_PORT: 2,
    GET_PEER_ADDRESS: 3,
    WATCH_USER: 5,
    GET_USER_STATUS: 7,
    SAY_IN_CHAT_ROOM: 13,
    JOIN_ROOM: 14,
    LEAVE_ROOM: 15,
    USER_JOINED_ROOM: 16,
    USER_LEFT_ROOM: 17,
    CONNECT_TO_PEER: 18,
    MESSAGE_USER: 22,
    MESSAGE_ACKED: 23,
    FILE_SEARCH: 26,
    SET_STATUS: 28,
    PING: 32,
    SHARED_FOLDERS_FILES: 35,
    GET_USER_STATS: 36,
    QUEUED_DOWNLOADS: 40,
    RELOGGED: 41,
    USER_SEARCH: 42,
    ADD_THING_I_LIKE: 51,
    REMOVE_THING_I_LIKE: 52,
    ROOM_LIST: 64,
    PRIVILEGED_USERS: 69,
    HAVE_NO_PARENT: 71,
    SEARCH_REQUEST: 93,
    PARENT_MIN_SPEED: 83,
    PARENT_SPEED_RATIO: 84,
    CHECK_PRIVILEGES: 92,
    ACCEPT_CHILDREN: 100,
    POSSIBLE_PARENTS: 102,
    WISHLIST_SEARCH: 103,
    WISHLIST_INTERVAL: 104,
    ROOM_TICKERS: 113,
    ROOM_TICKER_ADD: 114,
    ROOM_TICKER_REMOVE: 115,
    ROOM_TICKER_SET: 116,
    ROOM_SEARCH: 120,
    SEND_UPLOAD_SPEED: 121,
    BRANCH_LEVEL: 126,
    BRANCH_ROOT: 127,
    EXCLUDED_SEARCH_PHRASES: 160,
    CANT_CONNECT_TO_PEER: 1001,
});

export const PEER_INIT_MSG = Object.freeze({
    PIERCE_FIREWALL: 0,
    PEER_INIT: 1,
});

export const PEER_MSG = Object.freeze({
    SHARES_REQUEST: 4,
    SHARES_REPLY: 5,
    FILE_SEARCH_REQUEST: 8,
    FILE_SEARCH_RESPONSE: 9,
    USER_INFO_REQUEST: 15,
    USER_INFO_REPLY: 16,
    FOLDER_CONTENTS_REQUEST: 36,
    FOLDER_CONTENTS_REPLY: 37,
    TRANSFER_REQUEST: 40,
    TRANSFER_REPLY: 41,
    QUEUE_UPLOAD: 43,
    PLACE_IN_QUEUE: 44,
    UPLOAD_FAILED: 46,
    UPLOAD_DENIED: 50,
    PLACE_IN_QUEUE_REQUEST: 51,
});

export const DIST_MSG = Object.freeze({
    PING: 0,
    SEARCH: 3,
    BRANCH_LEVEL: 4,
    BRANCH_ROOT: 5,
    EMBEDDED_MESSAGE: 93,
});

export const TRANSFER_DIR = Object.freeze({
    DOWNLOAD: 0, // Requesting peer to send a file to us
    UPLOAD: 1,   // Telling peer we want to upload a file to them
});

export const USER_STATUS = Object.freeze({
    OFFLINE: 0,
    AWAY: 1,
    ONLINE: 2,
});

export const FILE_ATTR = Object.freeze({
    BITRATE: 0,
    DURATION: 1,
    VBR: 2,
    ENCODER: 3,
    SAMPLE_RATE: 4,
    BIT_DEPTH: 5,
});

export const CLIENT_VERSION = 160;
export const CLIENT_MINOR_VERSION = 1;
export const DEFAULT_SERVER_HOST = 'server.slsknet.org';
export const DEFAULT_SERVER_PORT = 2242;

// ---------- Binary Writer ----------

export class ByteWriter {
    constructor() {
        this.chunks = [];
    }

    u8(v) {
        const b = Buffer.allocUnsafe(1);
        b.writeUInt8(v & 0xff, 0);
        this.chunks.push(b);
        return this;
    }

    bool(v) {
        return this.u8(v ? 1 : 0);
    }

    u16(v) {
        const b = Buffer.allocUnsafe(2);
        b.writeUInt16LE(v & 0xffff, 0);
        this.chunks.push(b);
        return this;
    }

    u32(v) {
        const b = Buffer.allocUnsafe(4);
        b.writeUInt32LE(v >>> 0, 0);
        this.chunks.push(b);
        return this;
    }

    u64(v) {
        const b = Buffer.allocUnsafe(8);
        b.writeBigUInt64LE(BigInt(v), 0);
        this.chunks.push(b);
        return this;
    }

    bytes(buf) {
        this.chunks.push(Buffer.isBuffer(buf) ? buf : Buffer.from(buf));
        return this;
    }

    str(s) {
        const raw = Buffer.from(String(s ?? ''), 'utf8');
        this.u32(raw.length);
        this.chunks.push(raw);
        return this;
    }

    build() {
        return Buffer.concat(this.chunks);
    }

    /** Wrap payload with [uint32LE length][uint32LE code][payload] */
    frame32(code) {
        const body = this.build();
        const header = Buffer.allocUnsafe(8);
        header.writeUInt32LE(4 + body.length, 0);
        header.writeUInt32LE(code >>> 0, 4);
        return Buffer.concat([header, body]);
    }

    /** Wrap payload with [uint32LE length][uint8 code][payload] */
    frame8(code) {
        const body = this.build();
        const header = Buffer.allocUnsafe(5);
        header.writeUInt32LE(1 + body.length, 0);
        header.writeUInt8(code & 0xff, 4);
        return Buffer.concat([header, body]);
    }
}

// ---------- Binary Reader ----------

export class ByteReader {
    constructor(buf, offset = 0) {
        this.buf = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
        this.off = offset;
    }

    get remaining() {
        return Math.max(0, this.buf.length - this.off);
    }

    ensure(n) {
        if (this.off + n > this.buf.length) {
            throw new RangeError(`Truncated Soulseek packet: need ${n} bytes, have ${this.remaining}`);
        }
    }

    u8() {
        this.ensure(1);
        const v = this.buf.readUInt8(this.off);
        this.off += 1;
        return v;
    }

    bool() {
        return this.u8() !== 0;
    }

    u16() {
        this.ensure(2);
        const v = this.buf.readUInt16LE(this.off);
        this.off += 2;
        return v;
    }

    u32() {
        this.ensure(4);
        const v = this.buf.readUInt32LE(this.off);
        this.off += 4;
        return v;
    }

    u32be() {
        this.ensure(4);
        const v = this.buf.readUInt32BE(this.off);
        this.off += 4;
        return v;
    }

    u64() {
        this.ensure(8);
        const v = this.buf.readBigUInt64LE(this.off);
        this.off += 8;
        return Number(v);
    }

    bytes(n) {
        this.ensure(n);
        const slice = this.buf.subarray(this.off, this.off + n);
        this.off += n;
        return slice;
    }

    rest() {
        const slice = this.buf.subarray(this.off);
        this.off = this.buf.length;
        return slice;
    }

    str() {
        const len = this.u32();
        if (len > 32 * 1024 * 1024) {
            throw new RangeError(`Soulseek string too large: ${len}`);
        }
        return this.bytes(len).toString('utf8');
    }
}

// ---------- Stream Frame Accumulator ----------

/**
 * Splits a TCP byte stream into length-prefixed Soulseek frames.
 * Each emitted Buffer is the frame payload (excluding the 4-byte length prefix).
 */
export class FrameDecoder {
    constructor(maxFrameBytes = 64 * 1024 * 1024) {
        this.buffer = Buffer.alloc(0);
        this.maxFrameBytes = maxFrameBytes;
    }

    /**
     * Reads at most one complete length-prefixed frame, leaving any trailing raw
     * bytes untouched in `this.buffer` (essential for PeerInit 'F' transfer sockets
     * where raw ticket/offset bytes follow the PeerInit frame immediately).
     */
    popOne(chunk) {
        if (chunk && chunk.length > 0) {
            this.buffer = this.buffer.length === 0
                ? Buffer.from(chunk)
                : Buffer.concat([this.buffer, chunk]);
        }
        if (this.buffer.length < 4) return null;
        const len = this.buffer.readUInt32LE(0);
        if (len > this.maxFrameBytes) {
            throw new RangeError(`Soulseek frame exceeds max size: ${len}`);
        }
        if (this.buffer.length < 4 + len) return null;
        const frame = this.buffer.subarray(4, 4 + len);
        this.buffer = this.buffer.subarray(4 + len);
        return frame;
    }

    push(chunk) {
        if (chunk && chunk.length > 0) {
            this.buffer = this.buffer.length === 0
                ? Buffer.from(chunk)
                : Buffer.concat([this.buffer, chunk]);
        }
        const frames = [];
        while (this.buffer.length >= 4) {
            const frame = this.popOne();
            if (!frame) break;
            frames.push(frame);
        }
        return frames;
    }
}

// ---------- Helpers ----------

export function loginHash(username, password) {
    return crypto.createHash('md5').update(`${username}${password}`, 'utf8').digest('hex');
}

export function ipFromU32LE(val) {
    // Soulseek server sends IPv4 octets in little-endian integer (lowest byte = last octet or vice versa).
    const b0 = (val >>> 24) & 0xff;
    const b1 = (val >>> 16) & 0xff;
    const b2 = (val >>> 8) & 0xff;
    const b3 = val & 0xff;
    return `${b0}.${b1}.${b2}.${b3}`;
}

export function ipToU32(ip) {
    const parts = String(ip || '0.0.0.0').split('.').map(n => Number(n) & 0xff);
    while (parts.length < 4) parts.push(0);
    return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

export function readFileAttributes(reader) {
    const count = reader.u32();
    const attrs = {};
    for (let i = 0; i < count; i++) {
        const code = reader.u32();
        const val = reader.u32();
        if (code === FILE_ATTR.BITRATE) attrs.bitrate = val;
        else if (code === FILE_ATTR.DURATION) attrs.duration = val;
        else if (code === FILE_ATTR.VBR) attrs.vbr = val !== 0;
        else if (code === FILE_ATTR.SAMPLE_RATE) attrs.sampleRate = val;
        else if (code === FILE_ATTR.BIT_DEPTH) attrs.bitDepth = val;
        else attrs[`attr_${code}`] = val;
    }
    return attrs;
}

export function writeFileAttributes(writer, attrs = {}) {
    const pairs = [];
    if (attrs.bitrate > 0) pairs.push([FILE_ATTR.BITRATE, Math.round(attrs.bitrate)]);
    if (attrs.duration > 0) pairs.push([FILE_ATTR.DURATION, Math.round(attrs.duration)]);
    if (attrs.vbr !== undefined) pairs.push([FILE_ATTR.VBR, attrs.vbr ? 1 : 0]);
    if (attrs.sampleRate > 0) pairs.push([FILE_ATTR.SAMPLE_RATE, Math.round(attrs.sampleRate)]);
    if (attrs.bitDepth > 0) pairs.push([FILE_ATTR.BIT_DEPTH, Math.round(attrs.bitDepth)]);
    writer.u32(pairs.length);
    for (const [k, v] of pairs) {
        writer.u32(k).u32(v);
    }
}

export function readFileList(reader) {
    const count = reader.u32();
    const files = [];
    for (let i = 0; i < count; i++) {
        const code = reader.u8();
        const filename = reader.str();
        const size = reader.u64();
        const ext = reader.str();
        const attrs = readFileAttributes(reader);
        files.push({ code, filename, size, ext, ...attrs });
    }
    return files;
}

export function writeFileList(writer, files) {
    writer.u32(files.length);
    for (const f of files) {
        writer.u8(f.code ?? 1)
            .str(f.filename)
            .u64(f.size ?? 0)
            .str(f.ext ?? '');
        writeFileAttributes(writer, f);
    }
}

export function readDirectoryList(reader) {
    const numDirs = reader.u32();
    const dirs = [];
    for (let i = 0; i < numDirs; i++) {
        const name = reader.str();
        const files = readFileList(reader);
        dirs.push({ name, files });
    }
    return dirs;
}

export function writeDirectoryList(writer, dirs) {
    writer.u32(dirs.length);
    for (const d of dirs) {
        writer.str(d.name);
        writeFileList(writer, d.files || []);
    }
}

// ---------- Server Message Encoders ----------

export function encodeLogin(username, password, version = CLIENT_VERSION, minorVersion = CLIENT_MINOR_VERSION) {
    return new ByteWriter()
        .str(username)
        .str(password)
        .u32(version)
        .str(loginHash(username, password))
        .u32(minorVersion)
        .frame32(SERVER_MSG.LOGIN);
}

export function encodeSetWaitPort(port, obfuscationType = 0, obfuscatedPort = 0) {
    const w = new ByteWriter().u32(port);
    if (obfuscatedPort > 0) w.u32(obfuscationType).u32(obfuscatedPort);
    return w.frame32(SERVER_MSG.SET_WAIT_PORT);
}

export function encodeGetPeerAddress(username) {
    return new ByteWriter().str(username).frame32(SERVER_MSG.GET_PEER_ADDRESS);
}

export function encodeWatchUser(username) {
    return new ByteWriter().str(username).frame32(SERVER_MSG.WATCH_USER);
}

export function encodeGetUserStatus(username) {
    return new ByteWriter().str(username).frame32(SERVER_MSG.GET_USER_STATUS);
}

export function encodeGetUserStats(username) {
    return new ByteWriter().str(username).frame32(SERVER_MSG.GET_USER_STATS);
}

export function encodeSetStatus(status) {
    return new ByteWriter().u32(status).frame32(SERVER_MSG.SET_STATUS);
}

export function encodeSharedFoldersFiles(folders, files) {
    return new ByteWriter().u32(folders).u32(files).frame32(SERVER_MSG.SHARED_FOLDERS_FILES);
}

export function encodeFileSearch(token, query) {
    return new ByteWriter().u32(token).str(query).frame32(SERVER_MSG.FILE_SEARCH);
}

export function encodeWishlistSearch(token, query) {
    return new ByteWriter().u32(token).str(query).frame32(SERVER_MSG.WISHLIST_SEARCH);
}

export function encodeConnectToPeer(token, username, type = 'P') {
    return new ByteWriter().u32(token).str(username).str(type).frame32(SERVER_MSG.CONNECT_TO_PEER);
}

export function encodeCantConnectToPeer(token, username) {
    return new ByteWriter().u32(token).str(username).frame32(SERVER_MSG.CANT_CONNECT_TO_PEER);
}

export function encodeJoinRoom(room, isPrivate = false) {
    return new ByteWriter().str(room).bool(isPrivate).frame32(SERVER_MSG.JOIN_ROOM);
}

export function encodeLeaveRoom(room) {
    return new ByteWriter().str(room).frame32(SERVER_MSG.LEAVE_ROOM);
}

export function encodeSayInRoom(room, message) {
    return new ByteWriter().str(room).str(message).frame32(SERVER_MSG.SAY_IN_CHAT_ROOM);
}

export function encodeMessageUser(username, message) {
    return new ByteWriter().str(username).str(message).frame32(SERVER_MSG.MESSAGE_USER);
}

export function encodeMessageAcked(id) {
    return new ByteWriter().u32(id).frame32(SERVER_MSG.MESSAGE_ACKED);
}

export function encodeRoomList() {
    return new ByteWriter().frame32(SERVER_MSG.ROOM_LIST);
}

export function encodePing() {
    return new ByteWriter().frame32(SERVER_MSG.PING);
}

export function encodeHaveNoParent(flag = true) {
    return new ByteWriter().bool(flag).frame32(SERVER_MSG.HAVE_NO_PARENT);
}

export function encodeAcceptChildren(flag = false) {
    return new ByteWriter().bool(flag).frame32(SERVER_MSG.ACCEPT_CHILDREN);
}

export function encodeSendUploadSpeed(bytesPerSec) {
    return new ByteWriter().u32(bytesPerSec).frame32(SERVER_MSG.SEND_UPLOAD_SPEED);
}

export function encodeBranchLevel(level) {
    return new ByteWriter().u32(level >>> 0).frame32(SERVER_MSG.BRANCH_LEVEL);
}

export function encodeBranchRoot(root) {
    return new ByteWriter().str(root).frame32(SERVER_MSG.BRANCH_ROOT);
}

// ---------- Server Message Decoder ----------

export function decodeServerMessage(frame) {
    const r = new ByteReader(frame);
    const code = r.u32();
    switch (code) {
        case SERVER_MSG.LOGIN: {
            const success = r.bool();
            if (success) {
                const greeting = r.str();
                const ip = r.remaining >= 4 ? ipFromU32LE(r.u32()) : null;
                const hash = r.remaining >= 4 ? r.str() : '';
                const isSupporter = r.remaining >= 1 ? r.bool() : false;
                return { code, type: 'LOGIN', success, greeting, ip, hash, isSupporter };
            }
            const reason = r.remaining >= 4 ? r.str() : 'UNKNOWN';
            return { code, type: 'LOGIN', success, reason };
        }
        case SERVER_MSG.GET_PEER_ADDRESS: {
            const username = r.str();
            const ip = ipFromU32LE(r.u32());
            const port = r.u32();
            const obfuscationType = r.remaining >= 4 ? r.u32() : 0;
            const obfuscatedPort = r.remaining >= 2 ? r.u16() : 0;
            return { code, type: 'GET_PEER_ADDRESS', username, ip, port, obfuscationType, obfuscatedPort };
        }
        case SERVER_MSG.WATCH_USER: {
            const username = r.str();
            const exists = r.bool();
            if (!exists) return { code, type: 'WATCH_USER', username, exists };
            const status = r.u32();
            const avgSpeed = r.u32();
            const files = r.u64();
            const dirs = r.u32();
            const country = r.remaining >= 4 ? r.str() : '';
            return { code, type: 'WATCH_USER', username, exists, status, avgSpeed, files, dirs, country };
        }
        case SERVER_MSG.GET_USER_STATUS: {
            const username = r.str();
            const status = r.u32();
            const privileged = r.remaining >= 1 ? r.bool() : false;
            return { code, type: 'GET_USER_STATUS', username, status, privileged };
        }
        case SERVER_MSG.GET_USER_STATS: {
            const username = r.str();
            const avgSpeed = r.u32();
            const files = r.u64();
            const dirs = r.u32();
            return { code, type: 'GET_USER_STATS', username, avgSpeed, files, dirs };
        }
        case SERVER_MSG.CONNECT_TO_PEER: {
            const username = r.str();
            const connType = r.str();
            const ip = ipFromU32LE(r.u32());
            const port = r.u32();
            const token = r.u32();
            const privileged = r.remaining >= 1 ? r.bool() : false;
            const obfuscationType = r.remaining >= 4 ? r.u32() : 0;
            const obfuscatedPort = r.remaining >= 4 ? r.u32() : 0;
            return { code, type: 'CONNECT_TO_PEER', username, connType, ip, port, token, privileged, obfuscationType, obfuscatedPort };
        }
        case SERVER_MSG.CANT_CONNECT_TO_PEER: {
            const token = r.u32();
            const username = r.str();
            return { code, type: 'CANT_CONNECT_TO_PEER', token, username };
        }
        case SERVER_MSG.FILE_SEARCH: {
            const username = r.str();
            const token = r.u32();
            const query = r.str();
            return { code, type: 'FILE_SEARCH', username, token, query };
        }
        case SERVER_MSG.SAY_IN_CHAT_ROOM: {
            const room = r.str();
            const username = r.str();
            const message = r.str();
            return { code, type: 'SAY_IN_CHAT_ROOM', room, username, message };
        }
        case SERVER_MSG.JOIN_ROOM: {
            const room = r.str();
            const userCount = r.u32();
            const users = [];
            for (let i = 0; i < userCount; i++) users.push(r.str());
            if (r.remaining >= 4) {
                const statusCount = r.u32();
                const statuses = [];
                for (let i = 0; i < statusCount; i++) statuses.push(r.u32());
                users.forEach((u, i) => { users[i] = { username: u, status: statuses[i] ?? 0 }; });
            }
            return { code, type: 'JOIN_ROOM', room, users };
        }
        case SERVER_MSG.LEAVE_ROOM: {
            return { code, type: 'LEAVE_ROOM', room: r.str() };
        }
        case SERVER_MSG.USER_JOINED_ROOM: {
            const room = r.str();
            const username = r.str();
            const status = r.remaining >= 4 ? r.u32() : USER_STATUS.ONLINE;
            return { code, type: 'USER_JOINED_ROOM', room, username, status };
        }
        case SERVER_MSG.USER_LEFT_ROOM: {
            return { code, type: 'USER_LEFT_ROOM', room: r.str(), username: r.str() };
        }
        case SERVER_MSG.MESSAGE_USER: {
            const id = r.u32();
            const timestamp = r.u32();
            const username = r.str();
            const message = r.str();
            const isAdmin = r.remaining >= 1 ? r.bool() : false;
            return { code, type: 'MESSAGE_USER', id, timestamp, username, message, isAdmin };
        }
        case SERVER_MSG.ROOM_LIST: {
            const count = r.u32();
            const names = [];
            for (let i = 0; i < count; i++) names.push(r.str());
            const counts = [];
            const cCount = r.remaining >= 4 ? r.u32() : 0;
            for (let i = 0; i < cCount; i++) counts.push(r.u32());
            const rooms = names.map((name, i) => ({ name, users: counts[i] ?? 0 }));
            return { code, type: 'ROOM_LIST', rooms };
        }
        case SERVER_MSG.POSSIBLE_PARENTS: {
            const count = r.u32();
            const parents = [];
            for (let i = 0; i < count; i++) {
                const username = r.str();
                const ip = ipFromU32LE(r.u32());
                const port = r.u32();
                parents.push({ username, ip, port });
            }
            return { code, type: 'POSSIBLE_PARENTS', parents };
        }
        case SERVER_MSG.RELOGGED:
            return { code, type: 'RELOGGED' };
        case SERVER_MSG.PING:
            return { code, type: 'PING' };
        default:
            return { code, type: 'UNKNOWN', raw: r.rest() };
    }
}

// ---------- PeerInit Encoders / Decoders ----------

export function encodePierceFirewall(token) {
    return new ByteWriter().u32(token).frame8(PEER_INIT_MSG.PIERCE_FIREWALL);
}

export function encodePeerInit(username, connType, token) {
    return new ByteWriter().str(username).str(connType).u32(token).frame8(PEER_INIT_MSG.PEER_INIT);
}

export function decodePeerInit(frame) {
    const r = new ByteReader(frame);
    const code = r.u8();
    if (code === PEER_INIT_MSG.PIERCE_FIREWALL) {
        return { code, type: 'PIERCE_FIREWALL', token: r.u32() };
    }
    if (code === PEER_INIT_MSG.PEER_INIT) {
        return {
            code,
            type: 'PEER_INIT',
            username: r.str(),
            connType: r.str(),
            token: r.u32(),
        };
    }
    return { code, type: 'UNKNOWN' };
}

// ---------- Peer (`P`) Message Encoders / Decoders ----------

export function encodeSharesRequest() {
    return new ByteWriter().frame32(PEER_MSG.SHARES_REQUEST);
}

export function encodeSharesReply(dirs, privateDirs = []) {
    const inner = new ByteWriter();
    writeDirectoryList(inner, dirs);
    inner.u32(0); // legacy unknown field
    writeDirectoryList(inner, privateDirs);
    const compressed = zlib.deflateSync(inner.build());
    return new ByteWriter().bytes(compressed).frame32(PEER_MSG.SHARES_REPLY);
}

export function encodeFileSearchResponse({ username, token, files, slotFree = true, avgSpeed = 0, queueLen = 0, privateFiles = [] }) {
    const inner = new ByteWriter()
        .str(username)
        .u32(token);
    writeFileList(inner, files);
    inner.bool(slotFree).u32(avgSpeed).u32(queueLen).u32(0); // unknown=0
    if (privateFiles.length > 0) writeFileList(inner, privateFiles);
    else inner.u32(0);
    const compressed = zlib.deflateSync(inner.build());
    return new ByteWriter().bytes(compressed).frame32(PEER_MSG.FILE_SEARCH_RESPONSE);
}

export function encodeUserInfoRequest() {
    return new ByteWriter().frame32(PEER_MSG.USER_INFO_REQUEST);
}

export function encodeUserInfoReply({ description = '', totalUploads = 0, queueSize = 0, slotsFull = false } = {}) {
    return new ByteWriter()
        .str(description)
        .bool(false)
        .u32(totalUploads)
        .u32(queueSize)
        .bool(slotsFull)
        .frame32(PEER_MSG.USER_INFO_REPLY);
}

export function encodeFolderContentsRequest(token, folder) {
    return new ByteWriter().u32(token).str(folder).frame32(PEER_MSG.FOLDER_CONTENTS_REQUEST);
}

/** La resposta: una carpeta i, segons el client, les de dins, amb el mateix format que tot el que es comparteix. */
export function encodeFolderContentsReply(token, folder, dirs) {
    const inner = new ByteWriter().u32(token).str(folder);
    writeDirectoryList(inner, dirs);
    return new ByteWriter().bytes(zlib.deflateSync(inner.build())).frame32(PEER_MSG.FOLDER_CONTENTS_REPLY);
}

export function encodeTransferRequest(direction, token, filename, size = 0) {
    const w = new ByteWriter().u32(direction).u32(token).str(filename);
    if (direction === TRANSFER_DIR.UPLOAD) w.u64(size);
    return w.frame32(PEER_MSG.TRANSFER_REQUEST);
}

export function encodeTransferReply(token, allowed, sizeOrReason) {
    const w = new ByteWriter().u32(token).bool(allowed);
    if (allowed) {
        if (typeof sizeOrReason === 'number' && sizeOrReason > 0) w.u64(sizeOrReason);
    } else {
        w.str(String(sizeOrReason || 'File not shared.'));
    }
    return w.frame32(PEER_MSG.TRANSFER_REPLY);
}

export function encodeQueueUpload(filename) {
    return new ByteWriter().str(filename).frame32(PEER_MSG.QUEUE_UPLOAD);
}

export function encodePlaceInQueue(filename, place) {
    return new ByteWriter().str(filename).u32(place).frame32(PEER_MSG.PLACE_IN_QUEUE);
}

export function encodePlaceInQueueRequest(filename) {
    return new ByteWriter().str(filename).frame32(PEER_MSG.PLACE_IN_QUEUE_REQUEST);
}

export function encodeUploadDenied(filename, reason) {
    return new ByteWriter().str(filename).str(reason).frame32(PEER_MSG.UPLOAD_DENIED);
}

export function encodeUploadFailed(filename) {
    return new ByteWriter().str(filename).frame32(PEER_MSG.UPLOAD_FAILED);
}

export function decodePeerMessage(frame) {
    const r = new ByteReader(frame);
    const code = r.u32();
    switch (code) {
        case PEER_MSG.SHARES_REQUEST:
            return { code, type: 'SHARES_REQUEST' };
        case PEER_MSG.SHARES_REPLY: {
            const inflated = zlib.inflateSync(r.rest());
            const ir = new ByteReader(inflated);
            const dirs = readDirectoryList(ir);
            let privateDirs = [];
            if (ir.remaining >= 4) {
                ir.u32(); // unknown
                if (ir.remaining >= 4) privateDirs = readDirectoryList(ir);
            }
            return { code, type: 'SHARES_REPLY', dirs, privateDirs };
        }
        case PEER_MSG.FILE_SEARCH_REQUEST:
            return { code, type: 'FILE_SEARCH_REQUEST', token: r.u32(), query: r.str() };
        case PEER_MSG.FILE_SEARCH_RESPONSE: {
            const inflated = zlib.inflateSync(r.rest());
            const ir = new ByteReader(inflated);
            const username = ir.str();
            const token = ir.u32();
            const files = readFileList(ir);
            const slotFree = ir.remaining >= 1 ? ir.bool() : false;
            const avgSpeed = ir.remaining >= 4 ? ir.u32() : 0;
            const queueLen = ir.remaining >= 4 ? ir.u32() : 0;
            if (ir.remaining >= 4) ir.u32(); // unknown
            const privateFiles = ir.remaining >= 4 ? readFileList(ir) : [];
            return { code, type: 'FILE_SEARCH_RESPONSE', username, token, files, slotFree, avgSpeed, queueLen, privateFiles };
        }
        case PEER_MSG.USER_INFO_REQUEST:
            return { code, type: 'USER_INFO_REQUEST' };
        case PEER_MSG.USER_INFO_REPLY: {
            const description = r.str();
            const hasPicture = r.bool();
            let picture = null;
            if (hasPicture && r.remaining >= 4) {
                const len = r.u32();
                if (len <= r.remaining) picture = r.bytes(len);
            }
            const totalUploads = r.remaining >= 4 ? r.u32() : 0;
            const queueSize = r.remaining >= 4 ? r.u32() : 0;
            const slotsFull = r.remaining >= 1 ? r.bool() : false;
            return { code, type: 'USER_INFO_REPLY', description, hasPicture, picture, totalUploads, queueSize, slotsFull };
        }
        case PEER_MSG.FOLDER_CONTENTS_REQUEST:
            return { code, type: 'FOLDER_CONTENTS_REQUEST', token: r.u32(), folder: r.str() };
        case PEER_MSG.FOLDER_CONTENTS_REPLY: {
            const ir = new ByteReader(zlib.inflateSync(r.rest(), { maxOutputLength: 32 << 20 }));
            return { code, type: 'FOLDER_CONTENTS_REPLY', token: ir.u32(), folder: ir.str(), dirs: readDirectoryList(ir) };
        }
        case PEER_MSG.TRANSFER_REQUEST: {
            const direction = r.u32();
            const token = r.u32();
            const filename = r.str();
            const size = direction === TRANSFER_DIR.UPLOAD && r.remaining >= 8 ? r.u64() : 0;
            return { code, type: 'TRANSFER_REQUEST', direction, token, filename, size };
        }
        case PEER_MSG.TRANSFER_REPLY: {
            const token = r.u32();
            const allowed = r.bool();
            if (allowed) {
                const size = r.remaining >= 8 ? r.u64() : null;
                return { code, type: 'TRANSFER_REPLY', token, allowed, size };
            }
            const reason = r.remaining >= 4 ? r.str() : 'Denied';
            return { code, type: 'TRANSFER_REPLY', token, allowed, reason };
        }
        case PEER_MSG.QUEUE_UPLOAD:
            return { code, type: 'QUEUE_UPLOAD', filename: r.str() };
        case PEER_MSG.PLACE_IN_QUEUE:
            return { code, type: 'PLACE_IN_QUEUE', filename: r.str(), place: r.u32() };
        case PEER_MSG.PLACE_IN_QUEUE_REQUEST:
            return { code, type: 'PLACE_IN_QUEUE_REQUEST', filename: r.str() };
        case PEER_MSG.UPLOAD_DENIED:
            return { code, type: 'UPLOAD_DENIED', filename: r.str(), reason: r.str() };
        case PEER_MSG.UPLOAD_FAILED:
            return { code, type: 'UPLOAD_FAILED', filename: r.str() };
        default:
            return { code, type: 'UNKNOWN', raw: r.rest() };
    }
}

// ---------- Distributed (`D`) Decoder ----------

export function decodeDistributedMessage(frame) {
    const r = new ByteReader(frame);
    const code = r.u8();
    if (code === DIST_MSG.SEARCH) {
        const unknown = r.u32();
        const username = r.str();
        const token = r.u32();
        const query = r.str();
        return { code, type: 'SEARCH', unknown, username, token, query };
    }
    if (code === DIST_MSG.BRANCH_LEVEL) return { code, type: 'BRANCH_LEVEL', level: r.u32() };
    if (code === DIST_MSG.BRANCH_ROOT) return { code, type: 'BRANCH_ROOT', root: r.str() };
    if (code === DIST_MSG.PING) return { code, type: 'PING' };
    return { code, type: 'UNKNOWN', raw: r.rest() };
}

// ---------- Transfer Raw Helpers ----------

export function encodeTransferTicket(token) {
    const b = Buffer.allocUnsafe(4);
    b.writeUInt32LE(token >>> 0, 0);
    return b;
}

export function encodeTransferOffset(offset = 0) {
    const b = Buffer.allocUnsafe(8);
    b.writeBigUInt64LE(BigInt(offset), 0);
    return b;
}

export function decodeTransferOffset(buf) {
    if (buf.length < 8) return null;
    return Number(buf.readBigUInt64LE(0));
}

export function splitVirtualPath(virtualPath) {
    const normalized = String(virtualPath || '').replace(/\//g, '\\');
    const idx = normalized.lastIndexOf('\\');
    if (idx === -1) return { dir: '', name: normalized };
    return { dir: normalized.slice(0, idx), name: normalized.slice(idx + 1) };
}

export function fileExt(filename) {
    const base = splitVirtualPath(filename).name;
    const dot = base.lastIndexOf('.');
    return dot === -1 ? '' : base.slice(dot + 1).toLowerCase();
}
