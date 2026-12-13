import UIKit
import Capacitor
#if DEBUG
import Darwin
import WebKit
#endif

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    #if DEBUG
    private var trace: DeviceTrace?

    func sceneDidBecomeActive(_ scene: UIScene) {
        guard ProcessInfo.processInfo.arguments.contains("-OCDeviceTrace"),
              let web = (window?.rootViewController as? CAPBridgeViewController)?.webView,
              trace == nil else { return }
        trace = DeviceTrace(web)
    }

    func sceneWillResignActive(_ scene: UIScene) {
        trace?.stop()
        trace = nil
    }
    #endif

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

#if DEBUG
// Local Xcode console only. See ios-app/PERF.md. No new per-frame work.
@MainActor
private final class DeviceTrace: NSObject {
    private let started = Date()
    private let wasMonitoring = UIDevice.current.isBatteryMonitoringEnabled
    private weak var web: WKWebView?
    private var timer: Timer?
    private var pending = false

    init(_ web: WKWebView) {
        self.web = web
        super.init()
        UIDevice.current.isBatteryMonitoringEnabled = true
        record("start")
        let poll = Timer(timeInterval: 5, target: self, selector: #selector(sample(_:)), userInfo: nil, repeats: true)
        timer = poll
        RunLoop.main.add(poll, forMode: .common)
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        record("stop")
        UIDevice.current.isBatteryMonitoringEnabled = wasMonitoring
    }

    // This measures only the app process. WKWebView content and GPU processes
    // are separate and must be inspected on the device with Instruments.
    private func hostBytes() -> UInt64? {
        var info = task_vm_info_data_t()
        let capacity = MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size
        var count = mach_msg_type_number_t(capacity)
        let result = withUnsafeMutablePointer(to: &info) { ptr in
            ptr.withMemoryRebound(to: integer_t.self, capacity: capacity) {
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
            }
        }
        return result == KERN_SUCCESS ? info.phys_footprint : nil
    }

    private func record(_ event: String, _ game: [String: Any]? = nil) {
        let phone = UIDevice.current
        let system = ProcessInfo.processInfo
        var row: [String: Any] = [
            "event": event, "seconds": max(0, Date().timeIntervalSince(started)),
            "thermal": system.thermalState.rawValue, "lowPower": system.isLowPowerModeEnabled,
            "unplugged": phone.batteryState == .unplugged
        ]
        #if targetEnvironment(simulator)
        row["simulator"] = true
        #endif
        if phone.batteryLevel >= 0 { row["battery"] = Int((phone.batteryLevel * 100).rounded()) }
        if let bytes = hostBytes() { row["hostBytes"] = bytes }
        if let game = game { row["game"] = game }
        if let data = try? JSONSerialization.data(withJSONObject: row) {
            print("OC_DEVICE " + String(decoding: data, as: UTF8.self))
        }
    }

    // Read the same short rolling frame history as the performance overlay.
    // Never log coordinates, user text, IDs, images, console output or URLs.
    private static let gameSample = """
    (() => {
        const g = window.__game;
        if (!g?.net || g.warming || g.ctxLost) return null;
        const p = g.perf;
        const number = n => Number.isFinite(n) ? n : 0;
        const preset = ['low','medium','high','ultra'].find(q => q === g.settings.quality);
        return {
            scene: g.inAttract ? 'menu' : g.isPaused ? 'paused' : g.inAnaheim ? 'city' : 'freeway',
            mode: g.mode === 'survival' ? 'pursuit' : 'free',
            quality: g.settings.style === 'retro' && preset === 'low' ? 'retro' : preset || 'unknown',
            fps: number(p.fps), low1: number(p.low1), frameMs: number(p.frameMs), workMs: number(p.workMs)
        };
    })()
    """

    @objc private func sample(_ sender: Timer) {
        guard !pending, let web = web else { record("sample"); return }
        pending = true
        web.evaluateJavaScript(Self.gameSample) { [weak self] result, _ in
            guard let self = self, self.timer != nil else { return }
            self.pending = false
            self.record("sample", result as? [String: Any])
        }
    }
}
#endif
