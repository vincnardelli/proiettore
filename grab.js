// Fotogrammi veri dalle dirette, senza usare il lettore video (il proiettore ne ha uno solo).
// Legge l'ultimo pezzo del flusso HLS, ne estrae il primo fotogramma completo e lo decodifica via software.
var Grab = (function () {
  var supported = typeof VideoDecoder !== 'undefined' && typeof EncodedVideoChunk !== 'undefined';

  async function text(url) {
    var r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    return r.text();
  }
  // Dalla lista del canale all'indirizzo dell'ultimo pezzo, nella qualità più bassa.
  async function lastSegment(url) {
    var t = await text(url);
    if (t.indexOf('#EXT-X-STREAM-INF') >= 0) {
      var lines = t.split('\n'), best = null;
      for (var i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('#EXT-X-STREAM-INF') !== 0) { continue; }
        var m = /RESOLUTION=(\d+)x(\d+)/.exec(lines[i]), bw = /BANDWIDTH=(\d+)/.exec(lines[i]);
        var size = m ? m[1] * m[2] : (bw ? Number(bw[1]) : 1e12), uri = '';
        for (var j = i + 1; j < lines.length; j++) { var l = lines[j].trim(); if (l && l[0] !== '#') { uri = l; break; } }
        if (uri && (!best || size < best.size)) { best = { size: size, uri: uri }; }
      }
      if (!best) { throw new Error('lista senza qualità'); }
      url = new URL(best.uri, url).href;
      t = await text(url);
    }
    var segs = t.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== '#'; });
    if (!segs.length) { throw new Error('lista vuota'); }
    return new URL(segs[segs.length - 1], url).href;
  }

  function join(parts) {
    var n = 0, i; for (i = 0; i < parts.length; i++) { n += parts[i].length; }
    var out = new Uint8Array(n), o = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], o); o += parts[i].length; }
    return out;
  }
  // Un'unità video completa: se contiene un fotogramma chiave la restituisce pronta da decodificare.
  function accessUnit(st, parts) {
    var d = join(parts), starts = [], i;
    for (i = 0; i + 3 < d.length; i++) { if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1) { starts.push(i + 3); i += 2; } }
    var idr = false, hasSps = false;
    for (i = 0; i < starts.length; i++) {
      var type = d[starts[i]] & 0x1f, end = i + 1 < starts.length ? starts[i + 1] - 3 : d.length;
      if (type === 7) { st.sps = d.slice(starts[i], end); hasSps = true; }
      else if (type === 8) { st.pps = d.slice(starts[i], end); }
      else if (type === 5) { idr = true; }
    }
    if (!idr || !st.sps || !st.pps) { return null; }
    var hex = function (b) { return ('0' + b.toString(16)).slice(-2); };
    var sc = new Uint8Array([0, 0, 0, 1]);
    return { codec: 'avc1.' + hex(st.sps[1]) + hex(st.sps[2]) + hex(st.sps[3]),
      data: hasSps ? d : join([sc, st.sps, sc, st.pps, d]) };
  }
  function packet(st, p) {
    var pid = ((p[1] & 0x1f) << 8) | p[2], pusi = p[1] & 0x40, afc = (p[3] >> 4) & 3, off = 4;
    if (afc & 2) { off += 1 + p[4]; }
    if (!(afc & 1) || off >= 188) { return null; }
    if (pid === 0 && pusi) {
      off += 1 + p[off];
      var sl = ((p[off + 1] & 0x0f) << 8) | p[off + 2];
      for (var i = off + 8; i + 4 <= off + 3 + sl - 4 && i + 4 <= 188; i += 4) {
        if ((p[i] << 8) | p[i + 1]) { st.pmt = ((p[i + 2] & 0x1f) << 8) | p[i + 3]; break; }
      }
    } else if (pid === st.pmt && pusi && st.vid < 0) {
      off += 1 + p[off];
      var len = ((p[off + 1] & 0x0f) << 8) | p[off + 2], pil = ((p[off + 10] & 0x0f) << 8) | p[off + 11];
      for (var k = off + 12 + pil; k + 5 <= off + 3 + len - 4 && k + 5 <= 188; ) {
        var epid = ((p[k + 1] & 0x1f) << 8) | p[k + 2];
        if (p[k] === 0x1b) { st.vid = epid; break; }
        k += 5 + (((p[k + 3] & 0x0f) << 8) | p[k + 4]);
      }
    } else if (pid === st.vid) {
      var found = null;
      if (pusi) {
        if (st.pes) { found = accessUnit(st, st.pes); }
        st.pes = [p.slice(off + 9 + p[off + 8])];
      } else if (st.pes) { st.pes.push(p.slice(off)); }
      return found;
    }
    return null;
  }
  // Scarica il pezzo solo finché non trova il primo fotogramma chiave, poi interrompe.
  async function keyframe(url) {
    var r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) { throw new Error('HTTP ' + r.status); }
    var reader = r.body.getReader(), buf = new Uint8Array(0), total = 0, out = null;
    var st = { pmt: -1, vid: -1, pes: null, sps: null, pps: null };
    while (!out && total < 4000000) {
      var x = await reader.read();
      if (x.done) { break; }
      total += x.value.length;
      buf = buf.length ? join([buf, x.value]) : x.value;
      var o = 0;
      while (!out && o + 188 <= buf.length) {
        if (buf[o] !== 0x47) { o++; continue; }
        out = packet(st, buf.subarray(o, o + 188)); o += 188;
      }
      buf = buf.slice(o);
    }
    try { reader.cancel(); } catch (e) {}
    if (!out && st.pes) { out = accessUnit(st, st.pes); }
    if (!out) { throw new Error('nessun fotogramma chiave'); }
    return out;
  }
  function decode(k) {
    return new Promise(function (res, rej) {
      var done = false;
      var dec = new VideoDecoder({
        output: function (f) { if (done) { f.close(); } else { done = true; res(f); } },
        error: function (e) { if (!done) { done = true; rej(e); } }
      });
      dec.configure({ codec: k.codec, hardwareAcceleration: 'prefer-software', optimizeForLatency: true });
      dec.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: k.data }));
      dec.flush().then(function () {
        try { dec.close(); } catch (e) {}
        if (!done) { done = true; rej(new Error('fotogramma non decodificato')); }
      }, function (e) { if (!done) { done = true; rej(e); } });
    });
  }
  // Restituisce l'indirizzo (blob:) di un'immagine con il fotogramma più recente del canale.
  async function still(hlsUrl, width) {
    var frame = await decode(await keyframe(await lastSegment(hlsUrl)));
    var w = width || 480, h = Math.round(w * frame.displayHeight / frame.displayWidth);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(frame, 0, 0, w, h);
    frame.close();
    return new Promise(function (res, rej) {
      c.toBlob(function (b) { if (b) { res(URL.createObjectURL(b)); } else { rej(new Error('immagine vuota')); } }, 'image/jpeg', 0.8);
    });
  }
  return { supported: supported, still: still };
})();
