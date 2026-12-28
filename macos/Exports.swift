import AppKit
import UniformTypeIdentifiers
@preconcurrency import WebKit

enum ExportKind: String, CaseIterable {
    case pdf, docx, json

    init?(response: URLResponse, suggestedName: String) {
        switch response.mimeType?.lowercased() {
        case "application/pdf": self = .pdf
        case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": self = .docx
        case "application/json": self = .json
        case nil, "application/octet-stream":
            self.init(rawValue: (suggestedName as NSString).pathExtension.lowercased())
        default: return nil
        }
    }

    var type: UTType {
        switch self {
        case .pdf: return .pdf
        case .docx: return UTType(filenameExtension: "docx") ?? UTType(importedAs: "org.openxmlformats.wordprocessingml.document")
        case .json: return .json
        }
    }

    func matches(_ bytes: Data) -> Bool {
        switch self {
        case .pdf: return bytes.starts(with: "%PDF-".utf8)
        case .docx: return bytes.starts(with: [0x50,0x4b,3,4])
        case .json:
            guard let obj = try? JSONSerialization.jsonObject(with: bytes) as? [String:Any] else { return false }
            return obj["paperlist"] as? Int == 1
        }
    }

    @MainActor func panel(_ name: String) -> NSSavePanel {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [type]
        panel.allowsOtherFileTypes = false
        panel.isExtensionHidden = false
        panel.canSelectHiddenExtension = false
        let stem = ((name as NSString).lastPathComponent as NSString).deletingPathExtension
        panel.nameFieldStringValue = (stem.isEmpty ? "PaperList" : stem) + "." + rawValue
        return panel
    }
}

struct ExportJob {
    let kind: ExportKind
    let destination: URL
    let stage: URL
}

extension Host: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename name: String, completionHandler: @escaping (URL?) -> Void) {
        guard let kind = ExportKind(response: response, suggestedName: name), window.attachedSheet == nil else {
            completionHandler(nil)
            showError("无法保存，请先关闭其他保存窗口，再重试。")
            return
        }
        let panel = kind.panel(name)
        if let testDir { panel.directoryURL = testDir }
        panel.beginSheetModal(for: window) { [self] result in
            guard result == .OK, let file = panel.url else { completionHandler(nil); return }
            guard file.pathExtension.lowercased() == kind.rawValue else {
                completionHandler(nil)
                showError("扩展名应为 .\(kind.rawValue)，请重新导出。")
                return
            }
            if let testDir, file.deletingLastPathComponent().resolvingSymlinksInPath().path != testDir.resolvingSymlinksInPath().path {
                completionHandler(nil)
                showError("测试保存路径无效。")
                return
            }
            // WKDownload needs a new URL. Only replace a confirmed destination
            // after the download has completed and its contents match the type.
            let temp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            exports[ObjectIdentifier(download)] = ExportJob(kind: kind, destination: file, stage: temp)
            completionHandler(temp)
        }
        if testDir != nil {
            DispatchQueue.main.asyncAfter(deadline: .now()+0.65) { [self] in
                guard kind == ExportKind.allCases[testIndex],
                      panel.allowedContentTypes == [kind.type],
                      panel.nameFieldStringValue.hasSuffix("." + kind.rawValue),
                      panel.url?.pathExtension == kind.rawValue else {
                    showError("测试保存类型或后缀错误。"); return
                }
                print("Panel OK: \(kind.rawValue)")
                window.endSheet(panel, returnCode: .OK)
            }
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let item = exports.removeValue(forKey: ObjectIdentifier(download)) else { return }
        defer { try? FileManager.default.removeItem(at: item.stage) }
        do {
            let bytes = try Data(contentsOf: item.stage, options: .mappedIfSafe)
            guard item.kind.matches(bytes) else { throw CocoaError(.fileReadCorruptFile) }
            try bytes.write(to: item.destination, options: .atomic)
            if testDir != nil {
                guard try Data(contentsOf: item.destination) == bytes else { throw CocoaError(.fileReadCorruptFile) }
                print("Saved and reopened: \(item.kind.rawValue), \(bytes.count) bytes")
                testIndex += 1
                DispatchQueue.main.asyncAfter(deadline: .now()+0.35) { self.verifyNext() }
            }
        } catch { showError("文件未保存。请检查格式、磁盘空间和文件夹权限。") }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let item = exports.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: item.stage)
            showError("下载未完成，请重新导出。")
        }
    }
}
