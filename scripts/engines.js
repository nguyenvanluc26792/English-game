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
const POSE_DIRS = ['up', 'in', 'diagonal-up', 'diagonal-down'];
const ARM_VECTORS = {
  up: { e: [0, 0.55], w: [0, -0.75] },
  in: { e: [0, 0.55], w: [0.75, 0] },
  'diagonal-up': { e: [0, 0.55], w: [0.55, -0.55] },
  'diagonal-down': { e: [0, 0.55], w: [0.55, 0.55] },
};

function build16Poses() {
  const poses = [];
  let id = 1;
  for (const l of POSE_DIRS) {
    for (const r of POSE_DIRS) {
      const le = [-0.5, ARM_VECTORS[l].e[1]];
      const lw = [le[0] + ARM_VECTORS[l].w[0], le[1] + ARM_VECTORS[l].w[1]];
      const re = [0.5, ARM_VECTORS[r].e[1]];
      const rw = [re[0] - ARM_VECTORS[r].w[0], re[1] + ARM_VECTORS[r].w[1]];
      poses.push({
        id: `pose_${id++}`,
        arms: { l, r },
        points: { ls: [-0.5, 0], le, lw, rs: [0.5, 0], re, rw },
        threshold: 0.78,
      });
    }
  }
  return poses;
}

const ALL_16_POSES = build16Poses();

function makePoseSvg(pose) {
  const p = pose.points;
  const mapX = (x) => 52 + x * 28;
  const mapY = (y) => 44 + y * 26;
  const arm = (a, b, color, w = 10) =>
    `<line x1="${mapX(a[0])}" y1="${mapY(a[1])}" x2="${mapX(b[0])}" y2="${mapY(b[1])}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
  const sxL = mapX(p.ls[0]), syL = mapY(p.ls[1]);
  const sxR = mapX(p.rs[0]), syR = mapY(p.rs[1]);
  const wxL = mapX(p.lw[0]), wyL = mapY(p.lw[1]);
  const wxR = mapX(p.rw[0]), wyR = mapY(p.rw[1]);
  return `<svg viewBox="0 0 104 96" width="96" height="88" class="edg-vdt-pose-svg">
    <!-- White school shirt + red scarf -->
    <path d="M ${sxL - 5} ${syL - 2} L ${sxR + 5} ${syR - 2} L ${sxR + 4} ${syR + 40} Q 52 ${syR + 45} ${sxL - 4} ${syL + 40} Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <polygon points="44,${syL - 2} 60,${syL - 2} 52,${syL + 14}" fill="#ef4444"/>
    <polygon points="49,${syL + 10} 55,${syL + 10} 52,${syL + 26}" fill="#dc2626"/>
    <!-- Head & Hair -->
    <rect x="47" y="29" width="10" height="9" rx="4" fill="#fed7aa"/>
    <circle cx="52" cy="20" r="13.5" fill="#fed7aa" stroke="#ea580c" stroke-width="1.5"/>
    <path d="M 39 18 Q 52 2 65 18 Q 59 11 52 13 Q 45 11 39 18 Z" fill="#1e293b"/>
    <circle cx="47.5" cy="20.5" r="1.7" fill="#0f172a"/>
    <circle cx="56.5" cy="20.5" r="1.7" fill="#0f172a"/>
    <path d="M 48 25 Q 52 28.5 56 25" fill="none" stroke="#9a3412" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Upper & Lower Arms -->
    ${arm(p.ls, p.le, '#ffffff', 11)}${arm(p.le, p.lw, '#fed7aa', 9.5)}
    ${arm(p.rs, p.re, '#ffffff', 11)}${arm(p.re, p.rw, '#fed7aa', 9.5)}
    <!-- Hands -->
    <circle cx="${wxL}" cy="${wyL}" r="6.5" fill="#fed7aa" stroke="#ea580c" stroke-width="2"/>
    <circle cx="${wxR}" cy="${wyR}" r="6.5" fill="#fed7aa" stroke="#ea580c" stroke-width="2"/>
  </svg>`;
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
