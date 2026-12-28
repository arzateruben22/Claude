import Capacitor
import Foundation
import StoreKit
import WebKit

// Apple's In-App Purchase for the three things version 1 sells (StoreKit 2, every build: Xcode's StoreKit file, Sandbox,
// TestFlight and the App Store). The page's side, and the contract, is src/store/iap.ts (StoreKitBridge).
//
// All three are non-consumable and need no account: Apple's record of the Apple ID is the truth. Only transactions StoreKit
// has verified are passed on. A purchase is finished after the page has written it down (finish below); until then StoreKit
// delivers it again, and it is in the list of what is owned either way, so a crash in between loses nothing.
@objc(OCStorePlugin)
final class OCStorePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "OCStorePlugin"
    let jsName = "OcStore"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "currentEntitlements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise)
    ]

    // Version 1's products, and no others (ios-app/store/products.md).
    private let ids: Set<String> = [
        "com.topspeedoc.ultra.hypercar_regular",
        "com.topspeedoc.ultra.ultra_graphics",
        "com.topspeedoc.ultra.founders_package"
    ]
    private let sheet = OCStoreSheet()
    private var updates: Task<Void, Never>?

    private let unreachable = "The App Store can't be reached right now. Nothing was charged."
    private let unclear = "The App Store didn't finish. If you were charged, your item arrives by itself, or tap Restore Purchases."

    // Called once, as the plugin is registered at launch. A parent's yes (Ask to Buy), a refund and a purchase from another
    // device arrive here while the app runs. The event carries nothing: the page reads the whole list again.
    override func load() {
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self = self else { return }
                guard case .verified(let transaction) = result, self.ids.contains(transaction.productID) else { continue }
                if transaction.revocationDate != nil { await transaction.finish() }     // (nothing left to hand over)
                self.tellPage()
            }
        }
    }

    deinit { updates?.cancel() }

    private func tellPage() {
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript("window.dispatchEvent(new Event('ocu:storekit'))", completionHandler: nil)
        }
    }

    // MARK: - What the page calls

    /// products({ ids }) -> { products: [{ id, displayPrice }] }, the price in the player's own currency
    @objc func products(_ call: CAPPluginCall) {
        let asked = Set(call.getArray("ids", String.self) ?? []).intersection(ids)
        Task {
            guard !asked.isEmpty, let found = try? await Product.products(for: asked), !found.isEmpty else {
                call.reject(self.unreachable, "UNREACHABLE")
                return
            }
            let products: [[String: String]] = found.map { ["id": $0.id, "displayPrice": $0.displayPrice] }
            call.resolve(["products": products])
        }
    }

    /// purchase({ id }) -> { status: 'purchased', transaction, displayPrice } | { status: 'pending' } |
    /// { status: 'cancelled' } | { status: 'failed', message }. One sheet at a time.
    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), ids.contains(id) else {
            call.resolve(failed("That item is not in the store."))
            return
        }
        Task {
            guard await self.sheet.open() else {
                call.resolve(self.failed("The App Store is already open for a purchase. Finish that one first."))
                return
            }
            let answer = await self.buy(id)
            await self.sheet.close()
            call.resolve(answer)
        }
    }

    /// currentEntitlements() -> { transactions }: at most one for each product, `revoked` when Apple took it back
    @objc func currentEntitlements(_ call: CAPPluginCall) {
        Task {
            let rows: [[String: Any]] = await self.newest().map { self.row($0) }
            call.resolve(["transactions": rows])
        }
    }

    /// finish({ ids }): the page has written these transactions down
    @objc func finish(_ call: CAPPluginCall) {
        let done = Set(call.getArray("ids", String.self) ?? [])
        Task {
            for await result in Transaction.unfinished {
                guard case .verified(let transaction) = result, self.ids.contains(transaction.productID),
                      done.contains(String(transaction.id)) else { continue }
                await transaction.finish()
            }
            call.resolve()
        }
    }

    /// sync(): Restore Purchases. Apple may ask for the password, so only the player's own tap calls it.
    @objc func sync(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve()
            } catch StoreKitError.userCancelled {
                call.reject("Restore cancelled.", "CANCELLED")
            } catch {
                call.reject(self.unreachable, "UNREACHABLE")
            }
        }
    }

    // MARK: - StoreKit

    private func buy(_ id: String) async -> [String: Any] {
        guard AppStore.canMakePayments else {
            return failed("Purchases are turned off on this iPhone (Settings, Screen Time). Nothing was charged.")
        }
        guard let product = try? await Product.products(for: [id]).first(where: { $0.id == id }) else {
            return failed(unreachable)
        }
        do {
            switch try await product.purchase() {
            case .success(let result):
                guard case .verified(let transaction) = result, transaction.productID == id else { return failed(unclear) }
                return ["status": "purchased", "transaction": row(transaction), "displayPrice": product.displayPrice]
            case .pending:
                return ["status": "pending"]
            case .userCancelled:
                return ["status": "cancelled"]
            @unknown default:
                return failed(unclear)
            }
        } catch StoreKitError.userCancelled {
            return ["status": "cancelled"]
        } catch Product.PurchaseError.purchaseNotAllowed {
            return failed("Purchases are turned off on this iPhone (Settings, Screen Time). Nothing was charged.")
        } catch {
            return failed(unclear)
        }
    }

    // What this Apple ID has of the three, from StoreKit's own copy on the phone, so it answers offline too. The list of
    // current entitlements leaves a refunded item out; its latest transaction says when Apple took it back.
    private func newest() async -> [Transaction] {
        var book: [String: Transaction] = [:]
        for await result in Transaction.currentEntitlements { add(result, to: &book) }
        for await result in Transaction.unfinished { add(result, to: &book) }
        for id in ids {
            if let result = await Transaction.latest(for: id) { add(result, to: &book) }
        }
        return book.keys.sorted().compactMap { book[$0] }
    }

    private func add(_ result: VerificationResult<Transaction>, to book: inout [String: Transaction]) {
        guard case .verified(let transaction) = result, ids.contains(transaction.productID) else { return }
        if let had = book[transaction.productID] {
            let keep = had.id == transaction.id ? had.revocationDate != nil : had.purchaseDate >= transaction.purchaseDate
            if keep { return }
        }
        book[transaction.productID] = transaction
    }

    // (originalPurchaseDate: the founder extras go by the day it was bought, and a restore can carry a later purchaseDate)
    private func row(_ transaction: Transaction) -> [String: Any] {
        let clock = ISO8601DateFormatter()
        return [
            "productId": transaction.productID,
            "transactionId": String(transaction.id),
            "originalId": String(transaction.originalID),
            "purchaseDate": clock.string(from: transaction.purchaseDate),
            "originalPurchaseDate": clock.string(from: transaction.originalPurchaseDate),
            "revoked": transaction.revocationDate != nil
        ]
    }

    private func failed(_ message: String) -> [String: Any] {
        ["status": "failed", "message": message]
    }
}

// Apple's purchase sheet: one at a time.
private actor OCStoreSheet {
    private var isOpen = false

    func open() -> Bool {
        if isOpen { return false }
        isOpen = true
        return true
    }

    func close() { isOpen = false }
}
