const path = require('path');
const crypto = require('crypto');
const os = require('os');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const { MAX_PLAYERS, VISIBLE_PLANTS, PLANT_TYPES, POT_COLORS, GameStore } = require('./src/gameStore');
const {
  parseQuestionsFile,
  buildXlsxTemplateBuffer,
  buildCsvTemplateBuffer,
  buildJsonTemplateBuffer
} = require('./src/questions');

const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 25000,
  pingInterval: 10000
});

const store = new GameStore();

const TEACHER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const teacherSessions = new Map();
const failedTeacherLogins = new Map();

function isValidTeacherSession(token) {
  if (!token) return false;
  const expiresAt = teacherSessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    teacherSessions.delete(token);
    return false;
  }
  return true;
}

function requireTeacherHttp(req, res, next) {
  const authorization = req.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!isValidTeacherSession(token)) {
    return res.status(401).json({ error: 'Acceso de profesor caducado. Vuelve a introducir el código.' });
  }
  next();
}

function requireTeacherSocket(socket, callback) {
  if (socket.data.isTeacher) return true;
  if (typeof callback === 'function') {
    callback({ error: 'Acceso reservado a profesores. Introduce el código.' });
  }
  return false;
}


function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || '').split(':')[0].toLowerCase();
  if (!h || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.local')) return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  const m = h.match(/^172\.(\d+)\./);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  return false;
}

function getLanIpv4() {
  const nets = os.networkInterfaces();
  const candidates = [];

  for (const name of Object.keys(nets)) {
    // Skip common virtual/VPN adapters (WSL, Hyper-V, VirtualBox, Docker, WARP, etc.)
    if (/virtual|vmware|vbox|vethernet|wsl|hyper-v|docker|tailscale|zerotier|wireguard|warp|tun|tap|loopback/i.test(name)) {
      continue;
    }
    for (const net of nets[name] || []) {
      if (net.family !== 'IPv4' || net.internal) continue;
      if (/^169\.254\./.test(net.address)) continue;

      let score = 0;
      if (/^192\.168\./.test(net.address)) score += 30;
      else if (/^10\./.test(net.address)) score += 20;
      else if (/^172\./.test(net.address)) score += 5;

      if (/wi-?fi|wlan/i.test(name)) score += 25;
      else if (/ethernet/i.test(name)) score += 15;

      candidates.push({ address: net.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.length > 0 ? candidates[0].address : null;
}

function getBaseUrl(req) {
  if (process.env.PUBLIC_URL) {
    return process.env.PUBLIC_URL.replace(/\/+$/, '');
  }
  const protoHeader = req.get('x-forwarded-proto');
  const proto = protoHeader ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;

  // If accessed locally via localhost, suggest real Wi-Fi/LAN IP
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    const lanIp = getLanIpv4();
    if (lanIp) {
      const portPart = host.includes(':') ? ':' + host.split(':')[1] : '';
      return `${proto}://${lanIp}${portPart}`;
    }
  }
  return `${proto}://${host}`;
}

function broadcastRoom(room) {
  if (!room) return;
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('host:state', store.getHostState(room));
  }
  for (const player of room.players.values()) {
    if (player.socketId) {
      io.to(player.socketId).emit('player:state', store.getPlayerState(room, player.id));
    }
  }
}

// Page routes: "/" opens directly to Student Join (like Kahoot), "/profe" opens Teacher screen
app.get(['/', '/jugar', '/join'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'jugar.html'));
});

app.get(['/profe', '/host'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'profe.html'));
});

app.get('/inicio', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/api/teacher/login', (req, res) => {
  const expectedCode = String(process.env.TEACHER_ACCESS_CODE || '');
  if (!expectedCode) {
    return res.status(503).json({ error: 'El acceso de profesores todavía no está configurado.' });
  }

  const now = Date.now();
  for (const [ip, attempt] of failedTeacherLogins.entries()) {
    if (now - attempt.startedAt >= LOGIN_WINDOW_MS) failedTeacherLogins.delete(ip);
  }

  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  let attempt = failedTeacherLogins.get(ip);
  if (!attempt || now - attempt.startedAt >= LOGIN_WINDOW_MS) {
    attempt = { startedAt: now, count: 0 };
    failedTeacherLogins.set(ip, attempt);
  }
  if (attempt.count >= MAX_LOGIN_ATTEMPTS) {
    return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' });
  }

  const submittedCode = Buffer.from(String((req.body || {}).code || ''), 'utf8');
  const configuredCode = Buffer.from(expectedCode, 'utf8');
  const matches = submittedCode.length === configuredCode.length &&
    crypto.timingSafeEqual(submittedCode, configuredCode);
  if (!matches) {
    attempt.count += 1;
    return res.status(401).json({ error: 'Código incorrecto.' });
  }

  failedTeacherLogins.delete(ip);
  const teacherSessionToken = crypto.randomBytes(32).toString('base64url');
  for (const [token, expiresAt] of teacherSessions.entries()) {
    if (expiresAt <= now) teacherSessions.delete(token);
  }
  teacherSessions.set(teacherSessionToken, now + TEACHER_SESSION_TTL_MS);
  res.json({ ok: true, teacherSessionToken, expiresInSeconds: TEACHER_SESSION_TTL_MS / 1000 });
});

app.get('/healthz', (req, res) => {
  res.json({ ok: true, rooms: store.rooms.size });
});

app.get('/api/catalog', (req, res) => {
  res.json({
    maxPots: VISIBLE_PLANTS,
    maxPlayers: MAX_PLAYERS,
    plantTypes: PLANT_TYPES,
    potColors: POT_COLORS
  });
});

app.get('/api/room/:code/info', async (req, res) => {
  const room = store.getRoom(req.params.code);
  if (!room) {
    return res.status(404).json({ error: 'Sala no encontrada.' });
  }
  const baseUrl = getBaseUrl(req);
  const joinUrl = `${baseUrl}/${room.code}`;
  const cleanHost = baseUrl.replace(/^https?:\/\//i, '');
  const isLocalOnly = isPrivateOrLocalHost(cleanHost);
  const qrDataUrl = await QRCode.toDataURL(joinUrl, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#14532d', light: '#ffffff' }
  });
  res.json({
    code: room.code,
    baseUrl,
    cleanHost,
    joinUrl,
    isLocalOnly,
    qrDataUrl
  });
});

app.post('/api/rooms/:code/questions', requireTeacherHttp, async (req, res) => {
  try {
    const room = store.getRoom(req.params.code);
    if (!room) return res.status(404).json({ error: 'Sala no encontrada.' });

    const { hostSecret, filename, dataBase64 } = req.body || {};
    if (!hostSecret || hostSecret !== room.hostSecret) {
      return res.status(403).json({ error: 'No autorizado para editar esta sala.' });
    }
    if (!filename || !dataBase64) {
      return res.status(400).json({ error: 'Falta el archivo de preguntas.' });
    }

    const buffer = Buffer.from(dataBase64, 'base64');
    const questions = await parseQuestionsFile(filename, buffer);
    store.setQuestions(room, questions, filename);
    broadcastRoom(room);

    res.json({
      ok: true,
      count: questions.length,
      sourceName: filename,
      questions: store.getHostState(room).questionsPreview
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo leer el archivo de preguntas.' });
  }
});

app.post('/api/rooms/:code/questions/reset', requireTeacherHttp, (req, res) => {
  const room = store.getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: 'Sala no encontrada.' });

  const { hostSecret } = req.body || {};
  if (!hostSecret || hostSecret !== room.hostSecret) {
    return res.status(403).json({ error: 'No autorizado para editar esta sala.' });
  }

  store.resetToDefaultQuestions(room);
  broadcastRoom(room);
  res.json({
    ok: true,
    count: room.questions.length,
    sourceName: room.questionSourceName
  });
});

app.get('/api/templates/xlsx', async (req, res) => {
  try {
    const buf = await buildXlsxTemplateBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla-preguntas-jardin.xlsx"');
    res.send(Buffer.from(buf));
  } catch (err) {
    res.status(500).json({ error: 'Error generando plantilla Excel.' });
  }
});

app.get('/api/templates/csv', (req, res) => {
  const buf = buildCsvTemplateBuffer();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="plantilla-preguntas-jardin.csv"');
  res.send(buf);
});

app.get('/api/templates/json', (req, res) => {
  const buf = buildJsonTemplateBuffer();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="plantilla-preguntas-jardin.json"');
  res.send(buf);
});

// Direct short room URL: https://tu-web.com/VNT5
app.get('/:code([A-Za-z0-9]{4,6})', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'jugar.html'));
});

// Socket.IO realtime coordination
io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.teacherSessionToken;
  if (token && !isValidTeacherSession(token)) {
    return next(new Error('teacher_session_expired'));
  }
  socket.data.isTeacher = Boolean(token);
  next();
});

io.on('connection', (socket) => {
  socket.on('host:create_or_resume', (payload = {}, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const { code, hostSecret } = payload;
    let room = null;
    if (code && hostSecret) {
      const existing = store.getRoom(code);
      if (existing && existing.hostSecret === hostSecret) {
        room = existing;
        room.hostSocketId = socket.id;
      }
    }
    if (!room) {
      room = store.createRoom(socket.id);
    }
    socket.data.role = 'host';
    socket.data.roomCode = room.code;

    const response = {
      code: room.code,
      hostSecret: room.hostSecret,
      state: store.getHostState(room)
    };
    if (typeof cb === 'function') cb(response);
    socket.emit('host:state', response.state);
  });

  socket.on('host:new_room', (_payload, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const room = store.createRoom(socket.id);
    socket.data.role = 'host';
    socket.data.roomCode = room.code;
    const response = {
      code: room.code,
      hostSecret: room.hostSecret,
      state: store.getHostState(room)
    };
    if (typeof cb === 'function') cb(response);
    socket.emit('host:state', response.state);
  });

  socket.on('host:start_game', (payload = {}, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const room = store.getRoom(payload.code || socket.data.roomCode);
    if (!room || payload.hostSecret !== room.hostSecret) {
      if (typeof cb === 'function') cb({ error: 'Sala no autorizada.' });
      return;
    }
    const result = store.startGame(room);
    if (result.error) {
      if (typeof cb === 'function') cb(result);
      return;
    }
    broadcastRoom(room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('host:close_question', (payload = {}, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const room = store.getRoom(payload.code || socket.data.roomCode);
    if (!room || payload.hostSecret !== room.hostSecret) {
      if (typeof cb === 'function') cb({ error: 'Sala no autorizada.' });
      return;
    }
    const result = store.closeQuestion(room);
    if (!result) {
      if (typeof cb === 'function') cb({ error: 'No hay pregunta activa para cerrar.' });
      return;
    }
    broadcastRoom(room);
    if (typeof cb === 'function') cb({ ok: true, result });
  });

  socket.on('host:next_question', (payload = {}, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const room = store.getRoom(payload.code || socket.data.roomCode);
    if (!room || payload.hostSecret !== room.hostSecret) {
      if (typeof cb === 'function') cb({ error: 'Sala no autorizada.' });
      return;
    }
    const resNext = store.nextQuestion(room);
    broadcastRoom(room);
    if (typeof cb === 'function') cb({ ok: true, ...resNext });
  });

  socket.on('host:reset_game', (payload = {}, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const room = store.getRoom(payload.code || socket.data.roomCode);
    if (!room || payload.hostSecret !== room.hostSecret) {
      if (typeof cb === 'function') cb({ error: 'Sala no autorizada.' });
      return;
    }
    store.resetGameKeepPlayers(room);
    broadcastRoom(room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('host:kick_player', (payload = {}, cb) => {
    if (!requireTeacherSocket(socket, cb)) return;
    const room = store.getRoom(payload.code || socket.data.roomCode);
    if (!room || payload.hostSecret !== room.hostSecret) {
      if (typeof cb === 'function') cb({ error: 'Sala no autorizada.' });
      return;
    }
    const player = room.players.get(payload.playerId);
    if (player && player.socketId) {
      io.to(player.socketId).emit('player:kicked');
    }
    store.removePlayer(room, payload.playerId);
    broadcastRoom(room);
    if (typeof cb === 'function') cb({ ok: true });
  });

  socket.on('player:join', (payload = {}, cb) => {
    const room = store.getRoom(payload.code);
    if (!room) {
      if (typeof cb === 'function') cb({ error: 'Código de sala no encontrado. Revisa el código.' });
      return;
    }
    const result = store.addOrReconnectPlayer(room, {
      name: payload.name,
      plantType: payload.plantType,
      potColor: payload.potColor,
      token: payload.token
    });

    if (result.error) {
      if (typeof cb === 'function') cb({ error: result.error });
      return;
    }

    const { player, reconnected } = result;
    player.socketId = socket.id;
    player.connected = true;

    socket.data.role = 'player';
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;

    const playerState = store.getPlayerState(room, player.id);
    if (typeof cb === 'function') {
      cb({
        ok: true,
        reconnected,
        playerId: player.id,
        token: player.token,
        state: playerState
      });
    }
    broadcastRoom(room);
  });

  socket.on('player:submit_answer', (payload = {}, cb) => {
    const room = socket.data.role === 'player' ? store.getRoom(socket.data.roomCode) : null;
    const playerId = socket.data.playerId;
    const player = room && room.players.get(playerId);
    const requestedCode = payload.code ? String(payload.code).trim().toUpperCase() : null;
    if (
      !room ||
      !player ||
      player.socketId !== socket.id ||
      !player.connected ||
      (requestedCode && requestedCode !== room.code)
    ) {
      if (typeof cb === 'function') cb({ error: 'Sesión no válida. Vuelve a unirte.' });
      return;
    }
    const result = store.submitAnswer(room, playerId, payload.optionIndex);
    if (result.error) {
      if (typeof cb === 'function') cb(result);
      return;
    }
    if (store.shouldAutoCloseQuestion(room)) {
      store.closeQuestion(room);
    }
    broadcastRoom(room);
    if (typeof cb === 'function') cb(result);
  });

  socket.on('disconnect', () => {
    if (socket.data.role === 'player' && socket.data.roomCode && socket.data.playerId) {
      const room = store.getRoom(socket.data.roomCode);
      if (room) {
        const player = room.players.get(socket.data.playerId);
        if (player && player.socketId === socket.id) {
          player.connected = false;
          if (store.shouldAutoCloseQuestion(room)) {
            store.closeQuestion(room);
          }
          broadcastRoom(room);
        }
      }
    }
  });
});

// Cleanup stale rooms older than 12 hours every 30 minutes
setInterval(() => {
  const cutoff = Date.now() - 12 * 60 * 60 * 1000;
  for (const [code, room] of store.rooms.entries()) {
    if (room.createdAt < cutoff && room.players.size === 0) {
      store.rooms.delete(code);
    }
  }
}, 30 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🌱 Jardín Quiz escuchando en http://0.0.0.0:${PORT}`);
});
