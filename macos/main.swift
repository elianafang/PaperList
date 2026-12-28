import AppKit
@preconcurrency import WebKit

@MainActor final class Host: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    let server = Process()
    let output = Pipe()
    let web = WKWebView(frame: .zero)
    let window = NSWindow(contentRect: NSRect(x: 0,y: 0,width: 1180,height: 810),
                          styleMask: [.titled,.resizable,.miniaturizable,.closable], backing: .buffered, defer: false)
    private var port: Int?
    private var stopping = false
    var exports: [ObjectIdentifier:ExportJob] = [:]
    var testDir: URL?
    var testIndex = 0

    private func menus() {
        let bar = NSMenu()
        func section(_ title: String) -> NSMenu {
            let menu = NSMenu(title: title)
            bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = menu
            return menu
        }
        let app = section("PaperList")
        app.addItem(withTitle: "关于 PaperList", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(withTitle: "检查更新…", action: #selector(checkUpdates), keyEquivalent: "").target = self
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏 PaperList", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "退出 PaperList", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = section("编辑")
        for (title, selector, key) in [("撤销","undo:","z"),("重做","redo:","Z"),("剪切","cut:","x"),
                                        ("拷贝","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(selector), keyEquivalent: key)
        }
        let win = section("窗口")
        win.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: "关闭", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }

    @objc private func checkUpdates() {
        web.evaluateJavaScript("if(!document.querySelector('dialog[open]')) document.getElementById('updates')?.click()")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        menus()
        window.title = "PaperList"
        window.minSize = NSSize(width: 820, height: 570)
        window.isReleasedWhenClosed = false
        window.contentView = web
        window.center()
        web.navigationDelegate = self
        web.uiDelegate = self
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        var args = ["-B","-u","app.py","--desktop"]
        do {
            if CommandLine.arguments.contains("--verify-exports") || CommandLine.arguments.contains("--verify-launch") {
                let temp = FileManager.default.temporaryDirectory.appendingPathComponent("paperlist-check-"+UUID().uuidString)
                try FileManager.default.createDirectory(at: temp, withIntermediateDirectories: false, attributes: [.posixPermissions:0o700])
                testDir = temp
                args += ["--data-dir",temp.path]
                DispatchQueue.main.asyncAfter(deadline: .now()+35) { self.finishTest("Test timeout", 2) }
            } else {
                window.setFrameAutosaveName("PaperListMain")
            }
            server.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
            server.arguments = args
            server.currentDirectoryURL = Bundle.main.resourceURL!.appendingPathComponent("Site")
            server.standardOutput = output
            server.terminationHandler = { [weak self] _ in
                DispatchQueue.main.async { [weak self] in
                    guard let self, !self.stopping else { return }
                    self.showError("本机服务已退出。请检查 Python 3 和论文库访问权限，再打开 PaperList。")
                    NSApp.terminate(nil)
                }
            }
            try server.run()
            let reader = output.fileHandleForReading
            DispatchQueue.global().async {
                var data = Data()
                while data.count < 8192 {
                    let part = reader.availableData
                    if part.isEmpty { break }
                    data.append(part)
                    let text = String(decoding: data, as: UTF8.self)
                    if let range = text.range(of: #"http://127\.0\.0\.1:\d+/#[-\w]{43}\n"#, options: .regularExpression),
                       let url = URL(string: String(text[range].dropLast())) {
                        DispatchQueue.main.async { self.port = url.port; self.web.load(URLRequest(url:url)) }
                        return
                    }
                }
            }
        } catch {
            showError("无法启动 PaperList。请确认已安装 Apple 命令行工具中的 Python 3。")
            NSApp.terminate(nil)
        }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        window.attachedSheet == nil && exports.isEmpty ? .terminateNow : .terminateCancel
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { stop() }
    private func stop() {
        stopping = true
        if server.isRunning { server.terminate(); server.waitUntilExit() }
        if let testDir { try? FileManager.default.removeItem(at: testDir) }
    }

    func showError(_ message: String) {
        if testDir != nil { finishTest(message,1) }
        let alert = NSAlert()
        alert.messageText = "PaperList"
        alert.informativeText = message
        alert.runModal()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let port else { decisionHandler(.cancel); return }
        if url.scheme == "blob", url.absoluteString.hasPrefix("blob:http://127.0.0.1:\(port)/"), action.shouldPerformDownload {
            decisionHandler(.download)
        } else if url.scheme == "http", url.host == "127.0.0.1", url.port == port {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated, url.scheme == "https",
               let host = url.host, ["doi.org","dblp.org","github.com"].contains(host) {
                NSWorkspace.shared.open(url)
            }
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    // Exercise real WebKit clicks and NSSavePanel with a throwaway library.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard testDir != nil else { return }
        checkReady()
    }

    private func checkReady() {
        web.evaluateJavaScript("!!document.querySelector('main .hero')") { [self] result, _ in
            guard result as? Bool == true else {
                DispatchQueue.main.asyncAfter(deadline: .now()+0.2) { self.checkReady() }
                return
            }
            if !CommandLine.arguments.contains("--verify-exports") { finishTest("Launch OK",0) }
            web.evaluateJavaScript("""
                void api('add',{profile:{name:'Li Mingyuan'},papers:[
                    {title:'Test Paper',year:'2026',venue:'Demo',kind:'conference',authors:['Mingyuan Li']}
                ]}).then(r=>{state=r;render();document.querySelector('.cvActions .primary').click()})
                """)
        }
    }

    func verifyNext() {
        switch testIndex {
        case 1: web.evaluateJavaScript("document.querySelector('[data-value=docx]').click()")
        case 2: web.evaluateJavaScript("backup()")
        default: finishTest("PASS: PDF, Word and backup",0)
        }
    }
    private func finishTest(_ message: String, _ status: Int32) -> Never {
        print(message)
        stop()
        exit(status)
    }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    let host = Host()
    app.delegate = host
    withExtendedLifetime(host) { app.run() }
}
