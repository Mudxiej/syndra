/* thumb finger module (owned by the thumb agent). See assets/fingers/README.md for the contract.
   Matched to Mud's typing video: rest ~4.0 s (tip on Space under M), Comma reach ~54.0 s / 57.5-59.5 s.
   A slim tapered thumb replaces the broad photo silhouette; its base still runs along the
   shared thenar seam so it stays joined to the palm. */
(() => {
  window.SYNDRA_FINGERS = window.SYNDRA_FINGERS || {};
  // [CMC, MCP, IP, tip]. MCP and tip are kept at the photo values so the hand fit is unchanged.
  const chain = [[452, 695], [550, 534], [570, 478], [594, 421]];

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const left = (d) => [d[1], -d[0]];   // photo-left normal (toward the index finger)

  // the thenar seam, sampled exactly like hand-rig-v2.js base.thumb
  const seam = (() => {
    const s = [439, 757], c1 = [360, 715], c2 = [399, 601], e = [491, 564], pts = [s];
    for (let i = 1; i <= 20; i++) {
      const t = i / 20, u = 1 - t;
      pts.push([u * u * u * s[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0],
        u * u * u * s[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1]]);
    }
    return pts;
  })();

  // control points of the free edge: inner side up, round the tip, outer side down
  const [, M, I, T] = chain;
  const dMI = unit(sub(I, M)), dIT = unit(sub(T, I)), dJ = unit(add(dMI, dIT));
  const nM = left(dMI), nI = left(dJ), nT = left(dIT);
  const W = { mcp: 31, ip: 27, tip: 24 };
  const ctrl = [
    [491, 564],
    add(add(M, mul(nM, W.mcp)), mul(dMI, -14)),
    add(M, mul(nM, W.mcp - 1)),
    add(I, mul(nI, W.ip)),
    add(add(T, mul(nT, W.tip - 1)), mul(dIT, -6)),
    add(add(T, mul(nT, W.tip * 0.62)), mul(dIT, W.tip * 0.72)),
    add(T, mul(dIT, W.tip * 0.98)),
    add(add(T, mul(nT, -W.tip * 0.62)), mul(dIT, W.tip * 0.72)),
    add(add(T, mul(nT, -(W.tip - 1))), mul(dIT, -6)),
    add(I, mul(nI, -W.ip)),
    add(M, mul(nM, -(W.mcp + 1))),
    add(add(M, mul(nM, -(W.mcp + 4))), mul(dMI, -40)),
    [553, 650],
    [512, 703],
    [470, 734],
    [439, 757]
  ];
  // Catmull-Rom through the control points (open curve) for a smooth, non-jagged edge
  const edge = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let j = 0; j < 6; j++) {
      const t = j / 6, t2 = t * t, t3 = t2 * t;
      edge.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  edge.push(ctrl[ctrl.length - 1]);
  const outline = [...edge, ...seam.slice(1, -1)];

  window.SYNDRA_FINGERS.thumb = {
    chain,
    outline,
    keys: ["Space", "KeyN", "KeyM", "KeyB", "Comma", "KeyV"],
    // Swing the whole thumb from the CMC toward the target and scale it along its own axis.
    // The joint line keeps its rest curvature, so the IP never kinks into a bulb.
    solve(ctx) {
      const rest = ctx.rest, root = rest[0], tip = rest[3];
      const rl = Math.hypot(tip[0] - root[0], tip[1] - root[1]);
      const dx = ctx.target[0] - root[0], dy = ctx.target[1] - root[1], reach = Math.hypot(dx, dy) || rl;
      const rx = (tip[0] - root[0]) / rl, ry = (tip[1] - root[1]) / rl, nx = dx / reach, ny = dy / reach;
      // short reaches flex the IP a little more (thumb curls toward the palm)
      const curl = Math.max(0, Math.min(1, (rl - reach) / (rl * 0.3)));
      const joints = rest.map((p, i) => {
        const x = p[0] - root[0], y = p[1] - root[1];
        const along = (x * rx + y * ry) / rl, across = (-x * ry + y * rx) * (1 + (i === 2 ? curl * 0.6 : 0));
        return [root[0] + dx * along - ny * across, root[1] + dy * along + nx * across];
      });
      return { joints };
    },
  };
})();
