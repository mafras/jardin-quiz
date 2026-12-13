const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_PLAYERS = 30;
const VISIBLE_PLANTS = 15;
const POINTS_PER_CM = 60;
const MAX_PLANT_HEIGHT_CM = 25;

const PLANT_TYPES = [
  { id: 'tomate', name: 'Tomatera', emoji: '🍅', fruitColor: '#ef4444' },
  { id: 'fresa', name: 'Fresal', emoji: '🍓', fruitColor: '#f43f5e' },
  { id: 'girasol', name: 'Girasol', emoji: '🌻', fruitColor: '#facc15' },
  { id: 'limon', name: 'Limonero', emoji: '🍋', fruitColor: '#eab308' },
  { id: 'pimiento', name: 'Pimiento', emoji: '🫑', fruitColor: '#22c55e' },
  { id: 'arandano', name: 'Arándano', emoji: '🫐', fruitColor: '#3b82f6' }
];

const POT_COLORS = [
  { id: 'terracota', name: 'Terracota', hex: '#d97746', rim: '#c25e2e' },
  { id: 'cielo', name: 'Azul Cielo', hex: '#38bdf8', rim: '#0284c7' },
  { id: 'menta', name: 'Verde Menta', hex: '#34d399', rim: '#059669' },
  { id: 'sol', name: 'Amarillo Sol', hex: '#fbbf24', rim: '#d97706' },
  { id: 'coral', name: 'Rosa Coral', hex: '#fb7185', rim: '#e11d48' },
  { id: 'lavanda', name: 'Lavanda', hex: '#a78bfa', rim: '#7c3aed' },
  { id: 'crema', name: 'Crema', hex: '#f5ebd6', rim: '#d6c3a5' },
  { id: 'bosque', name: 'Verde Bosque', hex: '#15803d', rim: '#166534' }
];

const DEFAULT_QUESTIONS_PATH = path.join(__dirname, '..', 'data', 'default-questions.json');

function loadDefaultQuestions() {
  const raw = fs.readFileSync(DEFAULT_QUESTIONS_PATH, 'utf8');
  return JSON.parse(raw);
}

function generateRoomCode(existingRooms) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  while (true) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[crypto.randomInt(chars.length)];
    }
    if (!existingRooms.has(code)) return code;
  }
}

function generateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function pointsToHeightCm(points) {
  return Math.min(MAX_PLANT_HEIGHT_CM, Math.max(0, Math.round((Number(points) || 0) / POINTS_PER_CM)));
}

function computeStageAndHeight(points, totalQuestions) {
  const heightCm = pointsToHeightCm(points);
  const heightPct = Math.round((heightCm / MAX_PLANT_HEIGHT_CM) * 100);
  if (points <= 0) {
    return { stage: 'seed', stageLabel: 'Semilla', heightPct: 0, heightCm };
  }

  const expectedMax = Math.max(120, totalQuestions * 130);
  const progressRatio = points / expectedMax;

  let stage = 'sprout';
  let stageLabel = 'Brote';

  if (totalQuestions <= 2) {
    stage = progressRatio >= 0.7 ? 'fruiting' : 'seedling';
    stageLabel = stage === 'fruiting' ? 'Planta con frutos' : 'Plántula';
  } else if (progressRatio >= 0.62) {
    stage = 'fruiting';
    stageLabel = 'Planta con frutos';
  } else if (progressRatio >= 0.28) {
    stage = 'seedling';
    stageLabel = 'Plántula';
  }

  return { stage, stageLabel, heightPct, heightCm };
}

class GameStore {
  constructor() {
    this.rooms = new Map();
    this.defaultQuestions = loadDefaultQuestions();
  }

  createRoom(hostSocketId) {
    const code = generateRoomCode(this.rooms);
    const hostSecret = generateToken();
    const room = {
      code,
      hostSecret,
      hostSocketId,
      createdAt: Date.now(),
      phase: 'lobby', // lobby | question | reveal | finished
      questions: this.defaultQuestions.map((q) => ({ ...q })),
      questionSourceName: 'Preguntas de ejemplo (Jardinería)',
      currentQuestionIndex: -1,
      questionStartedAt: null,
      players: new Map(), // playerId -> playerObj
      answers: new Map(), // playerId -> { optionIndex, answeredAt, responseMs }
      lastRoundResult: null
    };
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code) {
    if (!code) return null;
    return this.rooms.get(String(code).trim().toUpperCase()) || null;
  }

  setQuestions(room, questions, sourceName) {
    if (!room) return;
    room.questions = questions.map((q, idx) => ({
      ...q,
      id: q.id || `q${idx + 1}`
    }));
    room.questionSourceName = sourceName || 'Archivo personalizado';
    // If game was finished or in lobby, reset question pointer cleanly
    if (room.phase !== 'lobby') {
      this.resetGameKeepPlayers(room);
    }
  }

  resetToDefaultQuestions(room) {
    this.setQuestions(room, this.defaultQuestions, 'Preguntas de ejemplo (Jardinería)');
  }

  addOrReconnectPlayer(room, { name, plantType, potColor, token }) {
    // Reconnect existing player by token if present
    if (token) {
      for (const player of room.players.values()) {
        if (player.token === token) {
          player.connected = true;
          if (room.phase === 'lobby') {
            if (name) player.name = this.sanitizeName(name, room, player.id);
            if (PLANT_TYPES.some((p) => p.id === plantType)) player.plantType = plantType;
            if (POT_COLORS.some((c) => c.id === potColor)) player.potColor = potColor;
          }
          return { player, reconnected: true };
        }
      }
    }

    if (room.players.size >= MAX_PLAYERS) {
      return { error: `La sala ya está completa (máximo ${MAX_PLAYERS} alumnos).` };
    }

    const usedSlots = new Set([...room.players.values()].map((p) => p.slot));
    let slot = 0;
    while (usedSlots.has(slot) && slot < MAX_PLAYERS) slot++;

    const validPlant = PLANT_TYPES.some((p) => p.id === plantType) ? plantType : PLANT_TYPES[0].id;
    const validPot = POT_COLORS.some((c) => c.id === potColor) ? potColor : POT_COLORS[0].id;
    const id = 'p_' + generateToken().slice(0, 10);
    const newToken = generateToken();
    const cleanName = this.sanitizeName(name, room, id);

    const player = {
      id,
      token: newToken,
      socketId: null,
      slot,
      name: cleanName,
      plantType: validPlant,
      potColor: validPot,
      points: 0,
      correctCount: 0,
      answeredCount: 0,
      lastGained: 0,
      lastCorrect: null, // true | false | null
      lastMedal: null, // 'gold' | 'silver' | 'bronze' | null
      connected: true,
      joinedAt: Date.now()
    };

    room.players.set(id, player);
    return { player, reconnected: false };
  }

  sanitizeName(rawName, room, excludeId) {
    let base = String(rawName || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 16);
    if (!base) base = 'Jardinero';

    const existing = new Set(
      [...room.players.values()]
        .filter((p) => p.id !== excludeId)
        .map((p) => p.name.toLowerCase())
    );
    if (!existing.has(base.toLowerCase())) return base;

    let suffix = 2;
    while (existing.has(`${base.slice(0, 13)} ${suffix}`.toLowerCase())) {
      suffix++;
    }
    return `${base.slice(0, 13)} ${suffix}`;
  }

  removePlayer(room, playerId) {
    if (!room) return false;
    room.answers.delete(playerId);
    return room.players.delete(playerId);
  }

  startGame(room) {
    if (!room || room.questions.length === 0) {
      return { error: 'No hay preguntas cargadas.' };
    }
    for (const player of room.players.values()) {
      player.points = 0;
      player.correctCount = 0;
      player.answeredCount = 0;
      player.lastGained = 0;
      player.lastCorrect = null;
      player.lastMedal = null;
    }
    room.currentQuestionIndex = 0;
    room.phase = 'question';
    room.questionStartedAt = Date.now();
    room.answers.clear();
    room.lastRoundResult = null;
    return { ok: true };
  }

  resetGameKeepPlayers(room) {
    for (const player of room.players.values()) {
      player.points = 0;
      player.correctCount = 0;
      player.answeredCount = 0;
      player.lastGained = 0;
      player.lastCorrect = null;
      player.lastMedal = null;
    }
    room.phase = 'lobby';
    room.currentQuestionIndex = -1;
    room.questionStartedAt = null;
    room.answers.clear();
    room.lastRoundResult = null;
  }

  submitAnswer(room, playerId, optionIndex) {
    if (!room || room.phase !== 'question') return { error: 'La pregunta no está abierta.' };
    const player = room.players.get(playerId);
    if (!player) return { error: 'Jugador no encontrado.' };

    const q = room.questions[room.currentQuestionIndex];
    if (!q) return { error: 'Pregunta inválida.' };

    const idx = Number(optionIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= q.options.length) {
      return { error: 'Opción no válida.' };
    }

    if (room.answers.has(playerId)) {
      return { alreadyAnswered: true, optionIndex: room.answers.get(playerId).optionIndex };
    }

    const now = Date.now();
    const responseMs = Math.max(50, now - (room.questionStartedAt || now));
    room.answers.set(playerId, {
      optionIndex: idx,
      answeredAt: now,
      responseMs
    });

    return { ok: true, optionIndex: idx, responseMs };
  }

  shouldAutoCloseQuestion(room) {
    if (!room || room.phase !== 'question') return false;
    const connectedPlayers = [...room.players.values()].filter((player) => player.connected);
    return connectedPlayers.length > 0 && connectedPlayers.every((player) => room.answers.has(player.id));
  }

  closeQuestion(room) {
    if (!room || room.phase !== 'question') return null;
    const q = room.questions[room.currentQuestionIndex];
    if (!q) return null;

    const correctEntries = [];
    for (const [playerId, ans] of room.answers.entries()) {
      if (ans.optionIndex === q.correctIndex) {
        correctEntries.push({ playerId, responseMs: ans.responseMs });
      }
    }
    correctEntries.sort((a, b) => a.responseMs - b.responseMs);

    const medalByPlayer = new Map();
    const podium = [];
    const medalMeta = [
      { medal: 'gold', label: 'Regadera Dorada', bonus: 50, rank: 1 },
      { medal: 'silver', label: 'Regadera Plateada', bonus: 30, rank: 2 },
      { medal: 'bronze', label: 'Regadera Bronce', bonus: 20, rank: 3 }
    ];

    correctEntries.slice(0, 3).forEach((entry, i) => {
      const meta = medalMeta[i];
      const player = room.players.get(entry.playerId);
      if (player) {
        medalByPlayer.set(entry.playerId, meta);
        podium.push({
          rank: meta.rank,
          medal: meta.medal,
          label: meta.label,
          playerId: player.id,
          playerName: player.name,
          slot: player.slot,
          responseMs: entry.responseMs
        });
      }
    });

    const optionCounts = new Array(q.options.length).fill(0);
    for (const ans of room.answers.values()) {
      if (ans.optionIndex >= 0 && ans.optionIndex < optionCounts.length) {
        optionCounts[ans.optionIndex]++;
      }
    }

    for (const player of room.players.values()) {
      const ans = room.answers.get(player.id);
      if (!ans) {
        player.lastGained = 0;
        player.lastCorrect = false;
        player.lastMedal = null;
        continue;
      }

      player.answeredCount += 1;
      if (ans.optionIndex === q.correctIndex) {
        const speedBonus = Math.round(50 * Math.max(0, 1 - ans.responseMs / 20000));
        const medalInfo = medalByPlayer.get(player.id);
        const podiumBonus = medalInfo ? medalInfo.bonus : 0;
        const gained = 100 + speedBonus + podiumBonus;

        player.points += gained;
        player.correctCount += 1;
        player.lastGained = gained;
        player.lastCorrect = true;
        player.lastMedal = medalInfo ? medalInfo.medal : null;
      } else {
        player.lastGained = 0;
        player.lastCorrect = false;
        player.lastMedal = null;
      }
    }

    room.phase = 'reveal';
    room.lastRoundResult = {
      questionIndex: room.currentQuestionIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation || '',
      optionCounts,
      podium,
      totalAnswered: room.answers.size,
      totalCorrect: correctEntries.length,
      closedAt: Date.now()
    };

    return room.lastRoundResult;
  }

  nextQuestion(room) {
    if (!room) return null;
    if (room.currentQuestionIndex + 1 >= room.questions.length) {
      room.phase = 'finished';
      return { finished: true };
    }
    room.currentQuestionIndex += 1;
    room.phase = 'question';
    room.questionStartedAt = Date.now();
    room.answers.clear();
    room.lastRoundResult = null;
    for (const player of room.players.values()) {
      player.lastGained = 0;
      player.lastCorrect = null;
      player.lastMedal = null;
    }
    return { finished: false, questionIndex: room.currentQuestionIndex };
  }

  getPlayersSnapshot(room) {
    const allPlayers = [...room.players.values()];
    const maxCurrentPoints = allPlayers.reduce((m, p) => Math.max(m, p.points), 0);
    const totalQ = room.questions.length || 1;

    return allPlayers
      .map((p) => {
        const growth = computeStageAndHeight(p.points, totalQ);
        const hasAnswered = room.phase === 'question' && room.answers.has(p.id);
        const isLeader = maxCurrentPoints > 0 && p.points === maxCurrentPoints;
        return {
          id: p.id,
          slot: p.slot,
          name: p.name,
          plantType: p.plantType,
          potColor: p.potColor,
          points: p.points,
          correctCount: p.correctCount,
          lastGained: p.lastGained,
          lastCorrect: p.lastCorrect,
          lastMedal: p.lastMedal,
          hasAnswered,
          connected: p.connected,
          isLeader,
          stage: growth.stage,
          stageLabel: growth.stageLabel,
          heightPct: growth.heightPct,
          heightCm: growth.heightCm,
          lastGrowthCm: p.lastCorrect
            ? Math.max(0, growth.heightCm - pointsToHeightCm(p.points - p.lastGained))
            : 0
        };
      })
      .sort((a, b) => a.slot - b.slot);
  }

  getHostState(room) {
    const q = room.questions[room.currentQuestionIndex] || null;
    const rankedPlayers = this.getPlayersSnapshot(room).sort(
      (a, b) => b.points - a.points || b.correctCount - a.correctCount || a.slot - b.slot
    );
    return {
      code: room.code,
      phase: room.phase,
      maxPots: VISIBLE_PLANTS,
      maxPlayers: MAX_PLAYERS,
      visiblePlayersCount: Math.min(room.players.size, VISIBLE_PLANTS),
      questionSourceName: room.questionSourceName,
      totalQuestions: room.questions.length,
      currentQuestionIndex: room.currentQuestionIndex,
      questionStartedAt: room.questionStartedAt,
      answeredCount: room.answers.size,
      playersCount: room.players.size,
      players: rankedPlayers.slice(0, VISIBLE_PLANTS).map((player, index) => ({
        ...player,
        displayRank: index + 1
      })),
      currentQuestion: q
        ? {
            id: q.id,
            type: q.type,
            question: q.question,
            options: q.options,
            correctIndex: room.phase === 'reveal' || room.phase === 'finished' ? q.correctIndex : null,
            explanation: room.phase === 'reveal' || room.phase === 'finished' ? q.explanation || '' : ''
          }
        : null,
      lastRoundResult: room.lastRoundResult,
      questionsPreview: room.questions.map((item, idx) => ({
        index: idx + 1,
        type: item.type,
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation || ''
      }))
    };
  }

  getPlayerState(room, playerId) {
    const player = room.players.get(playerId);
    if (!player) return null;

    const allSnapshot = this.getPlayersSnapshot(room);
    const me = allSnapshot.find((p) => p.id === playerId);
    const ranked = [...allSnapshot].sort((a, b) => b.points - a.points || b.correctCount - a.correctCount);
    const rank = ranked.findIndex((p) => p.id === playerId) + 1;

    const q = room.questions[room.currentQuestionIndex] || null;
    const myAnswer = room.answers.get(playerId);

    return {
      code: room.code,
      phase: room.phase,
      totalQuestions: room.questions.length,
      currentQuestionIndex: room.currentQuestionIndex,
      player: me,
      rank,
      totalPlayers: allSnapshot.length,
      myAnswerIndex: myAnswer ? myAnswer.optionIndex : null,
      currentQuestion: q
        ? {
            id: q.id,
            type: q.type,
            question: q.question,
            options: q.options,
            correctIndex: room.phase === 'reveal' || room.phase === 'finished' ? q.correctIndex : null,
            explanation: room.phase === 'reveal' || room.phase === 'finished' ? q.explanation || '' : ''
          }
        : null,
      podium: room.lastRoundResult ? room.lastRoundResult.podium : []
    };
  }
}

module.exports = {
  MAX_PLAYERS,
  VISIBLE_PLANTS,
  PLANT_TYPES,
  POT_COLORS,
  GameStore
};
