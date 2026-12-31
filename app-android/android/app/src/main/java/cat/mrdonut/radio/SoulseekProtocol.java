package cat.mrdonut.radio;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.DataFormatException;
import java.util.zip.Deflater;
import java.util.zip.Inflater;

/**
 * Clean-room Soulseek binary protocol codec in pure Java (zero Android dependencies).
 * Mirrors tracks-engine/protocol.mjs so Android runs Soulseek natively without a server.
 */
final class SoulseekProtocol {

    static final String DEFAULT_HOST = "server.slsknet.org";
    static final int DEFAULT_PORT = 2242;
    static final int CLIENT_VERSION = 160;
    static final int CLIENT_MINOR_VERSION = 1;

    // Server opcodes
    static final int S_LOGIN = 1;
    static final int S_SET_WAIT_PORT = 2;
    static final int S_GET_PEER_ADDRESS = 3;
    static final int S_WATCH_USER = 5;
    static final int S_GET_USER_STATUS = 7;
    static final int S_SAY_IN_CHAT_ROOM = 13;
    static final int S_JOIN_ROOM = 14;
    static final int S_LEAVE_ROOM = 15;
    static final int S_USER_JOINED_ROOM = 16;
    static final int S_USER_LEFT_ROOM = 17;
    static final int S_CONNECT_TO_PEER = 18;
    static final int S_MESSAGE_USER = 22;
    static final int S_MESSAGE_ACKED = 23;
    static final int S_FILE_SEARCH = 26;
    static final int S_SET_STATUS = 28;
    static final int S_PING = 32;
    static final int S_SHARED_FOLDERS_FILES = 35;
    static final int S_GET_USER_STATS = 36;
    static final int S_RELOGGED = 41;
    static final int S_ROOM_LIST = 64;
    static final int S_HAVE_NO_PARENT = 71;
    static final int S_ACCEPT_CHILDREN = 100;
    static final int S_POSSIBLE_PARENTS = 102;
    static final int S_WISHLIST_SEARCH = 103;
    static final int S_BRANCH_LEVEL = 126;
    static final int S_BRANCH_ROOT = 127;
    static final int S_CANT_CONNECT_TO_PEER = 1001;

    // Distributed ('D') opcodes (uint8)
    static final int D_PING = 0;
    static final int D_SEARCH = 3;
    static final int D_BRANCH_LEVEL = 4;
    static final int D_BRANCH_ROOT = 5;

    // PeerInit opcodes (uint8)
    static final int PI_PIERCE_FIREWALL = 0;
    static final int PI_PEER_INIT = 1;

    // Peer opcodes (uint32LE)
    static final int P_SHARES_REQUEST = 4;
    static final int P_SHARES_REPLY = 5;
    static final int P_FILE_SEARCH_REQUEST = 8;
    static final int P_FILE_SEARCH_RESPONSE = 9;
    static final int P_USER_INFO_REQUEST = 15;
    static final int P_USER_INFO_REPLY = 16;
    static final int P_FOLDER_REQUEST = 36;
    static final int P_FOLDER_REPLY = 37;
    static final int P_TRANSFER_REQUEST = 40;
    static final int P_TRANSFER_REPLY = 41;
    static final int P_QUEUE_UPLOAD = 43;
    static final int P_PLACE_IN_QUEUE = 44;
    static final int P_UPLOAD_FAILED = 46;
    static final int P_UPLOAD_DENIED = 50;
    static final int P_PLACE_IN_QUEUE_REQUEST = 51;

    static final int TRANSFER_DOWNLOAD = 0;
    static final int TRANSFER_UPLOAD = 1;

    static final int STATUS_OFFLINE = 0;
    static final int STATUS_AWAY = 1;
    static final int STATUS_ONLINE = 2;

    static final int ATTR_BITRATE = 0;
    static final int ATTR_DURATION = 1;
    static final int ATTR_VBR = 2;
    static final int ATTR_SAMPLE_RATE = 4;
    static final int ATTR_BIT_DEPTH = 5;

    private static final Map<String, String> MIME_BY_EXT = new HashMap<>();
    static {
        MIME_BY_EXT.put("mp3", "audio/mpeg");
        MIME_BY_EXT.put("flac", "audio/flac");
        MIME_BY_EXT.put("m4a", "audio/mp4");
        MIME_BY_EXT.put("aac", "audio/aac");
        MIME_BY_EXT.put("ogg", "audio/ogg");
        MIME_BY_EXT.put("opus", "audio/ogg");
        MIME_BY_EXT.put("wav", "audio/wav");
        MIME_BY_EXT.put("aiff", "audio/aiff");
        MIME_BY_EXT.put("aif", "audio/aiff");
        MIME_BY_EXT.put("alac", "audio/mp4");
    }

    private SoulseekProtocol() {}

    // ---------- Binary Writer ----------

    static final class ByteWriter {
        private final ByteArrayOutputStream out = new ByteArrayOutputStream(128);

        ByteWriter u8(int v) {
            out.write(v & 0xff);
            return this;
        }

        ByteWriter bool(boolean v) {
            return u8(v ? 1 : 0);
        }

        ByteWriter u16(int v) {
            out.write(v & 0xff);
            out.write((v >>> 8) & 0xff);
            return this;
        }

        ByteWriter u32(long v) {
            out.write((int) (v & 0xff));
            out.write((int) ((v >>> 8) & 0xff));
            out.write((int) ((v >>> 16) & 0xff));
            out.write((int) ((v >>> 24) & 0xff));
            return this;
        }

        ByteWriter u64(long v) {
            ByteBuffer bb = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN);
            bb.putLong(v);
            byte[] arr = bb.array();
            out.write(arr, 0, arr.length);
            return this;
        }

        ByteWriter bytes(byte[] data) {
            if (data != null && data.length > 0) out.write(data, 0, data.length);
            return this;
        }

        ByteWriter str(String s) {
            byte[] raw = (s == null ? "" : s).getBytes(StandardCharsets.UTF_8);
            u32(raw.length);
            out.write(raw, 0, raw.length);
            return this;
        }

        byte[] build() {
            return out.toByteArray();
        }

        byte[] frame32(int code) {
            byte[] body = build();
            ByteBuffer bb = ByteBuffer.allocate(8 + body.length).order(ByteOrder.LITTLE_ENDIAN);
            bb.putInt(4 + body.length);
            bb.putInt(code);
            bb.put(body);
            return bb.array();
        }

        byte[] frame8(int code) {
            byte[] body = build();
            ByteBuffer bb = ByteBuffer.allocate(5 + body.length).order(ByteOrder.LITTLE_ENDIAN);
            bb.putInt(1 + body.length);
            bb.put((byte) (code & 0xff));
            bb.put(body);
            return bb.array();
        }
    }

    // ---------- Binary Reader ----------

    static final class ByteReader {
        private final byte[] buf;
        private int off;

        ByteReader(byte[] buf) {
            this.buf = buf;
            this.off = 0;
        }

        int remaining() {
            return Math.max(0, buf.length - off);
        }

        private void ensure(int n) {
            if (off + n > buf.length) {
                throw new IllegalArgumentException("Truncated Soulseek packet: need " + n + ", have " + remaining());
            }
        }

        int u8() {
            ensure(1);
            return buf[off++] & 0xff;
        }

        boolean bool() {
            return u8() != 0;
        }

        int u16() {
            ensure(2);
            int v = (buf[off] & 0xff) | ((buf[off + 1] & 0xff) << 8);
            off += 2;
            return v;
        }

        long u32() {
            ensure(4);
            long v = ((long) (buf[off] & 0xff))
                    | ((long) (buf[off + 1] & 0xff) << 8)
                    | ((long) (buf[off + 2] & 0xff) << 16)
                    | ((long) (buf[off + 3] & 0xff) << 24);
            off += 4;
            return v & 0xffffffffL;
        }

        int i32() {
            return (int) u32();
        }

        long u64() {
            ensure(8);
            long v = ByteBuffer.wrap(buf, off, 8).order(ByteOrder.LITTLE_ENDIAN).getLong();
            off += 8;
            return v;
        }

        byte[] bytes(int n) {
            ensure(n);
            byte[] slice = Arrays.copyOfRange(buf, off, off + n);
            off += n;
            return slice;
        }

        byte[] rest() {
            byte[] slice = Arrays.copyOfRange(buf, off, buf.length);
            off = buf.length;
            return slice;
        }

        String str() {
            long len = u32();
            if (len < 0 || len > 32L * 1024 * 1024) {
                throw new IllegalArgumentException("Soulseek string too large: " + len);
            }
            return new String(bytes((int) len), StandardCharsets.UTF_8);
        }
    }

    // ---------- Stream Frame Decoder ----------

    static final class FrameDecoder {
        private static final int MAX_FRAME = 64 * 1024 * 1024;
        private byte[] buf = new byte[0];

        byte[] popOne(byte[] chunk, int len) {
            if (chunk != null && len > 0) {
                byte[] next = new byte[buf.length + len];
                System.arraycopy(buf, 0, next, 0, buf.length);
                System.arraycopy(chunk, 0, next, buf.length, len);
                buf = next;
            }
            if (buf.length < 4) return null;
            int frameLen = ((buf[0] & 0xff))
                    | ((buf[1] & 0xff) << 8)
                    | ((buf[2] & 0xff) << 16)
                    | ((buf[3] & 0xff) << 24);
            if (frameLen < 0 || frameLen > MAX_FRAME) {
                throw new IllegalArgumentException("Frame exceeds max size: " + frameLen);
            }
            if (buf.length < 4 + frameLen) return null;
            byte[] frame = Arrays.copyOfRange(buf, 4, 4 + frameLen);
            buf = Arrays.copyOfRange(buf, 4 + frameLen, buf.length);
            return frame;
        }

        List<byte[]> push(byte[] chunk, int len) {
            if (chunk != null && len > 0) {
                byte[] next = new byte[buf.length + len];
                System.arraycopy(buf, 0, next, 0, buf.length);
                System.arraycopy(chunk, 0, next, buf.length, len);
                buf = next;
            }
            List<byte[]> frames = new ArrayList<>();
            while (buf.length >= 4) {
                byte[] f = popOne(null, 0);
                if (f == null) break;
                frames.add(f);
            }
            return frames;
        }

        byte[] trailingBytes() {
            return buf;
        }

        void clearTrailing() {
            buf = new byte[0];
        }
    }

    // ---------- Helpers ----------

    static String loginHash(String username, String password) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] digest = md.digest((username + password).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(32);
            for (byte b : digest) sb.append(String.format(Locale.US, "%02x", b & 0xff));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("MD5 unavailable", e);
        }
    }

    static String ipFromU32LE(long val) {
        return ((val >>> 24) & 0xff) + "."
                + ((val >>> 16) & 0xff) + "."
                + ((val >>> 8) & 0xff) + "."
                + (val & 0xff);
    }

    static long ipToU32(String ip) {
        String[] p = (ip == null ? "0.0.0.0" : ip).split("\\.");
        long out = 0;
        for (int i = 0; i < 4; i++) {
            int oct = i < p.length ? Integer.parseInt(p[i]) & 0xff : 0;
            out = (out << 8) | oct;
        }
        return out & 0xffffffffL;
    }

    static byte[] deflate(byte[] input) {
        Deflater d = new Deflater();
        d.setInput(input);
        d.finish();
        ByteArrayOutputStream out = new ByteArrayOutputStream(input.length);
        byte[] tmp = new byte[4096];
        while (!d.finished()) {
            int n = d.deflate(tmp);
            out.write(tmp, 0, n);
        }
        d.end();
        return out.toByteArray();
    }

    /** Una resposta comprimida que en obrir-se no hi cap a la memòria del telèfon no val la pena. */
    private static final int MAX_INFLAT = 32 * 1024 * 1024;

    static byte[] inflate(byte[] input) throws DataFormatException {
        Inflater inf = new Inflater();
        inf.setInput(input);
        ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(256, Math.min(MAX_INFLAT, input.length * 2)));
        byte[] tmp = new byte[8192];
        try {
            while (!inf.finished()) {
                int n = inf.inflate(tmp);
                if (n == 0 && (inf.needsInput() || inf.needsDictionary())) break;
                out.write(tmp, 0, n);
                if (out.size() > MAX_INFLAT) throw new DataFormatException("massa gran");
            }
        } finally {
            inf.end();
        }
        return out.toByteArray();
    }

    static String[] splitVirtualPath(String virtualPath) {
        String norm = (virtualPath == null ? "" : virtualPath).replace('/', '\\');
        int idx = norm.lastIndexOf('\\');
        if (idx == -1) return new String[]{"", norm};
        return new String[]{norm.substring(0, idx), norm.substring(idx + 1)};
    }

    static String fileExt(String filename) {
        String name = splitVirtualPath(filename)[1];
        int dot = name.lastIndexOf('.');
        return dot == -1 ? "" : name.substring(dot + 1).toLowerCase(Locale.US);
    }

    static String mimeForFile(String filename) {
        String m = MIME_BY_EXT.get(fileExt(filename));
        return m != null ? m : "application/octet-stream";
    }

    static String stripExt(String name) {
        int dot = name.lastIndexOf('.');
        return dot > 0 && name.length() - dot <= 6 ? name.substring(0, dot) : name;
    }

    // ---------- Encoders ----------

    static byte[] encodeLogin(String user, String pass) {
        return new ByteWriter()
                .str(user).str(pass).u32(CLIENT_VERSION)
                .str(loginHash(user, pass)).u32(CLIENT_MINOR_VERSION)
                .frame32(S_LOGIN);
    }

    static byte[] encodeSetWaitPort(int port) {
        return new ByteWriter().u32(port).frame32(S_SET_WAIT_PORT);
    }

    static byte[] encodeSetStatus(int status) {
        return new ByteWriter().u32(status).frame32(S_SET_STATUS);
    }

    static byte[] encodeSharedFoldersFiles(int folders, int files) {
        return new ByteWriter().u32(folders).u32(files).frame32(S_SHARED_FOLDERS_FILES);
    }

    static byte[] encodeGetPeerAddress(String username) {
        return new ByteWriter().str(username).frame32(S_GET_PEER_ADDRESS);
    }

    static byte[] encodeConnectToPeer(int token, String username, String connType) {
        return new ByteWriter().u32(token).str(username).str(connType).frame32(S_CONNECT_TO_PEER);
    }

    static byte[] encodeCantConnectToPeer(int token, String username) {
        return new ByteWriter().u32(token).str(username).frame32(S_CANT_CONNECT_TO_PEER);
    }

    static byte[] encodeFileSearch(int token, String query) {
        return new ByteWriter().u32(token).str(query).frame32(S_FILE_SEARCH);
    }

    static byte[] encodeWishlistSearch(int token, String query) {
        return new ByteWriter().u32(token).str(query).frame32(S_WISHLIST_SEARCH);
    }

    static byte[] encodePing() {
        return new ByteWriter().frame32(S_PING);
    }

    static byte[] encodeWatchUser(String username) {
        return new ByteWriter().str(username).frame32(S_WATCH_USER);
    }

    static byte[] encodeGetUserStatus(String username) {
        return new ByteWriter().str(username).frame32(S_GET_USER_STATUS);
    }

    static byte[] encodeGetUserStats(String username) {
        return new ByteWriter().str(username).frame32(S_GET_USER_STATS);
    }

    static byte[] encodeRoomList() {
        return new ByteWriter().frame32(S_ROOM_LIST);
    }

    static byte[] encodeJoinRoom(String room) {
        return new ByteWriter().str(room).bool(false).frame32(S_JOIN_ROOM);
    }

    static byte[] encodeLeaveRoom(String room) {
        return new ByteWriter().str(room).frame32(S_LEAVE_ROOM);
    }

    static byte[] encodeSayInRoom(String room, String message) {
        return new ByteWriter().str(room).str(message).frame32(S_SAY_IN_CHAT_ROOM);
    }

    static byte[] encodeMessageUser(String username, String message) {
        return new ByteWriter().str(username).str(message).frame32(S_MESSAGE_USER);
    }

    static byte[] encodeMessageAcked(long id) {
        return new ByteWriter().u32(id).frame32(S_MESSAGE_ACKED);
    }

    static byte[] encodeHaveNoParent(boolean flag) {
        return new ByteWriter().bool(flag).frame32(S_HAVE_NO_PARENT);
    }

    static byte[] encodeAcceptChildren(boolean flag) {
        return new ByteWriter().bool(flag).frame32(S_ACCEPT_CHILDREN);
    }

    static byte[] encodeBranchLevel(int level) {
        return new ByteWriter().u32(level).frame32(S_BRANCH_LEVEL);
    }

    static byte[] encodeBranchRoot(String root) {
        return new ByteWriter().str(root).frame32(S_BRANCH_ROOT);
    }

    static byte[] encodePeerInit(String username, String connType, int token) {
        return new ByteWriter().str(username).str(connType).u32(token).frame8(PI_PEER_INIT);
    }

    static byte[] encodePierceFirewall(int token) {
        return new ByteWriter().u32(token).frame8(PI_PIERCE_FIREWALL);
    }

    static byte[] encodeSharesRequest() {
        return new ByteWriter().frame32(P_SHARES_REQUEST);
    }

    static byte[] encodeUserInfoRequest() {
        return new ByteWriter().frame32(P_USER_INFO_REQUEST);
    }

    static byte[] encodeFolderRequest(int token, String folder) {
        return new ByteWriter().u32(token).str(folder).frame32(P_FOLDER_REQUEST);
    }

    static byte[] encodeFolderReply(int token, String folder, List<DirEntry> dirs) {
        ByteWriter inner = new ByteWriter().u32(token).str(folder).u32(dirs.size());
        for (DirEntry d : dirs) {
            inner.str(d.name);
            writeFileList(inner, d.files);
        }
        return new ByteWriter().bytes(deflate(inner.build())).frame32(P_FOLDER_REPLY);
    }

    static byte[] encodeQueueUpload(String filename) {
        return new ByteWriter().str(filename).frame32(P_QUEUE_UPLOAD);
    }

    static byte[] encodePlaceInQueueRequest(String filename) {
        return new ByteWriter().str(filename).frame32(P_PLACE_IN_QUEUE_REQUEST);
    }

    static byte[] encodeTransferRequest(int direction, int token, String filename, long size) {
        ByteWriter w = new ByteWriter().u32(direction).u32(token).str(filename);
        if (direction == TRANSFER_UPLOAD) w.u64(size);
        return w.frame32(P_TRANSFER_REQUEST);
    }

    static byte[] encodeTransferReply(int token, boolean allowed, String reason) {
        ByteWriter w = new ByteWriter().u32(token).bool(allowed);
        if (!allowed) w.str(reason == null ? "Denied" : reason);
        return w.frame32(P_TRANSFER_REPLY);
    }

    static byte[] encodeTransferTicket(int token) {
        return ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putInt(token).array();
    }

    static byte[] encodeTransferOffset(long offset) {
        return ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN).putLong(offset).array();
    }

    static byte[] encodeFileSearchResponse(String username, int token, List<FileEntry> files,
                                           boolean slotFree, int avgSpeed, int queueLen) {
        ByteWriter inner = new ByteWriter().str(username).u32(token);
        writeFileList(inner, files);
        inner.bool(slotFree).u32(avgSpeed).u32(queueLen).u32(0).u32(0);
        return new ByteWriter().bytes(deflate(inner.build())).frame32(P_FILE_SEARCH_RESPONSE);
    }

    static byte[] encodeSharesReply(List<DirEntry> dirs) {
        ByteWriter inner = new ByteWriter();
        inner.u32(dirs.size());
        for (DirEntry d : dirs) {
            inner.str(d.name);
            writeFileList(inner, d.files);
        }
        inner.u32(0).u32(0);
        return new ByteWriter().bytes(deflate(inner.build())).frame32(P_SHARES_REPLY);
    }

    private static void writeFileList(ByteWriter w, List<FileEntry> files) {
        w.u32(files.size());
        for (FileEntry f : files) {
            w.u8(1).str(f.filename).u64(f.size).str(f.ext == null ? "" : f.ext);
            int count = (f.bitrate > 0 ? 1 : 0) + (f.duration > 0 ? 1 : 0);
            w.u32(count);
            if (f.bitrate > 0) w.u32(ATTR_BITRATE).u32(f.bitrate);
            if (f.duration > 0) w.u32(ATTR_DURATION).u32(f.duration);
        }
    }

    // ---------- Decoded DTOs ----------

    static final class FileEntry {
        final String filename;
        final long size;
        final String ext;
        final int bitrate;
        final int duration;
        final boolean vbr;
        final int bitDepth;

        FileEntry(String filename, long size, String ext, int bitrate, int duration, boolean vbr, int bitDepth) {
            this.filename = filename;
            this.size = size;
            this.ext = ext;
            this.bitrate = bitrate;
            this.duration = duration;
            this.vbr = vbr;
            this.bitDepth = bitDepth;
        }
    }

    static final class DirEntry {
        final String name;
        final List<FileEntry> files;

        DirEntry(String name, List<FileEntry> files) {
            this.name = name;
            this.files = files;
        }
    }

    static final class SearchResponse {
        final String username;
        final int token;
        final List<FileEntry> files;
        final boolean slotFree;
        final long avgSpeed;
        final int queueLen;

        SearchResponse(String username, int token, List<FileEntry> files, boolean slotFree, long avgSpeed, int queueLen) {
            this.username = username;
            this.token = token;
            this.files = files;
            this.slotFree = slotFree;
            this.avgSpeed = avgSpeed;
            this.queueLen = queueLen;
        }
    }

    static List<FileEntry> readFileList(ByteReader r) {
        int count = (int) Math.min(r.u32(), 50000);
        List<FileEntry> out = new ArrayList<>(Math.min(count, 64));
        for (int i = 0; i < count; i++) {
            r.u8(); // code
            String filename = r.str();
            long size = r.u64();
            String ext = r.str();
            int attrCount = (int) Math.min(r.u32(), 32);
            int bitrate = 0, duration = 0, bitDepth = 0;
            boolean vbr = false;
            for (int a = 0; a < attrCount; a++) {
                int code = r.i32();
                int val = r.i32();
                if (code == ATTR_BITRATE) bitrate = val;
                else if (code == ATTR_DURATION) duration = val;
                else if (code == ATTR_VBR) vbr = val != 0;
                else if (code == ATTR_BIT_DEPTH) bitDepth = val;
            }
            out.add(new FileEntry(filename, size, ext, bitrate, duration, vbr, bitDepth));
        }
        return out;
    }

    static SearchResponse decodeFileSearchResponse(byte[] compressed) throws DataFormatException {
        ByteReader r = new ByteReader(inflate(compressed));
        String username = r.str();
        int token = r.i32();
        List<FileEntry> files = readFileList(r);
        boolean slotFree = r.remaining() >= 1 && r.bool();
        long avgSpeed = r.remaining() >= 4 ? r.u32() : 0;
        int queueLen = r.remaining() >= 4 ? r.i32() : 0;
        return new SearchResponse(username, token, files, slotFree, avgSpeed, queueLen);
    }

    static List<DirEntry> decodeSharesReply(byte[] compressed) throws DataFormatException {
        return readDirs(new ByteReader(inflate(compressed)));
    }

    /** El que respon a qui demana una sola carpeta. */
    static final class FolderReply {
        final int token;
        final List<DirEntry> dirs;

        FolderReply(int token, List<DirEntry> dirs) {
            this.token = token;
            this.dirs = dirs;
        }
    }

    static FolderReply decodeFolderReply(byte[] compressed) throws DataFormatException {
        ByteReader r = new ByteReader(inflate(compressed));
        int token = r.i32();
        r.str();
        return new FolderReply(token, readDirs(r));
    }

    private static List<DirEntry> readDirs(ByteReader r) {
        int numDirs = (int) Math.min(r.u32(), 20000);
        List<DirEntry> dirs = new ArrayList<>(Math.min(numDirs, 64));
        for (int i = 0; i < numDirs; i++) {
            String name = r.str();
            List<FileEntry> files = readFileList(r);
            dirs.add(new DirEntry(name, files));
        }
        return dirs;
    }

    static List<String> emptyList() {
        return Collections.emptyList();
    }
}
