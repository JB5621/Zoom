// ============================================================
// Admin.jsx — administrator panel: sign in, overview (stats, create
// room), users & permissions, and live meetings.
// Every number shown comes from /api/admin/state; nothing is invented.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { apiUrl } from "../lib/roomAccess";
import { avatarColor, initialsOf } from "../lib/avatar";
import ThemeToggle from "./ThemeToggle";
import { BrandMark } from "./Brand";
import {
  LogOut, Video, Users, RefreshCw, Check, X, Plus, Trash2, UserMinus, UserPlus,
  LayoutGrid, Search, Eye, EyeOff, Download, Shield, Ban,
} from "./icons";
import "./admin.css";

const SECTIONS = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "users", label: "Users", Icon: Users },
  { id: "live", label: "Live meetings", Icon: Video },
];
const WEEK = 7 * 24 * 60 * 60 * 1000;

function Avatar({ name, size = 36 }) {
  return (
    <span className="adm-avatar" aria-hidden="true"
      style={{ width: size, height: size, background: avatarColor(name), fontSize: Math.round(size * 0.36) }}>
      {initialsOf(name)}
    </span>
  );
}

function duration(since, now) {
  const secs = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function ago(since, now) {
  const mins = Math.floor((now - new Date(since).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(since).toLocaleDateString();
}

function downloadUsersCsv(users, onlineIds) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Name", "Email", "Can create rooms", "Status", "Joined"],
    ...users.map(u => [u.name, u.email, u.canCreateRooms ? "Yes" : "No",
      onlineIds.has(u.id) ? "Online" : "Offline", u.createdAt ? new Date(u.createdAt).toISOString() : ""])];
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  const a = document.createElement("a"); a.href = url; a.download = "users.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem("oguz_admin") || "");
  const [state, setState] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState("overview");

  function signOutLocally() {
    sessionStorage.removeItem("oguz_admin"); setToken(""); setState(null);
  }

  async function request(path, method = "GET", body) {
    const response = await fetch(apiUrl(`/api/admin${path}`), {
      method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    if (response.status === 401 && path !== "/login") signOutLocally();
    if (!response.ok) throw new Error(data.error || "Request failed.");
    return data;
  }

  useEffect(() => {
    if (!token) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch(apiUrl("/api/admin/state"), { headers: { Authorization: `Bearer ${token}` } });
        if (response.status === 401) {
          if (active) { sessionStorage.removeItem("oguz_admin"); setToken(""); setState(null); }
          return;
        }
        if (!response.ok) throw new Error("Could not refresh the admin panel.");
        const data = await response.json();
        if (active) { setState(data); setUpdatedAt(Date.now()); }
      } catch (err) { if (active) setError(err.message); }
    };
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [token]);

  async function reload() {
    setState(await request("/state")); setUpdatedAt(Date.now());
  }
  async function act(path, method, body) {
    setBusy(true); setError("");
    try { await request(path, method, body); await reload(); return true; }
    catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  }
  async function refreshNow() {
    setBusy(true); setError("");
    try { await reload(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function login(event) {
    event.preventDefault(); setBusy(true); setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const data = await request("/login", "POST", Object.fromEntries(fields));
      sessionStorage.setItem("oguz_admin", data.token); setToken(data.token);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await request("/logout", "POST"); } catch { /* Clear local credentials even if offline. */ }
    signOutLocally();
  }

  if (!token) return <AdminLogin onSubmit={login} busy={busy} error={error} />;

  const badges = { live: state?.rooms.length || 0 };

  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-brand">
          <BrandMark size={34} dark />
          <div><strong>Oguz Meeting</strong><span>Admin panel</span></div>
        </div>
        <nav className="adm-nav" aria-label="Admin sections">
          {SECTIONS.map((item) => {
            const { id, label } = item;
            const SectionIcon = item.Icon;
            return (
              <button key={id} aria-current={section === id ? "page" : undefined} onClick={() => setSection(id)}>
                <SectionIcon size={18} /> <span>{label}</span>
                {badges[id] > 0 && <span className="adm-nav-badge" aria-label={`${badges[id]} live`}>{badges[id]}</span>}
              </button>
            );
          })}
        </nav>
        <div className="adm-me">
          <Avatar name="Administrator" size={36} />
          <div><strong>Administrator</strong><span>Signed in</span></div>
          <ThemeToggle inline />
          <button className="adm-icon-btn" onClick={logout} disabled={busy} aria-label="Log out" title="Log out"><LogOut size={16} /></button>
        </div>
      </aside>

      <main className="adm-main">
        {error && <p className="adm-banner adm-banner-error" role="alert">{error}
          <button onClick={() => setError("")} aria-label="Dismiss"><X size={14} /></button></p>}
        {!state ? <p className="adm-muted">Loading admin panel…</p>
          : section === "overview" ? <Overview state={state} updatedAt={updatedAt} busy={busy}
              onRefresh={refreshNow} act={act} go={setSection} />
          : section === "users" ? <UsersSection state={state} updatedAt={updatedAt} busy={busy} act={act} />
          : <LiveSection state={state} updatedAt={updatedAt} busy={busy} act={act} />}
      </main>
    </div>
  );
}

/* ---------------------------------------------------------------- */

function AdminLogin({ onSubmit, busy, error }) {
  const [show, setShow] = useState(false);
  return (
    <div className="adm-login">
      <ThemeToggle />
      <section className="adm-login-hero" aria-label="About Oguz Meeting">
        <div className="adm-login-brand"><BrandMark size={40} /> Oguz Meeting</div>
        <div className="adm-login-pitch">
          <h2>Manage every meeting from one place</h2>
          <p>People, live rooms and room access: one panel for administrators.</p>
          <ul>
            <li><span><Users size={16} /></span>Add people and manage their accounts</li>
            <li><span><Video size={16} /></span>Watch live meetings in real time</li>
            <li><span><Shield size={16} /></span>Control who can create rooms</li>
          </ul>
        </div>
        <span className="adm-login-foot">© {new Date().getFullYear()} Oguz Meeting</span>
      </section>
      <main className="adm-login-main">
        <form className="adm-login-form" onSubmit={onSubmit}>
          <div className="adm-login-head">
            <span className="adm-pill adm-pill-accent">Admin panel</span>
            <h1>Sign in</h1>
            <p>For administrators only.</p>
          </div>
          <label className="adm-field"><span>Username</span>
            <input name="username" autoComplete="username" required placeholder="admin" />
          </label>
          <label className="adm-field"><span>Password</span>
            <span className="adm-password">
              <input name="password" type={show ? "text" : "password"} autoComplete="current-password" required placeholder="••••••••" />
              <button type="button" onClick={() => setShow(v => !v)} aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && <p className="adm-banner adm-banner-error" role="alert">{error}</p>}
          <button className="adm-btn adm-btn-primary adm-btn-lg" disabled={busy}>{busy ? "Signing in…" : "Continue"}</button>
        </form>
      </main>
    </div>
  );
}

/* ---------------------------------------------------------------- */

function PageHead({ title, sub, children }) {
  return (
    <header className="adm-head">
      <div><h1>{title}</h1><span>{sub}</span></div>
      {children && <div className="adm-head-actions">{children}</div>}
    </header>
  );
}

function Overview({ state, updatedAt, busy, onRefresh, act, go }) {
  const participants = state.rooms.reduce((n, r) => n + r.participants.length, 0);
  const largest = state.rooms.reduce((n, r) => Math.max(n, r.participants.length), 0);
  const newThisWeek = state.users.filter(u => u.createdAt && updatedAt - new Date(u.createdAt).getTime() < WEEK).length;
  const creators = state.users.filter(u => u.canCreateRooms).length;
  const newest = [...state.users].filter(u => u.createdAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  return <>
    <PageHead title="Overview" sub={`Live system status · updated ${new Date(updatedAt).toLocaleTimeString()}`}>
      <button className="adm-btn" onClick={onRefresh} disabled={busy}><RefreshCw size={16} /> Refresh</button>
    </PageHead>

    <section className="adm-stats" aria-label="Key numbers">
      <div className="adm-stat"><span>Online now</span><strong>{participants}</strong>
        <em>{participants === 1 ? "1 person" : `${participants} people`} in meetings</em></div>
      <div className="adm-stat"><span>Live meetings</span><strong>{state.rooms.length}</strong>
        <em>{largest ? `Largest: ${largest} in one room` : "No one connected"}</em></div>
      <div className="adm-stat"><span>Users</span><strong>{state.users.length}</strong>
        <em className={newThisWeek ? "good" : ""}>{newThisWeek} new this week</em></div>
      <div className="adm-stat"><span>Can create rooms</span><strong>{creators}</strong>
        <em>{state.users.length - creators} without room access</em></div>
    </section>

    <div className="adm-row adm-row-top">
      <section className="adm-card adm-grow-2" aria-labelledby="adm-live-preview">
        <div className="adm-card-head"><h2 id="adm-live-preview">Live meetings</h2>
          <button className="adm-link" onClick={() => go("live")}>See all</button></div>
        {!state.rooms.length && <p className="adm-empty">No active rooms right now.</p>}
        {state.rooms.slice(0, 4).map(room => (
          <div className="adm-list-row" key={room.id}>
            <div className="adm-list-main"><strong>Room {room.id}</strong>
              <span>{room.creator?.name || "Deleted user"} · {room.participants.length} {room.participants.length === 1 ? "person" : "people"} · {duration(room.createdAt, updatedAt)}</span></div>
            <span className={`adm-pill ${room.participants.length ? "adm-pill-accent" : ""}`}>{room.participants.length ? "Live" : "Empty"}</span>
          </div>
        ))}
      </section>
      <div className="adm-stack adm-grow-1">
        <form className="adm-card" aria-labelledby="adm-create" onSubmit={async event => {
          event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form);
          if (await act("/rooms", "POST", { creatorId: fields.get("creatorId"), password: fields.get("password") })) form.reset();
        }}>
          <h2 id="adm-create">Create room</h2>
          <label className="adm-field"><span>Room creator</span>
            <select name="creatorId" required defaultValue="">
              <option value="" disabled>Select user</option>
              {state.users.filter(u => u.canCreateRooms).map(u => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
            </select>
          </label>
          <label className="adm-field"><span>Room password (optional)</span><input name="password" type="password" minLength={4} /></label>
          <button className="adm-btn adm-btn-dark adm-btn-block" disabled={busy}><Plus size={16} /> Create room</button>
          <p className="adm-hint">Signed-in participants and invited interpreters join automatically. Protected rooms still need the password.</p>
        </form>
        <section className="adm-card" aria-labelledby="adm-new-users">
          <div className="adm-card-head"><h2 id="adm-new-users">New users</h2>
            <button className="adm-link" onClick={() => go("users")}>All users</button></div>
          {!newest.length && <p className="adm-empty">No users yet.</p>}
          {newest.map(u => (
            <div className="adm-list-row" key={u.id}>
              <Avatar name={u.name} size={32} />
              <div className="adm-list-main"><strong>{u.name}</strong></div>
              <span className="adm-muted-sm">{ago(u.createdAt, updatedAt)}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  </>;
}

/* ---------------------------------------------------------------- */

function UsersSection({ state, updatedAt, busy, act }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const onlineIds = useMemo(() => new Set(state.rooms.flatMap(r => r.participants.map(p => p.userId))), [state.rooms]);
  const liveRooms = useMemo(() => {
    const counts = {};
    state.rooms.forEach(r => { if (r.creator) counts[r.creator.id] = (counts[r.creator.id] || 0) + 1; });
    return counts;
  }, [state.rooms]);
  const newThisWeek = state.users.filter(u => u.createdAt && updatedAt - new Date(u.createdAt).getTime() < WEEK).length;

  const filters = [
    ["all", "All", () => true],
    ["online", "Online", u => onlineIds.has(u.id)],
    ["creators", "Can create rooms", u => u.canCreateRooms],
    ["restricted", "No room access", u => !u.canCreateRooms],
  ];
  const test = filters.find(f => f[0] === filter)[2];
  const q = query.trim().toLowerCase();
  const rows = state.users.filter(test).filter(u => !q || `${u.name} ${u.email}`.toLowerCase().includes(q));

  return <>
    <PageHead title="Users" sub={`${state.users.length} ${state.users.length === 1 ? "user" : "users"} · ${newThisWeek} new this week`}>
      <button className="adm-btn" onClick={() => downloadUsersCsv(state.users, onlineIds)}><Download size={16} /> Export CSV</button>
      <button className="adm-btn adm-btn-primary" onClick={() => setAdding(v => !v)} aria-expanded={adding}><UserPlus size={16} /> Add user</button>
    </PageHead>

    {adding && <form className="adm-card" aria-labelledby="adm-add-user" onSubmit={async event => {
      event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form);
      if (await act("/users", "POST", { name: fields.get("name"), email: fields.get("email"), password: fields.get("password"), canCreateRooms: fields.has("canCreateRooms") })) { form.reset(); setAdding(false); }
    }}>
      <h2 id="adm-add-user">Add user</h2>
      <div className="adm-fields">
        <label className="adm-field"><span>Name</span><input name="name" required minLength={2} /></label>
        <label className="adm-field"><span>Email</span><input name="email" type="email" required /></label>
        <label className="adm-field"><span>Password</span><input name="password" type="password" autoComplete="new-password" minLength={6} required /></label>
      </div>
      <label className="adm-check"><input type="checkbox" name="canCreateRooms" defaultChecked /> Allow creating rooms</label>
      <div className="adm-form-actions">
        <button type="button" className="adm-btn" onClick={() => setAdding(false)}>Cancel</button>
        <button className="adm-btn adm-btn-primary" disabled={busy}><UserPlus size={16} /> Add user</button>
      </div>
    </form>}

    <div className="adm-toolbar">
      <div className="adm-tabs" role="tablist" aria-label="Filter users">
        {filters.map(([id, label, fn]) => (
          <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}>
            {label}<span>{state.users.filter(fn).length}</span>
          </button>
        ))}
      </div>
      <label className="adm-search"><Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search users" placeholder="Name or email" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
    </div>

    <section className="adm-card adm-table-card" aria-label="User list">
      <div className="adm-table-scroll">
        <table className="adm-table">
          <thead><tr>
            <th scope="col">User</th><th scope="col">Access</th><th scope="col">Status</th>
            <th scope="col">Joined</th><th scope="col" className="num">Live rooms</th><th scope="col" className="end">Actions</th>
          </tr></thead>
          <tbody>
            {rows.map(u => {
              const online = onlineIds.has(u.id);
              return (
                <tr key={u.id}>
                  <td><div className="adm-user-cell"><Avatar name={u.name} /><div><strong>{u.name}</strong><span>{u.email}</span></div></div></td>
                  <td><span className={`adm-pill ${u.canCreateRooms ? "adm-pill-blue" : ""}`}>{u.canCreateRooms ? "Room creator" : "Participant"}</span></td>
                  <td><span className={`adm-status ${online ? "on" : ""}`}><span aria-hidden="true" />{online ? "Online" : "Offline"}</span></td>
                  <td className="adm-muted-sm">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}</td>
                  <td className="num">{liveRooms[u.id] || 0}</td>
                  <td><div className="adm-row-actions">
                    <button className="adm-btn adm-btn-sm" disabled={busy}
                      onClick={() => act(`/users/${u.id}`, "PATCH", { canCreateRooms: !u.canCreateRooms })}>
                      {u.canCreateRooms ? <><Ban size={14} /> Revoke rooms</> : <><Check size={14} /> Allow rooms</>}
                    </button>
                    <button className="adm-icon-btn danger" disabled={busy} aria-label={`Delete ${u.name}`} title="Delete user"
                      onClick={() => window.confirm(`Delete ${u.name}'s account and disconnect their sessions?`) && act(`/users/${u.id}`, "DELETE")}>
                      <Trash2 size={16} />
                    </button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="adm-empty adm-pad">{state.users.length ? "No users match this filter." : "No users yet."}</p>}
      <div className="adm-table-foot">Showing {rows.length} of {state.users.length}</div>
    </section>
  </>;
}

/* ---------------------------------------------------------------- */

function LiveSection({ state, updatedAt, busy, act }) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const q = query.trim().toLowerCase();
  const rooms = state.rooms.filter(r => !q || `${r.id} ${r.creator?.name || ""} ${r.creator?.email || ""}`.toLowerCase().includes(q));
  const selected = state.rooms.find(r => r.id === selectedId) || rooms[0] || null;
  const people = state.rooms.reduce((n, r) => n + r.participants.length, 0);

  return <>
    <PageHead title="Live meetings" sub={<><span className="adm-live-dot" aria-hidden="true" />{state.rooms.length} {state.rooms.length === 1 ? "room" : "rooms"} · {people} {people === 1 ? "participant" : "participants"} · refreshes every 3 seconds</>}>
      <label className="adm-search"><Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search rooms" placeholder="Room code or host" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
    </PageHead>

    {!state.rooms.length ? <section className="adm-card"><p className="adm-empty">No active rooms. Rooms appear here once a request is accepted or you create one.</p></section> :
    <div className="adm-row adm-row-top">
      <section className="adm-rooms adm-grow-3" aria-label="Rooms">
        {!rooms.length && <p className="adm-empty">No rooms match your search.</p>}
        {rooms.map(room => (
          <button key={room.id} className="adm-room" aria-pressed={selected?.id === room.id} onClick={() => setSelectedId(room.id)}>
            <span className="adm-room-main"><strong>Room {room.id}</strong><span>Host: {room.creator?.name || "Deleted user"}</span></span>
            <span className="adm-room-fact"><span>People</span><strong>{room.participants.length}</strong></span>
            <span className="adm-room-fact"><span>Duration</span><strong className="tabular">{duration(room.createdAt, updatedAt)}</strong></span>
            <span className="adm-room-fact"><span>Waiting</span><strong>{room.pending?.length || 0}</strong></span>
            <span className={`adm-pill ${room.participants.length ? "adm-pill-accent" : ""}`}>{room.participants.length ? "Live" : "Empty"}</span>
          </button>
        ))}
      </section>

      {selected && <aside className="adm-card adm-grow-2 adm-room-detail" aria-label="Selected room">
        <div className="adm-detail-head">
          <span>Selected room · ID {selected.id}</span>
          <h2>Room {selected.id}</h2>
          <span>Host: {selected.creator ? `${selected.creator.name} (${selected.creator.email})` : "Deleted user"} · started {new Date(selected.createdAt).toLocaleTimeString()}</span>
        </div>
        <div className="adm-tiles">
          <div><span>People</span><strong>{selected.participants.filter(p => p.role !== "interpreter").length}</strong></div>
          <div><span>Interpreters</span><strong>{selected.participants.filter(p => p.role === "interpreter").length}</strong></div>
          <div><span>Waiting</span><strong>{selected.pending?.length || 0}</strong></div>
        </div>
        <div>
          <h3>Participants ({selected.participants.length})</h3>
          {!selected.participants.length && <p className="adm-empty">No connected users.</p>}
          {selected.participants.map(person => (
            <div className="adm-list-row" key={person.socketId}>
              <Avatar name={person.userName} size={32} />
              <div className="adm-list-main"><strong>{person.userName}</strong>
                <span>{state.users.find(u => u.id === person.userId)?.email || "Guest"} · {person.role}{person.isMuted ? " · muted" : ""}</span></div>
              <button className="adm-icon-btn danger" disabled={busy} aria-label={`Remove ${person.userName} from room`} title="Remove from room"
                onClick={() => act(`/rooms/${selected.id}/users/${person.userId}`, "DELETE")}><UserMinus size={16} /></button>
            </div>
          ))}
          {selected.pending?.length > 0 && <>
            <h3 className="adm-mt">Waiting to join</h3>
            {selected.pending.map(entry => (
              <div className="adm-list-row" key={entry.userId}>
                <Avatar name={entry.user?.name} size={32} />
                <div className="adm-list-main"><strong>{entry.user?.name || "Unknown"}</strong><span>{entry.user?.email} · {entry.role}</span></div>
              </div>
            ))}
          </>}
        </div>
        <button className="adm-btn adm-btn-danger adm-btn-block" disabled={busy}
          onClick={() => window.confirm(`Delete room ${selected.id} and end the meeting for everyone?`) && act(`/rooms/${selected.id}`, "DELETE")}>
          <Trash2 size={16} /> End meeting for everyone
        </button>
      </aside>}
    </div>}
  </>;
}
