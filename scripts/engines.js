// Offline Web Audio SFX (zero external audio files)
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let _ctx = null;
function playTone(freq = 520, duration = 0.12, type = 'sine', gainVal = 0.12) {
  try {
    if (!AudioCtx) return;
    if (!_ctx) _ctx = new AudioCtx();
    const osc = _ctx.createOscillator();
    const gain = _ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, _ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, _ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, _ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(_ctx.destination);
    osc.start();
    osc.stop(_ctx.currentTime + duration);
  } catch (_) {}
}

export function playSuccess() {
  playTone(523, 0.1, 'triangle');
  setTimeout(() => playTone(659, 0.1, 'triangle'), 90);
  setTimeout(() => playTone(784, 0.22, 'triangle'), 180);
}

export function playFail() {
  playTone(260, 0.15, 'sawtooth', 0.08);
  setTimeout(() => playTone(190, 0.25, 'sawtooth', 0.08), 140);
}

export function playTick() {
  playTone(880, 0.03, 'sine', 0.05);
}

// LocalStorage state helper per game
function loadGameState(sku, defaults) {
  try {
    const raw = localStorage.getItem(`edg_offline_${sku}`);
    return raw ? { ...defaults, ...JSON.parse(raw) } : { ...defaults };
  } catch (_) {
    return { ...defaults };
  }
}

function saveGameState(sku, state) {
  try {
    localStorage.setItem(`edg_offline_${sku}`, JSON.stringify(state));
  } catch (_) {}
}

// 1. Timer Engine (G26)
function mountTimer(root, game) {
  let remaining = 60;
  let total = 60;
  let timerId = null;

  root.innerHTML = `
    <div class="edg-play-stage edg-play-stage--center">
      <div class="edg-timer-display" id="edg-timer-val">01:00</div>
      <div class="edg-timer-bar"><div class="edg-timer-bar__fill" id="edg-timer-fill" style="width:100%"></div></div>
      <div class="edg-play-controls">
        <button type="button" class="edg-clp-btn edg-clp-btn--navy" data-preset="30">30 giây</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--navy" data-preset="60">1 phút</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--navy" data-preset="180">3 phút</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--navy" data-preset="300">5 phút</button>
      </div>
      <div class="edg-play-controls">
        <button type="button" class="edg-clp-btn edg-clp-btn--primary" id="edg-timer-start">▶ Bắt đầu</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--detail" id="edg-timer-pause">⏸ Tạm dừng</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--detail" id="edg-timer-reset">↺ Đặt lại</button>
      </div>
    </div>
  `;

  const valEl = root.querySelector('#edg-timer-val');
  const fillEl = root.querySelector('#edg-timer-fill');
  const render = () => {
    const m = String(Math.floor(remaining / 60)).padStart(2, '0');
    const s = String(remaining % 60).padStart(2, '0');
    valEl.textContent = `${m}:${s}`;
    fillEl.style.width = `${total > 0 ? (remaining / total) * 100 : 0}%`;
  };
  const stop = () => {
    if (timerId) clearInterval(timerId);
    timerId = null;
  };

  root.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stop();
      total = remaining = Number(btn.dataset.preset);
      render();
    });
  });

  root.querySelector('#edg-timer-start').addEventListener('click', () => {
    if (timerId || remaining <= 0) return;
    timerId = setInterval(() => {
      remaining -= 1;
      render();
      if (remaining <= 5 && remaining > 0) playTick();
      if (remaining <= 0) {
        stop();
        playSuccess();
      }
    }, 1000);
  });

  root.querySelector('#edg-timer-pause').addEventListener('click', stop);
  root.querySelector('#edg-timer-reset').addEventListener('click', () => {
    stop();
    remaining = total;
    render();
  });

  return stop;
}

// 2. Lucky Wheel Engine (G1, G3, G7, G17)
function mountWheel(root, game) {
  const defaultItems = game.items || ['An', 'Bình', 'Chi', 'Dũng', 'Hà', 'Khánh', 'Linh', 'Minh'];
  let state = loadGameState(game.sku, { items: defaultItems });
  let angle = 0;
  let spinning = false;
  const palette = ['#ff7a00', '#2563eb', '#16a34a', '#9333ea', '#e11d48', '#0891b2', '#ca8a04', '#4f46e5'];

  root.innerHTML = `
    <div class="edg-play-split">
      <div class="edg-play-stage edg-play-stage--center">
        <div class="edg-wheel-wrap">
          <div class="edg-wheel-pointer">▼</div>
          <canvas id="edg-wheel-canvas" width="380" height="380"></canvas>
        </div>
        <div class="edg-play-result" id="edg-wheel-result">Bấm "Quay ngay" để bắt đầu!</div>
        <button type="button" class="edg-clp-btn edg-clp-btn--primary" id="edg-wheel-spin">🎡 Quay ngay</button>
      </div>
      <div class="edg-play-sidebar">
        <h4>Danh sách ô quay (mỗi dòng 1 mục)</h4>
        <textarea id="edg-wheel-items" rows="10">${state.items.join('\n')}</textarea>
        <button type="button" class="edg-clp-btn edg-clp-btn--navy edg-clp-btn--block" id="edg-wheel-save">💾 Lưu danh sách</button>
      </div>
    </div>
  `;

  const canvas = root.querySelector('#edg-wheel-canvas');
  const ctx = canvas.getContext('2d');
  const resultEl = root.querySelector('#edg-wheel-result');

  function drawWheel() {
    const items = state.items.length ? state.items : ['Trống'];
    const slice = (Math.PI * 2) / items.length;
    const cx = 190;
    const cy = 190;
    const r = 178;
    ctx.clearRect(0, 0, 380, 380);
    items.forEach((label, i) => {
      const start = angle + i * slice;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + slice);
      ctx.fillStyle = palette[i % palette.length];
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + slice / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(label.slice(0, 18), r - 14, 5);
      ctx.restore();
    });
  }

  drawWheel();

  root.querySelector('#edg-wheel-spin').addEventListener('click', () => {
    if (spinning || !state.items.length) return;
    spinning = true;
    const extra = Math.random() * Math.PI * 2 + Math.PI * 10;
    const startAngle = angle;
    const target = startAngle + extra;
    const startTime = performance.now();
    const duration = 3400;

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      angle = startAngle + (target - startAngle) * ease;
      drawWheel();
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        spinning = false;
        const slice = (Math.PI * 2) / state.items.length;
        const norm = (((-Math.PI / 2 - angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(norm / slice) % state.items.length;
        resultEl.textContent = `🎉 Kết quả: ${state.items[idx]}`;
        playSuccess();
      }
    }
    requestAnimationFrame(step);
  });

  root.querySelector('#edg-wheel-save').addEventListener('click', () => {
    const lines = root.querySelector('#edg-wheel-items').value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (lines.length) {
      state.items = lines;
      saveGameState(game.sku, state);
      drawWheel();
      resultEl.textContent = `Đã lưu ${lines.length} mục!`;
    }
  });
}

// 3. Race Engine (G4, G6, G15, G27)
function mountRace(root, game) {
  const icon = game.sku === 'G4' ? '🦆' : game.sku === 'G27' ? '🦌' : game.sku === 'G15' ? '🚀' : '🏃';
  const defaultRacers = game.items || ['Đội Đỏ', 'Đội Xanh', 'Đội Vàng', 'Đội Tím'];
  let state = loadGameState(game.sku, { racers: defaultRacers });
  let progress = state.racers.map(() => 0);
  let rafId = null;

  root.innerHTML = `
    <div class="edg-play-stage">
      <div class="edg-race-track" id="edg-race-track"></div>
      <div class="edg-play-result" id="edg-race-result">Bấm "Xuất phát" để bắt đầu cuộc đua!</div>
      <div class="edg-play-controls">
        <button type="button" class="edg-clp-btn edg-clp-btn--primary" id="edg-race-start">🏁 Xuất phát</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--detail" id="edg-race-reset">↺ Đua lại</button>
      </div>
    </div>
  `;

  const trackEl = root.querySelector('#edg-race-track');
  const resultEl = root.querySelector('#edg-race-result');
  const colors = ['#ef4444', '#2563eb', '#eab308', '#9333ea', '#16a34a', '#ec4899'];

  function renderTrack() {
    trackEl.innerHTML = state.racers
      .map(
        (name, i) => `
      <div class="edg-race-lane">
        <span class="edg-race-label">${name}</span>
        <div class="edg-race-bar">
          <div class="edg-race-runner" style="left:calc(${Math.min(progress[i], 92)}% ); background:${colors[i % colors.length]}">
            ${icon}
          </div>
        </div>
      </div>
    `
      )
      .join('');
  }

  renderTrack();

  root.querySelector('#edg-race-start').addEventListener('click', () => {
    if (rafId) return;
    progress = state.racers.map(() => 0);
    resultEl.textContent = 'Đang đua...';
    function tick() {
      let winner = -1;
      for (let i = 0; i < progress.length; i++) {
        progress[i] += Math.random() * 1.45 + 0.2;
        if (progress[i] >= 92 && winner === -1) winner = i;
      }
      renderTrack();
      if (winner !== -1) {
        rafId = null;
        resultEl.textContent = `🏆 Chiến thắng: ${state.racers[winner]}!`;
        playSuccess();
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }
    rafId = requestAnimationFrame(tick);
  });

  root.querySelector('#edg-race-reset').addEventListener('click', () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    progress = state.racers.map(() => 0);
    resultEl.textContent = 'Sẵn sàng xuất phát!';
    renderTrack();
  });

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
  };
}

// 4. Quiz / Millionaire / Tug-of-War / Math Engine
function mountQuiz(root, game) {
  const defaultQuestions = game.questions || [
    { q: 'Thủ đô của Việt Nam là gì?', options: ['Hà Nội', 'TP.HCM', 'Đà Nẵng', 'Huế'], answer: 0 },
    { q: '12 × 8 bằng bao nhiêu?', options: ['84', '96', '108', '88'], answer: 1 },
    { q: 'Hành tinh nào gần Mặt Trời nhất?', options: ['Sao Kim', 'Trái Đất', 'Sao Thủy', 'Sao Hỏa'], answer: 2 },
    { q: 'Từ nào viết đúng chính tả?', options: ['Dành giật', 'Giành dật', 'Rành giật', 'Dành dật'], answer: 0 },
  ];
  let idx = 0;
  let score = 0;
  let teamA = 50;

  const isTug = game.sku === 'G14';

  function renderQ() {
    if (idx >= defaultQuestions.length) {
      root.innerHTML = `
        <div class="edg-play-stage edg-play-stage--center">
          <h2>🎉 Hoàn thành!</h2>
          <p class="edg-play-result">Điểm của bạn: <strong>${score} / ${defaultQuestions.length}</strong></p>
          <button type="button" class="edg-clp-btn edg-clp-btn--primary" id="edg-quiz-restart">↺ Chơi lại</button>
        </div>
      `;
      root.querySelector('#edg-quiz-restart').addEventListener('click', () => {
        idx = 0;
        score = 0;
        teamA = 50;
        renderQ();
      });
      return;
    }

    const item = defaultQuestions[idx];
    root.innerHTML = `
      <div class="edg-play-stage">
        <div class="edg-quiz-meta">
          <span>Câu ${idx + 1} / ${defaultQuestions.length}</span>
          <span>Điểm: <strong>${score}</strong></span>
        </div>
        ${
          isTug
            ? `<div class="edg-tug-bar"><div class="edg-tug-a" style="width:${teamA}%">Đội A (${teamA}%)</div><div class="edg-tug-b">Đội B</div></div>`
            : ''
        }
        <h3 class="edg-quiz-q">${item.q}</h3>
        <div class="edg-quiz-options">
          ${item.options
            .map(
              (opt, i) => `
            <button type="button" class="edg-quiz-opt" data-opt="${i}">
              <strong>${String.fromCharCode(65 + i)}.</strong> ${opt}
            </button>
          `
            )
            .join('')}
        </div>
        <div class="edg-play-result" id="edg-quiz-feedback">Chọn một đáp án!</div>
      </div>
    `;

    root.querySelectorAll('[data-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = Number(btn.dataset.opt);
        const fb = root.querySelector('#edg-quiz-feedback');
        root.querySelectorAll('[data-opt]').forEach((b) => (b.disabled = true));
        if (chosen === item.answer) {
          btn.classList.add('is-correct');
          score += 1;
          teamA = Math.min(90, teamA + 15);
          fb.textContent = '✅ Chính xác!';
          playSuccess();
        } else {
          btn.classList.add('is-wrong');
          root.querySelector(`[data-opt="${item.answer}"]`)?.classList.add('is-correct');
          teamA = Math.max(10, teamA - 15);
          fb.textContent = `❌ Chưa đúng! Đáp án đúng là ${String.fromCharCode(65 + item.answer)}.`;
          playFail();
        }
        setTimeout(() => {
          idx += 1;
          renderQ();
        }, 1200);
      });
    });
  }

  renderQ();
}

// 5. Mystery Box / Memory / Word Scramble Engine (G11, G12, G16, G18, G21)
function mountInteractiveCards(root, game) {
  if (game.sku === 'G11') {
    // Memory match
    const icons = ['🍎', '🚀', '🐶', '🌟', '🎵', '📚'];
    let deck = [...icons, ...icons].sort(() => Math.random() - 0.5);
    let flipped = [];
    let matched = new Set();

    root.innerHTML = `
      <div class="edg-play-stage edg-play-stage--center">
        <div class="edg-memory-grid" id="edg-mem-grid"></div>
        <div class="edg-play-result" id="edg-mem-res">Tìm tất cả 6 cặp hình giống nhau!</div>
      </div>
    `;
    const grid = root.querySelector('#edg-mem-grid');
    const res = root.querySelector('#edg-mem-res');

    function draw() {
      grid.innerHTML = deck
        .map((sym, i) => {
          const open = flipped.includes(i) || matched.has(i);
          return `<button type="button" class="edg-mem-card ${open ? 'is-open' : ''}" data-idx="${i}">${open ? sym : '❓'}</button>`;
        })
        .join('');
      grid.querySelectorAll('[data-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.idx);
          if (flipped.length >= 2 || flipped.includes(i) || matched.has(i)) return;
          flipped.push(i);
          playTick();
          draw();
          if (flipped.length === 2) {
            const [a, b] = flipped;
            if (deck[a] === deck[b]) {
              matched.add(a);
              matched.add(b);
              flipped = [];
              playSuccess();
              draw();
              if (matched.size === deck.length) res.textContent = '🎉 Xuất sắc! Bạn đã mở hết toàn bộ cặp thẻ!';
            } else {
              setTimeout(() => {
                flipped = [];
                draw();
              }, 700);
            }
          }
        });
      });
    }
    draw();
    return;
  }

  if (game.sku === 'G21') {
    // Word scramble
    const words = ['Học', 'tập', 'vui', 'vẻ', 'mỗi', 'ngày'];
    let pool = [...words].sort(() => Math.random() - 0.5);
    let chosen = [];
    root.innerHTML = `
      <div class="edg-play-stage edg-play-stage--center">
        <p>Ghép các từ sau thành câu hoàn chỉnh:</p>
        <div class="edg-word-answer" id="edg-word-ans"></div>
        <div class="edg-word-pool" id="edg-word-pool"></div>
        <div class="edg-play-result" id="edg-word-res">Chọn từng từ theo đúng thứ tự!</div>
        <button type="button" class="edg-clp-btn edg-clp-btn--detail" id="edg-word-reset">↺ Làm lại</button>
      </div>
    `;
    const ansEl = root.querySelector('#edg-word-ans');
    const poolEl = root.querySelector('#edg-word-pool');
    const resEl = root.querySelector('#edg-word-res');

    function renderWords() {
      ansEl.innerHTML = chosen.map((w) => `<span class="edg-word-chip">${w}</span>`).join('') || '<em>...</em>';
      poolEl.innerHTML = pool
        .map((w, i) => `<button type="button" class="edg-clp-tag-pill" data-w="${i}">${w}</button>`)
        .join('');
      poolEl.querySelectorAll('[data-w]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.w);
          chosen.push(pool.splice(idx, 1)[0]);
          playTick();
          renderWords();
          if (pool.length === 0) {
            if (chosen.join(' ') === words.join(' ')) {
              resEl.textContent = '🎉 Chính xác: "Học tập vui vẻ mỗi ngày"!';
              playSuccess();
            } else {
              resEl.textContent = '❌ Thứ tự chưa đúng, thử lại nhé!';
              playFail();
            }
          }
        });
      });
    }
    renderWords();
    root.querySelector('#edg-word-reset').addEventListener('click', () => {
      pool = [...words].sort(() => Math.random() - 0.5);
      chosen = [];
      resEl.textContent = 'Chọn từng từ theo đúng thứ tự!';
      renderWords();
    });
    return;
  }

  // Mystery Boxes (G12, G16, G18)
  const rewards = ['+10 điểm ⭐', '+20 điểm 🏆', 'Trả lời 1 câu hỏi ❓', 'Mất lượt 😅', 'Nhân đôi điểm 🔥', '+15 điểm 🎁'];
  const boxes = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    reward: rewards[i % rewards.length],
    opened: false,
  })).sort(() => Math.random() - 0.5);

  root.innerHTML = `
    <div class="edg-play-stage edg-play-stage--center">
      <div class="edg-box-grid" id="edg-box-grid"></div>
      <div class="edg-play-result" id="edg-box-res">Chọn một hộp quà bất kỳ để mở!</div>
    </div>
  `;
  const grid = root.querySelector('#edg-box-grid');
  const res = root.querySelector('#edg-box-res');

  function drawBoxes() {
    grid.innerHTML = boxes
      .map(
        (b, i) => `
      <button type="button" class="edg-gift-box ${b.opened ? 'is-open' : ''}" data-box="${i}">
        ${b.opened ? b.reward : `🎁 Hộp ${i + 1}`}
      </button>
    `
      )
      .join('');
    grid.querySelectorAll('[data-box]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = boxes[Number(btn.dataset.box)];
        if (b.opened) return;
        b.opened = true;
        playSuccess();
        res.textContent = `Bạn mở được: ${b.reward}`;
        drawBoxes();
      });
    });
  }
  drawBoxes();
}

// 6. Classroom Action / Reflex Engine (G23, G24)
function mountActionGame(root, game) {
  let tension = 0;
  let over = false;
  const limit = 100;

  root.innerHTML = `
    <div class="edg-play-stage edg-play-stage--center">
      <div class="edg-action-emoji" id="edg-act-emoji">${game.sku === 'G23' ? '🐶💤' : '🙈🐐'}</div>
      <div class="edg-timer-bar"><div class="edg-timer-bar__fill" id="edg-act-fill" style="width:0%"></div></div>
      <div class="edg-play-result" id="edg-act-res">Bấm nút bên dưới sau mỗi lượt trả lời!</div>
      <div class="edg-play-controls">
        <button type="button" class="edg-clp-btn edg-clp-btn--primary" id="edg-act-step">⚡ Tiếp tục lượt</button>
        <button type="button" class="edg-clp-btn edg-clp-btn--detail" id="edg-act-reset">↺ Chơi lại</button>
      </div>
    </div>
  `;

  const emoji = root.querySelector('#edg-act-emoji');
  const fill = root.querySelector('#edg-act-fill');
  const res = root.querySelector('#edg-act-res');

  root.querySelector('#edg-act-step').addEventListener('click', () => {
    if (over) return;
    tension = Math.min(limit, tension + Math.floor(Math.random() * 28) + 10);
    fill.style.width = `${tension}%`;
    if (tension >= limit) {
      over = true;
      emoji.textContent = game.sku === 'G23' ? '🐶💢 GÂU!' : '🎉 BẮT ĐƯỢC DÊ!';
      res.textContent = game.sku === 'G23' ? 'LuLu tỉnh dậy rồi! Người chơi lượt này thực hiện thử thách!' : 'Tuyệt vời! Đã tìm thấy mục tiêu!';
      playFail();
    } else {
      playTick();
      res.textContent = `An toàn! Mức cảnh báo: ${tension}%`;
    }
  });

  root.querySelector('#edg-act-reset').addEventListener('click', () => {
    over = false;
    tension = 0;
    fill.style.width = '0%';
    emoji.textContent = game.sku === 'G23' ? '🐶💤' : '🙈🐐';
    res.textContent = 'Bấm nút bên dưới sau mỗi lượt trả lời!';
  });
}

export function launchOfflineGame(root, game) {
  if (game.sku === 'G26') return mountTimer(root, game);
  if (['G1', 'G3', 'G7', 'G17'].includes(game.sku)) return mountWheel(root, game);
  if (['G4', 'G6', 'G15', 'G27'].includes(game.sku)) return mountRace(root, game);
  if (['G11', 'G12', 'G16', 'G18', 'G21'].includes(game.sku)) return mountInteractiveCards(root, game);
  if (['G23', 'G24'].includes(game.sku)) return mountActionGame(root, game);
  return mountQuiz(root, game);
}
