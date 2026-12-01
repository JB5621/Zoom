// Run with: node --test server/test/room-limits.cjs
// Rooms close themselves when their time is up (ROOM_MAX_MINUTES), and a
// person can open a new room once their previous one has closed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('../../client/node_modules/socket.io-client');

test('a room ends itself when its time limit runs out', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'meeting-limits-'));
  const serverPath = path.resolve(__dirname, '../server.js');
  const sfuPath = path.resolve(__dirname, '../sfu.js');
  // Signaling only; media workers are not needed.
  const code = `require.cache[${JSON.stringify(sfuPath)}]={exports:{initWorkers:async()=>{},registerSfuHandlers:()=>{},cleanupPeer:()=>{},closeRoomRouter:()=>{},releasePeer:()=>{}}};require(${JSON.stringify(serverPath)});`;
  // 0.03 minutes = 1.8 seconds per room.
  const child = spawn(process.execPath, ['-e', code], { env: { ...process.env, DATA_DIR: temp, PORT: '5521', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'admin', ROOM_MAX_MINUTES: '0.03' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', d => output += d); child.stderr.on('data', d => output += d);
  const https = fs.existsSync(path.resolve(__dirname, '../certs/localhost.pem'));
  const base = `${https ? 'https' : 'http'}://localhost:5521`;
  const transport = require(https ? 'node:https' : 'node:http');
  const api = (route, method = 'GET', body, token) => new Promise((resolve, reject) => {
    const req = transport.request(`${base}/api${route}`, { method, rejectUnauthorized: false, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } }, res => {
      let text = ''; res.on('data', d => text += d); res.on('end', () => { try { resolve({ status: res.statusCode, ...JSON.parse(text) }); } catch (e) { reject(e); } });
    });
    req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
  });
  const event = (socket, name, ms = 5000) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Missing event ${name}`)), ms); socket.once(name, data => { clearTimeout(timer); resolve(data); }); });
  let socket;
  try {
    await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(output)), 5000); child.stdout.on('data', () => { if (output.includes('Server on')) { clearTimeout(timer); resolve(); } }); });
    const admin = (await api('/admin/login', 'POST', { username: 'admin', password: 'admin' })).token;
    const user = (await api('/admin/users', 'POST', { name: 'Host', email: 'host@test.local', password: 'secret123' }, admin)).user;
    const token = (await api('/auth/login', 'POST', { email: user.email, password: 'secret123' })).token;

    const room = await api('/room-requests', 'POST', {}, token);
    assert.equal(room.status, 201);
    assert.equal((await api('/room-requests', 'POST', {}, token)).status, 409);
    // The dashboard can find the open room to rejoin it.
    const mine = await api('/my-room', 'GET', null, token);
    assert.equal(mine.room.roomId, room.roomId); assert.equal(mine.room.participantCount, 0);

    socket = io(base, { auth: { token }, rejectUnauthorized: false, transports: ['websocket'] });
    await event(socket, 'connect');
    const state = event(socket, 'meeting-state');
    socket.emit('join-room', { roomId: room.roomId, userName: 'Host' });
    const { endsInMs } = await state;
    assert.ok(endsInMs > 0 && endsInMs <= 1800, `endsInMs was ${endsInMs}`);

    assert.equal((await event(socket, 'room-ended')).reason, 'time-limit');
    assert.equal((await api(`/rooms/${room.roomId}`)).status, 404);
    assert.equal((await api('/my-room', 'GET', null, token)).room, null);
    // The limit is per open room: once it has closed, a new one is allowed.
    const next = await api('/room-requests', 'POST', {}, token);
    assert.equal(next.status, 201);
    // The creator can turn their room off from the dashboard.
    assert.equal((await api('/my-room', 'DELETE', null, token)).roomId, next.roomId);
    assert.equal((await api(`/rooms/${next.roomId}`)).status, 404);
    assert.equal((await api('/my-room', 'DELETE', null, token)).status, 404);
  } finally {
    socket?.disconnect(); child.kill();
    if (child.exitCode === null && child.signalCode === null) await new Promise(resolve => child.once('exit', resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
