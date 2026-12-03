import Foundation
import WebKit

final class LocalAssetSchemeHandler: NSObject, WKURLSchemeHandler {
    private static let mimeTypes: [String: String] = [
        "html": "text/html; charset=utf-8",
        "js": "application/javascript; charset=utf-8",
        "mjs": "application/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "webmanifest": "application/manifest+json; charset=utf-8",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "svg": "image/svg+xml",
        "ico": "image/x-icon",
        "woff": "font/woff",
        "woff2": "font/woff2",
        "txt": "text/plain; charset=utf-8"
    ]

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let requestUrl = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: "LocalAsset", code: 400))
            return
        }

        guard let webRoot = Bundle.main.resourceURL?.appendingPathComponent("WebAssets") else {
            urlSchemeTask.didFailWithError(NSError(domain: "LocalAsset", code: 404))
            return
        }

        var relativePath = requestUrl.path
        while relativePath.hasPrefix("/") {
            relativePath.removeFirst()
        }
        if relativePath.isEmpty {
            relativePath = "index.html"
        }

        var fileUrl = webRoot.appendingPathComponent(relativePath)
        var isDirectory: ObjCBool = false
        if !FileManager.default.fileExists(atPath: fileUrl.path, isDirectory: &isDirectory) || isDirectory.boolValue {
            fileUrl = webRoot.appendingPathComponent("index.html")
        }

        guard let data = try? Data(contentsOf: fileUrl) else {
            urlSchemeTask.didFailWithError(NSError(domain: "LocalAsset", code: 404))
            return
        }

        let ext = fileUrl.pathExtension.lowercased()
        let mimeType = Self.mimeTypes[ext] ?? "application/octet-stream"
        let response = HTTPURLResponse(
            url: requestUrl,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mimeType,
                "Content-Length": "\(data.count)",
                "Cache-Control": "no-cache"
            ]
        )

        if let response {
            urlSchemeTask.didReceive(response)
        }
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Synchronous bundle read completes immediately
    }
}
