(function () {
  const socket = io({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800
  });

  const STORAGE_KEY = 'jardin_quiz_player';

  const screenJoin = document.getElementById('screen-join');
  const screenLobby = document.getElementById('screen-lobby');
  const screenQuestion = document.getElementById('screen-question');
  const screenReveal = document.getElementById('screen-reveal');
  const screenFinished = document.getElementById('screen-finished');
  const connPill = document.getElementById('conn-pill');

  const inputCode = document.getElementById('input-code');
  const inputName = document.getElementById('input-name');
  const plantPicker = document.getElementById('plant-picker');
  const colorPicker = document.getElementById('color-picker');
  const joinPotPreview = document.getElementById('join-pot-preview');
  const joinError = document.getElementById('join-error');

  let selectedPlant = 'tomate';
  let selectedColor = 'terracota';
  let session = null; // { code, token, playerId, name, plantType, potColor }

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (_e) {
      return null;
    }
  }

  function saveSession(data) {
    session = data;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function clearSession() {
    session = null;
    localStorage.removeItem(STORAGE_KEY);
  }

  function renderPickers() {
    const plants = Object.values(window.GardenPlants.PLANT_CATALOG);
    const colors = Object.values(window.GardenPlants.POT_CATALOG);

    plantPicker.innerHTML = plants
      .map(
        (p) => `
      <button type="button" class="plant-chip ${p.id === selectedPlant ? 'selected' : ''}" data-plant="${p.id}">
        <span class="plant-chip-emoji">${p.emoji}</span>
        <span>${p.name}</span>
      </button>
    `
      )
      .join('');

    colorPicker.innerHTML = colors
      .map(
        (c) => `
      <button type="button" class="color-swatch ${c.id === selectedColor ? 'selected' : ''}" data-color="${c.id}" style="background:${c.hex}" title="${c.name}" aria-label="${c.name}"></button>
    `
      )
      .join('');

    updatePreviewPot();
  }

  function updatePreviewPot() {
    joinPotPreview.innerHTML = window.GardenPlants.renderPlantPotSVG({
      plantType: selectedPlant,
      potColor: selectedColor,
      stage: 'seed',
      heightPct: 0,
      mood: 'happy'
    });
  }

  function showOnly(el) {
    [screenJoin, screenLobby, screenQuestion, screenReveal, screenFinished].forEach((s) => {
      s.classList.toggle('hidden', s !== el);
    });
  }

  function joinRoom(payload, silentError = false) {
    joinError.classList.add('hidden');
    socket.emit('player:join', payload, (res) => {
      if (!res || res.error) {
        if (!silentError) {
          joinError.textContent = (res && res.error) || 'No se pudo entrar a la sala.';
          joinError.classList.remove('hidden');
        } else {
          clearSession();
          showOnly(screenJoin);
        }
        return;
      }

      saveSession({
        code: res.state.code,
        token: res.token,
        playerId: res.playerId,
        name: res.state.player.name,
        plantType: res.state.player.plantType,
        potColor: res.state.player.potColor
      });

      renderPlayerState(res.state);
    });
  }

  function renderPlayerState(state) {
    if (!state || !state.player) return;
    const me = state.player;

    if (state.phase === 'lobby') {
      showOnly(screenLobby);
      document.getElementById('lobby-code-badge').textContent = state.code;
      document.getElementById('lobby-player-name').textContent = me.name;
      document.getElementById('lobby-pot-svg').innerHTML = window.GardenPlants.renderPlantPotSVG({
        plantType: me.plantType,
        potColor: me.potColor,
        stage: 'seed',
        heightPct: 0,
        mood: 'happy'
      });
      return;
    }

    if (state.phase === 'question') {
      showOnly(screenQuestion);
      const q = state.currentQuestion;
      if (!q) return;

      document.getElementById('student-q-num').textContent = `Pregunta ${state.currentQuestionIndex + 1} / ${state.totalQuestions}`;
      document.getElementById('student-score-pill').textContent = `${me.heightCm} cm`;
      document.getElementById('student-q-text').textContent = q.question;

      const hasAnswered = state.myAnswerIndex !== null && state.myAnswerIndex !== undefined;
      document.getElementById('student-answered-wait').classList.toggle('hidden', !hasAnswered);

      const shapes = ['▲', '◆', '●', '■'];
      const optsContainer = document.getElementById('student-options');
      optsContainer.innerHTML = q.options
        .map((opt, idx) => {
          let cls = 'ans-btn ';
          if (q.type === 'vf') {
            cls += idx === 0 ? 'vf-true' : 'vf-false';
          } else {
            cls += `opt-${idx}`;
          }
          if (hasAnswered) {
            cls += idx === state.myAnswerIndex ? ' is-picked' : ' is-muted';
          }
          const shapeHtml = q.type === 'vf' ? '' : `<span class="ans-shape">${shapes[idx] || idx + 1}</span>`;
          return `
            <button type="button" class="${cls}" data-opt-idx="${idx}" ${hasAnswered ? 'disabled' : ''}>
              ${shapeHtml}
              <span>${escapeHtml(opt)}</span>
            </button>
          `;
        })
        .join('');
      return;
    }

    if (state.phase === 'reveal') {
      showOnly(screenReveal);
      const banner = document.getElementById('result-banner');
      const expEl = document.getElementById('result-explanation');

      if (me.lastCorrect) {
        if (me.lastMedal === 'gold') {
          banner.className = 'result-banner gold';
          banner.textContent = `🥇 ¡Regadera Dorada! El más rápido (+${me.lastGrowthCm} cm)`;
        } else if (me.lastMedal === 'silver') {
          banner.className = 'result-banner silver';
          banner.textContent = `🥈 ¡Regadera Plateada! 2.º más rápido (+${me.lastGrowthCm} cm)`;
        } else if (me.lastMedal === 'bronze') {
          banner.className = 'result-banner bronze';
          banner.textContent = `🥉 ¡Regadera de Bronce! 3.º más rápido (+${me.lastGrowthCm} cm)`;
        } else {
          banner.className = 'result-banner win';
          banner.textContent = `🌧️ ¡Correcto! Tu planta crece (+${me.lastGrowthCm} cm)`;
        }
      } else {
        const rightText =
          state.currentQuestion && state.currentQuestion.options
            ? state.currentQuestion.options[state.currentQuestion.correctIndex]
            : '';
        banner.className = 'result-banner miss';
        banner.textContent = rightText
          ? `☁️ No crece esta ronda · Correcta: ${rightText}`
          : '☁️ No crece esta ronda';
      }

      document.getElementById('reveal-pot-svg').innerHTML = window.GardenPlants.renderPlantPotSVG({
        plantType: me.plantType,
        potColor: me.potColor,
        stage: me.stage,
        heightPct: me.heightPct,
        mood: me.lastCorrect ? 'happy' : 'miss',
        isLeader: me.isLeader,
        lastMedal: me.lastMedal
      });

      document.getElementById('reveal-stage-chip').textContent = `${me.stageLabel} · ${me.heightCm} cm`;
      document.getElementById('reveal-rank-line').textContent = `Puesto ${state.rank} de ${state.totalPlayers}`;

      if (state.currentQuestion && state.currentQuestion.explanation) {
        expEl.textContent = `💡 ${state.currentQuestion.explanation}`;
        expEl.classList.remove('hidden');
      } else {
        expEl.classList.add('hidden');
      }
      return;
    }

    if (state.phase === 'finished') {
      showOnly(screenFinished);
      document.getElementById('finished-pot-svg').innerHTML = window.GardenPlants.renderPlantPotSVG({
        plantType: me.plantType,
        potColor: me.potColor,
        stage: me.stage,
        heightPct: me.heightPct,
        mood: state.rank === 1 ? 'leader' : 'happy',
        isLeader: state.rank === 1
      });
      document.getElementById('finished-rank-title').textContent =
        state.rank === 1 ? '👑 ¡Tu planta ganó el jardín!' : `¡Terminaste en el puesto ${state.rank}.º!`;
      document.getElementById(
        'finished-summary'
      ).textContent = `${me.heightCm} cm · ${me.correctCount} de ${state.totalQuestions} aciertos · Etapa: ${me.stageLabel}`;
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Init pickers & URL params (supports /VNT5 or ?sala=VNT5)
  renderPickers();
  const params = new URLSearchParams(window.location.search);
  const pathMatch = window.location.pathname.match(/^\/([A-Za-z0-9]{4,6})\/?$/);
  const pathCode = pathMatch && !['profe', 'host', 'jugar', 'join', 'inicio'].includes(pathMatch[1].toLowerCase()) ? pathMatch[1] : '';
  const urlCode = (params.get('sala') || params.get('code') || pathCode || '').trim().toUpperCase();
  if (urlCode) {
    inputCode.value = urlCode;
  }

  const saved = loadSession();
  if (saved) {
    if (!urlCode || urlCode === saved.code) {
      session = saved;
      inputCode.value = saved.code;
      inputName.value = saved.name || '';
      selectedPlant = saved.plantType || 'tomate';
      selectedColor = saved.potColor || 'terracota';
      renderPickers();
    }
  }

  // Interactions
  plantPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-plant]');
    if (!btn) return;
    selectedPlant = btn.getAttribute('data-plant');
    renderPickers();
  });

  colorPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-color]');
    if (!btn) return;
    selectedColor = btn.getAttribute('data-color');
    renderPickers();
  });

  document.getElementById('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = inputCode.value.trim().toUpperCase();
    const name = inputName.value.trim();
    if (!code || !name) return;

    joinRoom({
      code,
      name,
      plantType: selectedPlant,
      potColor: selectedColor,
      token: session && session.code === code ? session.token : undefined
    });
  });

  document.getElementById('student-options').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-opt-idx]');
    if (!btn || btn.disabled) return;
    const optionIndex = Number(btn.getAttribute('data-opt-idx'));
    socket.emit('player:submit_answer', {
      code: session && session.code,
      playerId: session && session.playerId,
      optionIndex
    });
  });

  document.getElementById('btn-leave-room').addEventListener('click', () => {
    clearSession();
    showOnly(screenJoin);
  });

  document.getElementById('btn-join-another').addEventListener('click', () => {
    clearSession();
    inputCode.value = '';
    showOnly(screenJoin);
  });

  // Socket events
  socket.on('connect', () => {
    connPill.textContent = 'Conectado';
    connPill.classList.remove('offline');
    if (session && session.code && session.token) {
      joinRoom(
        {
          code: session.code,
          name: session.name,
          plantType: session.plantType,
          potColor: session.potColor,
          token: session.token
        },
        true
      );
    }
  });

  socket.on('disconnect', () => {
    connPill.textContent = 'Reconectando...';
    connPill.classList.add('offline');
  });

  socket.on('player:state', (state) => {
    renderPlayerState(state);
  });

  socket.on('player:kicked', () => {
    clearSession();
    showOnly(screenJoin);
    joinError.textContent = 'El profe retiró esta maceta de la sala.';
    joinError.classList.remove('hidden');
  });
})();
