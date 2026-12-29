import CoreMIDI
import Foundation

/// El MIDI de les taules de DJ (dj-midi.js). El WebKit no en té: aquí només es passen els octets,
/// tal com arriben, i què vol dir cadascun ho sap la pàgina.
final class Midi {
    private var client = MIDIClientRef(), entrada = MIDIPortRef(), sortida = MIDIPortRef()
    private var fonts: [MIDIEndpointRef: Font] = [:]
    /// Arriba sempre al fil principal: ["nom", "hi"] en endollar i desendollar, ["nom", "dades"] (hexadecimal) en tocar.
    var avisa: ([String: Any]) -> Void = { _ in }

    /// El nom i el que ha arribat i encara no s'ha passat. El fil del CoreMIDI hi escriu, i el principal ho recull tot d'un cop.
    private final class Font {
        let nom: String, pany = NSLock()
        var pendents: [UInt8] = [], avisat = false
        init(_ nom: String) { self.nom = nom }
    }

    @discardableResult func obre() -> Bool {
        if client != 0 { fonts.values.forEach { avisa(["nom": $0.nom, "hi": true]) }; return true }
        guard MIDIClientCreateWithBlock("Radio" as CFString, &client, { [weak self] m in
            if m.pointee.messageID == .msgSetupChanged { DispatchQueue.main.async { self?.repassa() } }
        }) == noErr else { return false }
        MIDIOutputPortCreate(client, "Radio surt" as CFString, &sortida)
        MIDIInputPortCreateWithBlock(client, "Radio entra" as CFString, &entrada) { [weak self] llista, ref in
            guard let self, let ref else { return }
            let f = Unmanaged<Font>.fromOpaque(ref).takeUnretainedValue()
            var octets: [UInt8] = []
            for p in llista.unsafeSequence() { octets += p.bytes() }
            f.pany.lock(); f.pendents += octets; let primer = !f.avisat; f.avisat = true; f.pany.unlock()
            guard primer else { return }
            DispatchQueue.main.async {
                f.pany.lock(); let b = f.pendents; f.pendents = []; f.avisat = false; f.pany.unlock()
                self.avisa(["nom": f.nom, "dades": b.map { String(format: "%02x", $0) }.joined()])
            }
        }
        repassa()
        return true
    }

    /// Els números del hexadecimal, a la taula que es digui així.
    func envia(_ hexa: String, a nom: String) {
        let c = Array(hexa.utf8), b = stride(from: 0, to: c.count - 1, by: 2).compactMap { UInt8(String(decoding: c[$0...$0 + 1], as: UTF8.self), radix: 16) }
        guard sortida != 0, !b.isEmpty, b.count <= 256 else { return }
        for i in 0..<MIDIGetNumberOfDestinations() {
            let d = MIDIGetDestination(i)
            guard Midi.nom(d) == nom else { continue }
            var llista = MIDIPacketList()
            let p = MIDIPacketListInit(&llista)
            _ = MIDIPacketListAdd(&llista, MemoryLayout<MIDIPacketList>.size, p, 0, b.count, b)
            MIDISend(sortida, d, &llista)
        }
    }

    private func repassa() {
        let ara = Set((0..<MIDIGetNumberOfSources()).map { MIDIGetSource($0) })
        for (e, f) in fonts where !ara.contains(e) {
            MIDIPortDisconnectSource(entrada, e)
            fonts[e] = nil; velles.append(f)
            avisa(["nom": f.nom, "hi": false])
        }
        for e in ara where fonts[e] == nil {
            let f = Font(Midi.nom(e))
            fonts[e] = f
            MIDIPortConnectSource(entrada, e, Unmanaged.passUnretained(f).toOpaque())
            avisa(["nom": f.nom, "hi": true])
        }
    }
    /// Un missatge a mig camí encara les pot tocar: es guarden, i són quatre lletres cadascuna.
    private var velles: [Font] = []

    private static func nom(_ e: MIDIEndpointRef) -> String {
        var s: Unmanaged<CFString>?
        MIDIObjectGetStringProperty(e, kMIDIPropertyDisplayName, &s)
        return s?.takeRetainedValue() as String? ?? ""
    }
}
