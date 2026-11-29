import Cocoa

struct Startup: Decodable {
    let launchId: String
    let url: String
}

final class Launcher: NSObject, NSApplicationDelegate, NSWindowDelegate {
    var window: NSWindow!
    let status = NSTextField(wrappingLabelWithString: "Starting PlainCAD…")
    let detail = NSTextField(wrappingLabelWithString: "")
    let openButton = NSButton(title: "Open PlainCAD", target: nil, action: nil)
    let retryButton = NSButton(title: "Try again", target: nil, action: nil)
    var child: Process?
    var timer: Timer?
    var started = Date()
    var launchId = ""
    var reply: URL?
    var ready = false
    var quitting = false
    var logHandle: FileHandle?
    let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("PlainCAD", isDirectory: true)

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 530, height: 290),
            styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "PlainCAD"
        window.delegate = self
        window.center()
        let heading = NSTextField(labelWithString: "PlainCAD")
        heading.font = .systemFont(ofSize: 26, weight: .semibold)
        status.font = .systemFont(ofSize: 15, weight: .medium)
        detail.textColor = .secondaryLabelColor
        openButton.target = self
        openButton.action = #selector(openWorkbench)
        retryButton.target = self
        retryButton.action = #selector(start)
        let actions = NSStackView(views: [openButton, retryButton,
            NSButton(title: "Quit PlainCAD", target: NSApp, action: #selector(NSApplication.terminate(_:)))])
        actions.spacing = 8
        let settings = NSButton(title: "Settings and log folder", target: self, action: #selector(showSupport))
        let note = NSTextField(wrappingLabelWithString:
            "Keep PlainCAD running while using Chrome. Save downloads an editable project. Browser recovery belongs to this app’s local address.")
        note.font = .systemFont(ofSize: 12)
        note.textColor = .secondaryLabelColor
        let stack = NSStackView(views: [heading, status, detail, actions, settings, note])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        window.contentView!.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: window.contentView!.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: window.contentView!.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(equalTo: window.contentView!.topAnchor, constant: 24)
        ])
        let menu = NSMenu()
        let item = NSMenuItem()
        menu.addItem(item)
        let appMenu = NSMenu()
        item.submenu = appMenu
        appMenu.addItem(withTitle: "Open PlainCAD", action: #selector(openWorkbench), keyEquivalent: "o").target = self
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit PlainCAD", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        NSApp.mainMenu = menu
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        start()
    }

    @objc func start() {
        if child?.isRunning == true {
            if ready { openWorkbench() }
            return
        }
        do {
            let fm = FileManager.default
            try fm.createDirectory(at: support, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            let log = support.appendingPathComponent("launcher.log")
            if !fm.fileExists(atPath: log.path) {
                fm.createFile(atPath: log.path, contents: nil, attributes: [.posixPermissions: 0o600])
            }
            try logHandle?.close()
            logHandle = try FileHandle(forWritingTo: log)
            try logHandle?.truncate(atOffset: 0)
            launchId = UUID().uuidString
            reply = fm.temporaryDirectory.appendingPathComponent("plaincad-" + launchId + ".json")
            ready = false
            openButton.isEnabled = false
            retryButton.isHidden = true
            status.stringValue = "Starting PlainCAD…"
            detail.stringValue = "Loading your local workbench."
            let resources = Bundle.main.resourceURL!
            let process = Process()
            process.executableURL = resources.appendingPathComponent("node")
            process.arguments = [resources.appendingPathComponent("server.mjs").path, reply!.path, launchId]
            process.currentDirectoryURL = resources
            process.environment = ["HOME": fm.homeDirectoryForCurrentUser.path, "PATH": "/usr/bin:/bin", "NODE_ENV": "production"]
            process.standardOutput = logHandle
            process.standardError = logHandle
            process.terminationHandler = { [weak self] _ in
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    self.timer?.invalidate()
                    self.ready = false
                    if self.quitting { NSApp.reply(toApplicationShouldTerminate: true) }
                    else { self.failed("PlainCAD stopped. Check the log and choose Try again.") }
                }
            }
            child = process
            try process.run()
            started = Date()
            timer?.invalidate()
            timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in self?.checkStartup() }
        } catch {
            failed("PlainCAD could not start. " + error.localizedDescription)
        }
    }

    func checkStartup() {
        guard let reply = reply else { return }
        if let data = try? Data(contentsOf: reply), let value = try? JSONDecoder().decode(Startup.self, from: data),
           value.launchId == launchId, value.url == "http://127.0.0.1:5277/" {
            timer?.invalidate()
            try? FileManager.default.removeItem(at: reply)
            ready = true
            status.stringValue = "PlainCAD is running on this Mac."
            detail.stringValue = value.url
            openButton.isEnabled = true
            openWorkbench()
        } else if Date().timeIntervalSince(started) > 30 {
            timer?.invalidate()
            child?.terminate()
            failed("Startup timed out. Check the log before trying again.")
        }
    }

    func failed(_ message: String) {
        ready = false
        status.stringValue = message
        detail.stringValue = "If port 5277 is in use, close its server, then try again."
        openButton.isEnabled = false
        retryButton.isHidden = false
    }

    @objc func openWorkbench() {
        guard ready else { return }
        let address = URL(string: "http://127.0.0.1:5277/")!
        let chrome = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.google.Chrome")
        if let chrome = chrome {
            NSWorkspace.shared.open([address], withApplicationAt: chrome, configuration: NSWorkspace.OpenConfiguration()) { [weak self] _, error in
                if error != nil { DispatchQueue.main.async { self?.status.stringValue = "Chrome could not open. Visit http://127.0.0.1:5277/ in your browser." } }
            }
        } else {
            NSWorkspace.shared.open(address)
        }
    }

    @objc func showSupport() { NSWorkspace.shared.open(support) }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil)
        openWorkbench()
        return true
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        timer?.invalidate()
        guard let child = child, child.isRunning else { return .terminateNow }
        quitting = true
        child.terminate()
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let reply = reply { try? FileManager.default.removeItem(at: reply) }
        try? logHandle?.close()
    }
}

let application = NSApplication.shared
let launcher = Launcher()
application.setActivationPolicy(.regular)
application.delegate = launcher
application.run()
