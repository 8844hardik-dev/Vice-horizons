/**
 * Lightweight WebSocket client for VICE HORIZON multiplayer rooms (max 5 players).
 * Connects automatically to the hosting Render Web Service (or localhost).
 */
export class NetworkManager {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.roomCode = null;
    this._sendAccum = 0;

    this.onJoined = null;
    this.onPlayerJoined = null;
    this.onPlayerLeft = null;
    this.onRemoteState = null;
    this.onHit = null;
    this.onLoot = null;
    this.onError = null;
  }

  _getWsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }

  connectAndJoin(mode, name, roomCode = '') {
    return new Promise((resolve, reject) => {
      if (this.ws) {
        this.ws.close();
      }
      const ws = new WebSocket(this._getWsUrl());
      this.ws = ws;

      const timeout = setTimeout(() => {
        if (!this.connected) {
          ws.close();
          reject(new Error('Server wake-up timed out. Try again in 10s.'));
        }
      }, 15000);

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: mode === 'create' ? 'create_room' : 'join_room',
            name,
            room: roomCode
          })
        );
      };

      ws.onmessage = (evt) => {
        let msg;
        try {
          msg = JSON.parse(evt.data);
        } catch {
          return;
        }

        if (msg.type === 'joined') {
          clearTimeout(timeout);
          this.connected = true;
          this.playerId = msg.id;
          this.roomCode = msg.room;
          if (this.onJoined) this.onJoined(msg);
          resolve(msg);
        } else if (msg.type === 'error') {
          clearTimeout(timeout);
          if (this.onError) this.onError(msg.message);
          reject(new Error(msg.message));
        } else if (msg.type === 'player_joined') {
          if (this.onPlayerJoined) this.onPlayerJoined(msg);
        } else if (msg.type === 'player_left') {
          if (this.onPlayerLeft) this.onPlayerLeft(msg);
        } else if (msg.type === 'state') {
          if (this.onRemoteState) this.onRemoteState(msg);
        } else if (msg.type === 'hit') {
          if (this.onHit) this.onHit(msg);
        } else if (msg.type === 'loot') {
          if (this.onLoot) this.onLoot(msg);
        }
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('WebSocket connection failed (Solo mode still works).'));
      };

      ws.onclose = () => {
        this.connected = false;
      };
    });
  }

  sendState(dt, state) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return;
    this._sendAccum += dt;
    if (this._sendAccum < 0.05) return; // 20 Hz cap
    this._sendAccum = 0;
    this.ws.send(JSON.stringify({ type: 'state', state }));
  }

  sendHit(targetId, damage, knockX, knockZ, isHeliHit = false) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify({ type: 'hit', targetId, damage, knockX, knockZ, isHeliHit }));
  }

  sendLoot(targetId, cash, weapons, m4Ammo) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify({ type: 'loot', targetId, cash, weapons, m4Ammo }));
  }
}
