/* Shared MP4 recorder: where the browser can only record WebM (Chrome, Edge), encode H.264 + AAC ourselves and pack an MP4
   Instagram and TikTok accept. Used by the video editor and the template editor's Motion mode. Needs /js/mp4-muxer.js. */
function mp4Rec(stream, w0, h0, parts) { const w = w0 & ~1, h = h0 & ~1, M = Mp4Muxer, at = stream.getAudioTracks()[0], vt = stream.getVideoTracks()[0];
  const R = { state: "inactive", onstop: null }; let muxer, venc, aenc, stopFlag = false, t0 = null, n = 0;
  R.start = async () => { R.state = "recording"; let audio = null;
    if (at) { const st = at.getSettings(), cfg = { codec: "mp4a.40.2", sampleRate: st.sampleRate || 48000, numberOfChannels: st.channelCount || 2, bitrate: 160000 }; try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) audio = cfg; } catch (e) {} }
    muxer = new M.Muxer({ target: new M.ArrayBufferTarget(), video: { codec: "avc", width: w, height: h }, ...(audio ? { audio: { codec: "aac", sampleRate: audio.sampleRate, numberOfChannels: audio.numberOfChannels } } : {}), fastStart: "in-memory", firstTimestampBehavior: "offset" });
    venc = new VideoEncoder({ output: (c, m) => { if (m && m.decoderConfig && !m.decoderConfig.colorSpace) m = { ...m, decoderConfig: { ...m.decoderConfig, colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } } }; const d = new Uint8Array(c.byteLength); c.copyTo(d); muxer.addVideoChunkRaw(d, c.type, c.timestamp, c.duration || 33333, m); }, error: (e) => console.log(e) }); venc.configure({ codec: "avc1.640028", width: w, height: h, bitrate: 10e6, framerate: 30, avc: { format: "avc" } });
    const vr = new MediaStreamTrackProcessor({ track: vt }).readable.getReader();
    (async () => { for (;;) { const { value: f, done } = await vr.read(); if (done || stopFlag) { if (f) f.close(); break; } if (t0 == null) t0 = f.timestamp; venc.encode(f, { keyFrame: n++ % 60 === 0 }); f.close(); } })();
    if (audio) { aenc = new AudioEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); muxer.addAudioChunkRaw(d, c.type, c.timestamp, c.duration || 21333, m); }, error: (e) => console.log(e) }); aenc.configure(audio); const ar = new MediaStreamTrackProcessor({ track: at }).readable.getReader();
      (async () => { for (;;) { const { value: a, done } = await ar.read(); if (done || stopFlag) { if (a) a.close(); break; } aenc.encode(a); a.close(); } })(); } };
  R.stop = async () => { if (R.state === "inactive") return; R.state = "inactive"; stopFlag = true; await new Promise((r) => setTimeout(r, 120));
    try { await venc.flush(); if (aenc) await aenc.flush(); muxer.finalize(); parts.push(new Blob([muxer.target.buffer], { type: "video/mp4" })); } catch (e) { console.log("mp4 convert failed", e); }
    if (R.onstop) R.onstop(); };
  return R; }
window.cbMp4Rec = mp4Rec;
