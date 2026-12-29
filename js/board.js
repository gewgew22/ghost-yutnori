// 29-node Korean Yutnori Board Graph & Path Calculator

export const HOME = -1;
export const FINISH = 99;

/**
 * 29 nodes with normalized coordinates (0..100) for responsive SVG/DOM rendering.
 * 0: Start / Goal (bottom-right)
 * 1..4: Right edge (bottom -> top)
 * 5: Top-right corner (Shortcut 1 entry)
 * 6..9: Top edge (right -> left)
 * 10: Top-left corner (Shortcut 2 entry)
 * 11..14: Left edge (top -> bottom)
 * 15: Bottom-left corner
 * 16..19: Bottom edge (left -> right)
 * 20, 21: Diagonal from 5 -> 22
 * 22: Center (Bang)
 * 23, 24: Diagonal from 22 -> 15
 * 25, 26: Diagonal from 10 -> 22
 * 27, 28: Diagonal from 22 -> 0
 */
export const BOARD_NODES = [
  // Outer bottom-right start/goal
  { id: 0,  x: 66.8, y: 71.5, type: 'start',  label: '출발' },
  // Right edge (bottom -> top)
  { id: 1,  x: 63.0, y: 55.8, type: 'normal', label: '1' },
  { id: 2,  x: 60.4, y: 46.2, type: 'normal', label: '2' },
  { id: 3,  x: 58.1, y: 38.0, type: 'normal', label: '3' },
  { id: 4,  x: 56.1, y: 30.8, type: 'normal', label: '4' },
  { id: 5,  x: 54.4, y: 23.0, type: 'corner', label: '모서리' },
  // Top edge (right -> left)
  { id: 6,  x: 46.5, y: 23.2, type: 'normal', label: '6' },
  { id: 7,  x: 40.7, y: 23.2, type: 'normal', label: '7' },
  { id: 8,  x: 34.9, y: 23.2, type: 'normal', label: '8' },
  { id: 9,  x: 29.1, y: 23.2, type: 'normal', label: '9' },
  { id: 10, x: 21.6, y: 23.0, type: 'corner', label: '모서리' },
  // Left edge (top -> bottom)
  { id: 11, x: 19.8, y: 30.8, type: 'normal', label: '11' },
  { id: 12, x: 18.0, y: 38.0, type: 'normal', label: '12' },
  { id: 13, x: 16.6, y: 46.2, type: 'normal', label: '13' },
  { id: 14, x: 14.7, y: 55.8, type: 'normal', label: '14' },
  { id: 15, x: 11.4, y: 71.2, type: 'corner', label: '모서리' },
  // Bottom edge (left -> right)
  { id: 16, x: 24.4, y: 72.4, type: 'normal', label: '16' },
  { id: 17, x: 34.2, y: 72.4, type: 'normal', label: '17' },
  { id: 18, x: 44.0, y: 72.4, type: 'normal', label: '18' },
  { id: 19, x: 53.9, y: 72.4, type: 'normal', label: '19' },
  // Diagonal 1: 5 -> 20 -> 21 -> 22 -> 23 -> 24 -> 15
  { id: 20, x: 48.8, y: 29.5, type: 'diag',   label: '20' },
  { id: 21, x: 43.7, y: 35.4, type: 'diag',   label: '21' },
  { id: 22, x: 38.2, y: 41.8, type: 'center', label: '방' },
  { id: 23, x: 32.5, y: 49.0, type: 'diag',   label: '23' },
  { id: 24, x: 24.4, y: 58.0, type: 'diag',   label: '24' },
  // Diagonal 2: 10 -> 25 -> 26 -> 22 -> 27 -> 28 -> 0
  { id: 25, x: 27.2, y: 29.5, type: 'diag',   label: '25' },
  { id: 26, x: 32.6, y: 35.4, type: 'diag',   label: '26' },
  { id: 27, x: 44.4, y: 49.0, type: 'diag',   label: '27' },
  { id: 28, x: 53.5, y: 58.0, type: 'diag',   label: '28' },
];

export const BOARD_EDGES = [
  // Outer square
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
  [5, 6], [6, 7], [7, 8], [8, 9], [9, 10],
  [10, 11], [11, 12], [12, 13], [13, 14], [14, 15],
  [15, 16], [16, 17], [17, 18], [18, 19], [19, 0],
  // Diagonals
  [5, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 15],
  [10, 25], [25, 26], [26, 22], [22, 27], [27, 28], [28, 0],
];

/**
 * Nodes where character sprites should face right (horizontally flipped)
 * so they appear to head back toward the start/goal node (0).
 * Includes:
 * - Top-left corner (10), left edge (11..14), bottom-left corner (15), bottom edge (16..19)
 * - Diagonal from top-left through center to start/goal (25, 26, 22, 27, 28)
 */
export const REVERSE_FACING_NODES = new Set([
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
  22, 25, 26, 27, 28,
]);

/**
 * Determine the next node for 1 forward step.
 * @param {number} curr - current node ID (HOME or 0..28)
 * @param {number|null} prev - previous node ID just visited during this move (null if starting from curr)
 * @param {boolean} isStartingHere - true if this is step 0 of the move (starting from curr)
 */
export function getNextStep(curr, prev, isStartingHere) {
  if (curr === HOME) return 1;
  if (curr === FINISH) return FINISH;
  if (curr === 0) return FINISH; // Leaving node 0 finishes the piece

  if (curr === 5) {
    return isStartingHere ? 20 : 6;
  }
  if (curr === 10) {
    return isStartingHere ? 25 : 11;
  }
  if (curr === 22) {
    if (isStartingHere) return 27; // Starting on center always heads toward home (0)
    if (prev === 21) return 23;    // Passing through from 5->20->21 goes straight to 23->24->15
    return 27;                     // Passing through from 10->25->26 goes straight to 27->28->0
  }

  // Linear progressions
  if (curr >= 1 && curr <= 18) return curr + 1;
  if (curr === 19) return 0;

  if (curr === 20) return 21;
  if (curr === 21) return 22;
  if (curr === 23) return 24;
  if (curr === 24) return 15;

  if (curr === 25) return 26;
  if (curr === 26) return 22;
  if (curr === 27) return 28;
  if (curr === 28) return 0;

  return FINISH;
}

/**
 * Default backward node when no history is available.
 */
export function getDefaultBackNode(curr) {
  if (curr === 0) return 19;
  if (curr === 1) return 0; // Classic Yutnori: 1 -> backdo -> 0 (ready to goal next turn)
  if (curr >= 2 && curr <= 19) return curr - 1;
  if (curr === 20) return 5;
  if (curr === 21) return 20;
  if (curr === 22) return 21;
  if (curr === 23) return 22;
  if (curr === 24) return 23;
  if (curr === 25) return 10;
  if (curr === 26) return 25;
  if (curr === 27) return 22;
  if (curr === 28) return 27;
  return HOME;
}

/**
 * Compute full step-by-step path for a move.
 * Handles Ghost2's '원한의 표식' (curseTiles: Map<nodeId, ownerPlayerId>)
 * which forces any opponent piece passing through or landing on the cursed tile to stop immediately.
 *
 * @param {number} startNode - HOME or 0..28
 * @param {number} steps - -1 (Backdo), 0 (suppressed Do), 1..5
 * @param {number[]} history - previous node history of this piece
 * @param {Map<number, number>} curseTiles - Map of nodeId -> casterPlayerId (Ghost2)
 * @param {number} movingPlayerId - ID of player making the move
 * @returns {{ path: number[], destination: number, triggeredCurse: boolean, cursedNode: number|null }}
 */
export function calculateMovePath(startNode, steps, history = [], curseTiles = new Map(), movingPlayerId = -1) {
  // 0 steps (e.g. Grim Reaper2 suppressed Do -> 0)
  if (steps === 0) {
    return { path: [], destination: startNode, triggeredCurse: false, cursedNode: null };
  }

  // Backdo (-1)
  if (steps < 0) {
    if (startNode === HOME || startNode === FINISH) {
      return { path: [], destination: startNode, triggeredCurse: false, cursedNode: null };
    }
    let backNode;
    if (startNode === 1) {
      // Classic rule: stepping back from 1 goes to 0 (start/goal point)
      backNode = 0;
    } else if (history && history.length > 0) {
      backNode = history[history.length - 1];
    } else {
      backNode = getDefaultBackNode(startNode);
    }

    const curseOwner = curseTiles.get(backNode);
    const triggeredCurse = curseOwner !== undefined && curseOwner !== movingPlayerId;
    return {
      path: [backNode],
      destination: backNode,
      triggeredCurse,
      cursedNode: triggeredCurse ? backNode : null,
    };
  }

  // Forward (1..5)
  const path = [];
  let curr = startNode;
  let prev = null;

  for (let i = 0; i < steps; i++) {
    const next = getNextStep(curr, prev, i === 0);
    path.push(next);
    prev = curr;
    curr = next;

    if (curr === FINISH) {
      break;
    }

    // Check Ghost2's '원한의 표식' (permanently stays on tile, stops opponents passing/landing)
    const curseOwner = curseTiles.get(curr);
    if (curseOwner !== undefined && curseOwner !== movingPlayerId) {
      return {
        path,
        destination: curr,
        triggeredCurse: true,
        cursedNode: curr,
      };
    }
  }

  return {
    path,
    destination: curr,
    triggeredCurse: false,
    cursedNode: null,
  };
}

/**
 * Returns the set of node IDs that are 1 or 2 forward steps ahead of `nodeId`.
 * Used for Grim Reaper2's '저승의 압박' passive trigger.
 */
export function getNodesAhead1To2(nodeId) {
  if (nodeId === HOME || nodeId === FINISH) return [];
  const ahead = new Set();

  // From nodeId as starting point: 1 step and 2 steps
  const step1 = getNextStep(nodeId, null, true);
  if (step1 !== FINISH) {
    ahead.add(step1);
    const step2 = getNextStep(step1, nodeId, false);
    if (step2 !== FINISH) {
      ahead.add(step2);
    }
  }

  // Also include outer track if on a corner (5 or 10) so catching up right behind an outer piece feels fair
  if (nodeId === 5) {
    ahead.add(6);
    ahead.add(7);
  } else if (nodeId === 10) {
    ahead.add(11);
    ahead.add(12);
  }

  return Array.from(ahead);
}

/**
 * Estimate remaining distance to FINISH for AI heuristics.
 */
export function estimateStepsToFinish(nodeId) {
  if (nodeId === FINISH) return 0;
  if (nodeId === HOME) return 21;
  if (nodeId === 0) return 1;
  if (nodeId === 28) return 2;
  if (nodeId === 27) return 3;
  if (nodeId === 22) return 4;
  if (nodeId === 26) return 5;
  if (nodeId === 25) return 6;
  if (nodeId === 21) return 5;
  if (nodeId === 20) return 6;
  if (nodeId === 24) return 7;
  if (nodeId === 23) return 8;
  if (nodeId >= 15 && nodeId <= 19) return 21 - nodeId;
  if (nodeId === 10) return 7;
  if (nodeId === 5) return 7;
  return 21 - nodeId;
}
