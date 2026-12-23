import AuthenticationServices
import CryptoKit
import WebKit
#if DEBUG
import StoreKit
#endif

private func localRequest(_ message: WKScriptMessage) -> [String: String]? {
    let origin = message.frameInfo.securityOrigin
    guard message.frameInfo.isMainFrame, origin.protocol == "capacitor", origin.host == "localhost",
          let url = message.webView?.url, url.scheme == "capacitor", url.host == "localhost"
    else { return nil }
    return message.body as? [String: String]
}

// The anonymous Apple subject is enough. Supabase validates the identity
// token and nonce. Only an explicit deletion returns a fresh single-use code.
@MainActor
final class OCAppleSignIn: NSObject, WKScriptMessageHandlerWithReply,
    ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private var reply: ((Any?, String?) -> Void)?
    private var window: UIWindow?
    private var controller: ASAuthorizationController?
    private var deleting = false

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard reply == nil, let window = message.webView?.window,
              let nonce = localRequest(message)?["nonce"], (32...256).contains(nonce.utf8.count)
        else { return replyHandler(nil, "Sign in unavailable") }
        deleting = localRequest(message)?["purpose"] == "delete"
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        let auth = ASAuthorizationController(authorizationRequests: [request])
        self.reply = replyHandler
        self.window = window
        self.controller = auth
        auth.delegate = self
        auth.presentationContextProvider = self
        auth.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        window ?? ASPresentationAnchor()
    }

    private func finish(_ result: Any?, _ error: String?) {
        let completion = reply
        reply = nil
        controller = nil
        window = nil
        completion?(result, error)
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        finish(nil, "Sign in cancelled or unavailable")
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let apple = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = apple.identityToken, let token = String(data: data, encoding: .utf8)
        else { return finish(nil, "No Apple ID token") }
        if deleting {
            guard let code = apple.authorizationCode, let value = String(data: code, encoding: .utf8)
            else { return finish(nil, "Missing Apple authorization") }
            return finish(["code": value], nil)
        }
        finish(["idToken": token], nil)
    }
}

#if DEBUG
// Excluded from release builds. Refuse even the purchase sheet unless StoreKit
// verifies the app transaction as Sandbox. Never accept Xcode local receipts.
@available(iOS 16.0, *)
@MainActor
final class OCUltraStore: NSObject, WKScriptMessageHandlerWithReply {
    private let prefix = "com.topspeedoc.ultra."
    // hypercar_founder is the store's numbered car: account-bound like the rest, because the server gives its number.
    private let products = Set(["gem_pack_100", "top_up_200", "top_up_300", "top_up_400", "gem_pack_500",
                               "gem_pack_1100", "gem_pack_2400", "gem_pack_6500", "gem_pack_14000",
                               "starter", "club", "ultra_pass_california_nights", "hypercar_founder"])
    private var updates: Task<Void, Never>?
    private var buying = false

    init(_ view: WKWebView) {
        super.init()
        updates = Task { [weak view] in
            for await result in Transaction.updates {
                guard let page = view, !Task.isCancelled else { break }
                if case .verified(let tx) = result, tx.environment == .sandbox,
                   let url = page.url, url.scheme == "capacitor", url.host == "localhost" {
                    // This event carries no receipt. The account checks unfinished
                    // transactions again, just as on launch and after reconnection.
                    page.evaluateJavaScript("window.dispatchEvent(new Event('ocu:storekit'))", completionHandler: nil)
                }
            }
        }
    }

    deinit { updates?.cancel() }

    private func allowed(_ id: String) -> Bool {
        id.hasPrefix(prefix) && products.contains(String(id.dropFirst(prefix.count)))
    }

    private func matches(_ tx: Transaction, _ account: UUID) -> Bool {
        tx.environment == .sandbox && tx.appAccountToken == account && allowed(tx.productID)
    }

    private func receipt(_ tx: Transaction, _ result: VerificationResult<Transaction>) -> [String: String] {
        ["id": String(tx.id), "productId": tx.productID, "signedTransactionInfo": result.jwsRepresentation]
    }

    private func execute(_ command: [String: String]) async throws -> Any {
        let unavailable = NSError(domain: "OCStore", code: 1)
        guard case .verified(let app) = try await AppTransaction.shared,
              app.environment == .sandbox, app.bundleID == "com.topspeedoc.ultra"
        else { throw unavailable }

        let operation = command["op"]
        if operation == "price" || operation == "purchase" {
            guard let id = command["productId"], allowed(id),
                  let product = try await Product.products(for: [id]).first, product.id == id,
                  await Storefront.current?.countryCode == "USA", product.priceFormatStyle.currencyCode == "USD"
            else { throw unavailable }
            let cents = NSDecimalNumber(decimal: product.price * 100).stringValue
            if operation == "price" { return ["displayPrice": product.displayPrice, "cents": cents] }
            guard !buying, command["price"] == product.displayPrice, command["cents"] == cents,
                  let account = UUID(uuidString: command["account"] ?? "") else { throw unavailable }
            buying = true
            defer { buying = false }
            switch try await product.purchase(options: [.appAccountToken(account)]) {
            case .success(let result):
                guard case .verified(let tx) = result, matches(tx, account), tx.productID == id
                else { throw unavailable }
                return receipt(tx, result).merging(["status": "purchased"]) { previous, _ in previous }
            case .pending: return ["status": "pending"]
            case .userCancelled: return ["status": "cancelled"]
            @unknown default: throw unavailable
            }
        }

        guard let account = UUID(uuidString: command["account"] ?? "") else { throw unavailable }
        if operation == "finish" {
            for await result in Transaction.unfinished {
                guard case .verified(let tx) = result, matches(tx, account),
                      String(tx.id) == command["id"] else { continue }
                await tx.finish()
                break
            }
            return true
        }

        guard operation == "restore" || operation == "pending" else { throw unavailable }
        var receipts = [UInt64: [String: String]]()
        if operation == "restore" {
            // AppStore.sync can ask for a password. Only an explicit tap does this.
            try await AppStore.sync()
            for await result in Transaction.currentEntitlements {
                guard case .verified(let tx) = result, matches(tx, account), tx.productType != .consumable
                else { continue }
                receipts[tx.id] = receipt(tx, result)
            }
        }
        for await result in Transaction.unfinished {
            guard case .verified(let tx) = result, matches(tx, account) else { continue }
            receipts[tx.id] = receipt(tx, result)
        }
        return receipts.keys.sorted().compactMap { receipts[$0] }
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let command = localRequest(message), message.webView?.window != nil
        else { return replyHandler(nil, "Store unavailable") }
        Task {
            do { replyHandler(try await execute(command), nil) }
            catch { replyHandler(nil, "StoreKit sandbox unavailable. Retry Restore Purchases.") }
        }
    }
}
#endif
