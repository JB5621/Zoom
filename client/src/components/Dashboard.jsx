// ============================================================
// Dashboard.jsx — sidebar, quick actions, scheduled meetings and
// the join card (code, link or QR)
// ============================================================
import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthState";
import S, { focusInput, blurInput } from "./pageStyles";
import ThemeToggle from "./ThemeToggle";
import ScheduledMeetings from "./ScheduledMeetings";
import { QrCode, Hash, Link2, LogOut, Plus, LogIn, Home, Calendar, CalendarPlus, Video, PhoneOff } from "./icons";
import { BrandMark } from "./Brand";
import "./dashboard.css";

import {
  createRoom, lookupRoom, getMyRoom, endMyRoom, verifyRoomPassword, parseRoomRef, isSameOrigin,
} from "../lib/roomAccess";

// The scanner pulls in the QR detector, which is the largest thing on
// this page and useless until someone picks that tab.
const QrScanner = lazy(() => import("./QrScanner"));

const METHODS = [
  { id: "qr", label: "QR code", Icon: QrCode },
  { id: "code", label: "Code", Icon: Hash },
  { id: "link", label: "Link", Icon: Link2 },
];

export default function Dashboard() {
  const { user, submitting, logout } = useAuth();
  const [displayName, setDisplayName] = useState(user?.name || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  // Join state. `method` picks the route in; all three produce a room
  // reference and then follow the same path from there.
  const [method, setMethod] = useState("code");
  const [roomCode, setRoomCode] = useState("");
  const [linkText, setLinkText] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  // Set once a join has got as far as needing the room password, so the
  // retry knows which room it is for without re-reading the inputs.
  const [pending, setPending] = useState(null);
  // A meeting that exists, but on another host — offered as a link
  // rather than followed automatically.
  const [elsewhere, setElsewhere] = useState(null);
  const [createError, setCreateError] = useState("");
  // The person's own room, if it is still open (they left without turning it off).
  const [myRoom, setMyRoom] = useState(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const [myRoomVersion, setMyRoomVersion] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () => getMyRoom().then(room => { if (active) setMyRoom(room); }).catch(() => {});
    load();
    const timer = setInterval(load, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [myRoomVersion]);

  async function turnOffMyRoom() {
    setEnding(true); setCreateError("");
    try { await endMyRoom(); setMyRoom(null); setConfirmEnd(false); }
    catch (err) { setCreateError(err.message); }
    finally { setEnding(false); setMyRoomVersion(v => v + 1); }
  }
  const joinCardRef = useRef(null);
  const codeInputRef = useRef(null);


  function resetJoinState() {
    setError("");
    setPending(null);
    setJoinPassword("");
    setElsewhere(null);
  }

  /**
   * "New meeting". A person has at most one room: if theirs is still open,
   * this takes them back into it (same code, link, QR code and password)
   * instead of creating another.
   */
  async function handleCreate() {
    if (loading) return;
    const meetingName = displayName.trim() || user?.name || "";
    if (!meetingName) return setCreateError("Please enter your name first.");
    setLoading(true);
    setCreateError("");
    const go = (roomId) => navigate(`/room/${roomId}?${new URLSearchParams({ name: meetingName }).toString()}`);
    try {
      // Re-check on the server: the card may be stale, and this also
      // stores a fresh pass if the room has a password.
      const existing = await getMyRoom().catch(() => null);
      if (existing) return go(existing.roomId);
      const result = await createRoom();
      go(result.roomId);
    } catch (err) {
      if (err.code === "room-limit" && err.roomId) {
        await getMyRoom().catch(() => null);
        return go(err.roomId);
      }
      setCreateError(err.message || "Failed to create room. Is the server running?");
      setLoading(false);
    }
  }


  function rejoinOpenRoom(roomId) {
    const query = new URLSearchParams({ name: displayName.trim() || user?.name || "" });
    navigate(`/room/${roomId}?${query.toString()}`);
  }

  /**
   * The single join path. A code typed in, a link pasted and a scanned QR
   * all arrive here as the same `{ code, url }` reference.
   */
  async function join(ref, password) {
    const meetingName = displayName.trim() || user?.name || "";
    if (!meetingName) return setError("Please enter your name first.");

    setError("");
    setElsewhere(null);
    setLoading(true);
    try {
      const room = await lookupRoom(ref.code);
      if (!room.exists) {
        // A link from another deployment parses fine but names a room
        // this server has never heard of. Offer the link instead of
        // reporting a bad code, which would be misleading.
        if (ref.url && !isSameOrigin(ref.url)) {
          setElsewhere(ref.url);
          setError("This server has no meeting with that code. The link points somewhere else.");
        } else {
          setError("Room not found. Check the code and try again.");
        }
        return;
      }

      if (room.hasPassword) {
        // First attempt reveals the field; the next one submits it.
        if (!password) {
          setPending(ref);
          setError("This meeting needs a password.");
          return;
        }
        await verifyRoomPassword(ref.code, password);
      }
      navigate(`/room/${ref.code}?name=${encodeURIComponent(meetingName)}`);
    } catch (err) {
      setError(err.message || "Could not connect to server.");
    } finally {
      setLoading(false);
    }
  }

  function handleJoinCode() {
    const ref = parseRoomRef(roomCode);
    if (!ref) return setError("Please enter a room code.");
    join(ref);
  }

  function handleJoinLink() {
    const ref = parseRoomRef(linkText);
    if (!ref) return setError("That does not look like a meeting link.");
    join(ref);
  }

  function handleScan(text) {
    const ref = parseRoomRef(text);
    if (!ref) {
      setError("That QR code is not a meeting link.");
      return;
    }
    // Show what was read, so a wrong code is obvious rather than silent.
    setRoomCode(ref.code);
    join(ref);
  }

  const firstName = (user.name || "").split(" ")[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const initials = (user.name || "?").split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

  function goToJoin(next) {
    setMethod(next);
    resetJoinState();
    joinCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (next === "code") setTimeout(() => codeInputRef.current?.focus(), 250);
  }

  return (
    <div className="dash">
      <aside className="dash-side">
        <div className="dash-brand"><BrandMark /> <span>Oguz Meeting</span></div>
        <nav className="dash-nav" aria-label="Main menu">
          <a href="#top" aria-current="page"><Home size={18} /> Home</a>
          <a href="#scheduled"><Calendar size={18} /> Meetings</a>
          <a href="#join" onClick={(e) => { e.preventDefault(); goToJoin("code"); }}><LogIn size={18} /> Join</a>
        </nav>
        <div className="dash-account">
          <span className="dash-account-name">{user.name}</span>
          <span className="dash-account-email">{user.email}</span>
          <div className="dash-account-actions">
            <button className="icon-btn dash-logout" onClick={logout} disabled={submitting}>
              <LogOut size={15} /> Log out
            </button>
            <ThemeToggle inline />
          </div>
        </div>
      </aside>

      <main className="dash-main" id="top">
        <header className="dash-header">
          <div>
            <span className="dash-date">{today}</span>
            <h1>{greeting}{firstName ? `, ${firstName}` : ""}</h1>
          </div>
          <span className="dash-avatar" title={user.name} aria-hidden="true">{initials}</span>
        </header>

        {myRoom && (
          <section className="dash-myroom" aria-labelledby="myroom-title">
            <span className="dash-myroom-dot" aria-hidden="true" />
            <div className="dash-myroom-text">
              <strong id="myroom-title">Your room is still open · {myRoom.roomId}</strong>
              <span>
                {myRoom.participantCount === 0 ? "No one is in it right now" : myRoom.participantCount === 1 ? "1 person is in it" : `${myRoom.participantCount} people are in it`}
                {typeof myRoom.endsInMs === "number" ? ` · closes in ${Math.max(1, Math.ceil(myRoom.endsInMs / 60000))} min` : ""}
                {" · its code, link and QR code still work"}
              </span>
            </div>
            {!confirmEnd ? (
              <div className="dash-myroom-actions">
                <button className="icon-btn dash-btn-primary" onClick={() => rejoinOpenRoom(myRoom.roomId)}><LogIn size={16} /> Rejoin</button>
                <button className="icon-btn dash-btn-danger" onClick={() => setConfirmEnd(true)}><PhoneOff size={16} /> Turn off</button>
              </div>
            ) : (
              <div className="dash-myroom-actions" role="group" aria-label="Confirm turning off the room">
                <span className="dash-myroom-ask">Turn it off for everyone?</span>
                <button className="icon-btn dash-btn-danger" onClick={turnOffMyRoom} disabled={ending} autoFocus>{ending ? "Turning off…" : "Yes, turn off"}</button>
                <button className="icon-btn dash-btn-plain" onClick={() => setConfirmEnd(false)} disabled={ending}>No</button>
              </div>
            )}
          </section>
        )}

        <section className="dash-actions" aria-label="Quick actions">
          <button className="dash-action dash-action-primary" onClick={handleCreate} disabled={loading}>
            <span className="dash-action-icon"><Video size={22} /></span>
            <span className="dash-action-text">
              <strong>{loading ? (myRoom ? "Opening your room…" : "Creating room…") : myRoom ? "Go to my room" : "New meeting"}</strong>
              <span>{myRoom ? `Room ${myRoom.roomId} is still open` : "Start a room · up to 1 hour"}</span>
            </span>
          </button>
          <button className="dash-action" onClick={() => goToJoin("code")}>
            <span className="dash-action-icon tint-accent"><Plus size={22} /></span>
            <span className="dash-action-text"><strong>Join</strong><span>By code or link</span></span>
          </button>
          <a className="dash-action" href="#scheduled">
            <span className="dash-action-icon tint-blue"><CalendarPlus size={22} /></span>
            <span className="dash-action-text"><strong>Schedule</strong><span>Pick a date and time</span></span>
          </a>
          <button className="dash-action" onClick={() => goToJoin("qr")}>
            <span className="dash-action-icon tint-amber"><QrCode size={22} /></span>
            <span className="dash-action-text"><strong>Scan QR</strong><span>Join from an invite code</span></span>
          </button>
        </section>

        {createError && (
          <div className="dash-banner" role="alert">
            <span>{createError}</span>
          </div>
        )}

        <div className="dash-columns">
          <section id="scheduled" className="dash-card dash-card-wide" aria-label="Scheduled meetings">
            <ScheduledMeetings />
          </section>

          <section id="join" ref={joinCardRef} className="dash-card dash-card-side" aria-labelledby="join-title">
            <h2 id="join-title">Join a meeting</h2>

            <label style={S.label} htmlFor="dash-name">Your name</label>
            <input
              id="dash-name"
              style={S.nameInput}
              placeholder="e.g. Alex Johnson"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onFocus={focusInput}
              onBlur={blurInput}
            />

            <div style={S.joinMethods} role="tablist" aria-label="How to join">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  role="tab"
                  aria-selected={method === m.id}
                  onClick={() => { setMethod(m.id); resetJoinState(); }}
                  style={{ ...S.joinMethod, ...(method === m.id ? S.joinMethodActive : null) }}
                >
                  <m.Icon size={15} /> {m.label}
                </button>
              ))}
            </div>

            {method === "qr" && (
              <Suspense fallback={
                <p style={{ color: "var(--text-2)", fontSize: "0.85rem" }}>Loading the scanner…</p>
              }>
                <QrScanner onResult={handleScan} />
              </Suspense>
            )}

            {method === "code" && (
              <>
                <label style={S.label} htmlFor="dash-code">Room code</label>
                <input
                  id="dash-code"
                  ref={codeInputRef}
                  style={{ ...S.joinInput, width: "100%", marginBottom: "12px" }}
                  placeholder="e.g. A3F9B21C"
                  value={roomCode}
                  onChange={(e) => {
                    setRoomCode(e.target.value.toUpperCase());
                    if (pending) resetJoinState();
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleJoinCode()}
                  onFocus={focusInput}
                  onBlur={blurInput}
                  maxLength={8}
                />
                <button className="icon-btn" style={{ ...S.btnSecondary, width: "100%" }} onClick={handleJoinCode} disabled={loading}>
                  <LogIn size={16} /> Join
                </button>
                <p className="dash-hint">The host can read this out from their invite panel.</p>
              </>
            )}

            {method === "link" && (
              <>
                <label style={S.label} htmlFor="dash-link">Meeting link</label>
                <input
                  id="dash-link"
                  style={{ ...S.joinInput, width: "100%", letterSpacing: "normal", marginBottom: "12px" }}
                  placeholder="https://…/room/A3F9B21C"
                  value={linkText}
                  onChange={(e) => {
                    setLinkText(e.target.value);
                    if (pending) resetJoinState();
                  }}
                  onKeyDown={(e) => e.key === "Enter" && handleJoinLink()}
                  onFocus={focusInput}
                  onBlur={blurInput}
                />
                <button className="icon-btn" style={{ ...S.btnSecondary, width: "100%" }} onClick={handleJoinLink} disabled={loading}>
                  <LogIn size={16} /> Join
                </button>
                <p className="dash-hint">
                  Paste the whole link. Opening it directly works too — this is
                  here for when the link arrived as text you cannot click.
                </p>
              </>
            )}

            {pending && (
              <>
                <label style={{ ...S.label, marginTop: "16px" }} htmlFor="dash-pwd">Meeting password</label>
                <input
                  id="dash-pwd"
                  type="password"
                  autoFocus
                  style={S.nameInput}
                  placeholder="Password for this room"
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && join(pending, joinPassword)}
                  onFocus={focusInput}
                  onBlur={blurInput}
                />
                <button className="icon-btn" style={{ ...S.btnSecondary, width: "100%" }} onClick={() => join(pending, joinPassword)} disabled={loading}>
                  {loading ? "Checking…" : <><LogIn size={16} /> Join {pending.code}</>}
                </button>
              </>
            )}

            {error && <div style={S.error} role="alert">{error}</div>}

            {elsewhere && (
              <a href={elsewhere} className="dash-elsewhere">Open {elsewhere}</a>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
