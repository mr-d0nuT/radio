// Ràdio per a Mac: una finestra amb la web i el motor de Spoty a dins.
// Obrir-la l'engega; tancar la finestra no atura la música; sortir ho atura tot.
import Cocoa
import WebKit

let port = ProcessInfo.processInfo.environment["TRACKS_PORT"] ?? "8765"
let base = URL(string: "http://127.0.0.1:\(port)/")!

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    var finestra: NSWindow!
    var web: WKWebView!
    let motor = Process()
    let vida = Pipe() // quan es tanca, el motor plega
    var sortint = false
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

    func engegaMotor() {
        let r = Bundle.main.resourceURL!
        motor.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/node")
        motor.arguments = [r.appendingPathComponent("motor/motor.mjs").path]
        motor.standardInput = vida
        motor.standardOutput = FileHandle.nullDevice
        motor.standardError = FileHandle.nullDevice
        do { try motor.run() } catch { avisa("No s'ha pogut engegar el motor: \(error.localizedDescription)") }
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
        fet(o.runModal() == .OK ? o.urls : nil)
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
