import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS_PER_ROOM = 5;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);

  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Build not found. Run npm run build first.');
    return;
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ server });
// Map<roomCode, Map<clientId, { ws, name, state }>>
const rooms = new Map();
let nextClientId = 1;

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'VH-';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function broadcastRoom(roomCode, payload, excludeId = null) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const msg = JSON.stringify(payload);
  for (const [id, client] of room.entries()) {
    if (id === excludeId || client.ws.readyState !== 1) continue;
    client.ws.send(msg);
  }
}

wss.on('connection', (ws) => {
  const clientId = `p${nextClientId++}`;
  let currentRoom = null;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (data.type === 'create_room' || data.type === 'join_room') {
      const playerName = String(data.name || 'Tommy').slice(0, 14).trim() || 'Tommy';
      let code = data.type === 'create_room'
        ? makeRoomCode()
        : String(data.room || '').toUpperCase().trim();

      if (data.type === 'join_room' && !rooms.has(code)) {
        ws.send(JSON.stringify({ type: 'error', message: `Room ${code} not found.` }));
        return;
      }

      if (!rooms.has(code)) rooms.set(code, new Map());
      const room = rooms.get(code);

      if (room.size >= MAX_PLAYERS_PER_ROOM) {
        ws.send(JSON.stringify({ type: 'error', message: `Room ${code} is full (max ${MAX_PLAYERS_PER_ROOM}).` }));
        return;
      }

      currentRoom = code;
      room.set(clientId, { ws, name: playerName, state: null });

      const existing = [];
      for (const [id, c] of room.entries()) {
        if (id !== clientId) existing.push({ id, name: c.name, state: c.state });
      }

      ws.send(JSON.stringify({
        type: 'joined',
        id: clientId,
        room: code,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        players: existing
      }));

      broadcastRoom(code, { type: 'player_joined', id: clientId, name: playerName }, clientId);
      return;
    }

    if (!currentRoom) return;
    const room = rooms.get(currentRoom);
    if (!room) return;

    if (data.type === 'state') {
      const entry = room.get(clientId);
      if (entry) entry.state = data.state;
      broadcastRoom(currentRoom, { type: 'state', id: clientId, state: data.state }, clientId);
    } else if (data.type === 'hit') {
      const target = room.get(data.targetId);
      if (target && target.ws.readyState === 1) {
        target.ws.send(JSON.stringify({
          type: 'hit',
          fromId: clientId,
          damage: Number(data.damage) || 0,
          knockX: Number(data.knockX) || 0,
          knockZ: Number(data.knockZ) || 0,
          isHeliHit: Boolean(data.isHeliHit)
        }));
      }
    } else if (data.type === 'loot') {
      const target = room.get(data.targetId);
      if (target && target.ws.readyState === 1) {
        target.ws.send(JSON.stringify({
          type: 'loot',
          fromId: clientId,
          cash: Math.max(0, Number(data.cash) || 0),
          weapons: data.weapons || {},
          m4Ammo: Math.max(0, Number(data.m4Ammo) || 0)
        }));
      }
    }
  });

  ws.on('close', () => {
    if (!currentRoom) return;
    const room = rooms.get(currentRoom);
    if (!room) return;
    room.delete(clientId);
    broadcastRoom(currentRoom, { type: 'player_left', id: clientId });
    if (room.size === 0) rooms.delete(currentRoom);
  });
});

server.listen(PORT, () => {
  console.log(`VICE HORIZON server listening on port ${PORT}`);
});
