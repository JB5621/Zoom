// ============================================================
// RecordingIndicator.jsx — Floating badge while recording
// Shows: red dot + timer + pause + stop buttons
// ============================================================
import React from "react";
import { PauseIcon, PlayIcon, StopSquare } from "./icons";

export default function RecordingIndicator({
  isRecording,
  isPaused,
  durationLabel,
  onPause,
  onStop,
}) {
  if (!isRecording) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: "clamp(50px, 10vh, 70px)",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 400,
        display: "flex",
        alignItems: "center",
        gap: "clamp(6px, 1.5vw, 10px)",
        background: isPaused ? "var(--warn-soft)" : "var(--danger-soft)",
        border: `1px solid ${isPaused ? "var(--warn-border)" : "var(--danger-border)"}`,
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-modal)",
        padding: "clamp(6px, 1.5vw, 8px) clamp(10px, 2vw, 14px) clamp(6px, 1.5vw, 8px) clamp(8px, 2vw, 12px)",
        animation: "slideDown 0.25s ease",
        flexWrap: "wrap",
      }}
    >
      <style>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateX(-50%) translateY(-8px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.25; }
        }
      `}</style>

      {/* Pulsing dot */}
      <div
        style={{
          width: "clamp(8px, 1.5vw, 10px)",
          height: "clamp(8px, 1.5vw, 10px)",
          borderRadius: "50%",
          background: isPaused ? "var(--warn-text)" : "var(--danger)",
          flexShrink: 0,
          animation: isPaused ? "none" : "blink 1.2s ease infinite",
        }}
      />

      {/* Label */}
      <span
        style={{
          color: isPaused ? "var(--warn-text)" : "var(--danger-text)",
          fontSize: "13px",
          fontWeight: 600,
        }}
      >
        {isPaused ? "Paused" : "Recording"}
      </span>

      {/* Timer */}
      <span
        style={{
          color: "var(--text-1)",
          fontSize: "13px",
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          minWidth: "clamp(30px, 5vw, 44px)",
        }}
      >
        {durationLabel}
      </span>

      <div style={{ width: 1, height: "clamp(14px, 2vw, 18px)", background: "var(--border-strong)" }} />

      {/* Pause / Resume */}
      <button
        onClick={onPause}
        title={isPaused ? "Resume recording" : "Pause recording"}
        style={{
          background: "var(--surface-1)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-sm)",
          color: "var(--text-1)",
          padding: "clamp(3px, 1vw, 4px) clamp(6px, 1.5vw, 10px)",
          cursor: "pointer",
          fontSize: "clamp(0.7rem, 1.5vw, 0.8rem)",
          fontWeight: 500,
          fontFamily: "inherit",
          display: "flex",
          alignItems: "center",
          gap: "clamp(2px, 0.5vw, 4px)",
          transition: "background 0.15s",
          minHeight: "44px",
          minWidth: "44px",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-2)")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "var(--surface-1)")}
      >
        {isPaused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
        {isPaused ? "Resume" : "Pause"}
      </button>

      {/* Stop & download */}
      <button
        onClick={onStop}
        title="Stop recording and download"
        style={{
          background: "var(--danger)",
          border: "1px solid var(--danger)",
          borderRadius: "var(--radius-sm)",
          color: "var(--on-accent)",
          padding: "clamp(3px, 1vw, 4px) clamp(8px, 1.5vw, 12px)",
          cursor: "pointer",
          fontSize: "clamp(0.7rem, 1.5vw, 0.8rem)",
          fontWeight: 600,
          fontFamily: "inherit",
          display: "flex",
          alignItems: "center",
          gap: "clamp(3px, 1vw, 5px)",
          transition: "opacity 0.15s",
          minHeight: "44px",
          minWidth: "44px",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.85")}
        onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
      >
        <StopSquare size={14} />
        Stop & Save
      </button>
    </div>
  );
}
