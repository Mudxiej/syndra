/* pinky finger module (owned by the pinky agent). See assets/fingers/README.md for the contract.
   Matches Mud's reference video (rest ~4.0 s): the pinky swings from its knuckle for
   sideways reaches (Shift/X), straightens for far keys (A/S) and curls for Alt.
   It never stretches past its straight length. */
window.SYNDRA_FINGERS = window.SYNDRA_FINGERS || {};
window.SYNDRA_FINGERS.pinky = {
  keys: ["KeyZ", "KeyX", "KeyA", "KeyS", "ShiftLeft", "AltLeft"],
  // Land on the near edge of side keys so the swing stays within a real pinky's range.
  aim(code, p, ctx) {
    const k = ctx.pitch;
    if (code === "ShiftLeft") return [p[0] + 0.55 * k, p[1] + 0.05 * k];
    if (code === "KeyX") return [p[0] - 0.25 * k, p[1] + 0.1 * k];
    if (code === "AltLeft") return [p[0] - 0.2 * k, p[1] - 0.2 * k];
    return null;
  },
  solve(ctx) {
    const { rest, target, lengths, helpers } = ctx;
    const { distance, lerp, clamp } = helpers;
    const root = rest[0], tip = rest[3];
    const restReach = distance(root, tip);
    const reach = distance(root, target);
    if (reach < 0.001 || distance(tip, target) < 0.001) return null;
    if (reach < restReach * 0.98) return null; // curl: default foreshortening
    const total = lengths[0] + lengths[1] + lengths[2];
    // straightening amount: 0 at rest reach, 1 at full length (never beyond)
    const t = clamp((reach - restReach) / Math.max(1, total - restReach), 0, 1);
    // straight chain along the rest root->tip direction
    const ux = (tip[0] - root[0]) / restReach, uy = (tip[1] - root[1]) / restReach;
    let acc = 0;
    const straight = rest.map((_, i) => {
      if (i > 0) acc += lengths[i - 1];
      return [root[0] + ux * acc, root[1] + uy * acc];
    });
    let chain = rest.map((p, i) => lerp(p, straight[i], t));
    // rigid swing about the knuckle toward the target
    const ct = chain[3];
    const a0 = Math.atan2(ct[1] - root[1], ct[0] - root[0]);
    const a1 = Math.atan2(target[1] - root[1], target[0] - root[0]);
    const c = Math.cos(a1 - a0), s = Math.sin(a1 - a0);
    chain = chain.map(p => {
      const x = p[0] - root[0], y = p[1] - root[1];
      return [root[0] + x * c - y * s, root[1] + x * s + y * c];
    });
    return { joints: chain };
  }
};
