import Foundation
import CryptoKit

// Release tooling only. No signing keys are ever included in the app or source tree.
@main struct SignRelease {
    static func main() throws {
        umask(0o077)
        let args = Array(CommandLine.arguments.dropFirst())
        guard args.count == 2 || args.count == 4 else { throw UpdateError.invalid }
        let keyFile = URL(fileURLWithPath: args[1])
        if args[0] == "init" && args.count == 2 {
            try FileManager.default.createDirectory(at: keyFile.deletingLastPathComponent(),
                withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            try Curve25519.Signing.PrivateKey().rawRepresentation.write(to: keyFile, options: .withoutOverwriting)
        }
        let key = try Curve25519.Signing.PrivateKey(rawRepresentation: Data(contentsOf: keyFile))
        if args.count == 2 {
            print("let releaseKey = \"\(key.publicKey.rawRepresentation.base64EncodedString())\"")
        } else if args[0] == "sign" || args[0] == "sign-windows" {
            let archive = URL(fileURLWithPath: args[3])
            let target = args[0] == "sign-windows" ? "Windows-x64" : "macOS"
            let signature = try key.signature(for: signedMessage(archive, version: args[2], platform: target))
            try signature.write(to: archive.appendingPathExtension("sig"), options: .atomic)
        } else { throw UpdateError.invalid }
    }
}
