import Foundation
import CryptoKit

enum UpdateError: Error { case invalid, unsupported, startup }

// Bind the download to this app and exactly the version that was offered.
func signedMessage(_ archive: URL, version: String, platform: String = "macOS") throws -> Data {
    guard version.range(of: #"^(0|[1-9][0-9]{0,6})\.(0|[1-9][0-9]{0,6})\.(0|[1-9][0-9]{0,6})$"#, options: .regularExpression) != nil,
          let size = try archive.resourceValues(forKeys: [.fileSizeKey]).fileSize,
          (1...80*1024*1024).contains(size) else { throw UpdateError.invalid }
    let hash = SHA256.hash(data: try Data(contentsOf: archive, options: [.mappedIfSafe]))
    return Data("PaperList-\(platform)\n\(version)\n".utf8) + Data(hash)
}
