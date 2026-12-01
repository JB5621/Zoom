import { useEffect, useRef, useState } from 'react';
import './meeting.css';
import { Mic, MicOff, Video, VideoOff, Volume2 } from './icons';

export default function PreJoin({ name, onJoin }) {
  const video = useRef(null);
  const streamRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [devices, setDevices] = useState([]);
  const [camera, setCamera] = useState('');
  const [mic, setMic] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    (async () => {
      try {
        if (!navigator.mediaDevices) throw Error('Camera and microphone access requires HTTPS or localhost.');
        let media;
        try {
          media = await navigator.mediaDevices.getUserMedia({ video: camera ? { deviceId: { exact: camera } } : true,
            audio: mic ? { deviceId: { exact: mic }, echoCancellation: true } : { echoCancellation: true } });
        } catch {
          media = await navigator.mediaDevices.getUserMedia({ audio: mic ? { deviceId: { exact: mic } } : true });
        }
        if (cancelled) { media.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = media; setStream(media);
        const list = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) setDevices(list);
      } catch (e) { if (!cancelled) setError(`${e.message} You can still join without devices.`); }
      finally { if (!cancelled) setReady(true); }
    })();
    return () => { cancelled = true; streamRef.current?.getTracks().forEach(t => t.stop()); };
  }, [camera, mic]);
  useEffect(() => {
    stream?.getAudioTracks().forEach(t => { t.enabled = !muted; });
    stream?.getVideoTracks().forEach(t => { t.enabled = !videoOff; });
    if (video.current) video.current.srcObject = stream;
  }, [stream, muted, videoOff]);
  useEffect(() => {
    if (!stream?.getAudioTracks().length) return;
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser(); analyser.fftSize = 256; source.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(data);
      setLevel(Math.min(100, Math.sqrt(data.reduce((sum, x) => sum + ((x - 128) / 128) ** 2, 0) / data.length) * 400));
    }, 100);
    return () => { clearInterval(timer); source.disconnect(); context.close(); };
  }, [stream]);
  async function testSpeaker() {
    const ctx = new AudioContext();
    try {
      if (speaker && ctx.setSinkId) await ctx.setSinkId(speaker);
      await ctx.resume();
      const tone = ctx.createOscillator(); const gain = ctx.createGain(); gain.gain.value = 0.12;
      tone.frequency.value = 440; tone.connect(gain).connect(ctx.destination); tone.start(); tone.stop(ctx.currentTime + 0.5);
      tone.onended = () => ctx.close();
    } catch (e) { setError(e.message); ctx.close(); }
  }
  function join() {
    const media = streamRef.current || new MediaStream();
    media.getTracks().forEach(t => t.stop());
    onJoin({ camera, mic, hasAudio: !!media.getAudioTracks().length, hasVideo: !!media.getVideoTracks().length, muted: muted || !media.getAudioTracks().length, videoOff: videoOff || !media.getVideoTracks().length, speaker });
  }
  const devicesFor = [['videoinput', 'Camera', camera, setCamera], ['audioinput', 'Microphone', mic, setMic], ['audiooutput', 'Speaker', speaker, setSpeaker]];
  const hasVideo = !!stream?.getVideoTracks().length;
  return <main className="prejoin"><div className="lobby">
    <section className="lobby-stage" aria-label="Camera preview">
      <div className="lobby-title"><h1>Ready to join, {name}?</h1><p>Check your camera and microphone before you go in.</p></div>
      <div className="lobby-preview">
        <video ref={video} autoPlay muted playsInline className="preview" style={{ visibility: hasVideo && !videoOff ? 'visible' : 'hidden' }} />
        {(!hasVideo || videoOff) && <span className="lobby-off"><VideoOff size={34} /> Camera is off</span>}
        <span className="lobby-chip">Preview</span>
        <div className="lobby-buttons">
          <button className="round-btn" onClick={() => setMuted(v => !v)} aria-pressed={muted} aria-label={muted ? 'Turn microphone on' : 'Mute microphone'} title={muted ? 'Turn microphone on' : 'Mute microphone'}>{muted ? <MicOff size={24} /> : <Mic size={24} />}</button>
          <button className="round-btn" onClick={() => setVideoOff(v => !v)} aria-pressed={videoOff} aria-label={videoOff ? 'Turn camera on' : 'Turn camera off'} title={videoOff ? 'Turn camera on' : 'Turn camera off'}>{videoOff ? <VideoOff size={24} /> : <Video size={24} />}</button>
        </div>
      </div>
      <div className="lobby-level"><Mic size={16} aria-hidden="true" /><span>Microphone level</span>
        <span className="lobby-level-bar" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)}><span style={{ width: `${muted ? 0 : level}%` }} /></span></div>
    </section>
    <section className="meeting-card lobby-side" aria-labelledby="lobby-devices">
      <h2 id="lobby-devices">Devices</h2>
      {devicesFor.map(([kind, label, value, change]) =>
        <label key={kind}>{label}<select value={value} onChange={e => { if (kind !== "audiooutput") setReady(false); setError(''); change(e.target.value); }}><option value="">System default</option>{devices.filter(d => d.kind === kind).map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${label} ${i + 1}`}</option>)}</select></label>)}
      <button className="icon-btn" onClick={testSpeaker}><Volume2 size={16} /> Play test sound</button>
      {error && <p role="alert">{error}</p>}
      <button className="primary icon-btn lobby-join" disabled={!ready} onClick={join}>{ready ? <><Video size={16} /> Join meeting</> : 'Checking devices…'}</button>
    </section>
  </div></main>;
}
