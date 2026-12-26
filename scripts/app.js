import { GAMES } from '../data/games.js';

const gridEl = document.getElementById('edg-combo-games-grid');
const countEl = document.getElementById('edg-combo-search-count');
const searchInput = document.getElementById('edg-combo-game-search');
const tagSelect = document.getElementById('edg-combo-tag-select');
const typeSelect = document.getElementById('edg-combo-type-select');
const tagPills = document.querySelectorAll('#edg-combo-tag-pills .edg-clp-tag-pill');

const detailModal = document.getElementById('edg-game-detail-modal');
const detailBodyEl = document.getElementById('edg-game-detail-body');

let activeTag = '';
let activeType = '';

function normalizeText(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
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
      const badgeLabel = isWeb ? 'HTML5 Web' : 'Offline Pack';
      const trialAction = g.trialUrl
        ? `<a href="${g.trialUrl}" target="_blank" rel="noopener noreferrer" class="edg-clp-game-btn edg-clp-game-btn--trial">▶ Chơi thử</a>`
        : `<button type="button" class="edg-clp-game-btn edg-clp-game-btn--trial" data-open-detail="${g.index}">📦 Chi tiết</button>`;

      return `
        <article class="edg-clp-game-card">
          <div class="edg-clp-game-card__media">
            <img src="${g.img}" alt="${g.title}" loading="lazy" />
            <span class="edg-clp-game-card__sku">${g.sku}</span>
            <span class="${badgeClass}">${badgeLabel}</span>
          </div>
          <div class="edg-clp-game-card__body">
            <h3 class="edg-clp-game-card__title">${g.title}</h3>
            <p class="edg-clp-game-card__desc">${g.shortDesc || g.summary}</p>
            <div class="edg-clp-game-card__actions">
              ${trialAction}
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

function openGameDetail(index) {
  const g = GAMES.find((item) => item.index === Number(index));
  if (!g) return;

  const techList = [];
  if (g.hasCanvas) techList.push('HTML5 Canvas');
  if (g.hasSvg) techList.push('SVG');
  if (g.scripts.some((s) => s.includes('mathjax'))) techList.push('MathJax');
  if (g.scripts.some((s) => s.includes('createjs'))) techList.push('CreateJS');
  if (g.scripts.some((s) => s.includes('confetti'))) techList.push('Canvas Confetti');
  if (!techList.length) techList.push(g.type === 'web_html5' ? 'DOM / CSS / JS' : 'Offline PowerPoint / ZIP');

  detailBodyEl.innerHTML = `
    <span class="edg-clp-eyebrow">${g.sku} · ${g.type === 'web_html5' ? 'Web HTML5' : 'Offline Pack'}</span>
    <h2 id="edg-detail-title">${g.title}</h2>
    <p>${g.summary || g.shortDesc}</p>
    <div class="edg-detail-meta">
      <div><strong>Công nghệ phát hiện:</strong> ${techList.join(', ')}</div>
      <div><strong>Storage Key (localStorage):</strong> <code>${g.storageKey || 'Không dùng / In-memory'}</code></div>
      <div><strong>Thư mục Plugin gốc:</strong> <code>${g.pluginPath || 'Offline package (no web runtime)'}</code></div>
      <div><strong>Scripts chính:</strong> ${g.scripts.length ? g.scripts.map((s) => `<code>${s}</code>`).join(' ') : '<em>Không có</em>'}</div>
    </div>
    <div class="edg-clp-game-card__actions">
      ${
        g.trialUrl
          ? `<a href="${g.trialUrl}" target="_blank" rel="noopener noreferrer" class="edg-clp-btn edg-clp-btn--primary">▶ Mở bản chơi thử</a>`
          : ''
      }
      <a href="${g.detailUrl}" target="_blank" rel="noopener noreferrer" class="edg-clp-btn edg-clp-btn--navy">🌐 Xem trang gốc</a>
    </div>
  `;

  detailModal.classList.add('is-open');
  detailModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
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
  const detailBtn = e.target.closest('[data-open-detail]');
  if (detailBtn) {
    openGameDetail(detailBtn.dataset.openDetail);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleModal(detailModal, false);
  }
});

renderGames();
