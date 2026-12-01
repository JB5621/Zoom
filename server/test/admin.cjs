// Run with: node --test server/test/admin.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('../../client/node_modules/socket.io-client');

test('admin authorization, instant room creation, automatic joining and deletion', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'meeting-admin-'));
  const serverPath = path.resolve(__dirname, '../server.js');
  const sfuPath = path.resolve(__dirname, '../sfu.js');
  // Signaling integration test; media workers are not needed for authorization.
  const code = `require.cache[${JSON.stringify(sfuPath)}]={exports:{initWorkers:async()=>{},registerSfuHandlers:()=>{},cleanupPeer:()=>{},closeRoomRouter:()=>{},releasePeer:()=>{}}};require(${JSON.stringify(serverPath)});`;
  const child = spawn(process.execPath, ['-e', code], { env: { ...process.env, DATA_DIR: temp, PORT: '5519', ADMIN_USERNAME: 'admin', ADMIN_PASSWORD: 'admin' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', d => output += d); child.stderr.on('data', d => output += d);
  const sockets = [];
  const https = fs.existsSync(path.resolve(__dirname, '../certs/localhost.pem'));
  const base = `${https ? 'https' : 'http'}://localhost:5519`;
  const transport = require(https ? 'node:https' : 'node:http');
  const api = (route, method = 'GET', body, token) => new Promise((resolve, reject) => {
    const req = transport.request(`${base}/api${route}`, { method, rejectUnauthorized: false, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } }, res => {
      let text = ''; res.on('data', d => text += d); res.on('end', () => { try { resolve({ status: res.statusCode, ...JSON.parse(text) }); } catch (e) { reject(e); } });
    });
    req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
  });
  const event = (socket, name) => new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(`Missing event ${name}`)), 4000); socket.once(name, data => { clearTimeout(timer); resolve(data); }); });
  try {
    await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error(output)), 5000); child.stdout.on('data', () => { if (output.includes('Server on')) { clearTimeout(timer); resolve(); } }); });
    assert.equal((await api('/admin/state')).status, 401);
    assert.equal((await api('/admin/login', 'POST', { username: 'admin', password: 'wrong' })).status, 401);
    const admin = (await api('/admin/login', 'POST', { username: 'admin', password: 'admin' })).token;
    assert.ok(admin);
    const add = async name => {
      const result = await api('/admin/users', 'POST', { name, email: `${name}@test.local`, password: 'secret123' }, admin);
      assert.equal(result.status, 201);
      return { ...result.user, token: (await api('/auth/login', 'POST', { email: result.user.email, password: 'secret123' })).token };
    };
    const host = await add('Host'); const guest = await add('Guest');
    assert.equal((await api('/admin/state', 'GET', null, host.token)).status, 401);
    assert.equal((await api('/rooms', 'POST', {})).status, 401);
    await api(`/admin/users/${guest.id}`, 'PATCH', { canCreateRooms: false }, admin);
    assert.equal((await api('/rooms', 'POST', {}, guest.token)).status, 403);
    assert.equal((await api('/health')).roomCreationApproval, false); assert.equal((await api('/health')).instantRooms, true);
    // Rooms are created straight away; no administrator decision is needed.
    const room = await api('/room-requests', 'POST', { password: 'room-secret' }, host.token);
    assert.equal(room.status, 201); assert.equal(room.state, 'approved');
    assert.ok(room.roomId); assert.ok(room.pass); assert.equal(room.hasPassword, true);
    assert.equal((await api('/admin/state', 'GET', null, admin)).creationRequests.length, 0);
    assert.equal((await api(`/room-requests/${room.requestId}`, 'GET', null, guest.token)).status, 404);
    assert.equal((await api(`/room-requests/${room.requestId}`, 'GET', null, host.token)).roomId, room.roomId);
    assert.equal((await api(`/admin/room-requests/${room.requestId}/decision`, 'POST', { approve: true }, admin)).status, 409);
    // One open room per person: a second one is refused and points at the first.
    const second = await api('/room-requests', 'POST', {}, host.token);
    assert.equal(second.status, 409); assert.equal(second.code, 'room-limit'); assert.equal(second.roomId, room.roomId);
    assert.equal((await api(`/rooms/${room.roomId}/verify`, 'POST', { password: 'wrong' })).status, 401);
    assert.equal((await api(`/rooms/${room.roomId}/verify`, 'POST', { password: 'room-secret' })).status, 200);
    assert.equal((await api('/admin/state', 'GET', null, admin)).rooms.length, 1);
    const socket = io(base, { auth: { token: guest.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(socket);
    await event(socket, 'connect');
    const passwordRequired = event(socket, 'join-error');
    socket.emit('join-room', { roomId: room.roomId });
    assert.equal((await passwordRequired).code, 'password-required');
    const joined = event(socket, 'room-users');
    socket.emit('join-room', { roomId: room.roomId, pass: room.pass, userName: 'Guest' }); await joined;
    const state = await api('/admin/state', 'GET', null, admin);
    assert.equal(state.rooms[0].participants[0].userId, guest.id);
    assert.equal(state.rooms[0].pending.length, 0);
    const removed = event(socket, 'room-ended');
    await api(`/admin/rooms/${room.roomId}/users/${guest.id}`, 'DELETE', null, admin); await removed;
    const deniedSocket = io(base, { auth: { token: guest.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(deniedSocket);
    await event(deniedSocket, 'connect');
    const rejected = event(deniedSocket, 'join-rejected'); deniedSocket.emit('join-room', { roomId: room.roomId, pass: room.pass }); await rejected;
    const hostSocket = io(base, { auth: { token: host.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(hostSocket);
    await event(hostSocket, 'connect');
    const hostJoined = event(hostSocket, 'room-users'); hostSocket.emit('join-room', { roomId: room.roomId, pass: room.pass, userName: 'Host' }); await hostJoined;
    const ended = event(hostSocket, 'room-ended'); await api(`/admin/rooms/${room.roomId}`, 'DELETE', null, admin); await ended;
    const missing = event(hostSocket, 'join-error'); hostSocket.emit('join-room', { roomId: room.roomId }); assert.equal((await missing).code, 'not-found');
    await api(`/admin/users/${guest.id}`, 'DELETE', null, admin);
    assert.equal((await api('/auth/me', 'GET', null, guest.token)).status, 401);
    const adminRoom = await api('/admin/rooms', 'POST', { creatorId: host.id }, admin); assert.ok(adminRoom.roomId);
    const visitor = await add('Visitor');
    const visitorSocket = io(base, { auth: { token: visitor.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(visitorSocket);
    await event(visitorSocket, 'connect');
    const visitorJoined = event(visitorSocket, 'room-users');
    visitorSocket.emit('join-room', { roomId: adminRoom.roomId }); await visitorJoined;
    const channelCreated = event(visitorSocket, 'channel-created');
    visitorSocket.emit('create-interpretation-channel', { sourceLang: 'English', targetLang: 'Spanish' });
    const channel = await channelCreated;
    const interpreter = await add('Interpreter');
    const interpreterSocket = io(base, { auth: { token: interpreter.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(interpreterSocket);
    await event(interpreterSocket, 'connect');
    const interpreterJoined = event(interpreterSocket, 'interpreter-confirmed');
    interpreterSocket.emit('join-as-interpreter', { token: channel.token }); await interpreterJoined;
    const anonymous = io(base, { rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(anonymous);
    await event(anonymous, 'connect');
    const anonymousRejected = event(anonymous, 'join-rejected');
    anonymous.emit('join-room', { roomId: adminRoom.roomId }); await anonymousRejected;
    // Joining does not grant another attendee host powers.
    const ack = (s, name, payload = {}) => new Promise((resolve, reject) => {
      s.timeout(3000).emit(name, payload, (err, value) => err ? reject(err) : resolve(value));
    });
    const snapshot = await ack(visitorSocket, 'meeting-state-get');
    assert.equal(snapshot.state.participants.length, 2);
    assert.match((await ack(interpreterSocket, 'meeting-settings', { locked: true })).error, /host/);
    assert.equal((await ack(visitorSocket, 'meeting-settings', { locked: true, allowScreenShare: false })).ok, true);
    assert.match((await ack(interpreterSocket, 'share-request')).error, /restricted/);
    const late = await add('Late');
    const lateSocket = io(base, { auth: { token: late.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(lateSocket);
    await event(lateSocket, 'connect');
    const locked = event(lateSocket, 'join-error'); lateSocket.emit('join-room', { roomId: adminRoom.roomId });
    assert.equal((await locked).code, 'locked');
    assert.equal((await ack(visitorSocket, 'meeting-settings', { locked: false })).ok, true);
    const lateJoined = event(lateSocket, 'room-users'); lateSocket.emit('join-room', { roomId: adminRoom.roomId }); await lateJoined;
    await ack(lateSocket, 'raise-hand', { raised: true });
    assert.equal((await ack(visitorSocket, 'meeting-state-get')).state.participants.find(p => p.socketId === lateSocket.id).handRaised, true);
    const reaction = event(visitorSocket, 'reaction'); await ack(lateSocket, 'reaction', { emoji: '👏' }); assert.equal((await reaction).emoji, '👏');
    assert.match((await ack(lateSocket, 'reaction', { emoji: 'invalid' })).error, /Unknown/);
    let leaked = false; visitorSocket.on('new-message', () => { leaked = true; });
    const direct = event(interpreterSocket, 'new-message');
    await ack(lateSocket, 'chat-send', { to: interpreterSocket.id, message: 'Private test' });
    assert.equal((await direct).message, 'Private test');
    await new Promise(resolve => setTimeout(resolve, 400)); assert.equal(leaked, false);
    const publicMessage = event(visitorSocket, 'new-message');
    await ack(lateSocket, 'chat-send', { message: 'Public test', file: { name: 'notes.txt', base64: Buffer.from('meeting notes').toString('base64') } });
    const received = await publicMessage; assert.equal(received.file.size, 13); assert.equal(received.to, null);
    assert.equal((await ack(interpreterSocket, 'chat-send', { message: { invalid: true } })).error, 'Enter a message or choose a file.');
    const muted = event(lateSocket, 'host-muted'); await ack(visitorSocket, 'host-mute', { socketId: lateSocket.id }); await muted;
    const caption = event(visitorSocket, 'caption'); await ack(interpreterSocket, 'caption', { text: 'Caption test' }); assert.equal((await caption).text, 'Caption test');
    assert.equal((await ack(visitorSocket, 'meeting-settings', { spotlightId: lateSocket.id })).ok, true);
    assert.equal((await ack(visitorSocket, 'breakouts-create', { count: 2 })).ok, true);
    const breakoutState = await ack(visitorSocket, 'meeting-state-get'); const childRoom = breakoutState.state.breakouts[0].id;
    const moved = event(lateSocket, 'breakout-move'); await ack(visitorSocket, 'breakout-assign', { roomId: childRoom, socketId: lateSocket.id });
    assert.equal((await moved).roomId, childRoom); lateSocket.disconnect();
    const childSocket = io(base, { auth: { token: late.token }, rejectUnauthorized: false, transports: ['websocket'] }); sockets.push(childSocket);
    await event(childSocket, 'connect'); const childJoined = event(childSocket, 'room-users'); childSocket.emit('join-room', { roomId: childRoom }); await childJoined;
    const returned = event(childSocket, 'breakout-move'); await ack(visitorSocket, 'breakouts-close'); assert.equal((await returned).roomId, adminRoom.roomId);
    assert.equal((await api(`/rooms/${childRoom}`)).status, 404);
    const removeLate = event(interpreterSocket, 'room-ended'); await ack(visitorSocket, 'host-remove', { socketId: interpreterSocket.id }); await removeLate;
    // Scheduling follows the same policy: created at once, no approval.
    const scheduledResult = await api('/room-requests', 'POST', { title: 'Weekly planning', scheduledAt: '2027-01-05T10:00:00Z', duration: 45, recurring: true, description: 'Team sync' }, host.token);
    assert.equal(scheduledResult.status, 201); assert.ok(scheduledResult.meetingId); assert.equal(scheduledResult.roomId, null);
    const scheduleList = await api('/meetings', 'GET', null, host.token); assert.equal(scheduleList.meetings.length, 1);
    const scheduleId = scheduledResult.meetingId;
    assert.equal((await api(`/meetings/${scheduleId}/join`, 'POST', {}, visitor.token)).status, 409);
    const started = await api(`/meetings/${scheduleId}/join`, 'POST', {}, host.token); assert.ok(started.roomId);
    assert.equal((await api(`/meetings/${scheduleId}/join`, 'POST', {}, visitor.token)).roomId, started.roomId);
    assert.equal((await api(`/meetings/${scheduleId}`, 'DELETE', null, visitor.token)).status, 404);
    assert.equal((await api(`/meetings/${scheduleId}`, 'DELETE', null, host.token)).status, 200);
    assert.equal((await api(`/meetings/${scheduleId}`, 'GET', null, host.token)).status, 404);
    await api('/admin/logout' , 'POST', null, admin);
    assert.equal((await api('/admin/state', 'GET', null, admin)).status, 401);
  } finally {
    sockets.forEach(socket => socket.disconnect()); child.kill();
    if (child.exitCode === null && child.signalCode === null) await new Promise(resolve => child.once('exit', resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
