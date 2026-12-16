(function () {
  const socket = io({ autoConnect: false });
  const STORAGE_KEY = 'jardin_quiz_host';
  const TEACHER_SESSION_KEY = 'jardin_quiz_teacher_session';
  let teacherSessionToken = sessionStorage.getItem(TEACHER_SESSION_KEY) || '';
  let roomCode = null;
  let hostSecret = null;
  let currentState = null;
  let currentQrData = null;

  // Reveal animation state
  let revealAnimKey = null;
  let revealStage = 'idle'; // idle | cans | clouds | settled
  let animTimers = [];

  // DOM Elements
  const topRoomCode = document.getElementById('top-room-code');
  const playersCounter = document.getElementById('players-counter');
  const questionsCountLabel = document.getElementById('questions-count-label');

  const viewLobby = document.getElementById('view-lobby');
  const viewQuestion = document.getElementById('view-question');
  const viewFinished = document.getElementById('view-finished');

  const lobbyQrImg = document.getElementById('lobby-qr-img');
  const lobbyNetworkTag = document.getElementById('lobby-network-tag');
  const lobbyCleanHost = document.getElementById('lobby-clean-host');
  const lobbyRoomCode = document.getElementById('lobby-room-code');
  const lobbyJoinUrl = document.getElementById('lobby-join-url');
  const lobbyPackName = document.getElementById('lobby-pack-name');
  const lobbyPackCount = document.getElementById('lobby-pack-count');

  const qProgress = document.getElementById('q-progress');
  const qTypeBadge = document.getElementById('q-type-badge');
  const answeredText = document.getElementById('answered-text');
  const qText = document.getElementById('q-text');
  const optionsGrid = document.getElementById('options-grid');
  const revealBanner = document.getElementById('reveal-banner');
  const podiumStrip = document.getElementById('podium-strip');
  const explanationStrip = document.getElementById('explanation-strip');

  const btnStartGame = document.getElementById('btn-start-game');
  const btnCloseQuestion = document.getElementById('btn-close-question');
  const btnNextQuestion = document.getElementById('btn-next-question');
  const btnPlayAgain = document.getElementById('btn-play-again');

  const potsGrid = document.getElementById('pots-grid');
  const gardenPhaseToast = document.getElementById('garden-phase-toast');
  const teacherAccessGate = document.getElementById('teacher-access-gate');
  const teacherAccessForm = document.getElementById('teacher-access-form');
  const teacherAccessCode = document.getElementById('teacher-access-code');
  const teacherAccessError = document.getElementById('teacher-access-error');
  const teacherAccessSubmit = document.getElementById('teacher-access-submit');

  const questionsModal = document.getElementById('questions-modal');
  const uploadDropzone = document.getElementById('upload-dropzone');
  const fileUploadInput = document.getElementById('file-upload-input');
  const uploadFeedback = document.getElementById('upload-feedback');
  const modalQCount = document.getElementById('modal-q-count');
  const modalQSource = document.getElementById('modal-q-source');
  const questionsPreviewList = document.getElementById('questions-preview-list');

  const qrModal = document.getElementById('qr-modal');
  const modalQrImg = document.getElementById('modal-qr-img');
  const modalQrCode = document.getElementById('modal-qr-code');
  const modalQrUrl = document.getElementById('modal-qr-url');

  function clearAnimTimers() {
    animTimers.forEach((t) => clearTimeout(t));
    animTimers = [];
  }

  function initRoom(forceNew = false) {
    if (!teacherSessionToken || !socket.connected) return;
    let saved = null;
    if (!forceNew) {
      try {
        saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      } catch (_e) {}
    }

    const eventName = forceNew ? 'host:new_room' : 'host:create_or_resume';
    const payload = forceNew ? {} : saved || {};

    socket.emit(eventName, payload, (res) => {
      if (!res || !res.code) return;
      roomCode = res.code;
      hostSecret = res.hostSecret;
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ code: roomCode, hostSecret }));
      fetchQrInfo();
      if (res.state) {
        handleStateUpdate(res.state);
      }
    });
  }

  async function fetchQrInfo() {
    if (!roomCode) return;
    try {
      const res = await fetch(`/api/room/${roomCode}/info`);
      if (!res.ok) return;
      currentQrData = await res.json();
      lobbyQrImg.src = currentQrData.qrDataUrl;
      lobbyCleanHost.textContent = currentQrData.cleanHost || currentQrData.joinUrl;
      lobbyJoinUrl.textContent = currentQrData.joinUrl;
      if (currentQrData.isLocalOnly) {
        lobbyNetworkTag.classList.add('is-local');
        lobbyNetworkTag.textContent =
          '⚠️ Modo local: los datos móviles NO pueden entrar aquí. Despliégalo en Render/Koyeb para tener URL pública.';
      } else {
        lobbyNetworkTag.classList.remove('is-local');
        lobbyNetworkTag.textContent = '🌐 En línea · Listo para datos móviles y Wi-Fi';
      }
      modalQrImg.src = currentQrData.qrDataUrl;
      modalQrCode.textContent = currentQrData.code;
      modalQrUrl.textContent = currentQrData.joinUrl;
    } catch (_e) {}
  }

  function triggerRevealSequence(state) {
    const key = `${state.code}_${state.currentQuestionIndex}_${state.lastRoundResult?.closedAt}`;
    if (revealAnimKey === key) return;
    revealAnimKey = key;
    clearAnimTimers();

    const hasPodium = state.lastRoundResult && state.lastRoundResult.podium && state.lastRoundResult.podium.length > 0;
    const hasAnyCorrect = state.lastRoundResult && state.lastRoundResult.totalCorrect > 0;

    if (hasPodium) {
      revealStage = 'cans';
      renderGardenPots(state);
      showGardenToast('🚿 ¡Regaderas para los tres más rápidos!');

      animTimers.push(
        setTimeout(() => {
          revealStage = 'clouds';
          renderGardenPots(state);
          showGardenToast('☁️ Nubes individuales riegan a quienes también acertaron');
        }, 1900)
      );
      animTimers.push(
        setTimeout(() => {
          revealStage = 'settled';
          hideGardenToast();
          renderGardenPots(state);
        }, 4300)
      );
    } else if (hasAnyCorrect) {
      revealStage = 'clouds';
      renderGardenPots(state);
      showGardenToast('☁️ Nubes individuales riegan las plantas acertadas');
      animTimers.push(
        setTimeout(() => {
          revealStage = 'settled';
          hideGardenToast();
          renderGardenPots(state);
        }, 2500)
      );
    } else {
      revealStage = 'settled';
      showGardenToast('☁️ Nadie acertó esta vez: las plantas descansan');
      renderGardenPots(state);
      animTimers.push(setTimeout(hideGardenToast, 2200));
    }
  }

  function showGardenToast(msg) {
    gardenPhaseToast.textContent = msg;
    gardenPhaseToast.classList.remove('hidden');
  }

  function hideGardenToast() {
    gardenPhaseToast.classList.add('hidden');
  }

  function handleStateUpdate(state) {
    currentState = state;
    roomCode = state.code;

    topRoomCode.textContent = state.code;
    lobbyRoomCode.textContent = state.code;
    playersCounter.textContent = `🪴 ${state.playersCount} / ${state.maxPlayers} conectados · ${state.visiblePlayersCount} visibles`;
    questionsCountLabel.textContent = `Preguntas (${state.totalQuestions})`;
    lobbyPackName.textContent = state.questionSourceName;
    lobbyPackCount.textContent = state.totalQuestions;

    if (state.phase !== 'reveal') {
      clearAnimTimers();
      revealAnimKey = null;
      revealStage = 'idle';
        hideGardenToast();
    }

    renderUpperStage(state);
    renderQuestionsModalList(state);

    if (state.phase === 'reveal') {
      triggerRevealSequence(state);
    } else {
      renderGardenPots(state);
    }
  }

  function renderUpperStage(state) {
    viewLobby.classList.toggle('hidden', state.phase !== 'lobby');
    viewQuestion.classList.toggle('hidden', state.phase !== 'question' && state.phase !== 'reveal');
    viewFinished.classList.toggle('hidden', state.phase !== 'finished');

    if (state.phase === 'lobby') {
      btnStartGame.disabled = state.totalQuestions === 0;
      return;
    }

    if (state.phase === 'question' || state.phase === 'reveal') {
      const q = state.currentQuestion;
      if (!q) return;

      const isReveal = state.phase === 'reveal';
      const isLast = state.currentQuestionIndex + 1 >= state.totalQuestions;

      qProgress.textContent = `Pregunta ${state.currentQuestionIndex + 1} / ${state.totalQuestions}`;
      qTypeBadge.textContent = q.type === 'vf' ? 'Verdadero / Falso' : 'Tipo Test';
      answeredText.textContent = `${state.answeredCount} / ${state.playersCount} respondieron`;
      qText.textContent = q.question;

      btnCloseQuestion.classList.toggle('hidden', isReveal);
      btnNextQuestion.classList.toggle('hidden', !isReveal);
      btnNextQuestion.textContent = isLast ? '🏆 Ver podio final' : '➡️ Siguiente pregunta';

      const shapes = ['▲', '◆', '●', '■'];
      const counts = state.lastRoundResult ? state.lastRoundResult.optionCounts : null;

      optionsGrid.innerHTML = q.options
        .map((optText, idx) => {
          let cls = 'option-card ';
          if (q.type === 'vf') {
            cls += idx === 0 ? 'vf-true' : 'vf-false';
          } else {
            cls += `opt-${idx}`;
          }
          if (isReveal) {
            cls += idx === q.correctIndex ? ' is-correct' : ' is-dimmed';
          }
          const badge = q.type === 'vf' ? (idx === 0 ? 'V' : 'F') : shapes[idx] || String(idx + 1);
          const countHtml = isReveal && counts ? `<span class="opt-count">${counts[idx] || 0}</span>` : '';
          const checkHtml = isReveal && idx === q.correctIndex ? ' ✓' : '';
          return `
            <div class="${cls}">
              <span class="opt-shape">${badge}</span>
              <span class="opt-label">${escapeHtml(optText)}${checkHtml}</span>
              ${countHtml}
            </div>
          `;
        })
        .join('');

      if (isReveal && state.lastRoundResult) {
        revealBanner.classList.remove('hidden');
        const podium = state.lastRoundResult.podium || [];
        if (podium.length === 0) {
          podiumStrip.innerHTML = `<span>Sin regaderas esta ronda</span>`;
        } else {
          const icons = { gold: '🥇 Dorada', silver: '🥈 Plateada', bronze: '🥉 Bronce' };
          podiumStrip.innerHTML = podium
            .map(
              (p) =>
                `<span class="podium-badge">${icons[p.medal]} · <strong>${escapeHtml(p.playerName)}</strong> (${(
                  p.responseMs / 1000
                ).toFixed(1)}s)</span>`
            )
            .join('');
        }
        if (q.explanation) {
          explanationStrip.textContent = `💡 ${q.explanation}`;
          explanationStrip.classList.remove('hidden');
        } else {
          explanationStrip.classList.add('hidden');
        }
      } else {
        revealBanner.classList.add('hidden');
      }
      return;
    }

    if (state.phase === 'finished') {
      const ranked = [...state.players].sort((a, b) => b.points - a.points || b.correctCount - a.correctCount);
      const top3 = ranked.slice(0, 3);
      const medals = ['🥇', '🥈', '🥉'];
      const cardsEl = document.getElementById('final-podium-cards');

      if (top3.length === 0) {
        cardsEl.innerHTML = '<div class="podium-card">No hubo participantes en esta partida.</div>';
      } else {
        cardsEl.innerHTML = top3
          .map((p, idx) => {
            const plant = window.GardenPlants.PLANT_CATALOG[p.plantType] || {};
            return `
              <div class="podium-card rank-${idx + 1}">
                <div class="podium-rank-emoji">${medals[idx]}</div>
                <div>
                  <div class="podium-card-name">${escapeHtml(p.name)}</div>
                  <div class="podium-card-meta">${plant.emoji || '🌱'} ${p.heightCm} cm · ${p.correctCount}/${state.totalQuestions} aciertos</div>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }
  }

  function renderGardenPots(state) {
    const visiblePlayers = state.players.slice(0, state.maxPots);
    const htmlParts = [];

    for (let displaySlot = 0; displaySlot < state.maxPots; displaySlot++) {
      const player = visiblePlayers[displaySlot];
      if (!player) {
        htmlParts.push(`
          <div class="pot-slot is-empty" data-slot="${displaySlot}">
            <div class="empty-silhouette">Puesto ${displaySlot + 1}</div>
          </div>
        `);
        continue;
      }

      const isReveal = state.phase === 'reveal';
      const showCan = isReveal && revealStage === 'cans' && player.lastMedal;
      const showCloud = isReveal && revealStage === 'clouds' && player.lastCorrect && !player.lastMedal;
      const showDelta = isReveal && revealStage === 'settled';
      const grew = isReveal && player.lastCorrect && (revealStage === 'clouds' || revealStage === 'settled');
      const missed = showDelta && player.lastCorrect === false;

      let mood = 'idle';
      if (state.phase === 'question' && player.hasAnswered) mood = 'thinking';
      else if (grew) mood = 'happy';
      else if (missed) mood = 'miss';
      else if (player.isLeader && state.phase === 'finished') mood = 'leader';

      const slotClasses = ['pot-slot'];
      if (!player.connected) slotClasses.push('is-offline');
      if (grew && revealStage === 'clouds') slotClasses.push('just-grew');
      if (missed) slotClasses.push('just-missed');

      const svgHtml = window.GardenPlants.renderPlantPotSVG({
        plantType: player.plantType,
        potColor: player.potColor,
        stage: player.stage,
        heightPct: player.heightPct,
        mood,
        isLeader: player.isLeader,
        lastMedal: player.lastMedal
      });

      const canHtml = showCan
        ? `<div class="watering-can-overlay">${window.GardenPlants.renderWateringCanSVG(player.lastMedal)}</div>`
        : '';
      const cloudHtml = showCloud
        ? `<div class="watering-cloud-overlay" style="--cloud-delay:${Math.min(displaySlot * 0.1, 1.4)}s" aria-hidden="true">
            <svg viewBox="0 0 84 64" class="watering-cloud-svg">
              <path d="M22 38c-8 0-13-5-13-12s5-12 13-12c3-8 10-12 18-12 10 0 18 7 20 16 8-2 15 4 15 12 0 7-5 12-13 12H22Z" fill="#ffffff" stroke="#7ab7c8" stroke-width="2"/>
              <path class="cloud-drop drop-one" d="M27 44c-2 4-4 7-4 9a4 4 0 0 0 8 0c0-2-2-5-4-9Z" fill="#38bdf8"/>
              <path class="cloud-drop drop-two" d="M43 44c-2 4-4 7-4 9a4 4 0 0 0 8 0c0-2-2-5-4-9Z" fill="#0ea5e9"/>
              <path class="cloud-drop drop-three" d="M59 44c-2 4-4 7-4 9a4 4 0 0 0 8 0c0-2-2-5-4-9Z" fill="#38bdf8"/>
            </svg>
          </div>`
        : '';

      const deltaHtml = showDelta
        ? player.lastCorrect
          ? `<div class="delta-pill gain">+${player.lastGrowthCm} cm</div>`
          : `<div class="delta-pill miss">No crece</div>`
        : '';

      const answeredHtml =
        state.phase === 'question' && player.hasAnswered ? `<div class="answered-badge" title="Respondido">✓</div>` : '';

      const plantMeta = window.GardenPlants.PLANT_CATALOG[player.plantType] || { emoji: '🌱' };
      const kickHtml =
        state.phase === 'lobby'
          ? `<button class="kick-btn" data-kick-id="${player.id}" title="Quitar maceta">×</button>`
          : '';

      htmlParts.push(`
        <div class="${slotClasses.join(' ')}" data-slot="${displaySlot}">
          ${canHtml}
          ${cloudHtml}
          ${deltaHtml}
          ${answeredHtml}
          <div class="pot-visual-wrap">${svgHtml}</div>
          <div class="pot-label-box">
            ${kickHtml}
            <div class="pot-name" title="${escapeHtml(player.name)}">${escapeHtml(player.name)}</div>
            <div class="pot-stats">
              <span>${plantMeta.emoji}</span>
              <span>${player.heightCm} cm</span>
            </div>
          </div>
        </div>
      `);
    }

    potsGrid.innerHTML = htmlParts.join('');
  }

  function renderQuestionsModalList(state) {
    modalQCount.textContent = state.totalQuestions;
    modalQSource.textContent = state.questionSourceName;

    questionsPreviewList.innerHTML = (state.questionsPreview || [])
      .map((q) => {
        const optsHtml = q.options
          .map((opt, idx) => `<span class="q-preview-opt ${idx === q.correctIndex ? 'is-right' : ''}">${escapeHtml(opt)}</span>`)
          .join('');
        return `
          <div class="q-preview-item">
            <div class="q-preview-top">
              <span>#${q.index}</span>
              <span class="q-preview-type">${q.type === 'vf' ? 'Verdadero/Falso' : 'Test'}</span>
              <span>${escapeHtml(q.question)}</span>
            </div>
            <div class="q-preview-opts">${optsHtml}</div>
          </div>
        `;
      })
      .join('');
  }

  async function handleFileUpload(file) {
    if (!file || !roomCode || !hostSecret) return;
    uploadFeedback.className = 'upload-feedback';
    uploadFeedback.textContent = 'Leyendo archivo...';
    uploadFeedback.classList.remove('hidden');

    try {
      const arrayBuf = await file.arrayBuffer();
      const base64 = arrayBufferToBase64(arrayBuf);
      const res = await fetch(`/api/rooms/${roomCode}/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${teacherSessionToken}`
        },
        body: JSON.stringify({
          hostSecret,
          filename: file.name,
          dataBase64: base64
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al cargar preguntas.');
      }
      uploadFeedback.className = 'upload-feedback ok';
      uploadFeedback.textContent = `✅ ¡Cargadas ${data.count} preguntas desde "${data.sourceName}"!`;
    } catch (err) {
      uploadFeedback.className = 'upload-feedback error';
      uploadFeedback.textContent = `❌ ${err.message}`;
    } finally {
      fileUploadInput.value = '';
    }
  }

  function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Event Listeners
  socket.on('connect', () => {
    initRoom(false);
  });

  socket.on('connect_error', (error) => {
    if (error && error.message === 'teacher_session_expired') {
      teacherSessionToken = '';
      sessionStorage.removeItem(TEACHER_SESSION_KEY);
      teacherAccessGate.classList.remove('hidden');
      teacherAccessError.textContent = 'La sesión caducó. Introduce de nuevo el código.';
      teacherAccessError.classList.remove('hidden');
      socket.disconnect();
    }
  });

  socket.on('host:state', (state) => {
    handleStateUpdate(state);
  });

  btnStartGame.addEventListener('click', () => {
    socket.emit('host:start_game', { code: roomCode, hostSecret });
  });

  btnCloseQuestion.addEventListener('click', () => {
    socket.emit('host:close_question', { code: roomCode, hostSecret });
  });

  btnNextQuestion.addEventListener('click', () => {
    socket.emit('host:next_question', { code: roomCode, hostSecret });
  });

  btnPlayAgain.addEventListener('click', () => {
    socket.emit('host:reset_game', { code: roomCode, hostSecret });
  });

  document.getElementById('btn-new-room').addEventListener('click', () => {
    initRoom(true);
  });

  document.getElementById('btn-copy-url').addEventListener('click', async () => {
    if (!currentQrData || !currentQrData.joinUrl) return;
    try {
      await navigator.clipboard.writeText(currentQrData.joinUrl);
      const btn = document.getElementById('btn-copy-url');
      btn.textContent = '¡Copiado!';
      setTimeout(() => (btn.textContent = 'Copiar'), 1500);
    } catch (_e) {}
  });

  potsGrid.addEventListener('click', (e) => {
    const kickBtn = e.target.closest('[data-kick-id]');
    if (!kickBtn) return;
    const playerId = kickBtn.getAttribute('data-kick-id');
    socket.emit('host:kick_player', { code: roomCode, hostSecret, playerId });
  });

  teacherAccessForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    teacherAccessError.classList.add('hidden');
    teacherAccessSubmit.disabled = true;
    teacherAccessSubmit.textContent = 'Comprobando…';
    try {
      const response = await fetch('/api/teacher/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: teacherAccessCode.value })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo validar el código.');
      teacherSessionToken = result.teacherSessionToken;
      sessionStorage.setItem(TEACHER_SESSION_KEY, teacherSessionToken);
      teacherAccessCode.value = '';
      teacherAccessGate.classList.add('hidden');
      socket.auth = { teacherSessionToken };
      socket.connect();
    } catch (error) {
      teacherAccessError.textContent = error.message || 'No se pudo validar el código.';
      teacherAccessError.classList.remove('hidden');
      teacherAccessCode.focus();
    } finally {
      teacherAccessSubmit.disabled = false;
      teacherAccessSubmit.textContent = 'Entrar';
    }
  });

  if (teacherSessionToken) {
    teacherAccessGate.classList.add('hidden');
    socket.auth = { teacherSessionToken };
    socket.connect();
  } else {
    teacherAccessGate.classList.remove('hidden');
    teacherAccessCode.focus();
  }

  // Modals
  const openQuestionsModal = () => {
    uploadFeedback.classList.add('hidden');
    questionsModal.classList.remove('hidden');
  };
  document.getElementById('btn-open-questions').addEventListener('click', openQuestionsModal);
  document.getElementById('btn-lobby-questions').addEventListener('click', openQuestionsModal);
  document.getElementById('btn-finished-questions').addEventListener('click', openQuestionsModal);
  document.getElementById('btn-close-modal').addEventListener('click', () => questionsModal.classList.add('hidden'));
  questionsModal.addEventListener('click', (e) => {
    if (e.target === questionsModal) questionsModal.classList.add('hidden');
  });

  document.getElementById('btn-show-qr').addEventListener('click', () => qrModal.classList.remove('hidden'));
  document.getElementById('btn-close-qr-modal').addEventListener('click', () => qrModal.classList.add('hidden'));
  qrModal.addEventListener('click', (e) => {
    if (e.target === qrModal) qrModal.classList.add('hidden');
  });

  fileUploadInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileUpload(e.target.files[0]);
    }
  });

  uploadDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadDropzone.classList.add('is-dragover');
  });
  uploadDropzone.addEventListener('dragleave', () => {
    uploadDropzone.classList.remove('is-dragover');
  });
  uploadDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadDropzone.classList.remove('is-dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  });

  document.getElementById('btn-reset-default-questions').addEventListener('click', async () => {
    if (!roomCode || !hostSecret) return;
    const res = await fetch(`/api/rooms/${roomCode}/questions/reset`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherSessionToken}`
      },
      body: JSON.stringify({ hostSecret })
    });
    if (res.ok) {
      uploadFeedback.className = 'upload-feedback ok';
      uploadFeedback.textContent = '♻️ Preguntas de ejemplo restauradas.';
      uploadFeedback.classList.remove('hidden');
    }
  });
})();
