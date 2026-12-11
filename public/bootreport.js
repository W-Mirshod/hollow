'use strict';
// When the game cannot start, this tells the server what the browser has, so failures on players' machines (old
// laptops, blocked graphics drivers, browsers too old for the game's modules) can be seen in data/boot-reports.jsonl.
// It sends one report per page: from boot.mjs when the engine fails (HollowBootReport('startup', error)), or by itself
// when boot.mjs never ran at all. Written in old JavaScript on purpose: it must run in browsers that cannot run the game.
(function () {
  var errors = [], sent = false;
  function remember(event) {
    if (errors.length >= 5) return;
    var e = event && (event.error || event.reason), message = (e && e.message) || (event && event.message) || e || 'error';
    errors.push(String(message).slice(0, 300));
  }
  window.addEventListener('error', remember);
  window.addEventListener('unhandledrejection', remember);

  // Can this browser make a context of `kind`? Chrome says why it refused in the creation error's statusMessage.
  function probe(kinds) {
    var out = { ok: false, error: '', gpu: '' };
    for (var i = 0; i < kinds.length && !out.ok; i++) {
      try {
        var canvas = document.createElement('canvas');
        canvas.addEventListener('webglcontextcreationerror', function (e) { if (e.statusMessage) out.error = String(e.statusMessage); }, false);
        var gl = canvas.getContext(kinds[i]);
        if (!gl) continue;
        out.ok = true;
        var info = gl.getExtension('WEBGL_debug_renderer_info');
        out.gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      } catch (e) { out.error = String((e && e.message) || e); }
    }
    return out;
  }

  // 'none' (no WebGPU), 'no-adapter', 'fallback' (software), 'adapter', or 'error'; gives up after three seconds.
  function webgpu(done) {
    var finished = false, finish = function (state) { if (!finished) { finished = true; done(state); } };
    if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return finish('none');
    setTimeout(function () { finish('timeout'); }, 3000);
    try {
      navigator.gpu.requestAdapter().then(function (adapter) {
        var info = adapter && adapter.info;
        finish(!adapter ? 'no-adapter' : ((info && info.isFallbackAdapter) || adapter.isFallbackAdapter) ? 'fallback' : 'adapter');
      }, function () { finish('error'); });
    } catch (e) { finish('error'); }
  }

  function post(body) {
    var data = JSON.stringify(body);
    try { if (navigator.sendBeacon && navigator.sendBeacon('/api/boot-report', data)) return; } catch (e) {}
    try {
      var request = new XMLHttpRequest();
      request.open('POST', '/api/boot-report', true);
      request.setRequestHeader('Content-Type', 'application/json');
      request.send(data);
    } catch (e) {}
  }

  function report(reason, error) {
    if (sent) return;
    sent = true;
    var gl2 = probe(['webgl2']), gl1 = gl2.ok ? gl2 : probe(['webgl', 'experimental-webgl']);
    var brands = navigator.userAgentData && navigator.userAgentData.brands;
    webgpu(function (gpuState) {
      post({
        reason: reason,
        error: String((error && (error.stack || error.message)) || error || '').slice(0, 300),
        ua: navigator.userAgent + (brands ? ' | ' + brands.map(function (b) { return b.brand + ' ' + b.version; }).join(', ') : ''),
        platform: (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '',
        gpu: gl1.gpu,
        webgpu: gpuState,
        webgl2: gl2.ok,
        webgl1: gl1.ok,
        webglError: gl2.error || gl1.error,
        cores: navigator.hardwareConcurrency || 0,
        memory: navigator.deviceMemory || 0,
        screen: screen.width + 'x' + screen.height + '@' + (window.devicePixelRatio || 1),
        backend: window.HollowBackend || '',
        errors: errors
      });
    });
  }
  window.HollowBootReport = report;

  // boot.mjs marks itself as it starts. If it has not by a few seconds after the page loaded, the browser could not run
  // it (no modules or import maps, or a script it cannot parse): nothing else would ever say so.
  window.addEventListener('load', function () {
    setTimeout(function () { if (!window.HollowBooting) report('no-module', errors[0] || ''); }, 4000);
  });
})();
