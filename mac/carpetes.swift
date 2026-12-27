// Les carpetes de cançons que s'han triat, i esborrar-ne cançons cap a la Paperera (vegeu carpeta.js).
import Foundation

struct Carpetes {
    let llista: URL // carpetes.json: el motor hi mira quines pot llegir
    static let so: Set<String> = ["mp3", "m4a", "aac", "flac", "wav", "ogg", "oga", "opus", "aif", "aiff"]

    init(dades: URL) { llista = dades.appendingPathComponent("carpetes.json") }

    var triades: [String] { (try? JSONDecoder().decode([String].self, from: Data(contentsOf: llista))) ?? [] }

    private func desa(_ x: [String]) throws {
        try FileManager.default.createDirectory(at: llista.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(x).write(to: llista, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: llista.path)
    }
    func apunta(_ dir: String) throws { if !triades.contains(dir) { try desa(triades + [dir]) } }
    func oblida(_ dir: String) throws { try desa(triades.filter { $0 != dir }) }

    /// Porta a la Paperera les cançons d'una carpeta triada. Torna les que hi han anat.
    func esborra(_ dir: String, _ camins: [String]) -> [String] {
        guard triades.contains(dir) else { return [] }
        let arrel = URL(fileURLWithPath: dir).resolvingSymlinksInPath().path + "/"
        return camins.filter { cami in
            let f = URL(fileURLWithPath: dir).appendingPathComponent(cami).standardizedFileURL
            var esCarpeta: ObjCBool = false
            guard Carpetes.so.contains(f.pathExtension.lowercased()), f.resolvingSymlinksInPath().path.hasPrefix(arrel),
                  FileManager.default.fileExists(atPath: f.path, isDirectory: &esCarpeta), !esCarpeta.boolValue else { return false }
            return (try? FileManager.default.trashItem(at: f, resultingItemURL: nil)) != nil
        }
    }
}
