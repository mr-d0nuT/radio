// La versió nova de l'app: la web diu quina és (MAC_VERSIO) i aquí es baixa de les publicacions
// del projecte, es comprova, es posa al lloc d'aquesta i es torna a obrir.
import Foundation

enum Actualitzacio {
    struct Error: Swift.Error { let que: String }
    static let publicades = ProcessInfo.processInfo.environment["RADIO_PUBLICADES"] ?? "https://github.com/mr-d0nuT/radio/releases/download/"
    static var instalada: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "" }

    static func mesNova(_ a: String, que b: String) -> Bool { a.compare(b, options: .numeric) == .orderedDescending }

    /// Només «1.2», «1.10.3»…: del text que ve de la pàgina no en surt cap altra adreça.
    static func adreca(_ versio: String) -> URL? {
        versio.range(of: #"^\d{1,3}(\.\d{1,3}){1,2}$"#, options: .regularExpression) == nil ? nil : URL(string: publicades + "mac-v\(versio)/Radio-Mac.zip")
    }

    @discardableResult static func corre(_ ordre: String, _ args: [String]) throws -> Int32 {
        let p = Process(); p.executableURL = URL(fileURLWithPath: ordre); p.arguments = args
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        try p.run(); p.waitUntilExit(); return p.terminationStatus
    }

    /// Baixa la versió i la posa al lloc d'`app`. Si res no quadra, la d'ara es queda com estava.
    static func posa(_ versio: String, a app: URL) async throws {
        guard let u = adreca(versio), mesNova(versio, que: instalada) else { throw Error(que: "versió") }
        let fm = FileManager.default
        // Al mateix disc que l'app: canviar-la és un sol moviment, i no pot quedar a mitges
        let lloc = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: app, create: true)
        defer { try? fm.removeItem(at: lloc) }
        let (baixat, r) = try await URLSession.shared.download(from: u)
        defer { try? fm.removeItem(at: baixat) }
        guard (r as? HTTPURLResponse)?.statusCode == 200 else { throw Error(que: "baixada") }
        guard try corre("/usr/bin/ditto", ["-x", "-k", baixat.path, lloc.path]) == 0,
              let nova = try fm.contentsOfDirectory(at: lloc, includingPropertiesForKeys: nil).first(where: { $0.pathExtension == "app" }),
              let info = NSDictionary(contentsOf: nova.appendingPathComponent("Contents/Info.plist")),
              info["CFBundleIdentifier"] as? String == Bundle.main.bundleIdentifier, info["CFBundleShortVersionString"] as? String == versio,
              try corre("/usr/bin/codesign", ["--verify", "--deep", "--strict", nova.path]) == 0 else { throw Error(que: "fitxer") }
        _ = try fm.replaceItemAt(app, withItemAt: nova)
    }

    /// Torna a obrir l'app quan aquesta i el seu motor ja han plegat.
    static func reobre(_ app: URL, motor: Int32) throws {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "n=0; while { kill -0 $1 || kill -0 $2; } 2>/dev/null && [ $n -lt 100 ]; do sleep .2; n=$((n+1)); done; exec /usr/bin/open \"$3\"",
                       "reobre", String(ProcessInfo.processInfo.processIdentifier), String(motor), app.path]
        try p.run()
    }
}
