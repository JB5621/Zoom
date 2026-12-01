// ============================================================
// VideoPlayer.jsx — video tile: name chip, mute icon, host chip
// ============================================================
import React, { useRef, useEffect, useMemo } from "react";
import { MicOff } from "./icons";
import { avatarColor } from "../lib/avatar";

// A media element does not reliably mix multiple audio tracks across browsers.
// Keep microphone audio on the video and render each additional track separately.
function ExtraAudio({ track, peerId, muted, speakerId }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.srcObject = new MediaStream([track]);
    el.play().catch(() => {});
    return () => { el.srcObject = null; };
  }, [track]);
  useEffect(() => {
    ref.current?.setSinkId?.(speakerId || '').catch(() => {});
  }, [speakerId]);
  return <audio ref={ref} autoPlay muted={muted} data-peer-id={peerId} />;
}

function VideoPlayer({ stream, label, isMuted, isVideoOff, isLocal, isAdmin, peerId, style, speakerId, audioMuted, presenting }) {
  const videoRef = useRef(null);
  const media = useMemo(() => {
    if (!stream) return { video: null, extra: [] };
    const [first, ...extra] = stream.getAudioTracks();
    return { video: new MediaStream([...stream.getVideoTracks(), ...(first ? [first] : [])]), extra };
  }, [stream]);

  useEffect(() => {
    if (videoRef.current) { videoRef.current.srcObject = media.video; if (media.video) videoRef.current.play().catch(() => {}); }
  }, [media]);

  // Apply speaker output to this video element
  useEffect(() => {
    if (videoRef.current && videoRef.current.setSinkId) {
      videoRef.current.setSinkId(speakerId || "").catch(e =>
        console.warn("setSinkId not supported or failed:", e)
      );
    }
  }, [speakerId]);

  const initials = (label || "?")
    .split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const avatar = avatarColor(label);
  const chip = {
    position:"absolute", height:"28px", padding:"0 10px", borderRadius:"8px",
    background:"var(--chip-light)", color:"var(--on-chip-light)",
    display:"flex", alignItems:"center", gap:"6px",
    fontSize:"13px", fontWeight:500, maxWidth:"calc(100% - 24px)", boxSizing:"border-box",
  };

  return (
    <div style={{
      position:"relative", background: isVideoOff ? "var(--tile-off)" : "var(--well)", borderRadius:"16px",
      overflow:"hidden",
      display:"flex", alignItems:"center", justifyContent:"center",
      ...style,
    }}>
      <video
        ref={videoRef}
        autoPlay playsInline
        muted={isLocal || !!audioMuted}
        data-peer-id={!isLocal && peerId ? peerId : undefined}
        style={{
          width:"100%", height:"100%", objectFit:presenting ? "contain" : "cover",
          display: isVideoOff ? "none" : "block",
          transform: isLocal && !presenting ? "scaleX(-1)" : "none",
        }}
      />

      {!isLocal && media.extra.map(track => <ExtraAudio key={track.id} track={track} peerId={peerId} muted={!!audioMuted} speakerId={speakerId} />)}

      {/* Avatar when video is off */}
      {isVideoOff && (
        <div style={{
          width:"clamp(52px, 14vw, 84px)", height:"clamp(52px, 14vw, 84px)", borderRadius:"50%",
          background:avatar, color:"#14171C",
          display:"flex", alignItems:"center", justifyContent:"center",
          fontFamily:"var(--font-display)", fontWeight:600, fontSize:"clamp(1.1rem, 3vw, 1.75rem)",
        }}>
          {initials}
        </div>
      )}

      {/* Host chip — top-right corner */}
      {isAdmin && (
        <span style={{ ...chip, top:"12px", right:"12px", background:"var(--warn)", color:"#FFFFFF", fontSize:"12px", fontWeight:600 }}>
          Host
        </span>
      )}

      {/* Name chip — bottom-left, with a red mic-off icon when muted */}
      <span style={{ ...chip, left:"12px", bottom:"12px" }}>
        {isMuted && <MicOff size={14} role="img" aria-label="Muted" style={{ color:"#B42328", flexShrink:0 }} />}
        <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
          {label || "Unknown"}{isLocal && " (You)"}
        </span>
      </span>
    </div>
  );
}

export default React.memo(VideoPlayer);
