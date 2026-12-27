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

// 7. Upper-Body Skeleton Pose Quiz Engine (G22 - Vũ Điệu Tri Thức)
// Matches original gesture-engine.js: 6 upper-body landmarks (11,13,15,12,14,16),
// shoulder-normalized similarity + arm-direction rules + 16 poses + Hold(1000ms) + Neutral release.
const ARM_VECTORS = {
  up: { e: [0, 0.55], w: [0, -0.75] },
  in: { e: [0, 0.55], w: [0.75, 0] },
  'diagonal-up': { e: [0, 0.55], w: [0.55, -0.55] },
  'diagonal-down': { e: [0, 0.55], w: [0.55, 0.55] },
};
const POSE_IMAGES = {"U01": "data:image/webp;base64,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", "U02": "data:image/webp;base64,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", "U03": "data:image/webp;base64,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", "U04": "data:image/webp;base64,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", "U05": "data:image/webp;base64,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", "U06": "data:image/webp;base64,UklGRnwXAABXRUJQVlA4WAoAAAAQAAAAdwAAdwAAQUxQSEMLAAAB8EZb2/K22bZtx3GCZHYhXGbmNpyUXLvgOk6ZmTm5IClZZcYwp8x2ritWmMsMI6AyuRwwSjrp2H5YhvM4neu64U9ETAD+z7m91cZWu3arza22t9Xm//v2ts6KW/FaDevraztdX1+XrE/Om5+sT/67dn6yPpmsT86bX/fq5MmTJ9cl65PJZH1yxhtzXnk2WVfb7fNqf2KAHvPKKy67Eh2egqPy9kWoM+jaoefZz86zY3aHefbsV/osrp2/6yOLVq24WkxYvHLRohVvHTQlf1eSfGfhooULFy5ayM/87xoX7m/H7W4usl+ki9BNbCQEAJimacZFmh8G5M/kAeN5we6bL+D6gcN3POaT9Q6ZZRePgEQ3x/C8DoCUaG8h57OyYuj4tWWIjcr8E72BE9om4e4F+b2Gvb+eDdtKQ0pDzh848Yy7pIVu1yanYeOU6uqqyqLyW5YsuwLmhXjhkvyqn8eNpscXK06qQOnxGL8rNNULuIbtT7p9Ctpfe9/lN71JRfpUJJmYMPqSQ2DkMoQhZc9g4epauk6Lmt4LAMprX5lIko5yHZKe4zjcNP2xfUyZQyBsnUy8wAzdYAYM9P1qQxNJz3F8dtYhfxweQ5GdL03Ati27JxBW4QNOm6Ncztlz7egGkp7nscvKI52TZ2//53Ev3dTkNDdmby80ImfiTDrsZBAodq8i3d5Vt71595KpJDNrdhUieqOCtP9UE6l85TPU3wpOM8f2w328dhmnbyN7gOqglaWt1DB4aerzT++D866/Pb+6+URISCkiZMSNM8hLio9yVXg5N6aW4p9PYf9SA+1FDkPoZwEY8mEFgEF0w/M8zyP57bal4v7BiJfsvQ8g2nU+hrlKA4ljqg/b9pCj9joXvemE114FHr/p16cCx+Iw8slSQ0BiWB+IjuKoZ0tohryQ/OuBYWfvdmFiIgM9SHr8aAWnMDHbb+ZgSMTxeTVkR6Y5Os3QYvgkaOUvM3e4eDK1DkiHiqTnHQ6JGBZXdAYSg6tDs7FQBQG5iXRdneh7dJXj0uUROVac1CmYCN/GMnrc/BPpMZqud3i3wDC1yKpHq1WGkQz8NIfmWFzRBdgaLGEbXzqP2WiQfG5bKRDH59VdMKDBu2TjAVdFI+AHs1/9+6FSQGJYH4jOCEwLTZg7bjl6h8M3OSoCSv2YV5K3ugoSXbbkywwNBmpbzTF0GAX+2A/387AchuhMDK+zKTwhhjw5gFlG0ufn1qUz+0Kgq5YcQ4ZngbGJfhCVeqBst26AiQsS4QkxYmcqRlN5f12H78sguwYTOgrs4kaFKsieOunHXhBdg2VrAHzEyLqcOJ7cJADDFl3QUYpztqGKiPIbTqj8LUOBSErcs0dkgiBVgWm8F6Y4pmYAhGYQKI0MHc6sbB0DEcM93AdSM8NYuld0Mpy547EwLTH696bvekHoZeKbQyLjsenHLWv2FjFcwTT7ayaNYT+VRMXlqpeG8sntDBsXq7Tqp1kMn/JBKl9FQHHczotOCJbtIm1cHKR93WwsJgNG0Vd/x8g1ZTwYtoWr2MoB+jlH8a2dXwk83RwOiBXsiAm/HQhplUzlaFNCc8u21k8oxjL6mnk8HSg8EG/4R9iFuPLLXaCdYeZj8lLjTe2oeIlV9vSB75GI7qE8Bgv1o08AD9HJ3pEoQ1w7E4m62heOxNW/+0o7lXlkr+TnQUCy8TTD1M3GB+QGGM/RpX788lC2d5p5D2z9FqedtTthgh+JP2N3+g5JJxgXhSRdrkYto5B5eBAdtuOt+sWQmr1RzZNVX/lKO584LoiOxLHYxJeBlXQ1U+Sl5pHsYLx+AERjtnFc3s5f0fV18T0qj6oavX7yVK47YOpnGNYg8hzEviAd13F0IB3F5iqYZfSY0/FuKjK1g8AuH3GaBVn7CUm6oSl3ZZJOfTVEARU7dLgXpHYyjoPJV3rH0afm9mvuoB9Whnm4txo4v9igH3Tg+9OLhNAN6PWR18IdEAdwG0aSDEJQLm+fm8Quq+vUh7Er2cmAA6CZIZakfqLDTMObsItKhny6sMzxSdVdAXkXDuT6PhPZwl7Ye5ybJT3XDYJMX81svE3S55ZDF+10Hje3/q7SiF+d8gOnW1yXGx7advmW7L+A4g+OEyYwkS0ZLjqdWzhAM1PeTbKp7migYNnnbC8A3Ek6XfIdh3wamEBmjz39pFf8fSFt47w2su7vh/7MNdsIvSBxbaJmFCAMgd41t9XUjMeRlcCVD1N1heTMcSg2H1JZ5hwECROVifEADk+YENDcAgBbArCR+6K25+uBS+l1yuO/TqpC+8fpM1h/UnV1KQRgALBNCQgB7S3bNpFTxuOx/CKUk/xj90+pOqWc3w4ZU9G/oWHMGLc5+3VfdGzaNgDDFoiuidPIk4GC+PlvLlceu+rwqSPfWPXJb/fJQts2EcvPlzl6QgMD6xcNrBgFFB0/8nv6XaEirzr+MEAAQBwARE+ReyNrEm+xe5VP8lxAAMAeNQkLoqewcMqC1zY5JB1HdQfpZoJ07UmQ2GnxWvLNEiGiZZi5DJQ3k6Tj+Ox+pdhcnV+Av7MxzT6IWIfSKFf0PMWQlcvv/2zd5YBN9KImUH4qANNAb+qZ4eAPggYcV5f5sERoZxidMZEh2ptFk1Wggee/PuAiNpoGztsG0jAkAGEYUpPOm/hyM0zcexxQREcD331nb1SVAzZyC+grzTc/tiSAYtu2rXjRRhpx7NpncepnKg0YcOMRKEg9gAIDO6378mLY2DWVugpWeDYWkqthGViQbXHuwYzUy9s703ZcTW0D+nkF581Cgcwj+VRhrNglb4cdXgzryB9hA8iSL13QB8PGkqRSShMGPBc5i+veIy8FmOZ9iIVnyIub264QBiTaSK7d1yKpfEWNFW80C8RlxUDx6/7hp9/v8rthMTM8GPglgISJSX6wpqoUGO0q6q3czQDeTtUX4Qwudql+2AdaGtbXh1uwMJsZ1sKOW3nUjWz94qvKF64djKK+U+lkf+gH+5kRkKEBFiCsPp9lmZoQx3zXZSS9oAIj3aew0nM2oRirRmlhxhDDsx6fBbD3WkZSBSSvId8ccDM51bCPTI3UAkAcL/FxxHHgN/Qj0d5n4PHDAVfdBds65ZchGkgx63kIHFKNuHnU93QZXYds41mACSBZqYGBVtoxAzBMXMA2Rltlfx6IfmsftT8+JTwh+33ltjgPWAUyb5TrMPrB0Fg5Kx8oCy+G75hO8w7EIakYfUViIJ/rZUuEbeCCGtJ78zBT3u/3BFTuVQMDViO89lVjfV4Hkz2j4s+HMvPOG9tChBYvxH70L5fmph7CW19wm0sO0AAYFgSONwJ0ewQyjov5w9reoUkMH00GLeoEO0m3B1Du6yXHjph3IATCjuEzuj7Jg4HZdKPnEgf8BCCG0G28G/hcW7XmzdeAJ+lFzec/cNh6aUFDIXds2Lj3jphAfmDioWybipJyeRU+LNkdY1KpXhAhATAtIN9a7vHzAXiFmQgFjn9L3w0NAB4m+2sgAGkUWiudRq4wbqmlGxnlBNejjgbi8oEg6KcBAANAkuQsADfSj4jyeA4Gfsr+KMB45WuCQ+a9mL7+1DGt5wM4h1RRUGQ5RjRybFxg8Fdkfw2E7J/6k7wMwIE169Z9h+PIIAIMBmPolrG1Q7BH6lfesHcMoRv4o41qS3qgjEngOfKP3sNaAl+3wEsdhmPT6jrkxVsZjIOOEtPZvgIG8vAiycYjT230M5q5QQ3ySN4HmUfyXsQ1AHBbInFHYldIGKhMJO7jMpRvodKLPqfl3XFHYhikWXNHYjgMLSx0Vf1wAQaNSmvGLPtDf7u9zBGzlx5AZs4DmjXzWGnEbdsAYNu20Q0AVlA4IBIMAADwMACdASp4AHgAPmEqkEYkIqGhKpbcQIAMCWIA0bQrUFyaLT/ot51p7y735v1j9lf908z7p0+ZX9oP0z92X0neUV1xnoq/rd6cnsv/uH6O+YgduvfL5dffsmanjz2dnP8J4gTx+jJ5uEz6UGyrvTPQF6RWet9n9Qz9a/+r2KP3U9gv9hj4j2LSeQZSvge+OiYXNfj14d3LrFiNilYFaTEOka6rLwgJ8NeG15ZmiviRquhFtwMUujO6LUB0wFTrAKTwskGx5nvDC7R/fzBLDV/UlupOapKKO0IGwMvw7iSr+tIOzQJD57x19OfwVN0NvoW+C8uRrQB7U6fA8YcvK/2tufe7+fkXHknge9wOuGYXS/Z/h7FAVY46kqYxNl08kp787NbTlaFRT9OKva0FuVeSnZ/0zCJ8Dhk2Kh0sZ7rnEn7qtz3juVK9jnknF5266qhV/xxoD8YaI+q7f67CydmQIroWYQCbHR8Qiwm8lXtmApmtolJrKAvq6uG6IcAYpAwWKtkYsTVfYcKqzpWQBtuAAPx+D8Xz//MsCX/QCqtVf8LJ/wTJ8m9JrfwTJ8m+mfS4qATFuHr/9UNZKoap6yVQ8531Gy/hDsPlq9ahiFE5woVPOJ5sIgh//V9/zOBPrifC0OAAJbYWVyT5l6RRBkuLIPOx+HqbiJEUMkNMKOTqrUZ1ZJiKdFX7tMqbQnVMEiHFUDcvFS1LXZY6s+zL07ojPhx2L92abowktd+24bdH0zKIjFjoy3CfZBIQxpF3gbLmw9/Hfzqn9l6k4930YWSU343/Xkli68y8wM6jhg3Nqj3KOhpZc/RFYZJAQ0DZFWDvWmdOFpuREwe9kfn2h+Sz+SX8Rw15U8MbvGKhhGkm0gTpeUTtJU3Upq1N3s5nQdglwM+llGw5Oz59bWVUptn42MoEPy/c2tdYrVzzCq4TXoZLaAkxfmDWVcWTfahX5IDZYXvly04WEhQAEbEy2Dv6+OvkRF46I1pIyBhJgL/5G2B1Ocf20ZGBS+48oesTZARBTQhlTT/2MBFGghTf/yTgBwvG1amKzlq4eaQGnPIvi5QlR/BwkQNheQJIUG+2NdwBjRBJEkHxM7et8l8OoR6SFVmhJGNT5dRZ9tg0lqSlZyA08Mum3X2AphQMafTb4F+8UjwW/PP3OUCbZhBzsNj/Mkhco/Y6mfa1CNMlhvFVfaT6pQgfSYGawYNCBFOxGcP6egjcSXn9gn38B8+o4hxEMeFONAJrhcvIesirdNUm8gtwlc1+xG+iouMAzt5MGxmYNv9pz+E4p75STcjS04rCaMYMrrt//FglcfxzlxxoKJe4Kh1yMf7t3ZTQOOFNRM+NbKOZZmB53qLS3YYymsbLp7O9GRoOL/d+bjEMKVZa5u1Zyc10I5y6Jvz1R8oRWYT4+WPGM87hL1GsGfFWtsswGFa/H4cZHigjJgMWylvc7T/Ru1tuCrZaLy7fTrvbHfXBl5XUJI3w8vIMvUN81z8XbhnfmcaovkVbJllrpqiQF6clyxtZZICHna5leGCc6Ufqi0qDL9bpvF9XvT4KVsldqQ3fx2Iitvp7n584XW1B6D7ueCX+qRdjG+dY+4V//8k4lIfYu3Rf4Nf/gxX0AX/dDuTeHOcU6lD9b3RHNT/M/JbHfn3V6jQtObqE6kEjTLwMORCRHEwhpBPtv2MAhU+WvjBlKz5Lo9jN8rQBJaCKkUQ0lAVHUXKc7Ag8SKQZd98RysjmuJB9I8/ry42JmAQUWNUz5uXnmXetrBDagbc0lutYSg8VLE19H1VO/YAWb8GMCMr6Hb9JXf64nv/S0kLqtfpmKl4rRPyOAO/rzSL6qATbr+e97mntXr3xEWyQ0ThOUEvWCHEjyijUTkN426gQVJBHVzYt+c7Fv7vQdfHZaWGR5B9cX/h+BJ98mBabG7bl+ahBgk1xf3/wYOI10+YMb/4CDXFnabcGp/bwWgYdJ0i+e266M7R21N3Qj2erM/BtKvl07Bj2gI0bpaeOnL8wRWwbShlGbkD0jEMY6AgUBjIrucuV7kNE7X3fklPzvF1Rt+3AUDxGy13gSDlqa3BWbJ3EuAE/nAlxWRzCxF2/Ssq0IRhOdjX//sSZ4xedvglcPCmYMlsFbcCU4AB/2rWwTDJYMweqCc4N9LbDCJUCWKU4UrL4XCmwPOCamn+L/uDG///2X+Is4lO6rLqOafBlPHT0XEtIXk27S7gVVhVmGsTEJGgB+UknMnzJpbkyoIAbaKZpNxbGJ70rA4PSf2K7Z+pB+hGBjRCPuLAwEZUJoZi/ahDXWdxXCvGapAarV1zPO+evXcd4H3lZ6GkkD31z+71ZDnFeseUxI5X9IHiWPf3TVzp9xHRErf7DsvWFPAngykjzJufRIFVLSf/GDpcgqJ/HYOf2cP5OH5U26UtFFY18fk5sh8j2cfQWWoAe926DCi0bGMGVT/IJ6hxtoVQDXvIaMrjX66Zf3IuDp8BhIMG12qNLeluI3BpXWc/k15lMJ0FzUExcuUx6xHvCpfUUrgtaJ6XECFADYkaBa2vQqGw+A9Bkf7yQHgf2EpFrndGb/OPyzdGQ8yetbQTanTPXmI+XhPrCfw5WwevOQhAj9pNrH2Mh/gSBpzkZ2OOF9Jeq7Qa6dQcIaCMd2HyYySPPOAbQmcyH8gBuIcjal3dMUNse/PY0LyDGAeVo6YAASf/7YUP/+AqL3iMPeacoUj35TeLh356gIh3YWgk17uUoiA95E/NcRjK/Ux+69LfhiZ+T2Vm9dgt1BgRgMApZ6BTxHsPlQMzZ8evr53Mm3NXC+6U6h2FH9zkGYzGXCT/L4+kVELwYaIfhwsxXRjrT5ap3RtBCNyxfRAC4ow5wR46AEJ1c9M8zOaP5qytNNrACquFPrIA+C7YpjwUc4uE7fYqywAKDQ7eeUC6QmDUNdi3gN6oR0m5jtVGnIazgD8mvy1smmMEo7ayZbSn/XOPzdpKv7NpQI3x4B+00PbCfNNH9OMQC7X1j2ZzzjKm2XtNJiXMx/GRe0aXrj5zUSO5HIbc4KP16b8PrF4DcGVZ8aCsFYOYTjcd7dVUFyx8+RMKg9ZPmCxXSZfmqsLNjKifClkvbjbJIbRaFDY2WC3uSPgnepND7GWRwI6SgyM4BkHLgsScC0fsrmztNsP+xhH/xiCNVSKc9pkkF+KHgJxYOuNsAJCa94+AbqNLIu4bkc6ZTZc5r3SEskV7MmrAq+ZEwFxJpLLDucLj1xStYQeW2sDaj6IPUboHmuAxWjmOrxtrTj29Xs3yWx/BlUvOenYE+rMZVve0hpXVGSYyU5fCsqE/+ZO7mgpZg9ua8m40a7yUFYgSJClEGM5DFyzvC7CbTX9zL4AqtNopQxO1ehu/VPNcFyV6XjO66Wn82zrF9y4w0se5y/f4gHJLupk79hhoaYFrkeueldgxv7dMgvYrnizFo1Z/fCKjX3MWxk+dQAeayh2G4O2+K5NXo5JV055s9mjsfrEObz01PEJYAndd9s4UGwe+xALTpHfPIskzJ3f9nKXRFAsSPUIvPeZp/NiojDujqVx8ZmkIWk1RthqI23XsL6Azo+ehTAyoAtD45iUCdgyLCMWlS+2p6WdwnFe/kawd0I64vPKy2k+MUUMbXMps4u6k/dfdjGFKdFIZUwgPBu/K6sIv/zafpKuNRbiOKehZjx2iqYwOP9Z/w8KqekOZILQ9VU5W9WQOwIDe7cec0dtKSfWcj3WT510WgqS6AHjgMwo0ewjNuDFcyJUpAY1YmDLDK0mhhwCq/CXHyNjp5FGB9WLnnxbXBdz769v5frrl6F6gCIyGqmvjgseOt/yRGBBY3eF08bjLAqjtcg5w2cCgh2xDwV+lrDzghN/WLslfVQraL64Q9vu4mm3j3lfzV5r2YwTaP6Fp48yWsnYCZMhUeVAen0LpulFERTh0hZyxrhMVEmeqPLT+3lUSIgjL4zbCnMNrl3yhg0d130mgX+jlz4dVEP2Ut+XoaXjGqDK7Js+iJhrU3MT5T0LuXMLK5ztAmVuNnLKeT6bCjvoLMTH4Mu0nftwZao4WLrqng7wG8Qo2nPywHI3BFm0UknSckq4PjmWJhSxwKypE3sEW74dKvi0RTT5ClI8GP5jjLdRgAAAA=", "U07": "data:image/webp;base64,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", "U08": "data:image/webp;base64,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", "U09": "data:image/webp;base64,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", "U10": "data:image/webp;base64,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", "U11": "data:image/webp;base64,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", "U12": "data:image/webp;base64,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", "U13": "data:image/webp;base64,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", "U14": "data:image/webp;base64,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", "U15": "data:image/webp;base64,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", "U16": "data:image/webp;base64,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"};
const POSE_SPECS = [["U01", "up", "up", "Hai tay dựng"], ["U02", "in", "in", "Hai tay ngang"], ["U03", "up", "in", "Trái dựng"], ["U04", "in", "up", "Phải dựng"], ["U05", "diagonal-up", "diagonal-up", "Hai tay chéo lên"], ["U06", "diagonal-down", "diagonal-down", "Hai tay chéo xuống"], ["U07", "up", "diagonal-up", "Dựng – chéo lên"], ["U08", "diagonal-up", "up", "Chéo lên – dựng"], ["U09", "up", "diagonal-down", "Dựng – chéo xuống"], ["U10", "diagonal-down", "up", "Chéo xuống – dựng"], ["U11", "in", "diagonal-up", "Ngang – chéo lên"], ["U12", "diagonal-up", "in", "Chéo lên – ngang"], ["U13", "in", "diagonal-down", "Ngang – chéo xuống"], ["U14", "diagonal-down", "in", "Chéo xuống – ngang"], ["U15", "diagonal-up", "diagonal-down", "Chéo lên – xuống"], ["U16", "diagonal-down", "diagonal-up", "Chéo xuống – lên"]];

const ALL_16_POSES = POSE_SPECS.map(([id, l, r, label]) => {
  const le = [-0.5, ARM_VECTORS[l].e[1]];
  const lw = [le[0] + ARM_VECTORS[l].w[0], le[1] + ARM_VECTORS[l].w[1]];
  const re = [0.5, ARM_VECTORS[r].e[1]];
  const rw = [re[0] - ARM_VECTORS[r].w[0], re[1] + ARM_VECTORS[r].w[1]];
  return {
    id,
    label,
    img: POSE_IMAGES[id],
    arms: { l, r },
    points: { ls: [-0.5, 0], le, lw, rs: [0.5, 0], re, rw },
    threshold: 0.78,
  };
});

function makePoseSvg(pose) {
  return `<img src="${pose.img}" alt="${pose.label}" title="${pose.id} · ${pose.label}" class="edg-vdt-pose-img" />`;
}

const PoseEngine = (() => {
  const indices = { ls: 11, le: 13, lw: 15, rs: 12, re: 14, rw: 16 };
  const limbs = [['ls', 'le'], ['le', 'lw'], ['rs', 're'], ['re', 'rw']];
  const connections = [['ls', 'rs'], ...limbs];
  const weights = { le: 1, lw: 1.5, re: 1, rw: 1.5 };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const finite = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  const visible = (p) =>
    !!p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
    (p.visibility ?? 0) >= 0.5 && (p.presence ?? 1) >= 0.5 &&
    p.x >= 0.015 && p.x <= 0.985 && p.y >= 0.015 && p.y <= 0.985;

  function normalize(points) {
    if (!points || !Object.keys(indices).every((k) => finite(points[k]))) return null;
    const origin = [(points.ls[0] + points.rs[0]) / 2, (points.ls[1] + points.rs[1]) / 2];
    const scale = dist(points.ls, points.rs);
    if (scale < 0.0001) return null;
    return Object.fromEntries(
      Object.keys(indices).map((k) => [k, [(points[k][0] - origin[0]) / scale, (points[k][1] - origin[1]) / scale]])
    );
  }

  function similarity(points, template) {
    const a = normalize(points), b = normalize(template);
    if (!a || !b) return 0;
    let positional = 0, count = 0, angular = 0;
    for (const [k, w] of Object.entries(weights)) {
      positional += Math.min(1, dist(a[k], b[k]) / 1.15) * w;
      count += w;
    }
    for (const [from, to] of limbs) {
      const va = [a[to][0] - a[from][0], a[to][1] - a[from][1]];
      const vb = [b[to][0] - b[from][0], b[to][1] - b[from][1]];
      const len = Math.hypot(...va) * Math.hypot(...vb);
      if (!len) return 0;
      angular += (1 - Math.max(-1, Math.min(1, (va[0] * vb[0] + va[1] * vb[1]) / len))) / 2;
    }
    return Math.max(0, 1 - ((positional / count) * 0.65 + (angular / limbs.length) * 0.35));
  }

  function isNeutral(points) {
    const p = normalize(points);
    if (!p) return false;
    return ['l', 'r'].every((side) => {
      const s = p[side + 's'], e = p[side + 'e'], w = p[side + 'w'];
      return e[1] > s[1] + 0.35 && w[1] > e[1] + 0.4 && Math.abs(w[0] - e[0]) < (w[1] - e[1]) * 0.45;
    });
  }

  function matchesArms(points, pose) {
    const p = normalize(points);
    if (!p) return false;
    return ['l', 'r'].every((side) => {
      const s = p[side + 's'], e = p[side + 'e'], w = p[side + 'w'];
      if (e[1] < s[1] + 0.25 || Math.abs(e[0] - s[0]) > 0.9) return false;
      const dx = w[0] - e[0], dy = w[1] - e[1];
      const dir = pose.arms[side], inward = dx * (side === 'l' ? 1 : -1);
      if (dir === 'up') return dy < -0.35 && Math.abs(dx) < -dy * 0.45;
      if (dir === 'in') return inward > 0.3 && Math.abs(dy) < inward * 0.45;
      if (dir === 'diagonal-up') return inward > 0.25 && dy < -0.25 && -dy > inward * 0.55 && -dy < inward * 1.65;
      if (dir === 'diagonal-down') return inward > 0.25 && dy > 0.25 && dy > inward * 0.55 && dy < inward * 1.65;
      return false;
    });
  }

  function classify(points, poses) {
    if (isNeutral(points)) return { id: null, neutral: true, score: 0 };
    const ranked = poses
      .map((pose) => ({
        id: pose.id,
        score: similarity(points, pose.points),
        matches: matchesArms(points, pose),
        threshold: pose.threshold || 0.78,
      }))
      .filter((p) => p.matches)
      .sort((a, b) => b.score - a.score);
    const best = ranked[0];
    if (!best) return { id: null, neutral: false, score: 0 };
    return {
      id: best.matches && best.score >= best.threshold && best.score - (ranked[1]?.score || 0) >= 0.08 ? best.id : null,
      score: best.score,
      neutral: false,
    };
  }

  function analyze(landmarks, poses, aspect = 4 / 3) {
    const candidates = (Array.isArray(landmarks) ? landmarks : []).filter((lm) => {
      const l = lm?.[11], r = lm?.[12];
      if (!l || !r || ![l.x, l.y, r.x, r.y].every(Number.isFinite) || (l.visibility ?? 0) < 0.35 || (r.visibility ?? 0) < 0.35) return false;
      const center = (l.x + r.x) / 2;
      return center > 0.12 && center < 0.88;
    });
    if (candidates.length !== 1) {
      return { valid: false, reason: candidates.length ? 'Chỉ 1 người ở trong vùng chơi.' : 'Đứng giữa khung hình để camera thấy rõ 2 vai, khuỷu tay và cổ tay.' };
    }
    const lm = candidates[0], points = {};
    for (const [name, index] of Object.entries(indices)) {
      if (!visible(lm[index])) {
        const joint = name.endsWith('s') ? 'hai vai' : name.endsWith('e') ? 'hai khuỷu tay' : 'hai cổ tay';
        return { valid: false, reason: `Đưa ${joint} vào khung hình và giữ rõ trước camera.` };
      }
      points[name] = [(1 - lm[index].x) * aspect, lm[index].y];
    }
    const sw = Math.abs(points.ls[0] - points.rs[0]);
    if (sw / aspect < 0.06) return { valid: false, reason: 'Quay chính diện và lại gần để camera thấy rõ hai vai.' };
    if (Math.abs(points.ls[1] - points.rs[1]) > sw * 0.7) return { valid: false, reason: 'Giữ hai vai cân bằng và quay chính diện camera.' };
    return { valid: true, ...classify(points, poses), points, raw: lm };
  }

  function samplePoses(poses, count = 4) {
    const pool = [...poses];
    for (let i = 0; i < Math.min(count, pool.length); i++) {
      const j = i + Math.floor(Math.random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
  }

  class Hold {
    constructor(holdMs = 1000) { this.holdMs = holdMs; this.reset(); }
    clearCandidate() { this.id = null; this.since = null; this.matches = 0; }
    reset({ blockedId = this.blockedId || null } = {}) {
      this.blockedId = blockedId; this.armed = !blockedId; this.locked = false;
      this.last = null; this.releaseId = null; this.releaseSince = null; this.clearCandidate();
    }
    update(sample, now) {
      if (this.locked) return { progress: 1, commit: null };
      if (this.last !== null && (now <= this.last || now - this.last > 1500)) {
        this.clearCandidate(); this.releaseId = null; this.releaseSince = null;
      }
      this.last = now;
      if (!sample.valid) {
        this.clearCandidate(); this.releaseId = null; this.releaseSince = null;
        return { progress: 0, commit: null, needsRelease: !!this.blockedId };
      }
      if (this.blockedId) {
        const rel = sample.neutral ? 'neutral' : sample.id && sample.id !== this.blockedId ? sample.id : null;
        if (!rel) { this.releaseId = null; this.releaseSince = null; }
        else if (this.releaseId !== rel) { this.releaseId = rel; this.releaseSince = now; }
        if (this.releaseSince === null || now - this.releaseSince < 500) {
          return { progress: 0, commit: null, needsRelease: true };
        }
        this.blockedId = null; this.armed = true; this.releaseId = null; this.releaseSince = null;
      }
      if (!sample.id) { this.clearCandidate(); return { progress: 0, commit: null }; }
      if (this.id !== sample.id) { this.clearCandidate(); this.id = sample.id; this.since = now; }
      this.matches++;
      const progress = Math.min(1, (now - this.since) / this.holdMs);
      if (progress >= 1 && this.matches >= 3) {
        this.locked = true; this.blockedId = this.id; this.armed = false;
        return { progress: 1, commit: this.id };
      }
      return { progress: Math.min(progress, 0.99), commit: null };
    }
  }

  return { analyze, Hold, connections, indices, samplePoses };
})();

function mountPoseCameraQuiz(root, game) {
  const questions = game.questions || [
    { q: 'Thủ đô của Việt Nam là gì?', options: ['Hà Nội', 'TP.HCM', 'Đà Nẵng', 'Huế'], answer: 0 },
    { q: '12 × 8 bằng bao nhiêu?', options: ['84', '96', '108', '88'], answer: 1 },
    { q: 'Hành tinh nào gần Mặt Trời nhất?', options: ['Sao Kim', 'Trái Đất', 'Sao Thủy', 'Sao Hỏa'], answer: 2 },
    { q: 'Từ nào viết đúng chính tả?', options: ['Dành giật', 'Giành dật', 'Rành giật', 'Dành dật'], answer: 0 },
  ];

  let idx = 0;
  let score = 0;
  let locked = false;
  let stream = null;
  let rafId = null;
  let landmarker = null;
  let currentPoses = PoseEngine.samplePoses(ALL_16_POSES, 4);
  const hold = new PoseEngine.Hold(1000);

  root.innerHTML = `
    <div class="edg-vdt-stage">
      <div class="edg-vdt-hero-banner">
        <div class="edg-vdt-decor edg-vdt-decor--left">🌈☁️</div>
        <div class="edg-vdt-decor edg-vdt-decor--right">🎈🎈</div>
        <h3 class="edg-vdt-question" id="edg-vdt-q"></h3>
        <div class="edg-vdt-feedback-pill" id="edg-vdt-fb">Đứng giữa khung hình và tạo dáng theo hình mẫu A/B/C/D!</div>
      </div>

      <div class="edg-vdt-arena">
        <div class="edg-vdt-col" id="edg-vdt-col-left"></div>
        <div class="edg-vdt-cam-center">
          <video id="edg-vdt-video" autoplay playsinline muted style="display:none"></video>
          <canvas id="edg-vdt-canvas" width="400" height="300"></canvas>
          <div class="edg-vdt-cam-status" id="edg-vdt-status">📷 Đang bật camera...</div>
        </div>
        <div class="edg-vdt-col" id="edg-vdt-col-right"></div>
      </div>

      <div class="edg-vdt-footer">
        <div>
          <strong id="edg-vdt-progress">Câu 1 / ${questions.length}</strong>
          <small>TẠO DÁNG ĐỂ CHỌN ĐÁP ÁN</small>
        </div>
        <div class="edg-vdt-footer-right">
          <span>Điểm lớp: <strong id="edg-vdt-score">0</strong></span>
          <button type="button" class="edg-vdt-mini-btn" id="edg-vdt-start-cam">Thử lại camera</button>
        </div>
      </div>
    </div>
  `;

  const video = root.querySelector('#edg-vdt-video');
  const canvas = root.querySelector('#edg-vdt-canvas');
  const ctx = canvas.getContext('2d');
  const statusEl = root.querySelector('#edg-vdt-status');
  const progEl = root.querySelector('#edg-vdt-progress');
  const scoreEl = root.querySelector('#edg-vdt-score');
  const qEl = root.querySelector('#edg-vdt-q');
  const colLeftEl = root.querySelector('#edg-vdt-col-left');
  const colRightEl = root.querySelector('#edg-vdt-col-right');
  const fbEl = root.querySelector('#edg-vdt-fb');
  const startCamBtn = root.querySelector('#edg-vdt-start-cam');

  function submitAnswer(chosen) {
    if (locked || idx >= questions.length) return;
    locked = true;
    const item = questions[idx];
    const btns = root.querySelectorAll('.edg-vdt-ans-card');
    btns.forEach((b) => (b.disabled = true));
    if (chosen === item.answer) {
      btns[chosen]?.classList.add('is-correct');
      score += 1;
      scoreEl.textContent = String(score);
      setFeedback(`✅ Chính xác! Đáp án ${String.fromCharCode(65 + chosen)}.`);
      playSuccess();
    } else {
      btns[chosen]?.classList.add('is-wrong');
      btns[item.answer]?.classList.add('is-correct');
      setFeedback(`❌ Chưa đúng! Đáp án đúng là ${String.fromCharCode(65 + item.answer)}.`);
      playFail();
    }
    setTimeout(() => {
      idx += 1;
      currentPoses = PoseEngine.samplePoses(ALL_16_POSES, 4);
      hold.reset({ blockedId: hold.blockedId });
      locked = false;
      renderQuestion();
    }, 1300);
  }

  const cardThemes = ['a', 'b', 'c', 'd'];
  function makeCardHtml(opt, i) {
    return `
      <button type="button" class="edg-vdt-ans-card edg-vdt-ans-card--${cardThemes[i]}" data-vdt-opt="${i}">
        <span class="edg-vdt-letter">${String.fromCharCode(65 + i)}</span>
        ${makePoseSvg(currentPoses[i])}
        <span class="edg-vdt-ans-text">${opt}</span>
        <div class="edg-vdt-ans-bar"><div class="edg-vdt-ans-fill" id="edg-vdt-fill-${i}" style="width:0%"></div></div>
      </button>
    `;
  }

  function renderQuestion() {
    if (idx >= questions.length) {
      qEl.textContent = `🎉 Hoàn thành! Điểm lớp: ${score} / ${questions.length}`;
      colLeftEl.innerHTML = '';
      colRightEl.innerHTML = `<button type="button" class="edg-clp-btn edg-clp-btn--primary" id="edg-vdt-replay">↺ Chơi lại</button>`;
      setFeedback('Hoàn thành lượt chơi! Bấm Chơi lại để tiếp tục.');
      colRightEl.querySelector('#edg-vdt-replay').addEventListener('click', () => {
        idx = 0;
        score = 0;
        scoreEl.textContent = '0';
        currentPoses = PoseEngine.samplePoses(ALL_16_POSES, 4);
        hold.reset();
        renderQuestion();
      });
      return;
    }
    const item = questions[idx];
    progEl.textContent = `Câu ${idx + 1} / ${questions.length}`;
    qEl.textContent = item.q;
    colLeftEl.innerHTML = makeCardHtml(item.options[0], 0) + makeCardHtml(item.options[1], 1);
    colRightEl.innerHTML = makeCardHtml(item.options[2], 2) + makeCardHtml(item.options[3], 3);
    root.querySelectorAll('[data-vdt-opt]').forEach((b) => {
      b.addEventListener('click', () => submitAnswer(Number(b.dataset.vdtOpt)));
    });
  }

  function drawSkeleton(rawLm) {
    if (!rawLm) return;
    const w = canvas.width, h = canvas.height;
    const pt = (idx) => [(1 - rawLm[idx].x) * w, rawLm[idx].y * h];
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    for (const [a, b] of PoseEngine.connections) {
      const pa = pt(PoseEngine.indices[a]), pb = pt(PoseEngine.indices[b]);
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff7a00';
    for (const index of Object.values(PoseEngine.indices)) {
      const p = pt(index);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let lastVideoTime = -1;
  let lastFbText = '';
  const setFeedback = (msg) => {
    if (msg !== lastFbText) {
      lastFbText = msg;
      fbEl.textContent = msg;
    }
  };
  function loop() {
    if (video.readyState >= 2) {
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      if (landmarker && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const now = performance.now();
        const res = landmarker.detectForVideo(video, now);
        const sample = PoseEngine.analyze(res?.landmarks, currentPoses, canvas.width / canvas.height);
        if (sample.raw) drawSkeleton(sample.raw);

        if (!locked && idx < questions.length) {
          const state = hold.update(sample, now);
          if (!sample.valid) {
            setFeedback(sample.reason);
          } else if (state.needsRelease) {
            setFeedback('⬇️ Hạ tay xuống tư thế nghỉ để trả lời câu tiếp theo!');
          } else if (sample.id) {
            const matchIdx = currentPoses.findIndex((p) => p.id === sample.id);
            setFeedback(`🎯 Đang giữ dáng ${String.fromCharCode(65 + matchIdx)} (${Math.round(state.progress * 100)}%)...`);
          } else {
            setFeedback('Tạo dáng giống 1 trong 4 hình mẫu A/B/C/D!');
          }
          currentPoses.forEach((p, i) => {
            const fill = root.querySelector(`#edg-vdt-fill-${i}`);
            if (fill) fill.style.width = `${sample.id === p.id ? Math.round(state.progress * 100) : 0}%`;
          });
          if (state.commit) {
            const winIdx = currentPoses.findIndex((p) => p.id === state.commit);
            if (winIdx !== -1) submitAnswer(winIdx);
          }
        }
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  async function initPoseLandmarker() {
    try {
      statusEl.textContent = '⏳ Đang nạp MediaPipe Pose...';
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 2,
      });
      statusEl.textContent = '🟢 MediaPipe Pose sẵn sàng (nhận diện 6 khớp thân trên)';
    } catch (_) {
      statusEl.textContent = '⚠️ Offline không có model MediaPipe (dùng nút bấm A/B/C/D).';
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      statusEl.textContent = '⚠️ Trình duyệt cần HTTPS hoặc localhost để mở Camera.';
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      startCamBtn.style.display = 'none';
      rafId = requestAnimationFrame(loop);
      await initPoseLandmarker();
    } catch (_) {
      statusEl.textContent = '⚠️ Không mở được Camera (kiểm tra quyền Camera hoặc dùng nút bấm).';
    }
  }

  startCamBtn.addEventListener('click', startCamera);
  renderQuestion();
  startCamera();

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    try { landmarker?.close?.(); } catch (_) {}
  };
}

export function launchOfflineGame(root, game) {
  if (game.sku === 'G26') return mountTimer(root, game);
  if (game.sku === 'G22') return mountPoseCameraQuiz(root, game);
  if (['G1', 'G3', 'G7', 'G17'].includes(game.sku)) return mountWheel(root, game);
  if (['G4', 'G6', 'G15', 'G27'].includes(game.sku)) return mountRace(root, game);
  if (['G11', 'G12', 'G16', 'G18', 'G21'].includes(game.sku)) return mountInteractiveCards(root, game);
  if (['G23', 'G24'].includes(game.sku)) return mountActionGame(root, game);
  return mountQuiz(root, game);
}
