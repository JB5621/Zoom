// ============================================================
// Controls.jsx — bottom toolbar: room code, labelled controls, leave
// ============================================================
import { useLayoutEffect, useRef, useState } from "react";
import { Mic, MicOff, Video, VideoOff, Monitor, MonitorOff, MessageCircle, Settings, RecordDot, StopSquare, Globe, PhoneOff, Users, MoreHorizontal } from "./icons";

/**
 * One toolbar button: icon over a short label. `off` marks a device that
 * is switched off (red tint); `active` marks a panel or mode that is on.
 */
function Btn({ onClick, active, off, title, label, secondary, children }) {
  const state = off ? "off" : active ? "on" : "idle";
  return (
    <button
      className={`ctrl-btn ctrl-${state}${secondary ? " ctrl-secondary" : ""}`}
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={off || active ? true : false}
    >
      <span className="ctrl-icon">{children}</span>
      <span className="ctrl-label">{label}</span>
    </button>
  );
}

export default function Controls({
  isMuted, isVideoOff, isSharingScreen, showChat,
  isRecording, isInterpreterActive,
  onToggleMute, onToggleVideo, onToggleScreen,
  onToggleChat, onOpenSettings, onToggleRecord,
  onOpenInterpretation, onLeave, onOpenInvite,
  participantCount, roomId,
}) {
  const barRef = useRef(null);
  // Phones show only the main buttons; the rest live in this menu.
  const [moreOpen, setMoreOpen] = useState(false);
  const fromMenu = (fn) => () => { setMoreOpen(false); fn(); };

  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const publish = (h) =>
      document.documentElement.style.setProperty("--controls-h", `${Math.ceil(h)}px`);
    // Border box, not contentRect: the bar carries ~40px of its own padding
    // and it is the full painted height the video area has to clear.
    const ro = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize?.[0];
      publish(box ? box.blockSize : el.getBoundingClientRect().height);
    });
    ro.observe(el);
    publish(el.getBoundingClientRect().height);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--controls-h");
    };
  }, []);

  // Opens the invite panel rather than copying silently: a bare copy gave
  // no feedback and hid the QR and password entirely.
  const openInvite = onOpenInvite || (() => navigator.clipboard.writeText(window.location.href));

  return (
    <nav ref={barRef} className="ctrl-bar" aria-label="Meeting controls">
      {/* Room code — opens the invite panel (link, QR and password) */}
      <div className="ctrl-side">
        <button className="ctrl-room" onClick={openInvite} title="Show invite link, QR code and room code">
          <span>Room</span><strong>{roomId}</strong>
        </button>
      </div>

      <div className="ctrl-center">
        <Btn onClick={onToggleMute} off={isMuted} title={isMuted ? "Unmute" : "Mute"} label={isMuted ? "Unmute" : "Mute"}>
          {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
        </Btn>
        <Btn onClick={onToggleVideo} off={isVideoOff} title={isVideoOff ? "Start Video" : "Stop Video"} label={isVideoOff ? "Start video" : "Stop video"}>
          {isVideoOff ? <VideoOff size={22} /> : <Video size={22} />}
        </Btn>
        <Btn onClick={onToggleScreen} active={isSharingScreen} title={isSharingScreen ? "Stop Sharing" : "Share Screen"} label={isSharingScreen ? "Stop share" : "Share"}>
          {isSharingScreen ? <MonitorOff size={22} /> : <Monitor size={22} />}
        </Btn>
        <Btn onClick={onToggleChat} active={showChat} title="Chat" label="Chat">
          <MessageCircle size={22} />
        </Btn>
        <Btn secondary onClick={onToggleRecord} active={isRecording} title={isRecording ? "Stop Recording" : "Start Recording"} label={isRecording ? "Stop rec" : "Record"}>
          {isRecording ? <StopSquare size={22} /> : <RecordDot size={22} />}
        </Btn>
        <Btn secondary onClick={onOpenInterpretation} active={isInterpreterActive} title="Language Interpretation" label="Interpret">
          <Globe size={22} />
        </Btn>
        <Btn secondary onClick={onOpenSettings} title="Audio & Video Settings" label="Settings">
          <Settings size={22} />
        </Btn>
        <button className={`ctrl-btn ctrl-more ${isRecording || isInterpreterActive || moreOpen ? "ctrl-on" : "ctrl-idle"}`}
          onClick={() => setMoreOpen(v => !v)} aria-expanded={moreOpen} aria-haspopup="menu" aria-label="More options" title="More options">
          <span className="ctrl-icon"><MoreHorizontal size={22} /></span>
          <span className="ctrl-label">More</span>
        </button>
      </div>

      {moreOpen && <>
        <div className="ctrl-menu-scrim" onClick={() => setMoreOpen(false)} aria-hidden="true" />
        <div className="ctrl-menu" role="menu" aria-label="More options"
          onKeyDown={(e) => { if (e.key === "Escape") setMoreOpen(false); }}>
          <button role="menuitem" autoFocus onClick={fromMenu(onToggleRecord)}>
            {isRecording ? <StopSquare size={20} /> : <RecordDot size={20} />}
            <span>{isRecording ? "Stop recording" : "Start recording"}</span>
          </button>
          <button role="menuitem" onClick={fromMenu(onOpenInterpretation)}>
            <Globe size={20} /><span>Interpretation{isInterpreterActive ? " (on)" : ""}</span>
          </button>
          <button role="menuitem" onClick={fromMenu(onOpenSettings)}>
            <Settings size={20} /><span>Audio & video settings</span>
          </button>
          <button role="menuitem" onClick={fromMenu(openInvite)}>
            <Users size={20} /><span>Invite people · room {roomId}</span>
          </button>
        </div>
      </>}

      <div className="ctrl-side ctrl-side-end">
        <span className="ctrl-count" title="People in this meeting"><Users size={16} /> {participantCount}</span>
        <button className="ctrl-leave" onClick={onLeave} title="Leave Meeting">
          <PhoneOff size={20} /> <span>Leave</span>
        </button>
      </div>
    </nav>
  );
}
