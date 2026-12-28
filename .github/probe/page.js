// Which kinds of picture arrive on the graphics card, and how: each is laid into a texture, drawn into a buffer and read back.
async function probe() {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2'), out = {}, none = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const mean = (p, n = p.length / 4) => { const s = [0, 0, 0]; for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) s[k] += p[i + k]; return s.map(v => Math.round(v / n)); };
  const read = (src, { fmt = gl.RGBA8, sub = false, flip = false, w = src.width, h = src.height } = {}) => {
    while (gl.getError()); const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (sub) { gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, src); } else gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const up = gl.getError(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); const e = gl.getError(); gl.deleteTexture(t); gl.deleteFramebuffer(f); return [mean(p), up, e];
  };
  const run = async (name, f) => { const t = performance.now(); try { out[name] = JSON.stringify(await f()); } catch (e) { out[name] = 'ERR ' + e.name + ' ' + e.message; } out[name] += ' ' + Math.round(performance.now() - t) + ' ms'; };
  const img = async (url, blob) => { const i = new Image(); i.src = blob ? URL.createObjectURL(blob) : url; await i.decode(); return i; };
  const small = document.createElement('canvas'); small.width = small.height = 64; const x = small.getContext('2d', { willReadFrequently: true }); x.fillStyle = 'rgb(200,100,50)'; x.fillRect(0, 0, 64, 64);
  const png = await new Promise(r => small.toBlob(r, 'image/png'));
  for (const [tag, url] of [['webp 1024', '/textures/sky/town-roofs-1024.webp'], ['webp 2048', '/textures/sky/town-roofs-2048.webp'], ['png 64', null]]) {
    const blob = url ? await (await fetch(url)).blob() : png;
    const bmp = (o = none) => createImageBitmap(blob, o);
    await run(tag + ' | element', async () => read(await img(url, url ? null : blob)));
    await run(tag + ' | element, sub', async () => read(await img(url, url ? null : blob), { sub: true }));
    await run(tag + ' | bitmap', async () => read(await bmp()));
    await run(tag + ' | bitmap, sub', async () => read(await bmp(), { sub: true }));
    await run(tag + ' | bitmap, sub, srgb', async () => read(await bmp(), { sub: true, fmt: gl.SRGB8_ALPHA8 }));
    await run(tag + ' | bitmap, plain', async () => read(await createImageBitmap(blob), { sub: true }));
    await run(tag + ' | bitmap, colour as it is', async () => read(await bmp({ colorSpaceConversion: 'none' }), { sub: true }));
    await run(tag + ' | bitmap, flipped', async () => read(await bmp({ ...none, imageOrientation: 'flipY' }), { sub: true }));
    await run(tag + ' | bitmap, after a wait', async () => { const b = await bmp(); await new Promise(r => setTimeout(r, 500)); return read(b, { sub: true }); });
    await run(tag + ' | bitmap of an element', async () => read(await createImageBitmap(await img(url, url ? null : blob), none), { sub: true }));
    await run(tag + ' | bitmap drawn in memory', async () => { const b = await bmp(), d = new OffscreenCanvas(b.width, b.height), y = d.getContext('2d', { willReadFrequently: true }); y.drawImage(b, 0, 0); return [mean(y.getImageData(0, 0, b.width, b.height).data), read(d, { sub: true })]; });
    await run(tag + ' | bitmap drawn on a card canvas', async () => { const b = await bmp(), d = new OffscreenCanvas(b.width, b.height); d.getContext('2d').drawImage(b, 0, 0); return read(d, { sub: true }); });
    await run(tag + ' | bitmap of numbers', async () => { const b = await bmp(), d = new OffscreenCanvas(b.width, b.height), y = d.getContext('2d', { willReadFrequently: true }); y.drawImage(b, 0, 0); return read(await createImageBitmap(y.getImageData(0, 0, b.width, b.height), none), { sub: true }); });
  }
  return out;
}
