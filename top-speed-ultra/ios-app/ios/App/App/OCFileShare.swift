import UIKit
import WebKit
import Capacitor

final class OCGameController: CAPBridgeViewController {
    // The steering and the pedals sit near the screen's edges: a touch there is the game's first, the system's swipe second.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.left, .right, .bottom] }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(OCStorePlugin())      // Apple's In-App Purchase, every build (OCStore.swift)
        guard let view = webView else { return }
        let messages = view.configuration.userContentController
        messages.addScriptMessageHandler(OCAppleSignIn(), contentWorld: .page, name: "ocAppleSignIn")
        #if DEBUG
        if #available(iOS 16.0, *) {
            messages.addScriptMessageHandler(OCUltraStore(view), contentWorld: .page, name: "ocUltraStore")
        }
        #endif
        messages.addScriptMessageHandler(
            OCFileShare(self), contentWorld: .page, name: "ocShare")
    }
}

// A one-file sheet for a locally generated card, photo or standing-mile ghost.
// No arbitrary path, URL, clipboard or destination is accepted from the web view.
@MainActor
private final class OCFileShare: NSObject, WKScriptMessageHandlerWithReply {
    private weak var host: UIViewController?
    private var active = false

    init(_ host: UIViewController) {
        self.host = host
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let url = message.webView?.url,
              url.scheme == "capacitor", url.host == "localhost",
              let host = host, host.viewIfLoaded?.window != nil,
              host.presentedViewController == nil, !active,
              let body = message.body as? [String: String],
              let kind = body["kind"], let encoded = body["base64"],
              let name = ["photo": "oc-ultra-photo.png", "driver": "oc-ultra-driver.png",
                          "run": "oc-ultra-run.png", "mile": "oc-ultra-mile.json"][kind] else {
            replyHandler(nil, "Share unavailable")
            return
        }
        let limit = kind == "mile" ? 32768 : 8 * 1024 * 1024
        guard encoded.utf8.count <= ((limit + 2) / 3) * 4,
              let bytes = Data(base64Encoded: encoded), bytes.count <= limit,
              valid(bytes, ghost: kind == "mile") else {
            replyHandler(nil, "Invalid share file")
            return
        }
        let files = FileManager.default
        let dir = files.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let item = dir.appendingPathComponent(name)
        do {
            try files.createDirectory(at: dir, withIntermediateDirectories: false)
            try bytes.write(to: item, options: .atomic)
        } catch {
            try? files.removeItem(at: dir)
            replyHandler(nil, "Cannot prepare share")
            return
        }

        active = true
        let sheet = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        sheet.completionWithItemsHandler = { [weak self] _, completed, _, error in
            try? files.removeItem(at: dir)
            self?.active = false
            if error != nil { replyHandler(nil, "Share failed") }
            else { replyHandler(completed ? "shared" : "declined", nil) }
        }
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = host.view
            popover.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 1, height: 1)
        }
        host.present(sheet, animated: true)
    }

    private func valid(_ bytes: Data, ghost: Bool) -> Bool {
        if ghost {
            guard let json = try? JSONSerialization.jsonObject(with: bytes),
                  let fields = json as? [Any], fields.count == 3,
                  fields[0] as? String == "OC-405N-GT-1", fields[1] is Int, fields[2] is [Int] else { return false }
            return true
        }
        return bytes.count > 24 && bytes.starts(with: [137, 80, 78, 71, 13, 10, 26, 10])
    }
}
