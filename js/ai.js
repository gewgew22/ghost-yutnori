// Heuristic AI Player for 1~3 AI slots in 2~4P Yutnori

import { HOME, FINISH, estimateStepsToFinish, getNodesAhead1To2 } from './board.js';

/**
 * Decide whether AI Dokkaebi2 should activate '방망이의 힘' (Yut or Mo).
 * @returns {'yut'|'mo'|null}
 */
export function decideDokkaebiSkill(engine) {
  if (!engine.canUseDokkaebiSkill()) return null;
  const player = engine.currentPlayer;

  // Use strategically mid-game or when opponent is ahead, or with small random chance
  const onBoardCount = player.pieces.filter((p) => p.node !== HOME && p.node !== FINISH).length;
  const shouldUse = (onBoardCount >= 1 && Math.random() < 0.35) || engine.turnNumber >= 6;
  if (!shouldUse) return null;

  // Check if Yut(4) or Mo(5) can capture or finish a piece
  for (const choice of ['mo', 'yut']) {
    const steps = choice === 'mo' ? 5 : 4;
    for (const piece of player.pieces) {
      if (piece.node === FINISH) continue;
      const simulatedDest = simulateDestSimple(engine, piece, steps);
      if (simulatedDest === FINISH || hasOpponentAt(engine, player.id, simulatedDest)) {
        return choice;
      }
    }
  }
  return Math.random() < 0.5 ? 'yut' : 'mo';
}

/**
 * Decide whether AI Gumiho2 should charm a pending Do/Gae/Geol throw.
 * @returns {{ throwUid: number, targetId: string } | null}
 */
export function decideGumihoSkill(engine) {
  const player = engine.currentPlayer;
  if (
    engine.mode !== 'hardcore' ||
    player.charId !== 'gumiho' ||
    player.skillUsesLeft <= 0 ||
    engine.phase !== 'MOVE'
  ) {
    return null;
  }

  let bestCharm = null;
  let bestGain = 12; // Minimum score improvement threshold to spend a charge

  for (const entry of engine.pendingThrows) {
    if (!engine.canUseGumihoSkill(entry.uid, player)) continue;
    const baseBest = evaluateBestMoveForThrow(engine, entry.uid)?.score ?? -999;

    const options = engine.getGumihoOptions(entry.uid);
    for (const target of options) {
      // Simulate with target.steps
      const simScore = evaluateBestMoveWithSteps(engine, target.steps);
      const gain = simScore - baseBest;
      if (gain > bestGain) {
        bestGain = gain;
        bestCharm = { throwUid: entry.uid, targetId: target.id };
      }
    }
  }

  return bestCharm;
}

/**
 * Pick the best (throwUid, pieceId) move for the current AI player.
 */
export function chooseBestMove(engine) {
  let best = null;

  for (const entry of engine.pendingThrows) {
    const candidate = evaluateBestMoveForThrow(engine, entry.uid);
    if (candidate && (!best || candidate.score > best.score)) {
      best = candidate;
    }
  }

  return best;
}

function evaluateBestMoveForThrow(engine, throwUid) {
  const player = engine.currentPlayer;
  const options = engine.getMovableOptions(throwUid);
  if (options.length === 0) return null;

  let best = null;
  for (const opt of options) {
    if (opt.isZeroSkip) {
      return { throwUid, pieceId: null, isZeroSkip: true, score: 0 };
    }
    const score = scoreMoveOption(engine, player, opt);
    if (!best || score > best.score) {
      best = { throwUid, pieceId: opt.piece.id, isZeroSkip: false, score };
    }
  }
  return best;
}

function evaluateBestMoveWithSteps(engine, steps) {
  const player = engine.currentPlayer;
  const effSteps = player.pressureActive && steps > 0 ? Math.max(0, steps - 1) : steps;
  if (effSteps === 0) return -5;

  let bestScore = -999;
  for (const piece of player.pieces) {
    if (piece.node === FINISH) continue;
    const dest = simulateDestSimple(engine, piece, effSteps);
    const fakeOpt = {
      piece,
      group: engine.getStackedGroup(piece),
      destination: dest,
      triggeredCurse: false,
    };
    const score = scoreMoveOption(engine, player, fakeOpt);
    if (score > bestScore) bestScore = score;
  }
  return bestScore;
}

function scoreMoveOption(engine, player, opt) {
  let score = 0;
  const dest = opt.destination;
  const groupSize = opt.group.length;

  // 1. Finishing pieces is top priority
  if (dest === FINISH) {
    score += 120 * groupSize;
    return score;
  }

  // 2. Capturing opponent pieces (bonus turn + setback)
  const oppCount = countOpponentsAt(engine, player.id, dest);
  if (oppCount > 0) {
    score += 85 + oppCount * 25;
  }

  // 3. Shortcut corners & center
  if (dest === 22) score += 32;
  if (dest === 5 || dest === 10) score += 26;

  // 4. Stacking with own pieces (good if closer to goal)
  const friendlyHere = player.pieces.filter(
    (p) => p.node === dest && !opt.group.some((g) => g.id === p.id)
  ).length;
  if (friendlyHere > 0) {
    score += 22 + (20 - estimateStepsToFinish(dest));
  }

  // 5. Progress toward goal
  const prevDist = estimateStepsToFinish(opt.piece.node);
  const nextDist = estimateStepsToFinish(dest);
  score += (prevDist - nextDist) * 6;

  // 6. Penalty for hitting Ghost2's curse tile
  if (opt.triggeredCurse) {
    score -= 28;
  }

  // 7. Grim Reaper2 bonus: stopping 1~2 steps behind an opponent
  if (engine.mode === 'hardcore' && player.charId === 'grimreaper') {
    const ahead = getNodesAhead1To2(dest);
    let hitsOpp = false;
    for (const opp of engine.players) {
      if (opp.id === player.id) continue;
      if (opp.pieces.some((p) => ahead.includes(p.node))) {
        hitsOpp = true;
        break;
      }
    }
    if (hitsOpp) score += 24;
  }

  // 8. Slight preference to bring a new piece onto the board if few are active
  const activeCount = player.pieces.filter((p) => p.node !== HOME && p.node !== FINISH).length;
  if (opt.piece.node === HOME && activeCount < 2) {
    score += 12;
  }

  // Tiny jitter to avoid robotic determinism
  score += Math.random() * 2;
  return score;
}

function hasOpponentAt(engine, playerId, nodeId) {
  return countOpponentsAt(engine, playerId, nodeId) > 0;
}

function countOpponentsAt(engine, playerId, nodeId) {
  if (nodeId === HOME || nodeId === FINISH) return 0;
  let count = 0;
  for (const opp of engine.players) {
    if (opp.id === playerId) continue;
    count += opp.pieces.filter((p) => p.node === nodeId).length;
  }
  return count;
}

function simulateDestSimple(engine, piece, steps) {
  // Use engine's board calculation indirectly via fake temporary throw evaluation
  const prevNode = piece.node;
  if (prevNode === FINISH) return FINISH;
  if (steps < 0 && prevNode === HOME) return HOME;
  // Simple lookup through board.js imported via engine? We'll just approximate using node + steps if needed,
  // or compute directly with getMovableOptions in main path.
  const ahead = getNodesAhead1To2(prevNode);
  if (steps === 1 && ahead[0] !== undefined) return ahead[0];
  if (steps === 2 && ahead[1] !== undefined) return ahead[1];
  if (prevNode === HOME) return steps;
  return Math.min(19, prevNode + steps);
}
