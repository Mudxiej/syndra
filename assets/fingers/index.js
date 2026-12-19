/* index finger module (owned by the index agent). See assets/fingers/README.md for the contract.
   From Mud's video (8 at 5.0-7.6 s): an outward reach unbends the finger evenly at PIP and DIP
   until it is one straight line from the knuckle; only then does it lengthen (proximal + middle
   bones, never the nail segment). Nearer keys (G, H) keep the default foreshortening curl. */
window.SYNDRA_FINGERS = window.SYNDRA_FINGERS || {};
window.SYNDRA_FINGERS.index = {
  keys: ['KeyT', 'KeyG', 'KeyH', 'KeyY', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'KeyU'],
  solve(ctx) {
    const { target, rest, lengths, shorten, helpers: { distance, lerp, smooth } } = ctx;
    const root = rest[0], tip = rest[3];
    const restReach = distance(root, tip), reach = distance(root, target);
    const movement = distance(tip, target);
    if (shorten || reach < restReach * 0.98) return null; // default curl/foreshorten
    // Rest bend angles at PIP and DIP.
    const ang = i => Math.atan2(rest[i + 1][1] - rest[i][1], rest[i + 1][0] - rest[i][0]);
    const a0 = ang(0), b1 = ang(1) - a0, b2 = ang(2) - ang(1);
    const build = (k, lens) => {
      const pts = [[0, 0]]; let a = 0;
      for (let i = 0; i < 3; i++) {
        if (i === 1) a += b1 * k; if (i === 2) a += b2 * k;
        const p = pts[i]; pts.push([p[0] + Math.cos(a) * lens[i], p[1] + Math.sin(a) * lens[i]]);
      }
      return pts;
    };
    const total = lengths[0] + lengths[1] + lengths[2];
    let lens = [...lengths], k = 0;
    if (reach >= total) {
      const extra = reach - total, s = lengths[0] + lengths[1];
      lens = [lengths[0] + extra * lengths[0] / s, lengths[1] + extra * lengths[1] / s, lengths[2]];
    } else {
      let lo = 0, hi = 1; // bend fraction: 1 = rest bend, 0 = straight
      for (let it = 0; it < 30; it++) {
        const m = (lo + hi) / 2, p = build(m, lens)[3];
        if (Math.hypot(p[0], p[1]) > reach) lo = m; else hi = m;
      }
      k = (lo + hi) / 2;
    }
    const local = build(k, lens), lt = local[3];
    const rot = Math.atan2(target[1] - root[1], target[0] - root[0]) - Math.atan2(lt[1], lt[0]);
    const c = Math.cos(rot), sn = Math.sin(rot);
    let joints = local.map(p => [root[0] + p[0] * c - p[1] * sn, root[1] + p[0] * sn + p[1] * c]);
    const blend = smooth(movement / 12);
    if (blend < 1) joints = joints.map((p, i) => lerp(rest[i], p, blend));
    return { joints, movement };
  }
};
