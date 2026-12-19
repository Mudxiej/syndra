/* ring finger module (owned by the ring agent). See assets/fingers/README.md for the contract.
   Reference: Mud's video, rest 4.0 s. The ring finger lies beside the middle finger (not under it),
   tip on D, knuckle near X/C, a gentle lean toward the middle finger. */
window.SYNDRA_FINGERS = window.SYNDRA_FINGERS || {};
(function () {
  // [MCP, PIP, DIP, tip] in photo space; a little less lean than the photo so it clears the middle finger
  const chain = [[250, 430], [262, 322], [296, 250], [322, 204]];
  // half widths at each joint (photo px), tapering to the tip
  const half = [31, 29, 27, 25];

  // smooth finger-shaped outline built around the chain; base meets the palm seam (y ~ 525)
  function buildOutline() {
    const pts = [];
    const samples = [];
    const seg = [[244, 525], ...chain];
    const hw = [36, ...half];
    for (let i = 0; i < seg.length - 1; i++) {
      for (let s = 0; s < 6; s++) {
        const t = s / 6, a = seg[i], b = seg[i + 1];
        samples.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], w: hw[i] + (hw[i + 1] - hw[i]) * t });
      }
    }
    samples.push({ p: seg[seg.length - 1], w: hw[hw.length - 1] });
    const nrm = (i) => {
      const a = samples[Math.max(0, i - 1)].p, b = samples[Math.min(samples.length - 1, i + 1)].p;
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      return [dx / L, dy / L];
    };
    const left = [], right = [];
    samples.forEach((s, i) => {
      const [dx, dy] = nrm(i);
      left.push([s.p[0] + dy * s.w, s.p[1] - dx * s.w]);
      right.push([s.p[0] - dy * s.w, s.p[1] + dx * s.w]);
    });
    // rounded tip: half circle around the tip point
    const tip = samples[samples.length - 1], [dx, dy] = nrm(samples.length - 1);
    const ang0 = Math.atan2(dx, -dy); // direction of the left normal
    const cap = [];
    for (let k = 1; k < 12; k++) {
      const a = ang0 + (Math.PI * k) / 12;
      cap.push([tip.p[0] + Math.cos(a) * tip.w, tip.p[1] + Math.sin(a) * tip.w]);
    }
    // right side bottom->top, cap, left side top->bottom
    right.forEach((p) => pts.push(p));
    cap.forEach((p) => pts.push(p));
    left.slice().reverse().forEach((p) => pts.push(p));
    return pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  }

  window.SYNDRA_FINGERS.ring = {
    chain,
    outline: buildOutline(),
    keys: ["KeyD", "KeyW", "KeyE", "KeyC", "KeyQ", "Digit1", "Digit2", "Digit3"],
    // land on the upper half of number-row keys (finger straightens), C pressed near its top edge (curl)
    aim(code, p, ctx) {
      const k = ctx.pitch;
      if (code === "KeyC") return [p[0] - 0.1 * k, p[1] - 0.15 * k];
      if (code.startsWith("Digit")) return [p[0], p[1] + 0.1 * k];
      return null;
    },
  };
})();
