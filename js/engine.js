// Core Yutnori Game Engine (Normal + Hardcore 4-Character Skills, 2~4 Players)

import {
  HOME,
  FINISH,
  calculateMovePath,
  getNodesAhead1To2,
} from './board.js';

export const CHARACTERS = {
  dokkaebi: {
    id: 'dokkaebi',
    nameNormal: '도깨비',
    nameHardcore: '도깨비2',
    title: '힘과 변칙',
    color: '#E11D48',
    colorSoft: 'rgba(225, 29, 72, 0.16)',
    imgNormal: 'assets/characters/dokkaebi1.webp',
    imgHardcore: 'assets/characters/dokkaebi2.webp',
    skillName: '방망이의 힘',
    skillType: 'active',
    maxUses: 2,
    skillDesc: '1게임당 누적 2회, 방망이의 힘으로 윷과 모 중 원하는 패를 직접 사용합니다.',
  },
  gumiho: {
    id: 'gumiho',
    nameNormal: '구미호',
    nameHardcore: '구미호2',
    title: '유혹과 교란',
    color: '#D97706',
    colorSoft: 'rgba(217, 119, 6, 0.16)',
    imgNormal: 'assets/characters/gumiho1.webp',
    imgHardcore: 'assets/characters/gumiho2.webp',
    skillName: '여우 홀림',
    skillType: 'active',
    maxUses: 3,
    skillDesc: '1게임당 누적 3회, 던진 도·개·걸 중 하나를 인접한 패(도↔개, 개↔걸)로 변경합니다.',
  },
  grimreaper: {
    id: 'grimreaper',
    nameNormal: '저승사자',
    nameHardcore: '저승사자2',
    title: '사신의 추격',
    color: '#4F46E5',
    colorSoft: 'rgba(79, 70, 229, 0.16)',
    imgNormal: 'assets/characters/grimreaper1.webp',
    imgHardcore: 'assets/characters/grimreaper2.webp',
    skillName: '저승의 압박',
    skillType: 'passive',
    maxUses: Infinity,
    skillDesc: '자신의 말이 상대 말 바로 뒤(1~2칸 차이)에 멈추면, 다음 턴 그 상대의 이동 거리를 1칸 축소시킵니다.',
  },
  ghost: {
    id: 'ghost',
    nameNormal: '처녀귀신',
    nameHardcore: '처녀귀신2',
    title: '원한과 집착',
    color: '#0D9488',
    colorSoft: 'rgba(13, 148, 136, 0.16)',
    imgNormal: 'assets/characters/ghost1.webp',
    imgHardcore: 'assets/characters/ghost2.webp',
    skillName: '원한의 표식',
    skillType: 'passive',
    maxUses: Infinity,
    skillDesc: '자신의 말이 잡힌 위치에 영구적인 원한의 표식을 남겨, 지나가는 상대 말을 강제로 정지시킵니다.',
  },
};

export const CHARACTER_LIST = ['dokkaebi', 'gumiho', 'grimreaper', 'ghost'];

export const YUT_RESULTS = {
  backdo: { id: 'backdo', name: '빽도', steps: -1, bonus: false, motion: 'assets/motion/backdo.webp', duration: 1920 },
  do:     { id: 'do',     name: '도',   steps: 1,  bonus: false, motion: 'assets/motion/do.webp',     duration: 1920 },
  gae:    { id: 'gae',    name: '개',   steps: 2,  bonus: false, motion: 'assets/motion/gae.webp',    duration: 1920 },
  geol:   { id: 'geol',   name: '걸',   steps: 3,  bonus: false, motion: 'assets/motion/geol.webp',   duration: 1920 },
  yut:    { id: 'yut',    name: '윷',   steps: 4,  bonus: true,  motion: 'assets/motion/yut.webp',    duration: 1920 },
  mo:     { id: 'mo',     name: '모',   steps: 5,  bonus: true,  motion: 'assets/motion/mo.webp',     duration: 1920 },
};

// Adjacent targets for Gumiho2 skill (within Do / Gae / Geol)
export const GUMIHO_ADJACENT = {
  do: ['gae'],
  gae: ['do', 'geol'],
  geol: ['gae'],
};

// Exact 16-part Yut probability table:
// Do 18.75% (3/16), Gae 37.5% (6/16), Geol 25% (4/16),
// Yut 6.25% (1/16), Mo 6.25% (1/16), Backdo 6.25% (1/16)
const YUT_PROBABILITY_TABLE = [
  { id: 'backdo', weight: 1 },
  { id: 'do',     weight: 3 },
  { id: 'gae',    weight: 6 },
  { id: 'geol',   weight: 4 },
  { id: 'yut',    weight: 1 },
  { id: 'mo',     weight: 1 },
];

export function rollRandomYut() {
  const total = YUT_PROBABILITY_TABLE.reduce((acc, item) => acc + item.weight, 0);
  let r = Math.random() * total;
  for (const item of YUT_PROBABILITY_TABLE) {
    r -= item.weight;
    if (r <= 0) return YUT_RESULTS[item.id];
  }
  return YUT_RESULTS.gae;
}

let throwUidCounter = 1;

export class YutGameEngine {
  /**
   * @param {{ mode: 'normal'|'hardcore', players: Array<{ name: string, charId: string, isAI: boolean }> }} config
   */
  constructor(config) {
    this.mode = config.mode; // 'normal' | 'hardcore'
    this.turnNumber = 1;
    this.currentPlayerIndex = 0;
    this.phase = 'THROW'; // 'THROW' | 'MOVE' | 'GAME_OVER'
    this.throwsRemaining = 1;
    this.pendingThrows = []; // Array<{ uid, resultId, name, steps, bonus, charmed?: boolean }>
    this.selectedThrowUid = null;
    this.winner = null;

    // Permanent Ghost2 curse tiles: Map<nodeId, ownerPlayerId>
    this.curseTiles = new Map();

    // Event log for HUD / recap
    this.logs = [];

    this.players = config.players.map((p, idx) => {
      const charDef = CHARACTERS[p.charId];
      return {
        id: idx,
        name: p.name || `플레이어 ${idx + 1}`,
        charId: p.charId,
        charName: this.mode === 'hardcore' ? charDef.nameHardcore : charDef.nameNormal,
        avatar: this.mode === 'hardcore' ? charDef.imgHardcore : charDef.imgNormal,
        color: charDef.color,
        colorSoft: charDef.colorSoft,
        isAI: !!p.isAI,
        skillUsesLeft: this.mode === 'hardcore' ? charDef.maxUses : 0,
        // Grim Reaper2 debuff: reduces next forward move distance by 1
        pressureActive: false,
        pressureSource: null,
        // Stats
        stats: {
          throws: 0,
          captures: 0,
          captured: 0,
          skillUses: 0,
        },
        pieces: [0, 1, 2, 3].map((pieceIdx) => ({
          id: `${idx}-${pieceIdx}`,
          pieceIdx,
          playerId: idx,
          node: HOME,
          history: [],
        })),
      };
    });

    this.addLog(`${this.mode === 'hardcore' ? '하드코어 모드' : '일반 모드'} 게임이 시작되었습니다.`);
  }

  get currentPlayer() {
    return this.players[this.currentPlayerIndex];
  }

  addLog(text, type = 'info') {
    this.logs.unshift({
      turn: this.turnNumber,
      text,
      type,
      timestamp: Date.now(),
    });
    if (this.logs.length > 40) this.logs.pop();
  }

  /**
   * Perform a normal random Yut throw.
   */
  throwYut() {
    if (this.phase !== 'THROW' || this.throwsRemaining <= 0) {
      return null;
    }
    const result = rollRandomYut();
    return this._applyThrowResult(result, false);
  }

  /**
   * Dokkaebi2 Active Skill: choose 'yut' or 'mo' directly (max 2 uses per game).
   */
  canUseDokkaebiSkill(player = this.currentPlayer) {
    return (
      this.mode === 'hardcore' &&
      this.phase === 'THROW' &&
      this.throwsRemaining > 0 &&
      player.charId === 'dokkaebi' &&
      player.skillUsesLeft > 0
    );
  }

  useDokkaebiSkill(choiceId) {
    const player = this.currentPlayer;
    if (!this.canUseDokkaebiSkill(player)) return null;
    if (choiceId !== 'yut' && choiceId !== 'mo') return null;

    player.skillUsesLeft -= 1;
    player.stats.skillUses += 1;
    const result = YUT_RESULTS[choiceId];
    this.addLog(`[방망이의 힘] ${player.name}(${player.charName})이(가) '${result.name}'을(를) 소환했습니다! (남은 횟수: ${player.skillUsesLeft})`, 'skill');
    return this._applyThrowResult(result, true);
  }

  _applyThrowResult(result, fromSkill) {
    const player = this.currentPlayer;
    player.stats.throws += 1;
    this.throwsRemaining -= 1;

    const throwEntry = {
      uid: throwUidCounter++,
      resultId: result.id,
      name: result.name,
      steps: result.steps,
      bonus: result.bonus,
      fromSkill,
      charmed: false,
    };
    this.pendingThrows.push(throwEntry);

    if (result.bonus) {
      this.throwsRemaining += 1;
      this.addLog(`${player.name} — ${result.name}! 한 번 더 던질 수 있습니다.`, 'bonus');
    } else if (!fromSkill) {
      this.addLog(`${player.name} — ${result.name}(${result.steps > 0 ? '+' : ''}${result.steps}칸)`);
    }

    // Check if throwing phase is complete
    let autoSkipped = false;
    if (this.throwsRemaining === 0) {
      this.phase = 'MOVE';
      this.selectedThrowUid = this.pendingThrows[0]?.uid ?? null;

      // Edge case: only Backdo(s) in pendingThrows and no pieces on board
      if (!this.hasAnyValidMove()) {
        autoSkipped = true;
      }
    }

    return {
      result,
      throwEntry,
      bonusThrow: result.bonus,
      autoSkipped,
    };
  }

  /**
   * Gumiho2 Active Skill: charm a pending Do/Gae/Geol into an adjacent result (max 3 uses per game).
   */
  canUseGumihoSkill(throwUid, player = this.currentPlayer) {
    if (
      this.mode !== 'hardcore' ||
      this.phase !== 'MOVE' ||
      player.charId !== 'gumiho' ||
      player.skillUsesLeft <= 0
    ) {
      return false;
    }
    const entry = this.pendingThrows.find((t) => t.uid === throwUid);
    if (!entry) return false;
    return Boolean(GUMIHO_ADJACENT[entry.resultId]);
  }

  getGumihoOptions(throwUid) {
    const entry = this.pendingThrows.find((t) => t.uid === throwUid);
    if (!entry || !GUMIHO_ADJACENT[entry.resultId]) return [];
    return GUMIHO_ADJACENT[entry.resultId].map((id) => YUT_RESULTS[id]);
  }

  useGumihoSkill(throwUid, targetResultId) {
    const player = this.currentPlayer;
    if (!this.canUseGumihoSkill(throwUid, player)) return null;
    const entry = this.pendingThrows.find((t) => t.uid === throwUid);
    const allowed = GUMIHO_ADJACENT[entry.resultId] || [];
    if (!allowed.includes(targetResultId)) return null;

    const oldName = entry.name;
    const nextRes = YUT_RESULTS[targetResultId];
    entry.resultId = nextRes.id;
    entry.name = nextRes.name;
    entry.steps = nextRes.steps;
    entry.charmed = true;

    player.skillUsesLeft -= 1;
    player.stats.skillUses += 1;
    this.addLog(`[여우 홀림] ${player.name}(${player.charName})이(가) '${oldName}'을(를) '${nextRes.name}'(으)로 변경! (남은 횟수: ${player.skillUsesLeft})`, 'skill');
    return { entry, oldName, newName: nextRes.name };
  }

  /**
   * Effective steps considering Grim Reaper2's '저승의 압박' debuff.
   */
  getEffectiveSteps(throwEntry, player = this.currentPlayer) {
    if (!throwEntry) return 0;
    if (player.pressureActive && throwEntry.steps > 0) {
      return Math.max(0, throwEntry.steps - 1);
    }
    return throwEntry.steps;
  }

  /**
   * Returns all pieces stacked together with `piece` (same player, same on-board node).
   */
  getStackedGroup(piece) {
    const player = this.players[piece.playerId];
    if (piece.node === HOME || piece.node === FINISH) {
      return [piece];
    }
    return player.pieces.filter((p) => p.node === piece.node);
  }

  /**
   * Get valid movable piece groups & preview paths for a given throwEntry.
   */
  getMovableOptions(throwUid = this.selectedThrowUid) {
    const player = this.currentPlayer;
    const entry = this.pendingThrows.find((t) => t.uid === throwUid);
    if (!entry) return [];

    const effSteps = this.getEffectiveSteps(entry, player);

    // Special case: suppressed Do -> 0 steps (consume throw without moving)
    if (effSteps === 0) {
      return [{
        isZeroSkip: true,
        piece: null,
        group: [],
        path: [],
        destination: null,
        triggeredCurse: false,
        cursedNode: null,
      }];
    }

    const seenNodes = new Set();
    const options = [];

    for (const piece of player.pieces) {
      if (piece.node === FINISH) continue;

      // Backdo cannot bring a piece out from HOME
      if (effSteps < 0 && piece.node === HOME) continue;

      // Deduplicate pieces at HOME (only need one representative) or stacked at same node
      const groupKey = piece.node === HOME ? 'HOME' : `NODE_${piece.node}`;
      if (seenNodes.has(groupKey)) continue;
      seenNodes.add(groupKey);

      const group = this.getStackedGroup(piece);
      const calc = calculateMovePath(
        piece.node,
        effSteps,
        piece.history,
        this.mode === 'hardcore' ? this.curseTiles : new Map(),
        player.id
      );

      options.push({
        isZeroSkip: false,
        piece,
        group,
        path: calc.path,
        destination: calc.destination,
        triggeredCurse: calc.triggeredCurse,
        cursedNode: calc.cursedNode,
        effectiveSteps: effSteps,
      });
    }

    return options;
  }

  hasAnyValidMove() {
    for (const entry of this.pendingThrows) {
      if (this.getMovableOptions(entry.uid).length > 0) {
        return true;
      }
    }
    return false;
  }

  /**
   * Skip unplayable Backdo turn when no pieces are on board.
   */
  skipUnplayableTurn() {
    const player = this.currentPlayer;
    this.addLog(`${player.name} — 빽도가 나왔으나 판 위에 말이 없어 턴이 넘어갑니다.`, 'warn');
    this.pendingThrows = [];
    this.selectedThrowUid = null;
    this._endTurn();
  }

  /**
   * Execute a move for a chosen piece (or zero-step suppressed skip) using `throwUid`.
   */
  executeMove(pieceId, throwUid = this.selectedThrowUid) {
    if (this.phase !== 'MOVE') return null;

    const player = this.currentPlayer;
    const throwIdx = this.pendingThrows.findIndex((t) => t.uid === throwUid);
    if (throwIdx === -1) return null;
    const entry = this.pendingThrows[throwIdx];
    const effSteps = this.getEffectiveSteps(entry, player);

    const events = {
      movedGroup: [],
      fromNode: HOME,
      path: [],
      destination: null,
      finishedCount: 0,
      stacked: false,
      capturedPlayers: [],
      capturedCount: 0,
      curseTriggered: false,
      curseCreatedAt: null,
      pressureAppliedTo: [],
      pressureConsumed: false,
      zeroSuppressed: false,
      bonusThrowGranted: false,
      winner: null,
    };

    // Consume throw entry
    this.pendingThrows.splice(throwIdx, 1);

    // Handle Grim Reaper2 pressure consumption
    if (player.pressureActive && entry.steps > 0) {
      player.pressureActive = false;
      player.pressureSource = null;
      events.pressureConsumed = true;
    }

    // Suppressed Do -> 0 steps
    if (effSteps === 0) {
      events.zeroSuppressed = true;
      this.addLog(`[저승의 압박] ${player.name}의 '${entry.name}'이(가) 압박으로 무효화(0칸)되었습니다!`, 'skill');
      this._afterMoveTransition(events);
      return events;
    }

    const piece = player.pieces.find((p) => p.id === pieceId);
    if (!piece || piece.node === FINISH) return null;

    const group = this.getStackedGroup(piece);
    const fromNode = piece.node;
    const calc = calculateMovePath(
      fromNode,
      effSteps,
      piece.history,
      this.mode === 'hardcore' ? this.curseTiles : new Map(),
      player.id
    );

    events.movedGroup = group.map((p) => p.id);
    events.fromNode = fromNode;
    events.path = calc.path;
    events.destination = calc.destination;
    events.curseTriggered = calc.triggeredCurse;

    // Update piece positions & histories
    for (const p of group) {
      if (effSteps < 0) {
        if (p.history.length > 0 && fromNode !== 1) {
          p.history.pop();
        }
      } else if (fromNode !== HOME) {
        // Record stepped nodes except destination so backdo can retrace accurately
        p.history.push(fromNode);
        for (let i = 0; i < calc.path.length - 1; i++) {
          p.history.push(calc.path[i]);
        }
      } else {
        // Started from HOME: record nodes traversed before destination
        for (let i = 0; i < calc.path.length - 1; i++) {
          p.history.push(calc.path[i]);
        }
      }
      p.node = calc.destination;
    }

    if (calc.triggeredCurse) {
      this.addLog(`[원한의 표식] ${player.name}의 말이 원한에 사로잡혀 ${calc.destination}번 칸에 강제 정지했습니다!`, 'skill');
    }

    // Check Finish
    if (calc.destination === FINISH) {
      events.finishedCount = group.length;
      this.addLog(`${player.name}의 말 ${group.length}개가 완주했습니다!`, 'bonus');
    } else {
      // Check Stacking (friendly pieces already at destination, excluding the moved group)
      const movedIds = new Set(group.map((g) => g.id));
      const friendlyHere = player.pieces.filter(
        (p) => p.node === calc.destination && !movedIds.has(p.id)
      );
      if (friendlyHere.length > 0) {
        events.stacked = true;
        this.addLog(`${player.name} — 말 ${group.length + friendlyHere.length}개 업기!`, 'info');
      }

      // Check Capture (opponent pieces at destination)
      let totalCaptured = 0;
      const capturedOwners = new Set();
      for (const opp of this.players) {
        if (opp.id === player.id) continue;
        const oppPiecesHere = opp.pieces.filter((p) => p.node === calc.destination);
        if (oppPiecesHere.length > 0) {
          for (const op of oppPiecesHere) {
            op.node = HOME;
            op.history = [];
            totalCaptured += 1;
          }
          opp.stats.captured += oppPiecesHere.length;
          capturedOwners.add(opp);

          // Ghost2 Passive: '원한의 표식' permanently remains at captured node
          if (this.mode === 'hardcore' && opp.charId === 'ghost') {
            this.curseTiles.set(calc.destination, opp.id);
            events.curseCreatedAt = calc.destination;
            this.addLog(`[원한의 표식] ${opp.name}(${opp.charName})이(가) 잡힌 자리에 영구 원한의 표식을 남겼습니다!`, 'skill');
          }
        }
      }

      if (totalCaptured > 0) {
        player.stats.captures += totalCaptured;
        events.capturedCount = totalCaptured;
        events.capturedPlayers = Array.from(capturedOwners).map((o) => o.name);
        this.throwsRemaining += 1;
        events.bonusThrowGranted = true;
        this.addLog(`${player.name}이(가) ${events.capturedPlayers.join(', ')}의 말 ${totalCaptured}개를 잡았습니다! 추가 턴!`, 'capture');
      }

      // Grim Reaper2 Passive: '저승의 압박' if stopped 1~2 steps behind any opponent piece
      if (this.mode === 'hardcore' && player.charId === 'grimreaper') {
        const aheadNodes = getNodesAhead1To2(calc.destination);
        const pressuredOpps = new Set();
        for (const opp of this.players) {
          if (opp.id === player.id) continue;
          const hasAheadPiece = opp.pieces.some((p) => aheadNodes.includes(p.node));
          if (hasAheadPiece) {
            opp.pressureActive = true;
            opp.pressureSource = player.name;
            pressuredOpps.add(opp.name);
          }
        }
        if (pressuredOpps.size > 0) {
          events.pressureAppliedTo = Array.from(pressuredOpps);
          this.addLog(`[저승의 압박] ${player.name}(${player.charName})이(가) ${events.pressureAppliedTo.join(', ')}의 다음 이동을 1칸 축소시킵니다!`, 'skill');
        }
      }
    }

    // Check Victory
    const allFinished = player.pieces.every((p) => p.node === FINISH);
    if (allFinished) {
      this.winner = player;
      this.phase = 'GAME_OVER';
      events.winner = player;
      this.addLog(`🏆 ${player.name}(${player.charName}) 승리!`, 'bonus');
      return events;
    }

    this._afterMoveTransition(events);
    return events;
  }

  _afterMoveTransition(events) {
    if (this.throwsRemaining > 0) {
      this.phase = 'THROW';
      this.selectedThrowUid = this.pendingThrows[0]?.uid ?? null;
      return;
    }

    if (this.pendingThrows.length > 0) {
      this.phase = 'MOVE';
      this.selectedThrowUid = this.pendingThrows[0].uid;
      if (!this.hasAnyValidMove()) {
        // Remaining throw(s) are unplayable Backdos
        this.skipUnplayableTurn();
      }
      return;
    }

    this._endTurn();
  }

  _endTurn() {
    this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
    if (this.currentPlayerIndex === 0) {
      this.turnNumber += 1;
    }
    this.phase = 'THROW';
    this.throwsRemaining = 1;
    this.pendingThrows = [];
    this.selectedThrowUid = null;
  }
}
