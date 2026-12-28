import AppKit
import CryptoKit
import Foundation

@main struct InstallUpdate {
    static let fm = FileManager.default
    #if UPDATE_TEST
    static let identifier = "work.pilab.paperlist.updatetest"
    #else
    static let identifier = "work.pilab.paperlist.local"
    #endif

    static func run(_ path: String, _ arguments: [String]) throws {
        let command = Process()
        command.executableURL = URL(fileURLWithPath: path)
        command.arguments = arguments
        try command.run()
        command.waitUntilExit()
        guard command.terminationStatus == 0 else { throw UpdateError.invalid }
    }

    static func version(_ app: URL) throws -> String {
        let data = try Data(contentsOf: app.appendingPathComponent("Contents/Info.plist"))
        guard let info = try PropertyListSerialization.propertyList(from: data, format: nil) as? [String:Any],
              info["CFBundleIdentifier"] as? String == identifier,
              info["CFBundleExecutable"] as? String == "PaperList",
              let version = info["CFBundleShortVersionString"] as? String else { throw UpdateError.invalid }
        return version
    }

    static func swap(_ a: URL, _ b: URL) throws {
        guard renamex_np(a.path,b.path,UInt32(RENAME_SWAP))==0 else { throw UpdateError.unsupported }
    }

    static func waitFor(_ condition: () -> Bool) -> Bool {
        for _ in 0..<120 {
            if condition() {return true}
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.1))
        }
        return condition()
    }

    static func install(running: NSRunningApplication, package: URL, next: String) throws {
        guard running.bundleIdentifier == identifier, let app = running.bundleURL?.standardizedFileURL,
              app.lastPathComponent=="PaperList.app", app.resolvingSymlinksInPath().path==app.path,
              try version(app).compare(next,options:.numeric)==(.orderedAscending) else { throw UpdateError.invalid }
        let parent = app.deletingLastPathComponent()
        #if UPDATE_TEST
        guard parent.path == ProcessInfo.processInfo.environment["PL_TEST_INSTALL"].map({URL(fileURLWithPath:$0).standardizedFileURL.path}) else {throw UpdateError.invalid}
        #else
        guard ["/Applications",fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications").path].contains(parent.path),
              app.appendingPathComponent("Contents/MacOS/PaperListUpdate").path ==
              URL(fileURLWithPath: CommandLine.arguments[0]).standardizedFileURL.path else { throw UpdateError.unsupported }
        #endif

        let staging = parent.appendingPathComponent(".PaperList-update-"+UUID().uuidString)
        try fm.createDirectory(at: staging, withIntermediateDirectories:false, attributes:[.posixPermissions: 0o700])
        var leaveBackup = false
        defer { if !leaveBackup { try? fm.removeItem(at: staging) } }
        let archive = staging.appendingPathComponent("archive.zip")
        // Verify a private copy and extract those same bytes. No executable from the
        // download runs before checking the signature against the installed key.
        let source = package.appendingPathComponent("update.zip")
        try Data(contentsOf:source).write(to:archive, options:.withoutOverwriting)
        let signature = try Data(contentsOf:package.appendingPathComponent("update.zip.sig"))
        guard let keyData = Data(base64Encoded: releaseKey) else { throw UpdateError.invalid }
        let key = try Curve25519.Signing.PublicKey(rawRepresentation:keyData)
        guard try key.isValidSignature(signature,for:signedMessage(archive,version:next)) else {throw UpdateError.invalid}

        try run("/usr/bin/ditto",["-x","-k",archive.path,staging.path])
        let new = staging.appendingPathComponent("PaperList.app")
        guard new.resolvingSymlinksInPath().path == new.path, try version(new)==next,
              fm.isExecutableFile(atPath:new.appendingPathComponent("Contents/MacOS/PaperListUpdate").path),
              fm.fileExists(atPath:new.appendingPathComponent("Contents/Resources/Site/app.py").path)
              else {throw UpdateError.invalid}
        try run("/usr/bin/codesign",["--verify","--strict","--deep",new.path])
        guard !running.isTerminated else {throw UpdateError.startup}
        try swap(app,new)
        leaveBackup = true
        do {
            guard running.terminate(), waitFor({running.isTerminated}) else {throw UpdateError.startup}
            try run("/usr/bin/open",[app.path])
            guard waitFor({
                NSRunningApplication.runningApplications(withBundleIdentifier:identifier).contains {
                    $0.bundleURL?.standardizedFileURL.path==app.path && $0.isFinishedLaunching && !$0.isTerminated
                }
            }) else {throw UpdateError.startup}
        } catch {
            try swap(app,new)
            leaveBackup = false
            if running.isTerminated {try? run("/usr/bin/open",[app.path])}
            throw error
        }
        leaveBackup = false
    }

    static func main() {
        do {
            let args=CommandLine.arguments
            guard args.count==4, let pid=Int32(args[1]), pid>1,
                  let running=NSRunningApplication(processIdentifier:pid) else {throw UpdateError.invalid}
            try install(running:running,package:URL(fileURLWithPath:args[2]),next:args[3])
        } catch {
            FileHandle.standardError.write(Data("PaperList update rejected: \(error)\n".utf8))
            exit(1)
        }
    }
}
