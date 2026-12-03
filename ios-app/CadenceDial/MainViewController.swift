import UIKit
import WebKit

final class MainViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, NativeActionConsumer {
    private var webView: WKWebView!
    private var isWebLoaded = false
    private var pendingActions: [[String: Any]] = []

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .white
        NotificationManager.shared.actionDelegate = self

        let contentController = WKUserContentController()
        contentController.add(self, name: "iosDialer")

        let flagScript = WKUserScript(
            source: "window.__CADENCE_IOS_NATIVE__ = true;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(flagScript)

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(LocalAssetSchemeHandler(), forURLScheme: "cadence-app")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.scrollView.bounces = false
        view.addSubview(webView)

        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor)
        ])

        NotificationManager.shared.requestAuthorization()

        if let initialUrl = URL(string: "cadence-app://app/index.html?autostart=1") {
            webView.load(URLRequest(url: initialUrl))
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "iosDialer",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else {
            return
        }

        switch type {
        case "syncReminders":
            if let payloadJson = body["payloadJson"] as? String {
                NotificationManager.shared.syncReminders(payloadJson: payloadJson)
            }

        case "requestPermissions":
            NotificationManager.shared.requestAuthorization()

        case "openPhoneDialer":
            if let rawPhone = body["phoneNumber"] as? String {
                let sanitized = rawPhone.filter { $0.isNumber || $0 == "+" }
                if !sanitized.isEmpty, let telUrl = URL(string: "tel://\(sanitized)") {
                    UIApplication.shared.open(telUrl)
                }
            }

        default:
            break
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isWebLoaded = true
        flushPendingActions()
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        let scheme = (url.scheme ?? "").lowercased()
        let host = (url.host ?? "").lowercased()

        if scheme == "tel" || scheme == "sms" || scheme == "data" || host == "wa.me" || host == "api.whatsapp.com" {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }

        if scheme == "http" || scheme == "https" {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }

        decisionHandler(.allow)
    }

    func enqueueNativeAction(_ action: [String: Any]) {
        pendingActions.append(action)
        if isWebLoaded {
            flushPendingActions()
        }
    }

    private func flushPendingActions() {
        guard isWebLoaded, !pendingActions.isEmpty else { return }
        let items = pendingActions
        pendingActions.removeAll()

        for item in items {
            guard let data = try? JSONSerialization.data(withJSONObject: item),
                  let json = String(data: data, encoding: .utf8) else {
                continue
            }
            let js = "window.__cadenceDialNativeAction && window.__cadenceDialNativeAction(\(json));"
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }
}
