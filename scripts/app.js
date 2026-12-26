import { GAMES } from '../data/games.js';
import { launchOfflineGame } from './engines.js';

const gridEl = document.getElementById('edg-combo-games-grid');
const countEl = document.getElementById('edg-combo-search-count');
const searchInput = document.getElementById('edg-combo-game-search');
const tagSelect = document.getElementById('edg-combo-tag-select');
const typeSelect = document.getElementById('edg-combo-type-select');
const tagPills = document.querySelectorAll('#edg-combo-tag-pills .edg-clp-tag-pill');

const detailModal = document.getElementById('edg-game-detail-modal');
const detailBodyEl = document.getElementById('edg-game-detail-body');
const playerModal = document.getElementById('edg-game-player-modal');
const playerTitleEl = document.getElementById('edg-player-title');
const playerStageEl = document.getElementById('edg-player-stage');

let activeTag = '';
let activeType = '';
let activeCleanup = null;

function normalizeText(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const THUMB_PALETTES = [
  ['#0f172a', '#2563eb'],
  ['#1e293b', '#ff7a00'],
  ['#14532d', '#16a34a'],
  ['#4c1d95', '#7c3aed'],
  ['#881337', '#e11d48'],
  ['#164e63', '#0891b2'],
];

function makeOfflineThumb(game) {
  const [c1, c2] = THUMB_PALETTES[game.index % THUMB_PALETTES.length];
  const emojiMatch = game.title.match(/^(\p{Emoji_Presentation}|\p{Extended_Pictographic})/u);
  const emoji = emojiMatch ? emojiMatch[0] : '🎮';
  const safeTitle = game.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 26);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='${c1}'/><stop offset='100%' stop-color='${c2}'/></linearGradient></defs><rect width='640' height='360' fill='url(#g)'/><circle cx='540' cy='70' r='90' fill='rgba(255,255,255,0.08)'/><circle cx='90' cy='310' r='70' fill='rgba(255,255,255,0.06)'/><text x='320' y='170' font-size='92' text-anchor='middle'>${emoji}</text><text x='320' y='245' font-family='sans-serif' font-size='24' font-weight='bold' fill='white' text-anchor='middle'>${safeTitle}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function renderGames() {
  const q = normalizeText(searchInput?.value?.trim() || '');
  const filtered = GAMES.filter((g) => {
    const hay = normalizeText(`${g.title} ${g.sku} ${g.shortDesc} ${g.tags.join(' ')}`);
    const matchSearch = !q || hay.includes(q);
    const matchTag = !activeTag || g.tags.includes(activeTag);
    const matchType = !activeType || g.type === activeType;
    return matchSearch && matchTag && matchType;
  });

  countEl.textContent =
    q || activeTag || activeType
      ? `${filtered.length} / ${GAMES.length} game`
      : `${GAMES.length} game`;

  gridEl.innerHTML = filtered
    .map((g) => {
      const isWeb = g.type === 'web_html5';
      const badgeClass = isWeb
        ? 'edg-clp-game-card__included-tag'
        : 'edg-clp-game-card__included-tag edg-clp-game-card__included-tag--offline';
      const badgeLabel = isWeb ? 'HTML5 Offline' : 'Activity Offline';

      return `
        <article class="edg-clp-game-card">
          <div class="edg-clp-game-card__media">
            <img src="${makeOfflineThumb(g)}" alt="${g.title}" />
            <span class="edg-clp-game-card__sku">${g.sku}</span>
            <span class="${badgeClass}">${badgeLabel}</span>
          </div>
          <div class="edg-clp-game-card__body">
            <h3 class="edg-clp-game-card__title">${g.title}</h3>
            <p class="edg-clp-game-card__desc">${g.shortDesc || g.summary}</p>
            <div class="edg-clp-game-card__actions">
              <button type="button" class="edg-clp-game-btn edg-clp-game-btn--trial" data-play-offline="${g.index}">
                ▶ Chơi Offline
              </button>
              <button type="button" class="edg-clp-game-btn edg-clp-game-btn--detail" data-open-detail="${g.index}">
                🔍 Kỹ thuật
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function openOfflinePlayer(index) {
  const g = GAMES.find((item) => item.index === Number(index));
  if (!g) return;
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
  playerTitleEl.textContent = `${g.title} (${g.sku})`;
  activeCleanup = launchOfflineGame(playerStageEl, g) || null;
  toggleModal(playerModal, true);
}

function closeOfflinePlayer() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
  playerStageEl.innerHTML = '';
  toggleModal(playerModal, false);
}

function openGameDetail(index) {
  const g = GAMES.find((item) => item.index === Number(index));
  if (!g) return;

  const techList = [];
  if (g.hasCanvas) techList.push('HTML5 Canvas');
  if (g.hasSvg) techList.push('SVG');
  if (g.scripts.some((s) => s.includes('mathjax'))) techList.push('MathJax');
  if (g.scripts.some((s) => s.includes('createjs'))) techList.push('CreateJS');
  if (g.scripts.some((s) => s.includes('confetti'))) techList.push('Canvas Confetti');
  if (!techList.length) techList.push(g.type === 'web_html5' ? 'DOM / CSS / JS' : 'Offline Activity');

  detailBodyEl.innerHTML = `
    <span class="edg-clp-eyebrow">${g.sku} · 100% Offline</span>
    <h2 id="edg-detail-title">${g.title}</h2>
    <p>${g.summary || g.shortDesc}</p>
    <div class="edg-detail-meta">
      <div><strong>Công nghệ:</strong> ${techList.join(', ')}</div>
      <div><strong>Storage Key (localStorage):</strong> <code>edg_offline_${g.sku}</code></div>
      <div><strong>Chế độ chạy:</strong> Chạy hoàn toàn cục bộ trên trình duyệt (không cần Internet)</div>
    </div>
    <div class="edg-clp-game-card__actions">
      <button type="button" class="edg-clp-btn edg-clp-btn--primary" data-play-offline="${g.index}">▶ Chơi ngay (Offline)</button>
    </div>
  `;

  toggleModal(detailModal, true);
}

function toggleModal(modal, open) {
  modal.classList.toggle('is-open', open);
  modal.setAttribute('aria-hidden', String(!open));
  document.body.style.overflow = open ? 'hidden' : '';
}

searchInput?.addEventListener('input', renderGames);

tagSelect?.addEventListener('change', (e) => {
  activeTag = e.target.value;
  tagPills.forEach((p) => p.classList.toggle('is-active', (p.dataset.tag || '') === activeTag));
  renderGames();
});

typeSelect?.addEventListener('change', (e) => {
  activeType = e.target.value;
  renderGames();
});

tagPills.forEach((pill) => {
  pill.addEventListener('click', () => {
    const clicked = pill.dataset.tag || '';
    activeTag = activeTag === clicked && clicked !== '' ? '' : clicked;
    if (tagSelect) tagSelect.value = activeTag;
    tagPills.forEach((p) => p.classList.toggle('is-active', (p.dataset.tag || '') === activeTag));
    renderGames();
  });
});

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-game-detail]')) {
    toggleModal(detailModal, false);
  }
  if (e.target.closest('[data-close-player]')) {
    closeOfflinePlayer();
  }
  const playBtn = e.target.closest('[data-play-offline]');
  if (playBtn) {
    toggleModal(detailModal, false);
    openOfflinePlayer(playBtn.dataset.playOffline);
  }
  const detailBtn = e.target.closest('[data-open-detail]');
  if (detailBtn) {
    openGameDetail(detailBtn.dataset.openDetail);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleModal(detailModal, false);
    closeOfflinePlayer();
  }
});

renderGames();
