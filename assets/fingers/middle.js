/* middle finger module (owned by the middle agent). See assets/fingers/README.md for the contract.
   Mud's middle finger rests on R. F (strafe back) is a top-down curl: the MCP barely moves,
   the PIP flexes hard, so the proximal and middle phalanges foreshorten while the nail
   segment stays full length and lands on F. Reaching 4 falls back to the default
   straightening IK. */
window.SYNDRA_FINGERS = window.SYNDRA_FINGERS || {};
window.SYNDRA_FINGERS.middle = {
  keys: ["KeyR", "KeyF", "Digit4"],
  solve(ctx) {
    const { rest, lengths: L, target, helpers: { distance, smooth } } = ctx;
    const root = rest[0], tip = rest[3];
    const restReach = distance(root, tip), reach = distance(root, target);
    if (reach >= restReach * 0.98) return null; // reaching up: default IK straightens it
    const ux = (target[0] - root[0]) / (reach || 1), uy = (target[1] - root[1]) / (reach || 1);
    // Projected span the two proximal bones must cover so the full nail segment ends on target.
    const span = Math.max(8, reach - L[2]);
    // Flexion phi: MCP 0.35*phi, PIP 1.0*phi cumulative -> projected cosines. Bisect phi.
    const proj = (phi) => L[0] * Math.cos(0.35 * phi) + L[1] * Math.cos(1.35 * phi);
    let lo = 0, hi = 1.15;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (proj(m) > span) lo = m; else hi = m; }
    const phi = (lo + hi) / 2, p1 = L[0] * Math.cos(0.35 * phi), p2 = Math.max(0, span - p1);
    // Keep a fading share of the rest pose's sideways bow so the finger stays natural.
    const rx = (tip[0] - root[0]) / restReach, ry = (tip[1] - root[1]) / restReach;
    const across = (p) => -(p[0] - root[0]) * ry + (p[1] - root[1]) * rx;
    const keep = 1 - smooth(phi / 0.9) * 0.7;
    const at = (d, a) => [root[0] + ux * d - uy * a * keep, root[1] + uy * d + ux * a * keep];
    return { joints: [root.slice(), at(p1, across(rest[1])), at(p1 + p2, across(rest[2])), target.slice()] };
  },
};
