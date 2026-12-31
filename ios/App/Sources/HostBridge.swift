import WebKit

/// window.BotecoHost and the page glue: the user scripts the app injects at document start (main frame only),
/// mirroring the Android app's HostBridge.java and WebView settings.
@MainActor
enum HostBridge {
    static let messageName = "botecoHost"
    static let maxShareChars = 4000
    /// share(text) posts to the app, like Android's @JavascriptInterface method. Frozen and non-writable so page code
    /// cannot swap it.
    static func scripts() -> [WKUserScript] {
        let bridge = """
        (function () {
          'use strict';
          if (window.BotecoHost) return;
          var handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.\(messageName);
          var host = Object.freeze({
            share: function (text) {
              if (text === undefined || text === null || !handler) return;
              text = String(text);
              if (text) handler.postMessage(text.slice(0, \(maxShareChars)));
            }
          });
          Object.defineProperty(window, 'BotecoHost', { value: host, enumerable: true, configurable: false, writable: false });
        })();
        """
        // Android setTextZoom(100): the stage is a fixed 960x540 layout, the system text size must not reflow it.
        // navigator.audioSession (WebKit's Audio Session API, iOS 16.4+): the page's audio as "ambient", matching the
        // app's AVAudioSession category (see AppDelegate). Older iOS has no such object and keeps WebKit's default.
        let glue = """
        (function () {
          function addStyle() {
            var style = document.createElement('style');
            style.textContent = 'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}';
            (document.head || document.documentElement).appendChild(style);
          }
          if (document.documentElement) addStyle();
          else new MutationObserver(function (_, observer) {
            if (!document.documentElement) return;
            observer.disconnect();
            addStyle();
          }).observe(document, { childList: true });
          try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
        })();
        """
        // WebKit sometimes takes a first tap for hovering and sends no click for it. When a short tap on a control has
        // brought none after half a second, this sends it; a real one that comes later still is dropped.
        let taps = """
        (() => {
          let began = null, waiting = null, made = null, scrolled = 0;
          const on = (name, act) => document.addEventListener(name, act, { capture: true, passive: name !== 'click' });
          on('scroll', () => { scrolled = Date.now(); });
          on('touchstart', (e) => {
            const touch = e.touches[0];
            began = e.touches.length === 1 && Date.now() - scrolled > 200 ? { x: touch.clientX, y: touch.clientY, at: Date.now() } : null;
          });
          on('touchmove', (e) => {
            const touch = e.touches[0];
            if (began && Math.hypot(touch.clientX - began.x, touch.clientY - began.y) > 10) began = null;
          });
          on('touchcancel', () => { began = null; });
          on('touchend', (e) => {
            const target = began && Date.now() - began.at < 500 && e.target.closest?.('a, button, [role=button], [tabindex]');
            began = null;
            clearTimeout(waiting);
            if (!target || target.matches('input, textarea, select')) return;
            waiting = setTimeout(() => {
              if (e.defaultPrevented || !target.isConnected || Date.now() - scrolled < 600) return;
              target.click();
              made = { target, at: Date.now() };
            }, 500);
          });
          on('click', (e) => {
            clearTimeout(waiting);
            // The real one, late.
            if (e.isTrusted && made && made.target.contains(e.target) && Date.now() - made.at < 1000) { e.preventDefault(); e.stopImmediatePropagation(); }
            if (e.isTrusted) made = null;
          });
        })();
        """
        return [bridge, glue, taps].map {
            WKUserScript(source: $0, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        }
    }
}

/// WKUserContentController retains its message handlers; this proxy holds the view controller weakly so the web view
/// configuration does not keep it alive (the retain cycle Android's addJavascriptInterface does not have).
@MainActor
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: GameViewController?

    init(_ target: GameViewController) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.didReceive(message)
    }
}
