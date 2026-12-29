// Ràdio per a Mac: una finestra amb la web i el motor de Spoty a dins.
// Obrir-la l'engega; tancar la finestra no atura la música; sortir ho atura tot.
import Cocoa
import WebKit

let port = ProcessInfo.processInfo.environment["TRACKS_PORT"] ?? "8765"
let base = URL(string: "http://127.0.0.1:\(port)/")!

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandlerWithReply {
    var finestra: NSWindow!
    var web: WKWebView!
    let midi = Midi()
    var motor = Process()
    var vida = Pipe() // quan es tanca, el motor plega
    var sortint = false, caigudes = 0
    var activitat: NSObjectProtocol?

    func applicationDidFinishLaunching(_ n: Notification) {
        activitat = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Ràdio")
        creaMenu()
        creaFinestra()
        engegaMotor()
        espera(intents: 100)
        NSApp.activate(ignoringOtherApps: true)
    }

    // MARK: motor

    /// Si el motor cau mentre l'app és oberta, torna a arrencar tot sol: sense ell no sona cap cançó.
    func engegaMotor() {
        let r = Bundle.main.resourceURL!, inici = Date()
        motor = Process(); vida = Pipe()
        motor.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/node")
        motor.arguments = [r.appendingPathComponent("motor/motor.mjs").path]
        motor.standardInput = vida
        motor.standardOutput = FileHandle.nullDevice
        motor.standardError = registre() ?? FileHandle.nullDevice
        motor.terminationHandler = { p in
            DispatchQueue.main.async {
                // El codi 3 vol dir que ja n'hi ha un altre en marxa
                guard !self.sortint, p.terminationStatus != 3 else { return }
                self.caigudes = Date().timeIntervalSince(inici) > 60 ? 0 : self.caigudes + 1
                if self.caigudes > 5 { return self.avisa("El motor no s'aguanta engegat. Torna a obrir Ràdio.") }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if !self.sortint { self.engegaMotor() } }
            }
        }
        do { try motor.run() } catch { avisa("No s'ha pogut engegar el motor: \(error.localizedDescription)") }
    }

    /// On ho desa tot el motor.
    let dades = ProcessInfo.processInfo.environment["TRACKS_DATA_DIR"].map { URL(fileURLWithPath: $0) }
        ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".tracks-engine")

    /// Per què ha caigut, si cau: ~/.tracks-engine/motor.log (comença de nou a cada mega).
    func registre() -> FileHandle? {
        let d = dades
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        let f = d.appendingPathComponent("motor.log")
        let mida = (try? FileManager.default.attributesOfItem(atPath: f.path)[.size] as? Int) ?? nil
        if mida == nil || mida! > 1_000_000 { FileManager.default.createFile(atPath: f.path, contents: nil) }
        guard let h = try? FileHandle(forWritingTo: f) else { return nil }
        _ = try? h.seekToEnd()
        try? h.write(contentsOf: Data("--- \(Date())\n".utf8))
        return h
    }

    /// Carrega la web així que el motor respon (o el que ja hi hagués en marxa).
    func espera(intents: Int) {
        var p = URLRequest(url: base); p.timeoutInterval = 2; p.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: p) { d, r, _ in
            let nostra = (r as? HTTPURLResponse)?.statusCode == 200
                && String(decoding: d ?? Data(), as: UTF8.self).contains("__TRACKS_BOOTSTRAP__")
            DispatchQueue.main.async {
                if nostra { self.web.load(URLRequest(url: base)) }
                else if intents > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.espera(intents: intents - 1) } }
                else { self.avisa("El motor no respon. Si hi ha un altre programa fent servir el port \(port), tanca'l i torna a obrir Ràdio.") }
            }
        }.resume()
    }

    // MARK: finestra i menú

    func creaFinestra() {
        let c = WKWebViewConfiguration()
        c.mediaTypesRequiringUserActionForPlayback = []
        c.preferences.isElementFullscreenEnabled = true
        c.preferences.javaScriptCanOpenWindowsAutomatically = true
        c.applicationNameForUserAgent = "Version/18.0 Safari/605.1.15"
        // La web sap així que és a l'app, i si n'hi ha una de més nova
        c.userContentController.addUserScript(WKUserScript(source: "window.__RADIO_MAC__ = { versio: '\(Actualitzacio.instalada)' }", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        for nom in ["carpeta", "actualitza", "midi"] { c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: nom) }
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.underPageBackgroundColor = .black
        finestra = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 780),
                            styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        finestra.title = "Ràdio"
        finestra.isReleasedWhenClosed = false
        finestra.appearance = NSAppearance(named: .darkAqua)
        finestra.minSize = NSSize(width: 380, height: 520)
        finestra.contentView = web
        finestra.center()
        finestra.setFrameAutosaveName("principal")
        finestra.makeKeyAndOrderFront(nil)
    }

    func creaMenu() {
        let barra = NSMenu()
        func menu(_ titol: String, _ items: [NSMenuItem]) {
            let i = NSMenuItem(), m = NSMenu(title: titol)
            items.forEach(m.addItem); i.submenu = m; barra.addItem(i)
        }
        func item(_ t: String, _ a: Selector, _ k: String, _ m: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = m; return i
        }
        menu("Ràdio", [
            item("Quant a Ràdio", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), .separator(),
            item("Amaga Ràdio", #selector(NSApplication.hide(_:)), "h"),
            item("Surt de Ràdio", #selector(NSApplication.terminate(_:)), "q")])
        menu("Edita", [
            item("Desfés", Selector(("undo:")), "z"), item("Refés", Selector(("redo:")), "z", [.command, .shift]), .separator(),
            item("Retalla", #selector(NSText.cut(_:)), "x"), item("Copia", #selector(NSText.copy(_:)), "c"),
            item("Enganxa", #selector(NSText.paste(_:)), "v"), item("Selecciona-ho tot", #selector(NSText.selectAll(_:)), "a")])
        menu("Visualitza", [
            item("Torna a carregar", #selector(WKWebView.reload(_:)), "r"),
            item("Pantalla completa", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        menu("Finestra", [
            item("Minimitza", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Tanca (la música continua)", #selector(NSWindow.performClose(_:)), "w")])
        NSApp.mainMenu = barra
    }

    func mostra() { finestra.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    func application(_ a: NSApplication, open urls: [URL]) { if finestra != nil { mostra() } }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows v: Bool) -> Bool { if !v { mostra() }; return true }
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { false }
    func applicationWillTerminate(_ n: Notification) { sortint = true; if motor.isRunning { motor.terminate() } }

    func avisa(_ text: String) {
        guard !sortint else { return }
        let a = NSAlert(); a.messageText = "Ràdio"; a.informativeText = text; a.runModal()
    }

    // MARK: el que la web demana

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler fet: @escaping (WKNavigationActionPolicy) -> Void) {
        if a.shouldPerformDownload { return fet(.download) }
        guard let u = a.request.url, a.targetFrame?.isMainFrame == true, ["http", "https"].contains(u.scheme ?? ""),
              u.host != base.host || u.port != base.port else { return fet(.allow) }
        NSWorkspace.shared.open(u) // la resta de webs, al navegador
        fet(.cancel)
    }

    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.load(URLRequest(url: base)) }

    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler fet: @escaping () -> Void) {
        avisa(m); fet()
    }

    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler fet: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "D'acord"); a.addButton(withTitle: "Cancel·la")
        fet(a.runModal() == .alertFirstButtonReturn)
    }

    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler fet: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel(); o.allowsMultipleSelection = p.allowsMultipleSelection
        o.canChooseDirectories = p.allowsDirectories; o.canChooseFiles = !p.allowsDirectories
        fet(o.runModal() == .OK ? o.urls : nil)
    }

    /// Les carpetes de la Biblioteca (carpeta.js): triar-ne una, oblidar-la o dur-ne cançons a la Paperera.
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage, replyHandler fet: @escaping (Any?, String?) -> Void) {
        let o = m.frameInfo.securityOrigin, carpetes = Carpetes(dades: dades)
        guard m.frameInfo.isMainFrame, o.host == base.host, o.port == base.port, let x = m.body as? [String: Any] else { return fet(nil, "no") }
        if m.name == "midi" {
            if x["fes"] as? String == "envia" { midi.envia(x["dades"] as? String ?? "", a: x["nom"] as? String ?? ""); return fet(true, nil) }
            midi.avisa = { [weak self] e in self?.web.callAsyncJavaScript("window.radioMidi && radioMidi(e)", arguments: ["e": e], in: nil, in: .page) }
            return fet(midi.obre(), nil)
        }
        if m.name == "actualitza" { return actualitza(x["versio"] as? String ?? "", fet) }
        let dir = x["dir"] as? String ?? ""
        do {
            switch x["fes"] as? String {
            case "tria":
                let p = NSOpenPanel(); p.canChooseDirectories = true; p.canChooseFiles = false
                guard p.runModal() == .OK, let u = p.url else { return fet(nil, nil) }
                try carpetes.apunta(u.path); fet(u.path, nil)
            case "oblida": try carpetes.oblida(dir); fet(true, nil)
            case "esborra":
                let camins = x["camins"] as? [String] ?? []
                DispatchQueue.global(qos: .userInitiated).async {
                    let fetes = carpetes.esborra(dir, camins)
                    DispatchQueue.main.async { fet(fetes, nil) }
                }
            default: fet(nil, "no")
            }
        } catch { fet(nil, error.localizedDescription) }
    }

    /// Posa la versió nova i torna a obrir l'app. Si no pot (una app que no es deixa canviar de lloc), la web ofereix baixar-la.
    func actualitza(_ versio: String, _ fet: @escaping (Any?, String?) -> Void) {
        Task { @MainActor in
            do {
                let app = Bundle.main.bundleURL
                try await Actualitzacio.posa(versio, a: app)
                try Actualitzacio.reobre(app, motor: motor.processIdentifier)
                fet(true, nil)
                try? await Task.sleep(nanoseconds: 300_000_000)
                NSApp.terminate(nil)
            } catch { fet(nil, String(describing: error)) }
        }
    }

    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename nom: String, completionHandler fet: @escaping (URL?) -> Void) {
        let s = NSSavePanel(); s.nameFieldStringValue = nom
        guard s.runModal() == .OK, let u = s.url else { return fet(nil) }
        try? FileManager.default.removeItem(at: u) // el tauler ja ha preguntat si es reemplaça
        fet(u)
    }
}

let app = NSApplication.shared
let delegat = App()
app.delegate = delegat
app.setActivationPolicy(.regular)
app.run()
