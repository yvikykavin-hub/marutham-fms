/*
 * Marutham FMS — Android shell helpers, injected after every page load.
 * Inert on the website itself (only runs inside the app, where
 * Capacitor.Plugins.MaruthamNative exists). Never throws into the page.
 *
 * 1. Downloads: file-saver (Excel) and jsPDF (Report PDF) click a hidden
 *    <a download href="blob:…">. A WebView ignores those, so the click is
 *    routed to the native plugin, which saves to Downloads/Marutham.
 * 2. Land documents/drawings "View": window.open() (no URL) + document.write
 *    of an <iframe>/<img> with a data: URL. window.open() returns null in a
 *    WebView, so we hand back a stand-in window whose document.write opens the
 *    file in the phone's viewer instead.
 */
(function () {
  if (window.__maruthamShim) return;
  var Native = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.MaruthamNative;
  if (!Native) return;
  window.__maruthamShim = true;

  function appLang() {
    try {
      var user = localStorage.getItem("marutham_current_user");
      var perUser = user && localStorage.getItem("marutham_lang_" + user);
      return perUser || localStorage.getItem("marutham_lang") || "en";
    } catch (e) {
      return "en";
    }
  }

  function isFileUrl(u) {
    return typeof u === "string" && (u.indexOf("blob:") === 0 || u.indexOf("data:") === 0);
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  function splitDataUrl(u) {
    var comma = u.indexOf(",");
    if (comma < 0) return null;
    var head = u.slice(5, comma); // after "data:"
    var body = u.slice(comma + 1);
    var isB64 = /;base64$/i.test(head);
    var mime = (head.split(";")[0] || "application/octet-stream").trim() || "application/octet-stream";
    var data = isB64 ? body : btoa(unescape(encodeURIComponent(decodeURIComponent(body))));
    return { mime: mime, data: data };
  }

  function send(url, name, open) {
    var p = url.indexOf("blob:") === 0
      ? fetch(url).then(function (r) { return r.blob(); }).then(blobToDataUrl)
      : Promise.resolve(url);
    return p
      .then(function (dataUrl) {
        var parts = splitDataUrl(dataUrl);
        if (!parts) throw new Error("Unsupported file URL");
        var args = { data: parts.data, mime: parts.mime, name: name, lang: appLang() };
        return open ? Native.openFile(args) : Native.saveFile(args);
      })
      .catch(function (e) {
        console.error("[Marutham] native file bridge failed", e);
      });
  }

  // ── 1. downloads ──
  function interceptAnchor(a) {
    if (!a || !a.hasAttribute || !a.hasAttribute("download") || !isFileUrl(a.href)) return false;
    send(a.href, a.getAttribute("download") || "download", false);
    return true;
  }
  var origDispatch = HTMLAnchorElement.prototype.dispatchEvent;
  HTMLAnchorElement.prototype.dispatchEvent = function (ev) {
    if (ev && ev.type === "click" && interceptAnchor(this)) return false;
    return origDispatch.call(this, ev);
  };
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (interceptAnchor(this)) return;
    return origClick.call(this);
  };
  document.addEventListener(
    "click",
    function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[download]") : null;
      if (a && interceptAnchor(a)) e.preventDefault();
    },
    true
  );

  // ── 2. window.open() document viewer ──
  var origOpen = window.open;
  window.open = function (url, target, features) {
    if (isFileUrl(url)) {
      send(url, "marutham-document", true);
      return null;
    }
    if (!url || url === "about:blank") {
      var html = "";
      var done = false;
      var tryOpen = function () {
        if (done) return;
        var m = /src\s*=\s*["']([^"']+)["']/i.exec(html);
        if (m && isFileUrl(m[1])) {
          done = true;
          send(m[1], "marutham-document", true);
        }
      };
      var fakeDoc = {
        write: function (s) { html += String(s); tryOpen(); },
        writeln: function (s) { html += String(s) + "\n"; tryOpen(); },
        open: function () {},
        close: function () {},
        title: "",
      };
      return { closed: false, document: fakeDoc, close: function () {}, focus: function () {}, blur: function () {}, location: { href: "" } };
    }
    return origOpen.call(window, url, target, features);
  };
})();
