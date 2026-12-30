// Main UI Controller for 도깨비 윷놀이 (2~4P Local Turn Play + AI, Normal & Hardcore)

import { BOARD_NODES, BOARD_EDGES, REVERSE_FACING_NODES, HOME, FINISH } from './board.js';
import {
  CHARACTERS,
  CHARACTER_LIST,
  YUT_RESULTS,
  YutGameEngine,
} from './engine.js';
import {
  decideDokkaebiSkill,
  decideGumihoSkill,
  chooseBestMove,
} from './ai.js';
import { sound } from './sound.js';

/* =========================================================
   1. Zoom Prevention (Per User Global Rules)
   ========================================================= */
document.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey) {
      event.preventDefault();
    }
  },
  { passive: false }
);

document.addEventListener('keydown', (event) => {
  if (
    event.ctrlKey &&
    (event.key === '+' || event.key === '-' || event.key === '=' || event.key === '0')
  ) {
    event.preventDefault();
  }
});

/* =========================================================
   2. Dark Mode Only (Fixed)
   ========================================================= */
document.documentElement.setAttribute('data-theme', 'dark');

/* =========================================================
   3. Sound & BGM Volume Controls
   ========================================================= */
const muteBtn = document.getElementById('btn-mute');
const muteIcon = document.getElementById('icon-mute');
const bgmToggleBtn = document.getElementById('btn-bgm-toggle');
const bgmIcon = document.getElementById('icon-bgm');
const bgmSlider = document.getElementById('bgm-volume-slider');
const bgmValueEl = document.getElementById('bgm-volume-value');

let lastNonZeroBgmVolume = sound.bgmVolume > 0 ? sound.bgmVolume : 0.45;

function syncBgmControl() {
  const effectivePct = sound.muted ? 0 : Math.round(sound.bgmVolume * 100);
  bgmSlider.value = String(effectivePct);
  bgmSlider.style.setProperty('--bgm-pct', `${effectivePct}%`);
  bgmValueEl.textContent = `${effectivePct}%`;
  const isOff = effectivePct === 0;
  bgmIcon.textContent = isOff ? 'music_off' : 'music_note';
  bgmToggleBtn.classList.toggle('is-off', isOff);
}

function syncMuteIcon() {
  muteIcon.textContent = sound.muted ? 'volume_off' : 'volume_up';
  syncBgmControl();
}
syncMuteIcon();

muteBtn.addEventListener('click', () => {
  const muted = sound.toggleMute();
  syncMuteIcon();
  showToast(muted ? '전체 사운드를 껐습니다.' : '전체 사운드를 켰습니다.', 'info', muted ? 'volume_off' : 'volume_up');
});

bgmSlider.addEventListener('input', (e) => {
  const vol = Number(e.target.value) / 100;
  if (vol > 0) {
    lastNonZeroBgmVolume = vol;
    if (sound.muted) {
      sound.toggleMute();
    }
  }
  sound.setBgmVolume(vol);
  syncMuteIcon();
});

bgmToggleBtn.addEventListener('click', () => {
  if (sound.muted) {
    sound.toggleMute();
    if (sound.bgmVolume <= 0) {
      sound.setBgmVolume(lastNonZeroBgmVolume);
    }
  } else if (sound.bgmVolume > 0) {
    lastNonZeroBgmVolume = sound.bgmVolume;
    sound.setBgmVolume(0);
  } else {
    sound.setBgmVolume(lastNonZeroBgmVolume);
  }
  syncMuteIcon();
});

/* =========================================================
   4. Custom Toast & Custom Modal System
   ========================================================= */
const toastContainer = document.getElementById('toast-container');

function showToast(message, type = 'info', iconName = null) {
  const defaultIcons = {
    info: 'info',
    success: 'check_circle',
    warning: 'warning',
    error: 'error',
    skill: 'auto_awesome',
  };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="material-symbols-rounded">${iconName || defaultIcons[type] || 'info'}</span>
    <span>${escapeHtml(message)}</span>
  `;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 220);
  }, 2800);
}

const modalBackdrop = document.getElementById('custom-modal');
const modalTitleEl = document.getElementById('modal-title');
const modalBodyEl = document.getElementById('modal-body');
const modalFooterEl = document.getElementById('modal-footer');
const modalCloseBtn = document.getElementById('btn-modal-close');

function openModal({ title, icon = 'info', bodyHtml, buttons = [] }) {
  modalTitleEl.innerHTML = `<span class="material-symbols-rounded" style="color: var(--primary);">${icon}</span><span>${escapeHtml(title)}</span>`;
  modalBodyEl.innerHTML = bodyHtml;
  modalFooterEl.innerHTML = '';

  for (const btnCfg of buttons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn ${btnCfg.variant || 'btn-secondary'}`;
    btn.innerHTML = btnCfg.icon
      ? `<span class="material-symbols-rounded">${btnCfg.icon}</span><span>${escapeHtml(btnCfg.label)}</span>`
      : escapeHtml(btnCfg.label);
    btn.addEventListener('click', () => {
      if (btnCfg.onClick) btnCfg.onClick();
      if (btnCfg.closeOnClick !== false) closeModal();
    });
    modalFooterEl.appendChild(btn);
  }

  modalBackdrop.classList.add('open');
}

function closeModal() {
  modalBackdrop.classList.remove('open');
}

modalCloseBtn.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* =========================================================
   5. Rules Modal
   ========================================================= */
function openRulesModal() {
  const skillCardsHtml = CHARACTER_LIST.map((id) => {
    const c = CHARACTERS[id];
    return `
      <div class="rule-card">
        <img src="${c.imgHardcore}" alt="${c.nameHardcore}" />
        <div>
          <h4>${c.nameHardcore} (${c.title}) — ${c.skillName}</h4>
          <p>${c.skillDesc}</p>
        </div>
      </div>
    `;
  }).join('');

  openModal({
    title: '윷놀이 규칙 & 하드코어 스킬',
    icon: 'menu_book',
    bodyHtml: `
      <div style="font-size: 0.86rem; color: var(--text-secondary);">
        <strong>기본 규칙 (2~4인 로컬 턴 교대)</strong><br/>
        • 말 4개를 모두 완주시키면 승리합니다.<br/>
        • 윷(4칸), 모(5칸), 상대 말 잡기 시 한 번 더 던질 수 있습니다.<br/>
        • 같은 칸에 내 말이 모이면 <strong>업기</strong>되어 함께 이동합니다.<br/>
        • 모서리(5번·10번)와 중앙(방)에 멈추면 지름길로 이동합니다.
      </div>
      <div style="font-size: 0.88rem; font-weight: 800; margin-top: 4px; color: var(--error);">
        하드코어 모드 전용 4대 요괴 스킬
      </div>
      ${skillCardsHtml}
    `,
    buttons: [{ label: '확인', variant: 'btn-primary' }],
  });
}

document.getElementById('btn-rules').addEventListener('click', openRulesModal);
document.getElementById('btn-intro-rules').addEventListener('click', openRulesModal);

/* =========================================================
   6. Screen Navigation & Setup State
   ========================================================= */
const screens = {
  intro: document.getElementById('screen-intro'),
  setup: document.getElementById('screen-setup'),
  game: document.getElementById('screen-game'),
};
const headerModeBadge = document.getElementById('header-mode-badge');

let currentScreen = 'intro';

function syncBgmForScreen(name = currentScreen) {
  if (name === 'game') {
    const mode = engine?.mode || setupState.mode;
    sound.playBgm(mode === 'hardcore' ? 'hardcore' : 'normal');
  } else {
    sound.playBgm('lobby');
  }
}

function switchScreen(name) {
  currentScreen = name;
  Object.entries(screens).forEach(([k, el]) => {
    el.classList.toggle('active', k === name);
  });
  syncBgmForScreen(name);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.getElementById('btn-enter-normal').addEventListener('click', () => {
  setupState.mode = 'normal';
  renderSetupScreen();
  switchScreen('setup');
});

document.getElementById('btn-enter-hardcore').addEventListener('click', () => {
  setupState.mode = 'hardcore';
  renderSetupScreen();
  switchScreen('setup');
});

document.getElementById('btn-back-intro').addEventListener('click', () => {
  headerModeBadge.textContent = '모드 선택';
  headerModeBadge.className = 'brand-badge';
  switchScreen('intro');
});

document.getElementById('btn-home-brand').addEventListener('click', () => {
  if (currentScreen === 'game' && engine && engine.phase !== 'GAME_OVER') {
    confirmLeaveGame(() => switchScreen('intro'));
  } else {
    switchScreen('intro');
  }
});

// Setup Configuration State (2~4P Local Pass & Play, optional AI toggle)
const setupState = {
  mode: 'hardcore',
  playerCount: 2,
  slots: [
    { name: '플레이어 1', charId: 'dokkaebi', isAI: false },
    { name: '플레이어 2', charId: 'gumiho', isAI: false },
    { name: '플레이어 3', charId: 'grimreaper', isAI: false },
    { name: '플레이어 4', charId: 'ghost', isAI: false },
  ],
};

const modeBtnNormal = document.getElementById('mode-btn-normal');
const modeBtnHardcore = document.getElementById('mode-btn-hardcore');
const lobbyBgDay = document.getElementById('lobby-bg-day');
const lobbyBgNight = document.getElementById('lobby-bg-night');
const playerCountBar = document.getElementById('player-count-bar');
const playersSetupGrid = document.getElementById('players-setup-grid');

modeBtnNormal.addEventListener('click', () => {
  setupState.mode = 'normal';
  renderSetupScreen();
});

modeBtnHardcore.addEventListener('click', () => {
  setupState.mode = 'hardcore';
  renderSetupScreen();
});

playerCountBar.addEventListener('click', (e) => {
  const pill = e.target.closest('.count-pill');
  if (!pill) return;
  setupState.playerCount = Number(pill.dataset.count);
  renderSetupScreen();
});

// Ensure all 4 slots always hold unique characters in P1 -> P4 priority order
function ensureUniqueSlotCharacters() {
  const used = new Set();
  for (let i = 0; i < setupState.slots.length; i++) {
    const slot = setupState.slots[i];
    if (!CHARACTERS[slot.charId] || used.has(slot.charId)) {
      const available = CHARACTER_LIST.find((cid) => !used.has(cid));
      if (available) {
        slot.charId = available;
      }
    }
    used.add(slot.charId);
  }
}

function getHigherPriorityClaimMap(slotIdx) {
  const claimedBy = new Map();
  for (let prev = 0; prev < slotIdx; prev++) {
    claimedBy.set(setupState.slots[prev].charId, prev);
  }
  return claimedBy;
}

function selectSlotCharacter(slotIdx, targetCharId) {
  if (!CHARACTERS[targetCharId]) return false;

  // Higher-priority players (0 .. slotIdx-1) keep their picks; lower players cannot steal them
  const claimedByHigher = getHigherPriorityClaimMap(slotIdx);
  if (claimedByHigher.has(targetCharId)) {
    return false;
  }

  const prevCharId = setupState.slots[slotIdx].charId;
  if (prevCharId === targetCharId) return true;

  // If a lower-priority player currently holds targetCharId, swap them to prevCharId
  for (let next = slotIdx + 1; next < setupState.slots.length; next++) {
    if (setupState.slots[next].charId === targetCharId) {
      setupState.slots[next].charId = prevCharId;
      break;
    }
  }

  setupState.slots[slotIdx].charId = targetCharId;
  ensureUniqueSlotCharacters();
  return true;
}

function renderSetupScreen() {
  ensureUniqueSlotCharacters();

  modeBtnNormal.classList.toggle('selected', setupState.mode === 'normal');
  modeBtnHardcore.classList.toggle('selected', setupState.mode === 'hardcore');
  modeBtnHardcore.classList.toggle('hardcore', setupState.mode === 'hardcore');

  // Switch blurred lobby day/night background
  lobbyBgDay.classList.toggle('active', setupState.mode === 'normal');
  lobbyBgNight.classList.toggle('active', setupState.mode === 'hardcore');

  headerModeBadge.textContent = setupState.mode === 'hardcore' ? '하드코어 설정' : '일반 설정';
  headerModeBadge.className = `brand-badge ${setupState.mode === 'hardcore' ? 'hardcore' : ''}`;

  playerCountBar.querySelectorAll('.count-pill').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.count) === setupState.playerCount);
  });

  playersSetupGrid.innerHTML = '';
  for (let i = 0; i < setupState.playerCount; i++) {
    const slot = setupState.slots[i];
    const charDef = CHARACTERS[slot.charId];
    const isHardcore = setupState.mode === 'hardcore';
    const claimedByHigher = getHigherPriorityClaimMap(i);
    const isLastRemainingSlot = i === CHARACTER_LIST.length - 1;

    const card = document.createElement('div');
    card.className = 'player-slot-card';
    card.innerHTML = `
      <div class="slot-top">
        <div class="slot-badge-group">
          <span class="slot-badge" style="background: ${charDef.color};">P${i + 1}</span>
          ${isLastRemainingSlot ? '<span class="slot-auto-tag">남은 캐릭터</span>' : ''}
        </div>
        <button type="button" class="ai-toggle ${slot.isAI ? 'is-ai' : ''}" data-slot="${i}">
          <span class="material-symbols-rounded" style="font-size: 16px;">${slot.isAI ? 'smart_toy' : 'person'}</span>
          <span>${slot.isAI ? 'AI 봇' : '직접 조작'}</span>
        </button>
      </div>
      <input type="text" class="slot-name-input" data-slot="${i}" maxlength="12" value="${escapeHtml(slot.name)}" placeholder="플레이어 이름" />
      <div class="char-picker">
        ${CHARACTER_LIST.map((cid) => {
          const c = CHARACTERS[cid];
          const img = isHardcore ? c.imgHardcore : c.imgNormal;
          const label = isHardcore ? c.nameHardcore : c.nameNormal;
          const takenByIdx = claimedByHigher.has(cid) ? claimedByHigher.get(cid) : null;
          const isTaken = takenByIdx !== null;
          const isSelected = slot.charId === cid;
          return `
            <button
              type="button"
              class="char-thumb-btn ${isSelected ? 'selected' : ''} ${isTaken ? 'taken' : ''}"
              data-slot="${i}"
              data-char="${cid}"
              ${isTaken ? `disabled title="P${takenByIdx + 1}이(가) 먼저 선택한 캐릭터입니다"` : ''}
            >
              ${isTaken ? `<em class="char-taken-tag">P${takenByIdx + 1}</em>` : ''}
              <img src="${img}" alt="${label}" />
              <span>${label}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="slot-skill-box">
        ${
          isHardcore
            ? `<strong>${charDef.nameHardcore} · ${charDef.skillName}</strong><p>${charDef.skillDesc}</p>`
            : `<strong>${charDef.nameNormal} (${charDef.title})</strong><p>일반 모드에서는 모든 캐릭터가 동일한 전통 윷놀이 규칙으로 겨룹니다.</p>`
        }
      </div>
    `;
    playersSetupGrid.appendChild(card);
  }
}

playersSetupGrid.addEventListener('click', (e) => {
  const aiBtn = e.target.closest('.ai-toggle');
  if (aiBtn) {
    const idx = Number(aiBtn.dataset.slot);
    setupState.slots[idx].isAI = !setupState.slots[idx].isAI;
    renderSetupScreen();
    return;
  }

  const charBtn = e.target.closest('.char-thumb-btn');
  if (charBtn && !charBtn.disabled) {
    const idx = Number(charBtn.dataset.slot);
    if (selectSlotCharacter(idx, charBtn.dataset.char)) {
      renderSetupScreen();
    }
  }
});

playersSetupGrid.addEventListener('input', (e) => {
  const input = e.target.closest('.slot-name-input');
  if (!input) return;
  const idx = Number(input.dataset.slot);
  setupState.slots[idx].name = input.value;
});

/* =========================================================
   7. Game Initialization & Board Geometry
   ========================================================= */
let engine = null;
let selectedPieceId = null;
let isAnimating = false;
let aiTimer = null;
let lastLandedKey = null;

const boardBgNormal = document.getElementById('board-bg-normal');
const boardBgHardcore = document.getElementById('board-bg-hardcore');
const boardNodesLayer = document.getElementById('board-nodes-layer');
const boardParticlesLayer = document.getElementById('board-particles-layer');
const boardPiecesLayer = document.getElementById('board-pieces-layer');
const btnFinishGoal = document.getElementById('btn-finish-goal');
const playersPanel = document.getElementById('players-panel');
const turnBannerDot = document.getElementById('turn-banner-dot');
const turnBannerText = document.getElementById('turn-banner-text');
const turnPhaseHint = document.getElementById('turn-phase-hint');
const btnThrowYut = document.getElementById('btn-throw-yut');
const btnThrowLabel = document.getElementById('btn-throw-label');
const pendingThrowsSection = document.getElementById('pending-throws-section');
const pendingThrowsList = document.getElementById('pending-throws-list');
const btnDeployPiece = document.getElementById('btn-deploy-piece');
const btnZeroSkip = document.getElementById('btn-zero-skip');
const skillActionCard = document.getElementById('skill-action-card');
const gameLogList = document.getElementById('game-log-list');
const turnCounterBadge = document.getElementById('turn-counter-badge');

const btnStartGame = document.getElementById('btn-start-game');
btnStartGame.addEventListener('click', () => {
  startNewGame();
});

function startNewGame() {
  clearTimeout(aiTimer);
  isAnimating = false;
  selectedPieceId = null;
  ensureUniqueSlotCharacters();

  const activePlayers = setupState.slots.slice(0, setupState.playerCount).map((s, idx) => ({
    name: s.name.trim() || `플레이어 ${idx + 1}`,
    charId: s.charId,
    isAI: s.isAI,
  }));

  engine = new YutGameEngine({
    mode: setupState.mode,
    players: activePlayers,
  });

  // Toggle pre-mounted 3D stone board background
  boardBgNormal.style.display = engine.mode === 'hardcore' ? 'none' : 'block';
  boardBgHardcore.style.display = engine.mode === 'hardcore' ? 'block' : 'none';

  headerModeBadge.textContent = engine.mode === 'hardcore' ? '하드코어 모드' : '일반 모드';
  headerModeBadge.className = `brand-badge ${engine.mode === 'hardcore' ? 'hardcore' : ''}`;

  switchScreen('game');
  renderGame();
  showToast(`${engine.mode === 'hardcore' ? '하드코어' : '일반'} 모드 경기를 시작합니다!`, 'success', 'sports_esports');
  scheduleAIIfNeeded();
}

function confirmLeaveGame(onConfirm) {
  openModal({
    title: '경기 종료 확인',
    icon: 'logout',
    bodyHtml: '<p style="font-size: 0.92rem; color: var(--text-secondary);">진행 중인 윷놀이 경기를 종료하고 이동하시겠습니까?</p>',
    buttons: [
      { label: '계속 하기', variant: 'btn-secondary' },
      {
        label: '나가기',
        variant: 'btn-danger',
        onClick: () => {
          clearTimeout(aiTimer);
          onConfirm();
        },
      },
    ],
  });
}

document.getElementById('btn-leave-game').addEventListener('click', () => {
  if (engine && engine.phase !== 'GAME_OVER') {
    confirmLeaveGame(() => {
      renderSetupScreen();
      switchScreen('setup');
    });
  } else {
    renderSetupScreen();
    switchScreen('setup');
  }
});

/* =========================================================
   8. 420x236 Animated WebP Yut Motion Overlay
   ========================================================= */
const motionOverlay = document.getElementById('motion-overlay');
const motionImage = document.getElementById('motion-image');
const motionResultTitle = document.getElementById('motion-result-title');
const motionResultSub = document.getElementById('motion-result-sub');
const btnSkipMotion = document.getElementById('btn-skip-motion');

const motionBlobCache = new Map();
let activeMotionObjectUrl = null;
let motionResolve = null;
let motionTimeout = null;
let motionFallbackTimeout = null;

// Preload all 6 animated WebP files into memory blobs so playback starts instantly at frame 0
Object.values(YUT_RESULTS).forEach((res) => {
  if (!res.motion) return;
  fetch(res.motion)
    .then((r) => (r.ok ? r.blob() : null))
    .then((blob) => {
      if (blob) motionBlobCache.set(res.id, blob);
    })
    .catch(() => {
      // Ignore preload errors (e.g. file:// origin); fallback URL will be used
    });
});

function clearActiveMotionObjectUrl() {
  if (activeMotionObjectUrl) {
    URL.revokeObjectURL(activeMotionObjectUrl);
    activeMotionObjectUrl = null;
  }
}

function finishCurrentMotion() {
  if (!motionResolve) return;
  clearTimeout(motionTimeout);
  clearTimeout(motionFallbackTimeout);
  motionImage.onload = null;
  motionImage.onerror = null;
  motionOverlay.classList.remove('open');
  motionImage.removeAttribute('src');
  clearActiveMotionObjectUrl();
  const r = motionResolve;
  motionResolve = null;
  r();
}

function playYutMotion(result) {
  return new Promise((resolve) => {
    motionResolve = resolve;
    motionResultTitle.textContent = `${result.name}!`;
    const stepText = result.steps > 0 ? `${result.steps}칸 전진` : '1칸 뒤로';
    motionResultSub.textContent = result.bonus ? `${stepText} · 한 번 더!` : stepText;

    const animDuration = result.duration || 1920;
    const holdAfterEndMs = 420; // Brief pause on final frame so result sticks are clearly visible
    const totalPlayMs = animDuration + holdAfterEndMs;

    clearTimeout(motionTimeout);
    clearTimeout(motionFallbackTimeout);
    clearActiveMotionObjectUrl();

    const startCompletionTimer = () => {
      clearTimeout(motionTimeout);
      motionTimeout = setTimeout(finishCurrentMotion, totalPlayMs);
    };

    motionImage.onload = startCompletionTimer;
    motionImage.onerror = () => {
      clearTimeout(motionTimeout);
      motionTimeout = setTimeout(finishCurrentMotion, 900);
    };

    // Fresh Object URL (or cache-busted path) guarantees loop=1 WebP restarts from frame 0
    const cachedBlob = motionBlobCache.get(result.id);
    if (cachedBlob) {
      activeMotionObjectUrl = URL.createObjectURL(cachedBlob);
      motionImage.src = activeMotionObjectUrl;
    } else {
      motionImage.src = `${result.motion}?t=${Date.now()}`;
    }

    motionOverlay.classList.add('open');
    sound.playThrow();

    // Safety ceiling in case onload never fires
    motionFallbackTimeout = setTimeout(finishCurrentMotion, totalPlayMs + 1500);
  });
}

btnSkipMotion.addEventListener('click', () => {
  finishCurrentMotion();
});

/* =========================================================
   9. Core Gameplay Actions
   ========================================================= */
async function handleThrow(dokkaebiChoice = null) {
  if (!engine || isAnimating || engine.phase !== 'THROW') return;
  isAnimating = true;
  setThrowButtonLoading(true);

  const outcome = dokkaebiChoice
    ? engine.useDokkaebiSkill(dokkaebiChoice)
    : engine.throwYut();

  if (!outcome) {
    isAnimating = false;
    setThrowButtonLoading(false);
    return;
  }

  if (dokkaebiChoice) {
    sound.playSkill();
    showToast(`방망이의 힘 발동! '${outcome.result.name}' 확정!`, 'skill', 'auto_awesome');
  }

  await playYutMotion(outcome.result);

  setThrowButtonLoading(false);
  isAnimating = false;
  selectedPieceId = null;

  if (outcome.bonusThrow) {
    showToast(`${outcome.result.name}! 한 번 더 던지세요!`, 'success', 'bolt');
  }

  if (outcome.autoSkipped) {
    renderGame();
    showToast('빽도가 나왔지만 판 위에 말이 없어 턴이 넘어갑니다.', 'warning', 'undo');
    setTimeout(() => {
      engine.skipUnplayableTurn();
      renderGame();
      scheduleAIIfNeeded();
    }, 950);
    return;
  }

  // Auto-select first movable option if only 1 piece group can move (convenience)
  autoHighlightSingleOption();
  renderGame();
  scheduleAIIfNeeded();
}

function setThrowButtonLoading(loading) {
  btnThrowYut.classList.toggle('is-loading', loading);
  if (loading) {
    btnThrowYut.innerHTML = `<span class="btn-spinner"></span><span>윷 던지는 중...</span>`;
  } else {
    btnThrowYut.innerHTML = `<span class="material-symbols-rounded">casino</span><span id="btn-throw-label">윷 던지기</span>`;
  }
}

btnThrowYut.addEventListener('click', () => {
  if (engine?.currentPlayer?.isAI) return;
  handleThrow(null);
});

btnDeployPiece.addEventListener('click', () => {
  if (!engine || isAnimating || engine.currentPlayer.isAI) return;
  const options = engine.getMovableOptions();
  const homeOpt = options.find((o) => !o.isZeroSkip && o.piece.node === HOME);
  if (!homeOpt) return;
  performMove(homeOpt.piece.id);
});

btnZeroSkip.addEventListener('click', () => {
  if (!engine || isAnimating || engine.currentPlayer.isAI) return;
  performMove(null);
});

btnFinishGoal.addEventListener('click', () => {
  if (!engine || isAnimating || engine.currentPlayer.isAI || !selectedPieceId) return;
  performMove(selectedPieceId);
});

function autoHighlightSingleOption() {
  if (!engine || engine.phase !== 'MOVE') return;
  const opts = engine.getMovableOptions();
  if (opts.length === 1 && !opts[0].isZeroSkip) {
    selectedPieceId = opts[0].piece.id;
  }
}

function spawnLandingParticles(nodeId, teamColor, isHardcore) {
  if (!boardParticlesLayer || nodeId === HOME || nodeId === FINISH) return;
  const node = BOARD_NODES[nodeId];
  if (!node) return;

  // Shockwave ring(s) right at character's feet
  const ringCount = isHardcore ? 2 : 1;
  for (let r = 0; r < ringCount; r++) {
    setTimeout(() => {
      const wave = document.createElement('span');
      wave.className = `landing-shockwave ${isHardcore ? 'hardcore' : ''}`;
      wave.style.left = `${node.x}%`;
      wave.style.top = `${node.y}%`;
      wave.style.setProperty('--pcolor', r === 0 ? teamColor : '#FDE047');
      boardParticlesLayer.appendChild(wave);
      setTimeout(() => wave.remove(), 700);
    }, r * 95);
  }

  // Burst particles radiating around feet
  const count = isHardcore ? 30 : 16;
  const palette = isHardcore
    ? [teamColor, '#F87171', '#FDE047', '#38BDF8', '#FFFFFF']
    : [teamColor, '#FDE68A', '#E0F2FE', '#FFFFFF'];

  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = `landing-particle ${isHardcore ? 'hardcore' : ''}`;

    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = isHardcore
      ? 26 + Math.random() * 52
      : 16 + Math.random() * 28;
    const dx = Math.cos(angle) * dist;
    // Slight upward bias so sparks leap around feet
    const dy = Math.sin(angle) * (dist * 0.62) - (isHardcore ? 14 : 6);
    const size = isHardcore
      ? 4.5 + Math.random() * 5.5
      : 3 + Math.random() * 3.5;
    const dur = isHardcore
      ? 480 + Math.random() * 320
      : 420 + Math.random() * 220;
    const color = palette[Math.floor(Math.random() * palette.length)];

    p.style.left = `${node.x}%`;
    p.style.top = `${node.y}%`;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.background = color;
    p.style.setProperty('--pcolor', color);
    p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
    p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
    p.style.setProperty('--dur', `${Math.round(dur)}ms`);

    boardParticlesLayer.appendChild(p);
    setTimeout(() => p.remove(), dur + 60);
  }
}

async function performMove(pieceId) {
  if (!engine || isAnimating || engine.phase !== 'MOVE') return;
  isAnimating = true;

  const movingPlayer = engine.currentPlayer;
  const events = engine.executeMove(pieceId, engine.selectedThrowUid);
  selectedPieceId = null;

  if (!events) {
    isAnimating = false;
    return;
  }

  // Landing bounce & foot particle burst
  if (!events.zeroSuppressed && events.destination !== null && events.destination !== FINISH) {
    lastLandedKey = `${movingPlayer.id}-${events.destination}`;
    spawnLandingParticles(events.destination, movingPlayer.color, engine.mode === 'hardcore');
    setTimeout(() => {
      lastLandedKey = null;
    }, 380);
  }

  // Play feedback sounds & toasts
  if (events.zeroSuppressed) {
    sound.playSkill();
    showToast('저승의 압박으로 이동 거리가 0칸이 되었습니다!', 'warning', 'block');
  } else {
    sound.playStep();
  }

  if (events.curseTriggered) {
    sound.playSkill();
    showToast('처녀귀신2의 원한의 표식에 걸려 강제 정지했습니다!', 'skill', 'skull');
  }
  if (events.curseCreatedAt !== null) {
    sound.playSkill();
    showToast(`잡힌 위치(${events.curseCreatedAt}번 칸)에 영구 원한의 표식이 새겨졌습니다!`, 'skill', 'auto_awesome');
  }
  if (events.pressureAppliedTo.length > 0) {
    sound.playSkill();
    showToast(`저승의 압박 발동! ${events.pressureAppliedTo.join(', ')}의 다음 이동 -1칸`, 'skill', 'compress');
  }
  if (events.capturedCount > 0) {
    sound.playCapture();
    showToast(`상대 말 ${events.capturedCount}개 잡기 성공! 추가 턴!`, 'success', 'swords');
  } else if (events.stacked) {
    sound.playStack();
    showToast('아군 말 업기 완료!', 'info', 'layers');
  }
  if (events.finishedCount > 0) {
    sound.playFinish();
    showToast(`말 ${events.finishedCount}개 완주!`, 'success', 'flag');
  }

  renderGame();

  if (events.winner) {
    sound.playWin();
    isAnimating = false;
    setTimeout(() => openWinnerModal(events.winner), 450);
    return;
  }

  setTimeout(() => {
    isAnimating = false;
    autoHighlightSingleOption();
    renderGame();
    scheduleAIIfNeeded();
  }, 320);
}

/* =========================================================
   10. Hardcore Active Skill Modals (Dokkaebi2 & Gumiho2)
   ========================================================= */
function openDokkaebiModal() {
  if (!engine || !engine.canUseDokkaebiSkill()) return;
  const p = engine.currentPlayer;
  openModal({
    title: `도깨비2 · 방망이의 힘 (남은 ${p.skillUsesLeft}회)`,
    icon: 'auto_awesome',
    bodyHtml: `
      <p style="font-size: 0.9rem; color: var(--text-secondary);">
        방망이를 휘둘러 <strong>윷(4칸)</strong> 또는 <strong>모(5칸)</strong> 중 원하는 패를 소환합니다.<br/>
        소환된 패도 정상적으로 추가 턴을 얻습니다.
      </p>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 6px;">
        <button type="button" class="btn btn-primary btn-lg" id="btn-choose-yut">윷 (4칸 + 추가턴)</button>
        <button type="button" class="btn btn-accent btn-lg" id="btn-choose-mo">모 (5칸 + 추가턴)</button>
      </div>
    `,
    buttons: [{ label: '취소', variant: 'btn-secondary' }],
  });

  document.getElementById('btn-choose-yut').addEventListener('click', () => {
    closeModal();
    handleThrow('yut');
  });
  document.getElementById('btn-choose-mo').addEventListener('click', () => {
    closeModal();
    handleThrow('mo');
  });
}

function openGumihoModal() {
  if (!engine || !engine.canUseGumihoSkill(engine.selectedThrowUid)) return;
  const p = engine.currentPlayer;
  const entry = engine.pendingThrows.find((t) => t.uid === engine.selectedThrowUid);
  const options = engine.getGumihoOptions(entry.uid);

  openModal({
    title: `구미호2 · 여우 홀림 (남은 ${p.skillUsesLeft}회)`,
    icon: 'auto_fix_high',
    bodyHtml: `
      <p style="font-size: 0.9rem; color: var(--text-secondary);">
        현재 선택한 <strong>'${entry.name}'</strong> 패를 어떤 인접 패로 변경할까요?
      </p>
      <div style="display: flex; gap: 10px; margin-top: 6px;" id="gumiho-choices">
        ${options
          .map(
            (opt) => `
          <button type="button" class="btn btn-primary btn-lg" style="flex:1;" data-target="${opt.id}">
            ${entry.name} → ${opt.name} (${opt.steps}칸)
          </button>
        `
          )
          .join('')}
      </div>
    `,
    buttons: [{ label: '취소', variant: 'btn-secondary' }],
  });

  document.getElementById('gumiho-choices').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-target]');
    if (!btn) return;
    const res = engine.useGumihoSkill(entry.uid, btn.dataset.target);
    closeModal();
    if (res) {
      sound.playSkill();
      showToast(`여우 홀림! '${res.oldName}' → '${res.newName}' 변경 완료!`, 'skill', 'auto_fix_high');
      selectedPieceId = null;
      autoHighlightSingleOption();
      renderGame();
    }
  });
}

function openWinnerModal(winner) {
  const rowsHtml = engine.players
    .map((p) => {
      const done = p.pieces.filter((pc) => pc.node === FINISH).length;
      const isWin = p.id === winner.id;
      return `
        <div class="rule-card" style="${isWin ? 'border-color: var(--success); background: rgba(16,185,129,0.08);' : ''}">
          <img src="${p.avatar}" alt="${p.charName}" />
          <div style="flex:1;">
            <h4>${isWin ? '🏆 ' : ''}${escapeHtml(p.name)} (${p.charName})</h4>
            <p>완주 ${done}/4 · 잡기 ${p.stats.captures}회 · 던지기 ${p.stats.throws}회${engine.mode === 'hardcore' ? ` · 스킬 ${p.stats.skillUses}회` : ''}</p>
          </div>
        </div>
      `;
    })
    .join('');

  openModal({
    title: `${winner.name} 승리!`,
    icon: 'emoji_events',
    bodyHtml: `
      <div style="text-align: center; padding: 8px 0;">
        <img src="${winner.avatar}" alt="${winner.charName}" style="width: 88px; height: 88px; border-radius: 20px; border: 3px solid ${winner.color}; object-fit: cover;" />
        <h2 style="margin-top: 10px; font-size: 1.3rem;">${escapeHtml(winner.name)} (${winner.charName}) 우승!</h2>
        <p style="font-size: 0.86rem; color: var(--text-muted); margin-top: 4px;">총 ${engine.turnNumber}턴 만에 말 4개를 모두 완주했습니다.</p>
      </div>
      ${rowsHtml}
    `,
    buttons: [
      {
        label: '로비로',
        variant: 'btn-secondary',
        onClick: () => {
          renderSetupScreen();
          switchScreen('setup');
        },
      },
      {
        label: '같은 설정으로 다시하기',
        variant: 'btn-primary',
        icon: 'replay',
        onClick: () => startNewGame(),
      },
    ],
  });
}

/* =========================================================
   11. AI Turn Loop
   ========================================================= */
function scheduleAIIfNeeded() {
  clearTimeout(aiTimer);
  if (!engine || engine.phase === 'GAME_OVER' || isAnimating) return;
  if (!engine.currentPlayer.isAI) return;

  aiTimer = setTimeout(async () => {
    if (!engine || engine.phase === 'GAME_OVER' || isAnimating || !engine.currentPlayer.isAI) return;

    if (engine.phase === 'THROW') {
      const dokkaebiChoice = decideDokkaebiSkill(engine);
      await handleThrow(dokkaebiChoice);
      return;
    }

    if (engine.phase === 'MOVE') {
      // Check Gumiho2 skill
      const charm = decideGumihoSkill(engine);
      if (charm) {
        const res = engine.useGumihoSkill(charm.throwUid, charm.targetId);
        if (res) {
          sound.playSkill();
          showToast(`[AI] 여우 홀림! '${res.oldName}' → '${res.newName}'`, 'skill', 'auto_fix_high');
          renderGame();
          scheduleAIIfNeeded();
          return;
        }
      }

      const best = chooseBestMove(engine);
      if (best) {
        engine.selectedThrowUid = best.throwUid;
        await performMove(best.isZeroSkip ? null : best.pieceId);
      } else {
        engine.skipUnplayableTurn();
        renderGame();
        scheduleAIIfNeeded();
      }
    }
  }, 650);
}

/* =========================================================
   12. Full Render Pipeline
   ========================================================= */
function renderGame() {
  if (!engine) return;
  const curr = engine.currentPlayer;

  // Turn banner
  turnBannerDot.style.backgroundColor = curr.color;
  turnBannerText.textContent = `${curr.name} (${curr.charName})${curr.isAI ? ' [AI]' : ''}의 차례`;
  turnCounterBadge.textContent = `${engine.turnNumber}턴`;

  if (engine.phase === 'THROW') {
    turnPhaseHint.textContent =
      engine.throwsRemaining > 1
        ? `추가 턴! 윷을 던져주세요. (남은 횟수 ${engine.throwsRemaining}회)`
        : '윷을 던져주세요.';
  } else if (engine.phase === 'MOVE') {
    turnPhaseHint.textContent = curr.pressureActive
      ? '저승의 압박 상태(-1칸)! 이동할 말을 선택하세요.'
      : '보유한 윷 패로 이동할 말을 선택하세요.';
  } else {
    turnPhaseHint.textContent = '경기가 종료되었습니다.';
  }

  renderPlayersPanel();
  renderBoardNodesAndPieces();
  renderControlsPanel();
  renderLogList();
}

function renderPlayersPanel() {
  playersPanel.innerHTML = engine.players
    .map((p, idx) => {
      const isTurn = idx === engine.currentPlayerIndex && engine.phase !== 'GAME_OVER';
      const charDef = CHARACTERS[p.charId];
      const dotsHtml = p.pieces
        .map((pc, i) => {
          const cls = pc.node === FINISH ? 'finished' : pc.node !== HOME ? 'on-board' : '';
          const txt = pc.node === FINISH ? '✓' : i + 1;
          return `<span class="piece-dot ${cls}" title="말 ${i + 1}">${txt}</span>`;
        })
        .join('');

      const skillPill =
        engine.mode === 'hardcore'
          ? `<span class="status-pill skill">
               <span class="material-symbols-rounded" style="font-size:14px;">auto_awesome</span>
               ${charDef.skillName}${charDef.skillType === 'active' ? ` (${p.skillUsesLeft}회)` : ' (패시브)'}
             </span>`
          : '';

      const pressurePill = p.pressureActive
        ? `<span class="status-pill pressure">
             <span class="material-symbols-rounded" style="font-size:14px;">compress</span>
             저승의 압박 (-1칸)
           </span>`
        : '';

      return `
        <div class="player-card ${isTurn ? 'active-turn' : ''}" style="${isTurn ? `border-color: ${p.color};` : ''}">
          <div class="player-card-row">
            <img class="player-avatar" src="${p.avatar}" alt="${p.charName}" style="border-color: ${p.color};" />
            <div class="player-meta">
              <div class="player-name-line">
                <span class="player-name">${escapeHtml(p.name)}</span>
                ${isTurn ? `<span class="turn-chip" style="background:${p.color};">진행 중</span>` : ''}
                ${p.isAI ? `<span class="brand-badge" style="font-size:0.65rem;">AI</span>` : ''}
              </div>
              <div class="player-char-sub">
                <span>${p.charName}</span>
                <span>·</span>
                <span>잡기 ${p.stats.captures}</span>
              </div>
            </div>
          </div>
          <div class="piece-dots">${dotsHtml}</div>
          ${skillPill || pressurePill ? `<div class="status-pills">${skillPill}${pressurePill}</div>` : ''}
        </div>
      `;
    })
    .join('');
}

function renderBoardNodesAndPieces() {
  const curr = engine.currentPlayer;
  const movableOptions = engine.phase === 'MOVE' && !curr.isAI ? engine.getMovableOptions() : [];
  const selectedOpt = movableOptions.find((o) => !o.isZeroSkip && o.piece.id === selectedPieceId) || null;
  const destNode = selectedOpt ? selectedOpt.destination : null;

  // 1. Render 29 Nodes
  boardNodesLayer.innerHTML = '';
  for (const node of BOARD_NODES) {
    const el = document.createElement('div');
    const isCursed = engine.mode === 'hardcore' && engine.curseTiles.has(node.id);
    const isDest = destNode === node.id;

    el.className = `board-node ${node.type} ${isCursed ? 'cursed' : ''} ${isDest ? 'dest-highlight' : ''}`;
    el.style.left = `${node.x}%`;
    el.style.top = `${node.y}%`;

    el.innerHTML = isCursed
      ? `<span class="curse-badge" title="처녀귀신2 원한의 표식 (영구 유지: 상대 강제 정지)">
           <span class="material-symbols-rounded" style="font-size:13px;">skull</span>
         </span>`
      : '';

    if (isDest && selectedOpt) {
      el.title = '클릭하여 이 칸으로 이동';
      el.addEventListener('click', () => performMove(selectedOpt.piece.id));
    }

    boardNodesLayer.appendChild(el);
  }

  // Show Finish Goal button if selected piece finishes
  if (destNode === FINISH && selectedOpt) {
    btnFinishGoal.style.display = 'flex';
  } else {
    btnFinishGoal.style.display = 'none';
  }

  // 2. Render On-Board Pieces (Grouped by player+node for stacked tokens)
  boardPiecesLayer.innerHTML = '';
  const selectablePieceIds = new Set(
    movableOptions.filter((o) => !o.isZeroSkip).map((o) => o.piece.id)
  );

  for (const player of engine.players) {
    const byNode = new Map();
    for (const pc of player.pieces) {
      if (pc.node === HOME || pc.node === FINISH) continue;
      if (!byNode.has(pc.node)) byNode.set(pc.node, []);
      byNode.get(pc.node).push(pc);
    }

    for (const [nodeId, group] of byNode.entries()) {
      const node = BOARD_NODES[nodeId];
      const repPiece = group[0];
      const isSelectable = group.some((g) => selectablePieceIds.has(g.id));
      const isSelected = group.some((g) => g.id === selectedPieceId);

      const isJustLanded = lastLandedKey === `${player.id}-${nodeId}`;
      const isFaceRight = REVERSE_FACING_NODES.has(nodeId);
      const token = document.createElement('div');
      token.className = `piece-token ${isFaceRight ? 'face-right' : ''} ${isSelectable ? 'selectable' : ''} ${isSelected ? 'selected-piece' : ''} ${isJustLanded ? 'just-landed' : ''}`;
      token.style.left = `${node.x}%`;
      token.style.top = `${node.y}%`;

      token.innerHTML = `
        <span class="piece-foot-ring" style="--team-color: ${player.color};"></span>
        <img src="${player.avatar}" alt="${player.charName}" />
        ${group.length > 1 ? `<span class="stack-count-badge">×${group.length}</span>` : ''}
      `;

      if (isSelectable) {
        token.title = isSelected ? '한 번 더 클릭하면 이동합니다' : '클릭하여 이동 경로 미리보기';
        token.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isSelected) {
            performMove(repPiece.id);
          } else {
            selectedPieceId = repPiece.id;
            renderGame();
          }
        });
      }

      boardPiecesLayer.appendChild(token);
    }
  }
}

function renderControlsPanel() {
  const curr = engine.currentPlayer;
  const isHumanTurn = !curr.isAI && engine.phase !== 'GAME_OVER';

  // Throw Button
  const canThrow = isHumanTurn && engine.phase === 'THROW' && engine.throwsRemaining > 0;
  btnThrowYut.disabled = !canThrow || isAnimating;
  if (!isAnimating) {
    btnThrowYut.innerHTML = `
      <span class="material-symbols-rounded">casino</span>
      <span id="btn-throw-label">${
        engine.phase === 'THROW'
          ? engine.throwsRemaining > 1
            ? `윷 던지기 (추가 ${engine.throwsRemaining}회)`
            : '윷 던지기'
          : '말 이동 중'
      }</span>
    `;
  }

  // Pending Throws
  if (engine.pendingThrows.length > 0) {
    pendingThrowsSection.style.display = 'block';
    pendingThrowsList.innerHTML = engine.pendingThrows
      .map((t) => {
        const eff = engine.getEffectiveSteps(t, curr);
        const selected = t.uid === engine.selectedThrowUid;
        const stepTag = eff !== t.steps ? `${t.steps}→${eff}칸` : `${t.steps > 0 ? '+' : ''}${t.steps}칸`;
        return `
          <button type="button" class="throw-chip ${selected ? 'selected' : ''} ${t.charmed ? 'charmed' : ''}" data-uid="${t.uid}">
            <span>${t.name}</span>
            <span style="font-size:0.74rem; opacity:0.85;">(${stepTag})</span>
          </button>
        `;
      })
      .join('');
  } else {
    pendingThrowsSection.style.display = 'none';
  }

  // Deploy New Piece & Zero-Skip buttons
  const options = isHumanTurn && engine.phase === 'MOVE' ? engine.getMovableOptions() : [];
  const hasZeroSkip = options.some((o) => o.isZeroSkip);
  const homeOpt = options.find((o) => !o.isZeroSkip && o.piece.node === HOME);

  btnZeroSkip.style.display = hasZeroSkip ? 'inline-flex' : 'none';
  if (homeOpt) {
    btnDeployPiece.style.display = 'inline-flex';
    const isHomeSelected = selectedPieceId === homeOpt.piece.id;
    btnDeployPiece.className = `btn ${isHomeSelected ? 'btn-primary' : 'btn-secondary'} new-piece-btn`;
    btnDeployPiece.innerHTML = `
      <span class="material-symbols-rounded">${isHomeSelected ? 'check_circle' : 'add_circle'}</span>
      <span>${isHomeSelected ? `출발 확정 (${homeOpt.destination}번 칸)` : '새 말 출발시키기'}</span>
    `;
  } else {
    btnDeployPiece.style.display = 'none';
  }

  // Hardcore Skill Card
  if (engine.mode === 'hardcore' && engine.phase !== 'GAME_OVER') {
    const charDef = CHARACTERS[curr.charId];
    skillActionCard.style.display = 'flex';

    let actionBtnHtml = '';
    if (curr.charId === 'dokkaebi') {
      const canUse = isHumanTurn && engine.canUseDokkaebiSkill(curr);
      actionBtnHtml = `
        <button type="button" class="btn btn-accent" id="btn-trigger-dokkaebi" ${canUse ? '' : 'disabled'}>
          <span class="material-symbols-rounded">auto_awesome</span>
          <span>방망이의 힘 사용 (${curr.skillUsesLeft}/2)</span>
        </button>
      `;
    } else if (curr.charId === 'gumiho') {
      const canUse = isHumanTurn && engine.canUseGumihoSkill(engine.selectedThrowUid, curr);
      actionBtnHtml = `
        <button type="button" class="btn btn-accent" id="btn-trigger-gumiho" ${canUse ? '' : 'disabled'}>
          <span class="material-symbols-rounded">auto_fix_high</span>
          <span>여우 홀림 사용 (${curr.skillUsesLeft}/3)</span>
        </button>
      `;
    }

    skillActionCard.innerHTML = `
      <h4>
        <span>${curr.charName} · ${charDef.skillName}</span>
        <span class="brand-badge ${charDef.skillType === 'active' ? 'hardcore' : ''}">${charDef.skillType === 'active' ? '액티브' : '패시브'}</span>
      </h4>
      <p>${charDef.skillDesc}</p>
      ${actionBtnHtml}
    `;

    const dokBtn = document.getElementById('btn-trigger-dokkaebi');
    if (dokBtn) dokBtn.addEventListener('click', openDokkaebiModal);

    const gumBtn = document.getElementById('btn-trigger-gumiho');
    if (gumBtn) gumBtn.addEventListener('click', openGumihoModal);
  } else {
    skillActionCard.style.display = 'none';
  }
}

pendingThrowsList.addEventListener('click', (e) => {
  const chip = e.target.closest('.throw-chip');
  if (!chip || !engine || engine.currentPlayer.isAI) return;
  engine.selectedThrowUid = Number(chip.dataset.uid);
  selectedPieceId = null;
  autoHighlightSingleOption();
  renderGame();
});

function renderLogList() {
  gameLogList.innerHTML = engine.logs
    .slice(0, 18)
    .map(
      (l) => `
      <div class="log-item ${l.type}">
        <strong style="opacity:0.7;">[${l.turn}T]</strong> ${escapeHtml(l.text)}
      </div>
    `
    )
    .join('');
}

// Initial setup render & lobby BGM
renderSetupScreen();
syncBgmForScreen('intro');

/* =========================================================
   13. PWA Service Worker Registration & Install Prompt
   ========================================================= */
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration errors in unsupported/restricted environments
    });
  });
}

const installPwaBtn = document.getElementById('btn-install-pwa');
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (installPwaBtn) {
    installPwaBtn.style.display = 'inline-flex';
  }
});

if (installPwaBtn) {
  installPwaBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installPwaBtn.style.display = 'none';
    if (outcome === 'accepted') {
      showToast('앱 설치를 시작합니다!', 'success', 'install_mobile');
    }
  });
}

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (installPwaBtn) {
    installPwaBtn.style.display = 'none';
  }
  showToast('귀신 윷놀이 앱이 설치되었습니다!', 'success', 'check_circle');
});
