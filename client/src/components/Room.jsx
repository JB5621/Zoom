import React, { useState, useMemo } from "react";
import PreJoin from './PreJoin';
import MeetingStage from './MeetingStage';
import MeetingTools from './MeetingTools';
import MeetingChat from './MeetingChat';
import { useMeetingFeatures } from '../hooks/useMeetingFeatures';
import './meeting.css';
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { useWebRTC } from "../hooks/useWebRTC";
import { useAuth } from "../context/AuthState";
import { useRecorder } from "../hooks/useRecorder";
import { useInterpretation } from "../hooks/useInterpretation";
import Controls from "./Controls";
import DeviceSelector from "./DeviceSelector";
import SharePicker from "./SharePicker";
import RecordingIndicator from "./RecordingIndicator";
import InterpretationPanel from "./InterpretationPanel";
import { VideoOff, PhoneOff, LogOut, Home, Link2 } from "./icons";
import ThemeToggle from "./ThemeToggle";
import InvitePanel from "./InvitePanel";
import RoomPasswordGate from "./RoomPasswordGate";

/**
 * The host's way out. Two choices: end the room for everyone (asked a
 * second time, because it cannot be undone and the code stops working),
 * or just leave, which keeps the room open with the same code, link and
 * QR code so others can stay and the host can come back.
 */
function LeavePrompt({ participantCount, roomId, onEndForEveryone, onJustLeave, onCancel }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const others = participantCount === 0 ? "No one else is here."
    : participantCount === 1 ? "1 other person is still here." : `${participantCount} other people are still here.`;
  const button = {
    width: "100%", minHeight: "48px", padding: "12px",
    borderRadius: "10px", cursor: "pointer", fontFamily: "inherit",
    fontWeight: 600, fontSize: "0.95rem", marginBottom: "10px",
  };
  const note = { color:"var(--text-3)",fontSize:"0.8rem",lineHeight:1.5,margin:"-4px 0 14px" };

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onCancel()}
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}
      style={{ position:"fixed",inset:0,background:"var(--scrim)",display:"flex",
        alignItems:"center",justifyContent:"center",zIndex:600,padding:"clamp(12px, 3vw, 16px)" }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="leave-title"
        style={{ background:"var(--surface-1)",border:"1px solid var(--border)",
        borderRadius:"16px",padding:"clamp(20px, 5vw, 26px)",width:"100%",
        maxWidth:"min(400px, 92vw)",boxShadow:"var(--shadow-modal)" }}>
        {!confirmEnd ? <>
          <div id="leave-title" style={{ fontFamily:"var(--font-display)",fontWeight:600,fontSize:"1.15rem",
            color:"var(--text-1)",marginBottom:"6px" }}>Leave this meeting?</div>
          <p style={{ color:"var(--text-2)",fontSize:"0.88rem",lineHeight:1.5,margin:"0 0 18px" }}>
            You are the host. {others}
          </p>

          <button
            className="icon-btn"
            autoFocus
            onClick={() => setConfirmEnd(true)}
            style={{ ...button, background:"var(--danger)",border:"1px solid var(--danger)",color:"var(--on-accent)" }}
          >
            <PhoneOff size={16} /> Turn off the room for everyone
          </button>
          <p style={note}>Everyone is removed and the room closes. Its code, link and QR code stop working.</p>

          <button
            className="icon-btn"
            onClick={onJustLeave}
            style={{ ...button, background:"var(--surface-2)",border:"1px solid var(--border-strong)",color:"var(--text-1)" }}
          >
            <LogOut size={16} /> Just leave
          </button>
          <p style={note}>
            {participantCount > 0 ? "The others stay in the room. " : ""}The room stays open and code <strong style={{ color:"var(--text-1)",letterSpacing:"0.06em" }}>{roomId}</strong>, its
            link and QR code keep working. You can rejoin from your dashboard.
          </p>

          <button onClick={onCancel}
            style={{ ...button, marginBottom:0,background:"transparent",border:"none",color:"var(--text-2)",fontWeight:500 }}>
            Stay in the meeting
          </button>
        </> : <>
          <div id="leave-title" style={{ fontFamily:"var(--font-display)",fontWeight:600,fontSize:"1.15rem",
            color:"var(--text-1)",marginBottom:"6px" }}>Turn off the room for everyone?</div>
          <p style={{ color:"var(--text-2)",fontSize:"0.88rem",lineHeight:1.5,margin:"0 0 18px" }}>
            {participantCount > 0 ? `${participantCount === 1 ? "1 other person" : `${participantCount} other people`} will be removed. ` : ""}Room <strong style={{ color:"var(--text-1)",letterSpacing:"0.06em" }}>{roomId}</strong> closes
            for good and its code, link and QR code stop working. This cannot be undone.
          </p>
          <button
            className="icon-btn"
            autoFocus
            onClick={onEndForEveryone}
            style={{ ...button, background:"var(--danger)",border:"1px solid var(--danger)",color:"var(--on-accent)" }}
          >
            <PhoneOff size={16} /> Yes, turn it off
          </button>
          <button onClick={() => setConfirmEnd(false)}
            style={{ ...button, marginBottom:0,background:"var(--surface-2)",border:"1px solid var(--border-strong)",color:"var(--text-1)" }}>
            No, go back
          </button>
        </>}
      </div>
    </div>
  );
}

/**
 * Time left before the room closes itself. The server sends how many
 * milliseconds remain (`endsInMs`), so a wrong clock on this device does
 * not matter. Turns amber in the last 5 minutes and warns once.
 */
function TimeLeft({ endsInMs, receivedAt, onWarn }) {
  const [now, setNow] = useState(() => Date.now());
  const deadline = typeof endsInMs === "number" && receivedAt ? receivedAt + endsInMs : null;
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = deadline === null ? null : Math.max(0, deadline - now);
  const warned = React.useRef(false);
  React.useEffect(() => {
    if (left !== null && left <= 5 * 60 * 1000 && left > 0 && !warned.current) {
      warned.current = true;
      onWarn("This room closes in 5 minutes. Each room stays open for one hour.");
    }
  }, [left, onWarn]);
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  const m = Math.floor(secs / 60), sec = secs % 60;
  const low = left <= 5 * 60 * 1000;
  return (
    <span className={`room-timer ${low ? "room-timer-low" : ""}`} title="Each room closes after one hour"
      aria-label={`${m} minutes ${sec} seconds left`}>
      {m}:{String(sec).padStart(2, "0")}<span className="room-timer-word"> left</span>
    </span>
  );
}

export default function Room() {
  const { roomId } = useParams();
  return <MeetingEntry key={roomId} />;
}
function MeetingEntry() {
  const [media, setMedia] = useState(null);
  const { user } = useAuth();
  return media ? <RoomCall initialMedia={media} /> : <PreJoin name={user?.name || 'Guest'} onJoin={setMedia} />;
}
function RoomCall({ initialMedia }) {
  const { roomId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userName = searchParams.get("name") || user?.name || "Guest";

  const [showChat,           setShowChat]           = useState(false);
  const [showSettings,       setShowSettings]       = useState(false);
  const [showSharePicker,    setShowSharePicker]    = useState(false);
  const [showInterpretation, setShowInterpretation] = useState(false);
  const [showInvite,         setShowInvite]         = useState(false);
  // Only the host is asked anything on the way out, and only because one
  // of the choices cannot be undone.
  const [showLeavePrompt,    setShowLeavePrompt]    = useState(false);

  const {
    localStream, peers, interpreterIds,
    isMuted, isVideoOff, isSharingScreen,
    messages, error, isConnected,
    presenterId,
    // Interpretation state (from useWebRTC now)
    channels, adminId, isAdmin, adminTokens,
    createChannel, deleteChannel,
    // Devices
    cameras, microphones, speakers,
    activeCameraId, activeMicId, activeSpeakerId,
    switchCamera, switchMicrophone, switchSpeaker,
    toggleMute, toggleVideo,
    startPresentation, stopPresentation,
    sendMessage, leaveRoom, endRoomForAll,
    mySocketId, socketRef,
    joinError, submitRoomPassword, roomEnded, request, background, changeBackground,
  } = useWebRTC(roomId, userName, null, initialMedia);

  const [layout, setLayout] = useState('gallery');
  const [pinned, setPinned] = useState(null);
  const [readMessageId, setReadMessageId] = useState(null);
  const features = useMeetingFeatures({ socketRef, isConnected, request, isMuted, roomId });
  const recordingParticipants = useMemo(() => [
    { id: 'local', stream: localStream, label: userName, isLocal: true, isPresenting: isSharingScreen },
    ...Object.entries(peers).filter(([id]) => !interpreterIds.has(id)).map(([id, p]) => ({ id, stream: p.stream, label: p.userName || 'Guest', isLocal: false, isPresenting: id === presenterId })),
  ], [localStream, userName, peers, interpreterIds, isSharingScreen, presenterId]);
  const { isRecording, isPaused, durationLabel, recordingError, startRecording, pauseRecording, stopRecording } = useRecorder(recordingParticipants, roomEnded);
  React.useEffect(() => {
    if (features.move) { stopRecording(); leaveRoom(); navigate(`/room/${features.move.roomId}?name=${encodeURIComponent(userName)}`); }
  }, [features.move, leaveRoom, navigate, stopRecording, userName]);
  const unread = showChat ? 0 : messages.slice(readMessageId ? Math.max(0, messages.findIndex(m => m.id === readMessageId) + 1) : 0).filter(m => m.from !== mySocketId).length;
  function closeChat() { setReadMessageId(messages.at(-1)?.id || null); setShowChat(false); }

  // Audio routing only — no socket needed
  const { selectedChannelId, selectChannel } = useInterpretation(channels, peers);

  // Filter interpreters out of the visible grid
  const peerList = useMemo(() =>
    Object.entries(peers).filter(([id]) => !interpreterIds.has(id)),
  [peers, interpreterIds]);

  const totalParticipants = 1 + peerList.length;

  function handleLeave() {
    // A participant leaving affects nobody else, so it needs no
    // confirmation. The host has a second option that does, so they are
    // asked which one they meant.
    if (isAdmin) {
      setShowLeavePrompt(true);
      return;
    }
    if (isRecording) stopRecording();
    leaveRoom();
    navigate("/");
  }

  function handleJustLeave() {
    setShowLeavePrompt(false);
    if (isRecording) stopRecording();
    leaveRoom();
    navigate("/");
  }

  function handleEndForEveryone() {
    setShowLeavePrompt(false);
    if (isRecording) stopRecording();
    // No teardown or navigation here: the server answers with
    // `room-ended`, which every client including this one acts on, so the
    // host leaves by the same path as everyone else.
    endRoomForAll();
  }

  function handleToggleRecord() {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  if (roomEnded) return (
    <div style={{ minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",
      justifyContent:"center",background:"var(--bg)",gap:"16px",padding:"24px",textAlign:"center" }}>
      <PhoneOff size={48} style={{ color:"var(--text-2)" }} />
      <h2 style={{ color:"var(--text-1)" }}>
        {roomEnded === "time-limit" ? "This meeting reached its 1-hour limit"
          : roomEnded === "admin-removed" ? "An administrator removed you from this meeting"
          : roomEnded === "admin-ended" ? "An administrator ended this meeting"
          : isAdmin ? "You ended this meeting" : "The host ended this meeting"}
      </h2>
      <p style={{ color:"var(--text-2)",maxWidth:"400px" }}>
        Room <strong style={{ color:"var(--text-1)",letterSpacing:"0.1em" }}>{roomId}</strong> is
        closed and its code no longer works. {roomEnded === "time-limit" ? "Each room stays open for one hour. " : ""}Starting a new meeting gives you a new code.
      </p>
      <button className="icon-btn" onClick={() => navigate("/dashboard")} style={{ marginTop:"8px",padding:"12px 28px",
        background:"var(--accent)",border:"none",
        borderRadius:"8px",color:"var(--on-accent)",cursor:"pointer",fontFamily:"inherit",
        fontSize:"0.95rem",fontWeight:600,minHeight:"44px" }}>
        <Home size={16} /> Back to dashboard
      </button>
    </div>
  );

  if (error) return (
    <div style={{ minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",
      justifyContent:"center",background:"var(--bg)",gap:"16px",padding:"24px",textAlign:"center" }}>
      <VideoOff size={48} style={{ color:"var(--danger)" }} />
      <h2 style={{ color:"var(--danger)" }}>Camera / Microphone Error</h2>
      <p style={{ color:"var(--text-2)",maxWidth:"400px" }}>{error}</p>
      <button onClick={() => navigate("/")} style={{ marginTop:"8px",padding:"12px 28px",
        background:"var(--surface-1)",border:"1px solid var(--border-strong)",
        borderRadius:"8px",color:"var(--text-1)",cursor:"pointer",fontFamily:"inherit",fontSize:"0.95rem" }}>
        ← Back to Home
      </button>
    </div>
  );

  if (joinError && joinError.code !== "password-required") return (
    <div style={{ minHeight: "100vh", display: "grid", placeContent: "center", padding: 32, textAlign: "center", background: "var(--bg)", color: "var(--text-1)" }}>
      <h2>{joinError.code === "pending" ? "Waiting for approval" : "Unable to join"}</h2>
      <p>{joinError.message}</p>
      <button className="icon-btn" onClick={() => navigate("/dashboard")}><Home size={16} /> Back to dashboard</button>
    </div>
  );

  if (joinError?.code === "password-required") {
    return <RoomPasswordGate roomId={roomId} onSubmit={submitRoomPassword} />;
  }

  return (
    <div style={{ height:"100vh",display:"flex",flexDirection:"column",background:"var(--bg-stage)",overflow:"hidden" }}>
      {!isConnected && (
        <div style={{ position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",
          background:"var(--warn-soft)",color:"var(--warn-text)",padding:"6px 16px",borderRadius:"20px",
          border:"1px solid var(--warn-border)",
          fontSize:"0.8rem",fontWeight:600,zIndex:300 }}>Connecting…</div>
      )}

      {/* Header */}
      <header className="room-header">
        <div className="room-header-left">
          <h1>{features.state.title || "Oguz Meeting"}</h1>
          <TimeLeft endsInMs={features.state.endsInMs} receivedAt={features.state.receivedAt} onWarn={features.setNotice} />
          {isAdmin && <span className="room-badge room-badge-host">Host</span>}
        </div>
        <div className="room-header-right">
          {selectedChannelId && (() => {
            const ch = channels.find(c => c.id === selectedChannelId);
            return ch ? (
              <button className="room-badge room-badge-live" onClick={() => setShowInterpretation(true)}>
                <span className="room-dot" aria-hidden="true" /> {ch.name}
              </button>
            ) : null;
          })()}
          <button className="room-invite icon-btn" onClick={() => setShowInvite(true)}>
            <Link2 size={15} /> Invite link
          </button>
          <ThemeToggle inline />
        </div>
      </header>

      <MeetingTools features={features} isAdmin={isAdmin} myId={mySocketId} layout={layout} setLayout={setLayout}
        pinned={pinned} setPinned={setPinned} background={background} changeBackground={changeBackground}
        unread={unread} openChat={() => setShowChat(true)} />
      {recordingError && <div className="meeting-notice" role="alert">{recordingError}</div>}
      <MeetingStage localStream={localStream} peers={peers} interpreterIds={interpreterIds} myId={mySocketId}
        name={userName} muted={isMuted} videoOff={isVideoOff} speakerId={activeSpeakerId} adminId={adminId}
        layout={layout} pinned={pinned} setPinned={setPinned} spotlightId={features.state.spotlightId}
        presenterId={presenterId} isSharingScreen={isSharingScreen} stopPresentation={stopPresentation} />
      {showChat && <MeetingChat messages={messages} onSend={sendMessage} myId={mySocketId} participants={features.state.participants} onClose={closeChat} />}

      <RecordingIndicator isRecording={isRecording} isPaused={isPaused}
        durationLabel={durationLabel} onPause={pauseRecording} onStop={stopRecording} />

      <Controls
        isMuted={isMuted} isVideoOff={isVideoOff} isSharingScreen={isSharingScreen}
        showChat={showChat} isRecording={isRecording}
        isInterpreterActive={!!selectedChannelId}
        onToggleMute={toggleMute} onToggleVideo={toggleVideo}
        onToggleScreen={() => isSharingScreen ? stopPresentation() : !features.state.allowScreenShare && !isAdmin ? features.setNotice("Screen sharing is restricted to the host.") : setShowSharePicker(true)}
        onToggleChat={() => showChat ? closeChat() : setShowChat(true)}
        onOpenSettings={() => setShowSettings(true)}
        onToggleRecord={handleToggleRecord}
        onOpenInterpretation={() => setShowInterpretation(true)}
        onLeave={handleLeave}
        participantCount={totalParticipants} roomId={roomId}
        onOpenInvite={() => setShowInvite(true)}
      />

      {showLeavePrompt && (
        <LeavePrompt
          participantCount={peerList.length}
          roomId={roomId}
          onEndForEveryone={handleEndForEveryone}
          onJustLeave={handleJustLeave}
          onCancel={() => setShowLeavePrompt(false)}
        />
      )}

      {showInvite && (
        <InvitePanel
          roomId={roomId}
          password={searchParams.get("pwd") || ""}
          onClose={() => setShowInvite(false)}
        />
      )}

      {showSharePicker && (
        <SharePicker
          onShare={s => { setShowSharePicker(false); startPresentation(s).catch(e => features.setNotice(e.message)); }}
          onClose={() => setShowSharePicker(false)}
        />
      )}

      {showSettings && (
        <DeviceSelector localStream={localStream} cameras={cameras} microphones={microphones}
          speakers={speakers} activeCameraId={activeCameraId} activeMicId={activeMicId}
          activeSpeakerId={activeSpeakerId} onSwitchCamera={switchCamera}
          onSwitchMicrophone={switchMicrophone} onSwitchSpeaker={switchSpeaker}
          onClose={() => setShowSettings(false)} />
      )}

      {showInterpretation && (
        <InterpretationPanel
          isAdmin={isAdmin} channels={channels} adminTokens={adminTokens}
          selectedChannelId={selectedChannelId}
          onSelectChannel={selectChannel}
          onCreateChannel={createChannel}
          onDeleteChannel={id => { deleteChannel(id); if (selectedChannelId === id) selectChannel(null); }}
          onClose={() => setShowInterpretation(false)}
        />
      )}

      {/* Hidden audio elements for interpreters — enable audio routing */}
      {Array.from(interpreterIds).map(id => {
        const interp = peers[id];
        if (!interp?.stream) return null;
        return (
          <audio
            key={id}
            ref={ref => {
              if (ref && interp.stream) ref.srcObject = interp.stream;
            }}
            autoPlay
            data-peer-id={id}
            style={{ display: "none" }}
          />
        );
      })}
    </div>
  );
}
