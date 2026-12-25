/**
 * Minimal RFC 6455 WebSocket server helper (zero dependencies).
 * Supports upgrade handshake, text frame encoding/decoding, ping/pong, and close.
 */
import crypto from 'node:crypto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function computeAcceptKey(secWebSocketKey) {
    return crypto
        .createHash('sha1')
        .update(`${secWebSocketKey}${WS_GUID}`, 'utf8')
        .digest('base64');
}

export function encodeWsFrame(payload, opcode = 0x01) {
    const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
    const len = data.length;
    let header;
    if (len < 126) {
        header = Buffer.allocUnsafe(2);
        header[0] = 0x80 | (opcode & 0x0f);
        header[1] = len;
    } else if (len < 65536) {
        header = Buffer.allocUnsafe(4);
        header[0] = 0x80 | (opcode & 0x0f);
        header[1] = 126;
        header.writeUInt16BE(len, 2);
    } else {
        header = Buffer.allocUnsafe(10);
        header[0] = 0x80 | (opcode & 0x0f);
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, data]);
}

export class WsFrameParser {
    constructor(maxBytes = 1024 * 1024) {
        this.buffer = Buffer.alloc(0);
        this.maxBytes = maxBytes;
    }

    push(chunk) {
        this.buffer = this.buffer.length === 0
            ? Buffer.from(chunk)
            : Buffer.concat([this.buffer, chunk]);
        const messages = [];
        while (this.buffer.length >= 2) {
            const b0 = this.buffer[0];
            const b1 = this.buffer[1];
            const opcode = b0 & 0x0f;
            const masked = (b1 & 0x80) !== 0;
            let len = b1 & 0x7f;
            let offset = 2;
            if (len === 126) {
                if (this.buffer.length < 4) break;
                len = this.buffer.readUInt16BE(2);
                offset = 4;
            } else if (len === 127) {
                if (this.buffer.length < 10) break;
                const bigLen = this.buffer.readBigUInt64BE(2);
                if (bigLen > BigInt(this.maxBytes)) throw new RangeError('WS frame too large');
                len = Number(bigLen);
                offset = 10;
            }
            if (len > this.maxBytes) throw new RangeError('WS frame too large');
            const maskLen = masked ? 4 : 0;
            if (this.buffer.length < offset + maskLen + len) break;
            const mask = masked ? this.buffer.subarray(offset, offset + 4) : null;
            offset += maskLen;
            const payload = Buffer.from(this.buffer.subarray(offset, offset + len));
            if (mask) {
                for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
            }
            this.buffer = this.buffer.subarray(offset + len);
            messages.push({ opcode, payload });
        }
        return messages;
    }
}

export class WsHub {
    constructor() {
        this.clients = new Set();
    }

    handleUpgrade(req, socket, head) {
        const key = req.headers['sec-websocket-key'];
        if (!key) {
            socket.destroy();
            return;
        }
        const accept = computeAcceptKey(key);
        socket.write(
            'HTTP/1.1 101 Switching Protocols\r\n' +
            'Upgrade: websocket\r\n' +
            'Connection: Upgrade\r\n' +
            `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
        );
        const parser = new WsFrameParser();
        this.clients.add(socket);

        const cleanup = () => {
            this.clients.delete(socket);
        };
        socket.on('close', cleanup);
        socket.on('error', cleanup);
        socket.on('data', chunk => {
            try {
                for (const frame of parser.push(chunk)) {
                    if (frame.opcode === 0x08) {
                        socket.end(encodeWsFrame(Buffer.alloc(0), 0x08));
                        cleanup();
                    } else if (frame.opcode === 0x09) {
                        socket.write(encodeWsFrame(frame.payload, 0x0a));
                    }
                }
            } catch {
                socket.destroy();
                cleanup();
            }
        });
        if (head && head.length > 0) socket.emit('data', head);
    }

    broadcast(event, data) {
        if (this.clients.size === 0) return;
        const frame = encodeWsFrame(JSON.stringify({ event, data, ts: Date.now() }));
        for (const s of this.clients) {
            if (!s.destroyed) s.write(frame);
            else this.clients.delete(s);
        }
    }

    closeAll() {
        for (const s of this.clients) {
            try { s.end(encodeWsFrame(Buffer.alloc(0), 0x08)); } catch {}
            s.destroy();
        }
        this.clients.clear();
    }
}
