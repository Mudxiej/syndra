/* Left hand, calibrated against the overhead take from 18 Dec.
 * Rig coordinates use the 960 x 540 camera frame. Only the contact point
 * depends on the page layout. This keeps the MCPs fixed through a key change.
 */
(() => {
  const board = document.getElementById("keyboardContainer");
  if (!board) return;
  const host = board.parentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // Back to front. The folded thumb travels underneath the index and palm.
  const fingers = ["thumb", "pinky", "ring", "middle", "index"];
  const colors = { pinky:"#ffb74c", ring:"#78acff", middle:"#41e6b1", index:"#ff687d", thumb:"#ba95ff" };
  const owners = new Map();
  for (const f of fingers) {
    for (const key of window.SYNDRA_FINGERS[f].keys) owners.set(key,f);
  }

  // Rest at 14.7s. Points run from base knuckle to pad. Widths are half
  // widths perpendicular to the local bone, in the same units as the points.
  const anatomy = {
    pinky:  { home:"KeyZ", root:[496,476], width:[25,21,18,16] },
    ring:   { home:"KeyD", root:[535,464], width:[29,25,22,21] },
    middle: { home:"KeyR", root:[585,462], width:[34,30,25,22] },
    index:  { home:"KeyT", root:[649,449], width:[35,30,26,23] },
    thumb:  { home:"KeyM", root:[676,548], width:[31,33,30,22] },
  };

  // Hand-traced PIP, DIP, pad centre, then visible fraction of the nail.
  // For the thumb these are MCP and IP. When a pad is hidden, the target
  // key locates it; the two visible joints still determine the curl.
  const poses = {
    // Pinky 15–35s. At 34s the last bone points back to the right over Alt.
    KeyZ:      [429,450, 420,398, 444,358, .08],
    ShiftLeft: [423,429, 404,391, 383,350, .52],
    KeyA:      [440,388, 422,342, 408,300, .68],
    KeyS:      [460,391, 457,341, 446,296, .39],
    KeyX:      [469,407, 470,368, 483,345, .12],
    AltLeft:   [419,457, 418,412, 459,396, .03],
    // Ring 36–62s. Q is the diagonal reach demonstrated at 42s.
    KeyD:      [472,373, 480,307, 502,292, .07],
    KeyE:      [483,345, 481,285, 488,248, .42],
    KeyW:      [461,341, 451,286, 441,248, .52],
    KeyQ:      [444,342, 414,288, 396,248, .70],
    KeyC:      [518,374, 518,337, 536,346, .01],
    Digit1:    [444,331, 409,260, 384,219, .90],
    Digit2:    [467,334, 438,258, 418,209, .92],
    Digit3:    [488,330, 473,257, 466,205, .88],
    // Middle 63–67s.
    KeyR:      [527,320, 534,257, 546,243, .08],
    KeyF:      [526,334, 540,279, 557,296, .02],
    Digit4:    [520,319, 515,248, 515,199, .77],
    // Index 70–87s. The base stays in place even at full extension (78.2s).
    KeyT:      [593,308, 586,256, 594,242, .10],
    KeyG:      [611,345, 604,303, 606,292, .03],
    // At 82.8s the index curls almost straight over H. The thumb stays on M.
    KeyH:      [658,324, 656,289, 658,291, .05],
    KeyY:      [627,302, 626,259, 637,242, .27],
    KeyU:      [692,307, 695,259, 691,242, .42],
    Digit5:    [602,311, 578,242, 564,196, .91],
    Digit6:    [633,308, 619,240, 615,191, .93],
    Digit7:    [665,307, 672,237, 670,190, .94],
    Digit8:    [686,301, 711,238, 732,191, .97],
    // Thumb 88–104s. It rests on M and tucks behind the other digits for V/B.
    KeyM:      [751,482, 752,390, 732,333, .67],
    Comma:     [756,482, 777,393, 787,340, .68],
    // Keep the shaft upright and fold the tip left at the IP joint.
    // The pad reaches the same spot regardless of the previous key.
    KeyN:      [741,468, 731,371, 680,345, .75],
    KeyB:      [711,460, 690,364, 628,345, .78],
    KeyV:      [680,457, 649,354, 581,339, .56],
    Space:     [740,507, 709,410, 655,399, .21],
  };

  // Secondary bends observed in the take. Positive values make space for
  // an inward curl or splayed index. A negative thumb bend rolls outward.
  // Interpolate these with the pose, so crossing B en route to V never
  // triggers B's posture unless B was pressed.
  const coupling = {
    KeyX:1, AltLeft:.30, KeyC:1, KeyV:-1.1, KeyB:-.88, KeyN:-.32, Space:-.36,
    Digit7:.69, KeyY:.20,
  };

  // How much of the side-press guide to show through the overlapping fingers.
  const sidePress = { KeyN:.24, KeyB:.83, KeyV:1 };

  const add = (a,b) => [a[0]+b[0],a[1]+b[1]];
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1]];
  const mul = (a,s) => [a[0]*s,a[1]*s];
  const mix = (a,b,t) => add(a,mul(sub(b,a),t));
  const size = a => Math.hypot(...a);
  const unit = a => mul(a,1/(size(a)||1));
  const normal = a => [-a[1],a[0]];
  const clamp = (x,l,h) => Math.min(h,Math.max(l,x));
  const xy = p => p.map(n=>n.toFixed(2)).join(" ");
  const svgNode = (parent,tag,attrs={}) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    parent.appendChild(el);
    return el;
  };
  const svg = svgNode(host,"svg",{class:"hand2","aria-hidden":"true"});
  const defs = svgNode(svg,"defs");
  const scene = svgNode(svg,"g");
  const hand = svgNode(scene,"g",{class:"h2-hand"});
  const skin="#c9b3a8";
  const silhouette=svgNode(defs,"clipPath",{id:"h2-silhouette"});
  const undercoat = svgNode(hand,"g",{fill:skin});
  const pads = svgNode(scene,"g",{class:"h2-contacts"});
  const held = new Map(), keys = new Map(), taps = new Map();
  let origin, sx, sy;
  const project = p => add(origin,[(p[0]-590)*sx,(p[1]-242)*sy]);
  const unproject = p => [590+(p[0]-origin[0])/sx,242+(p[1]-origin[1])/sy];

  function measure() {
    // Read layout boxes before the CSS press/bounce transform.
    for (const el of board.querySelectorAll(".rig-key")) {
      keys.set(el.dataset.key, {p:[el.offsetLeft+el.offsetWidth/2,el.offsetTop+el.offsetHeight/2],
        w:el.offsetWidth, h:el.offsetHeight});
    }
    const pos = code => keys.get(code).p;
    origin = pos("KeyT");
    sx = (pos("KeyU")[0]-pos("KeyQ")[0])/(6*51);
    sy = (pos("Space")[1]-origin[1])/(3*50);
    if (sx <= 0 || sy <= 0) return;
    host.style.paddingBottom = (sy*166)+"px";
    svg.setAttribute("width", host.clientWidth);
    svg.setAttribute("height",host.clientHeight);
    scene.setAttribute("transform","translate("+xy(project([0,0]))+") scale("+sx+" "+sy+")");
    update(true);
  }

  function pose(f,code) {
    const k=code || anatomy[f].home, {p,w,h}=keys.get(k);
    const [x,y,u,v,a,b,nail]=poses[k];
    const centre=unproject(p);
    let point=centre;
    if (k==="ShiftLeft") point=add(centre,[35,4]);
    if (k==="Space") point=[unproject(keys.get("KeyM").p)[0]-81,centre[1]];
    const offsets = {
      Digit1:[13,13], Digit2:[7,11], Digit3:[3,9],
      AltLeft:[15,3], KeyZ:[14,11], KeyA:[6,1], KeyX:[-4,-1], KeyS:[-8,0],
      KeyC:[-6,1], KeyR:[5,0], KeyH:[-2,-5], KeyG:[5,-7], KeyU:[6,-6],
      Digit5:[-12,-1], Digit7:[2,-3], Digit8:[-4,-3],
      KeyV:[-6,-6], KeyB:[-7,0], KeyN:[-5,0], KeyM:[0,-8], Comma:[-10,0],
    };
    if (offsets[k]) point=add(centre,offsets[k]);
    // The small displacement down into the switch also distinguishes a tap
    // of a home key from resting on it.
    if (code) point=add(point,[0,3]);
    const inset=[w/sx*.37,h/sy*.37];
    const tip=point.map((n,i)=>clamp(n,centre[i]-inset[i],centre[i]+inset[i]));
    const delta=sub(tip,[a,b]);
    let jointX=x+delta[0]*.35, hingeX=u+delta[0]*.77;
    if (k==="Digit8" || k==="KeyU") {
      // M moves closer to these reaches on narrow layouts. Leave a gap
      // between the fingers by adjusting the index, keeping both pads fixed.
      const clearance=anatomy.index.width[1]+anatomy.thumb.width[3]+4;
      const shift=Math.min(0,unproject(keys.get("KeyM").p)[0]-clearance-jointX);
      jointX+=shift;
      hingeX+=shift*.5;
    }
    // Animation channels: two joint positions, contact, nail exposure,
    // pressure, far reach, adjacent finger bend and thumb guide visibility.
    return [
      jointX, y+delta[1]*.35+(code?3:0),
      hingeX, v+delta[1]*.77+(code?2:0),
      ...tip, nail, code?1:0, k==="Digit1"?1:0, coupling[k]||0, sidePress[k]||0,
    ];
  }
  // Light is painted in bone space. Fading the ends of the highlights lets
  // the phalanges join the back of the hand without a line at the MCP.
  function wash(id,color,alpha) {
    const grad=svgNode(defs,"radialGradient",{id});
    for(const [offset,m] of [[0,1],[.48,.61],[1,0]]) {
      svgNode(grad,"stop",{offset,"stop-color":color,"stop-opacity":alpha*m});
    }
  }
  wash("h2-shadow","#392632",.66);
  wash("h2-bounce","#ed9565",.50);
  wash("h2-flush","#be5c53",.39);
  wash("h2-light","#fff8f1",.71);
  wash("h2-glint","#fff7ef",.81);
  function light(parent,name) {
    const el=svgNode(parent,"circle",{r:1,fill:"url(#h2-"+name+")"});
    return (at,width,length,axis=[0,-1],opacity=1)=>{
      const x=mul(normal(axis),width), y=mul(axis,length);
      el.setAttribute("transform","matrix("+xy(x)+" "+xy(y)+" "+xy(at)+")");
      el.setAttribute("opacity",opacity);
    };
  }
  function surface(parent,id) {
    const path=svgNode(parent,"path",{id,fill:skin});
    svgNode(silhouette,"use",{href:"#"+id});
    const clip=svgNode(defs,"clipPath",{id:id+"-clip"});
    svgNode(clip,"use",{href:"#"+id});
    const face=svgNode(parent,"g",{"clip-path":"url(#"+id+"-clip)"});
    return {path,face};
  }
  // Draw a smooth edge through measured sections, capping handle lengths
  // where the projected last phalanx is very short.
  function curve(points) {
    let path="";
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i], d=size(sub(a,b));
      const ctl=(p,v)=>add(p,mul(unit(v),Math.min(d*.34,size(v)*.16)));
      const c=ctl(a,sub(b,points[i-2]||a));
      const e=ctl(b,sub(a,points[i+1]||b));
      path+=" C "+xy(c)+" "+xy(e)+" "+xy(b);
    }
    return path;
  }

  function buildDigit(f) {
    const layer=svgNode(hand,"g",{class:"h2-digit","data-finger":f});
    // Cast a soft contact shadow only on skin already behind this digit.
    // The clipping path prevents halos over exposed key labels.
    const shade=svgNode(layer,"g",{"clip-path":"url(#h2-silhouette)",stroke:"#351c25"});
    for (const [width,opacity] of [[13,.08],[5,.16]]) {
      svgNode(shade,"use",{href:"#h2-"+f,"stroke-width":width,opacity});
    }
    const {path,face}=surface(layer,"h2-"+f);
    // A continuous base coat below the independent digits, plus a short
    // fade along each metacarpal, keeps the moving skin seamless at the web.
    svgNode(undercoat,"use",{href:"#h2-"+f});
    const id="h2-blend-"+f;
    const fade=svgNode(defs,"linearGradient",{id,gradientUnits:"userSpaceOnUse"});
    for(const [offset,alpha] of [[0,0],[.22,.11],[.76,.91],[1,1]])
      svgNode(fade,"stop",{offset,"stop-color":"white","stop-opacity":alpha});
    const mask=svgNode(defs,"mask",{id:id+"-mask",maskUnits:"userSpaceOnUse",x:180,y:50,width:740,height:660});
    svgNode(mask,"rect",{x:180,y:50,width:740,height:660,fill:"url(#"+id+")"});
    layer.setAttribute("mask","url(#"+id+"-mask)");
    const shadows=[],lights=[];
    for (let i=0;i<3;i++) {
      shadows.push(light(face,"shadow"));
      lights.push(light(face,"light"));
    }
    const pipShadow=light(face,"shadow"), pipLight=light(face,"glint");
    const cuticle=light(face,"shadow"), roll=light(face,"glint");
    const occlusion=light(face,"shadow"), knuckleGlow=light(face,"light");
    const flank=light(face,"bounce"), flush=light(face,"flush");
    const padLight=light(face,"glint"), sideLight=light(face,"light");
    const crease=svgNode(face,"path",{fill:"none",stroke:"#47313a","stroke-linecap":"round",
      "stroke-width":1,"stroke-opacity":.26});
    const nail=svgNode(face,"path",{fill:"#f4dddb",stroke:"#fff3eb","stroke-width":.9});
    const edgeLight=svgNode(face,"path",{fill:"none",stroke:"#fff9f3","stroke-width":1.8,"stroke-linecap":"round"});
    const rim=svgNode(layer,"path",{fill:"none",stroke:"#f5faff","stroke-width":1.1});
    // Only the contact guide sits above the other fingers. The actual
    // thumb remains underneath the index, even when it is hidden on V.
    const trace=f==="thumb" && svgNode(pads,"path",{
      id:"h2-thumb-guide",mask:"url(#"+id+"-mask)",fill:colors[f],"fill-opacity":.13,
      stroke:colors[f],"stroke-opacity":.54,"stroke-width":1.8,
    });
    const dot=svgNode(pads,"circle",{id:"h2-"+f+"-contact",r:4.2,fill:colors[f],stroke:"white","stroke-width":.9});
    const widths=anatomy[f].width;
    let lastFrame;
    return (root,s,key)=>{
      // Leave stationary paths, gradients and masks alone during a press.
      const frame=[key,...root,...s,sx,sy,...origin];
      if (lastFrame && frame.every((value,i)=>value===lastFrame[i])) return;
      lastFrame=frame;
      const pip=s.slice(0,2), dip=s.slice(2,4), pad=s.slice(4,6);
      const exposure=s[6], pressure=s[7];
      const first=unit(sub(pip,root)), second=unit(sub(dip,pip));
      const tuck=f==="thumb" ? clamp((695-pad[0])/73,0,1) : 0;
      const span=size(sub(pad,dip));
      // In projection the distal bone can point back toward the palm.
      // Keep the high point of a folded joint in front of the hidden pad.
      const hidden=clamp((pad[1]-dip[1]+18)/32,0,1);
      const crown=mix(pad,dip,clamp((30-span)/38+hidden*.62,0,.78));
      const direction=unit(sub(crown,pip));
      const axis=unit(mix(second,direction,hidden*.89));
      const last=unit(mix(axis,unit(sub(pad,dip)),clamp((span-24)/30,0,.92)*(1-hidden)));
      const fadeStart=f==="thumb"?mix(root,pip,.71):sub(root,mul(first,12));
      const fadeEnd=f==="thumb"?mix(pip,dip,.47):mix(root,pip,.54);
      fade.setAttribute("x1",fadeStart[0]); fade.setAttribute("y1",fadeStart[1]);
      fade.setAttribute("x2",fadeEnd[0]); fade.setAttribute("y2",fadeEnd[1]);
      const r=widths[3]*(1+.032*pressure+.073*(1-exposure));
      const sections=[
        [f==="thumb"?mix(root,pip,.23):sub(root,mul(first,12)),first,widths[0]*.76],
        [mix(root,pip,f==="thumb" ? .53 : .24),first,widths[0]*.99],
        [mix(root,pip,.71),first,widths[1]*.96],
        [pip,unit(add(first,axis)),widths[1]],
        [mix(pip,mix(dip,crown,hidden),.50),axis,widths[2]*1.04],
      ];
      const fold=clamp((span-24)/28,0,1)*(1-hidden);
      const hinge=mix(mix(pip,crown,.79),dip,fold);
      // A sharp bend compresses the projected width along the bisector.
      // Keep the thumb knuckle round as the last bone folds to the left.
      const bisector=add(axis,last);
      const bend=s[10]*Math.min(.14,1-size(bisector)*.5);
      sections.push([hinge,unit(bisector),widths[2]*(1+.02*fold+bend)]);
      sections.push([crown,last,r]);
      const edge=sign=>sections.map(([p,axis,w])=>add(p,mul(normal(axis),sign*w)));
      const left=edge(-1), right=edge(1).reverse();
      const at=(along,across)=>add(crown,add(mul(last,along*r),mul(normal(last),across*r)));
      const cap=.94+.055*exposure;
      const tip=" C "+xy(at(cap*.62,-1))+" "+xy(at(cap,-.60))+" "+xy(at(cap,0))+
                " C "+xy(at(cap,.60))+" "+xy(at(cap*.62,1))+" "+xy(right[0]);
      const outline="M "+xy(left[0])+curve(left)+tip+curve(right);
      path.setAttribute("d",outline+" Z");
      const chain=[root,pip,hinge,crown];
      for(let i=0;i<3;i++) {
        const a=chain[i], b=chain[i+1], axis=unit(sub(b,a)), w=widths[i+1];
        const centre=mix(a,b,.5), across=normal(axis), reach=size(sub(a,b))*.72+w*.76;
        shadows[i](add(centre,mul(across,w*.94)),w*.93,reach,axis,.8);
        lights[i](sub(centre,mul(across,w*.25)),w*1.07,reach,axis,.56);
      }
      flank(add(mix(dip,root,.4),mul(normal(first),widths[1]*.96)),15,123,first,.73);
      flush(pip,widths[1]*1.3,36,first,.53);
      const contactShade=f==="thumb" ? .65*tuck : .08;
      occlusion(mix(pip,pad,.53),widths[1]*1.75,90,second,contactShade);
      knuckleGlow(mix(root,pip,.34),widths[0]*.91,51,first,.4);
      pipShadow(sub(pip,mul(first,8)),widths[1]*1.28,21,first,.47);
      pipLight(add(pip,mul(second,10)),widths[1]*.79,23,second,.49);
      padLight(crown,r*1.3,r*1.65,last,.47);
      sideLight(sub(pip,mul(normal(second),widths[1]*.80)),8,46,second,.67);
      cuticle(at(-.35,0),r*.78,r*.33,last,exposure*.68);
      roll(at(.25,-.53),r*.18,r*.44,last,exposure*.78);
      let lines="";
      for (const [p,axis,w] of [[pip,second,widths[1]],[dip,last,widths[2]]]) {
        if(p===dip && size(sub(dip,pad))<28) continue;
        const across=normal(axis);
        for (const [h,l,b] of [[-4,.32,-1],[0,.44,4],[3,.25,2]]) {
          const q=add(p,mul(axis,h));
          lines+=" M "+xy(sub(q,mul(across,l*w)))+" Q "+xy(add(q,mul(axis,b)))+" "+xy(add(q,mul(across,l*w*.88)));
        }
      }
      crease.setAttribute("d",lines);
      const length=exposure*1.12, side=f==="thumb" ? .19 : 0;
      const n=(x,y)=>xy(at(.64+x*length,y*(f==="thumb" ? .51 : .66)+side));
      nail.setAttribute("d","M "+n(0,0)+" Q "+n(.04,-1)+" "+n(-.2,-1)+" L "+n(-.82,-.91)+
        " Q "+n(-1.18,0)+" "+n(-.82,.91)+" L "+n(-.2,1)+" Q "+n(.04,1)+" "+n(0,0)+" Z");
      nail.setAttribute("opacity",exposure*.51);
      edgeLight.setAttribute("d","M "+n(-.12,-.78)+" Q "+n(.04,0)+" "+n(-.10,.76));
      edgeLight.setAttribute("opacity",exposure*.76);
      rim.setAttribute("d",outline);
      rim.setAttribute("stroke",pressure>.03 ? colors[f] : "#f4eae6");
      rim.setAttribute("stroke-opacity",(.27+pressure*.64)*(1-tuck*.86));
      rim.setAttribute("stroke-width",1+pressure*1.2);
      if (trace) {
        trace.setAttribute("d",outline);
        // Keep the outline through a lift. Only the dot signals contact.
        trace.setAttribute("opacity",s[10]);
      }
      const [x,y]=project(pad);
      layer.classList.toggle("is-pressing",Boolean(key));
      layer.setAttribute("data-key",key||"");
      layer.setAttribute("data-tip-x",x.toFixed(2));
      layer.setAttribute("data-tip-y",y.toFixed(2));
      layer.setAttribute("data-base-x",project(root)[0].toFixed(2));
      layer.setAttribute("data-base-y",project(root)[1].toFixed(2));
      dot.setAttribute("cx",pad[0]); dot.setAttribute("cy",pad[1]);
      dot.setAttribute("opacity",clamp((pressure-.73)/.27,0,1));
    };
  }
  function buildPalm() {
    const group=svgNode(hand,"g",{class:"h2-palm"});
    const {path,face}=surface(group,"h2-back");
    const shade=light(face,"shadow"), centre=light(face,"light"), edge=light(face,"shadow");
    const thumbWeb=light(face,"shadow"), thumbRise=light(face,"light");
    const thumbLine=light(face,"shadow"), thumbExtensor=light(face,"light");
    const muscles=light(face,"light");
    const dorsal=["pinky","ring","middle","index"];
    const valleys=dorsal.slice(1).map(()=>light(face,"shadow"));
    const details=dorsal.map(()=>[light(face,"shadow"),light(face,"light"),light(face,"shadow"),light(face,"light")]);
    return (base,states,offset)=>{
      const {pinky:a,index:d}=base;
      const pip=f=>states[f].slice(0,2);
      const thumb=pip("thumb");
      const at=(x,y)=>add([x,y],mul(offset,clamp((644-y)/170,0,1)));
      // Seat each end inside a finger, then follow its tangent into the
      // web. A wide abduction (8, H, U) opens up a rounded saddle.
      function bridge(f,next,depth) {
        const a=base[f],b=base[next];
        const left=mix(a,pip(f),.80), right=mix(b,pip(next),.80);
        const gap=clamp((right[0]-left[0]-61)/85,0,1);
        const inner=(p,q,side)=>add(p,mul(normal(unit(sub(p,q))),side));
        const start=inner(left,a,anatomy[f].width[1]*.92);
        const end=inner(right,b,-anatomy[next].width[1]*.92);
        const bottom=(a[1]+b[1])/2-depth-gap*19;
        const h=(bottom-(start[1]+end[1])*.125)/.75;
        const ctrl=(p,r)=>[p[0]+(r[0]-p[0])*.65,h];
        return " L "+xy(start)+" C "+xy(ctrl(start,a))+" "+xy(ctrl(end,b))+" "+xy(end);
      }
      const top=bridge("pinky","ring",19)+bridge("ring","middle",32)+bridge("middle","index",50);
      // The thumb can disappear completely under the fingers. The web
      // follows the thumb's inner edge, then turns inside its metacarpal
      // so the silhouette stays closed as the thumb rolls under the palm.
      const tucked=clamp((731-thumb[0]+offset[0]*.62)/55,0,1);
      const thenar=[Math.max(thumb[0],d[0]+25),thumb[1]];
      const gap=clamp((thenar[0]-d[0]-35)/70,0,1);
      const spread=clamp((pip("index")[0]-d[0]+5)/46,0,1);
      const cover=states.index[9]*spread*spread*clamp((thumb[0]-d[0]-30)/32,0,1)
        *clamp((756-states.thumb[2])/14,0,1);
      const folded=clamp((states.thumb[5]-357)/38,0,1)*states.thumb[7];
      const side=mix(thumb,states.thumb.slice(2,4),.59);
      const openWeb=add(d,[27+28*gap,6+6*gap-20*tucked]);
      const closedWeb=add(mix(mix(d,pip("index"),.65),side,.5),[0,-41]);
      const web=mix(mix(openWeb,closedWeb,cover),add(d,[16,-43]),folded);
      const outer=add(thenar,[30-3*tucked,10]);
      // Round the base of the gap into each finger. The control points
      // meet inside the thumb so an open hand has no sliver of extra skin.
      const opening=gap*(1-cover)*(1-folded);
      const entry=add(mix(d,pip("index"),.25),[33+24*opening,-cover*85-folded*28]);
      const bridgeToThumb=add(side,[0,-33*cover-10*folded]);
      const insideThumb=add(bridgeToThumb,[-23*opening,-3*opening]);
      const pinkyRay=unit(sub(pip("pinky"),a));
      const pinkyEdge=add(mix(a,pip("pinky"),.31),mul(normal(pinkyRay),-23));
      const heel=add(a,[-19,12]);
      const border="M "+xy(at(517,710))+" C "+xy(at(511,578))+" "+xy(at(498,519))+" "+xy(heel)+
        " Q "+xy(pinkyEdge)+" "+xy(mix(a,pip("pinky"),.46))+top+
        " C "+xy(entry)+" "+xy(add(web,[-12-28*opening,0]))+" "+xy(web)+
        " Q "+xy(add(web,[11+9*opening,0]))+" "+xy(insideThumb)+" L "+xy(bridgeToThumb)+
        " Q "+xy(add(thenar,[31,-36]))+" "+xy(outer)+
        " C "+xy(add(outer,[-7,49]))+" "+xy(at(711-9*tucked,584))+" "+xy(at(719,710))+" Z";
      path.setAttribute("d",border);
      shade(at(760,560),91,172,[.22,-.976],.82);
      edge(at(489,560),69,182,[-.12,-.993],.68);
      centre(at(574,522),125,172,[0,-1],.57);
      thumbWeb(web,31,71,[.27,-.96],.57);
      thumbLine(add(web,[4,57]),13,103,[.17,-.99],.81*cover+.76*folded);
      thumbExtensor(add(d,[2,34]),12,93,unit(sub(pip("index"),at(575,619))),.38*spread);
      muscles(at(513,543),43,99,[-.34,-.94],.42);
      thumbRise(thenar,43,82,[.24,-.97],.49);
      valleys.forEach((shade,i)=>{
        const a=dorsal[i], b=dorsal[i+1];
        const p=mix(base[a],base[b],.5);
        const dir=unit(sub(mix(pip(a),pip(b),.5),p));
        shade(add(p,mul(dir,25)),13,65,dir,.38);
      });
      dorsal.forEach((f,i)=>{
        const p=base[f], [hollow,knuckle,groove,tendon]=details[i];
        const toward=mix(at(597,616),p,.33), axis=unit(sub(p,toward));
        groove(add(toward,[13,0]),9,100,axis,.24);
        tendon(toward,15,114,axis,.42);
        hollow(add(p,[11,5]),23,21,axis,.39);
        knuckle(add(p,[-4,-10]),24,31,axis,.77);
      });
    };
  }
  const palm=buildPalm();
  const digits=Object.fromEntries(fingers.map(f=>[f,buildDigit(f)]));

  const tracks={};
  let raf=0;
  // A motion is always rebased from the visible pose, including when a drag
  // changes direction before the previous key has landed.
  function move(name,target,now,instant,key) {
    const previous=tracks[name];
    const from=previous?.value || target;
    const distance=name==="palm" ? size(sub(target,from))
      : Math.hypot(target[4]-from[4],target[5]-from[5]);
    // 33.6s: a short pinky tuck. 50.3s: the ring extends before it
    // swings left to 1. 77.8s: a wide 5-to-8 sweep briefly flexes inward.
    const wrist=name==="palm", thumb=name==="thumb";
    const dx=wrist ? 0 : Math.abs(target[4]-from[4]);
    const sweep=name==="index" ? clamp((dx-85)/70,0,1) : 0;
    const reach=name==="ring" ? Math.abs(target[8]-from[8]) : 0;
    // The starting pose affects travel time, never the landing pose.
    const travel=key==="KeyV" ? Math.min(distance*.95,120) : Math.min(distance*.41,78);
    const ms=instant || reduced.matches ? 0 : wrist ? 176 : (key ? 83 : 102)+travel+48*reach;
    const padFirst=thumb && !!sidePress[key];
    const lift=wrist ? 0 : Math.min(distance*(padFirst ? .08 : thumb ? .045 : .13),14);
    tracks[name]={value:from,from,target,start:now,ms,key,
      padFirst, bend:lift-26*sweep, swing:19*reach, roll:.22*sweep};
  }

  function update(instant=false) {
    if (!origin || sx<=0 || sy<=0) return;
    const now=performance.now(), wanted={};
    if (instant || reduced.matches) taps.clear();
    for (const [k,f] of held) wanted[f]=k;
    for (const [f,k] of taps) wanted[f]=k;
    for(const f of fingers) {
      const current=tracks[f];
      if (!instant && current && current.key===wanted[f]) continue;
      move(f,pose(f,wanted[f]),now,instant,wanted[f]);
    }
    // Only the reach to 1 needs the wrist to move.
    const reach=wanted.ring==="Digit1";
    if (instant || tracks.palm?.key!==reach) {
      move("palm",reach?[-21,-18]:[0,0],now,instant,reach);
    }
    if (instant || reduced.matches) { cancelAnimationFrame(raf); tick(now); }
    else if (!raf) raf=requestAnimationFrame(tick);
  }

  function tick(now) {
    raf=0;
    let moving=false;
    for (const track of Object.values(tracks)) {
      if (track.done) continue;
      const t=track.ms ? clamp((now-track.start)/track.ms,0,1) : 1;
      track.done=t===1;
      const u=t*t*(3-2*t);
      const v=track.value=track.done ? track.target : track.from.map((x,i)=>{
        // The thumb sweeps sideways onto N/B/V pad first. Let the two
        // joints follow it into the press instead of straightening early.
        let phase=i<2 ? .27 : i<4 ? .11 : i===6 ? -.16 : 0;
        if (track.padFirst && (i===0 || i===2)) phase=-phase;
        return x+(track.target[i]-x)*(u+phase*u*(1-u));
      });
      if (t<1) {
        moving=true;
        if (v.length>2) {
          const mid=4*u*(1-u), rise=track.bend*mid, swing=track.swing*mid;
          v[0]+=swing*.31; v[2]+=swing*.74; v[4]+=swing;
          v[1]-=rise*.36; v[3]-=rise*.81; v[5]-=rise;
          v[6]=Math.max(0,v[6]-track.roll*mid);
          // Lift between switches even if the earlier key is still held.
          v[7]*=1-mid*Math.min(track.from[7],track.target[7]);
        }
      }
    }
    const offset=tracks.palm.value, base={}, states={};
    for(const f of fingers) {
      base[f]=add(anatomy[f].root,offset);
      states[f]=tracks[f].value.slice();
      // An idle fingertip remains on the keyboard. Distribute the change
      // in reach along its two intervening joints.
      const share=1-states[f][8];
      for(let i=0;i<2;i++) {
        states[f][i]+=offset[i]*share*.62;
        states[f][i+2]+=offset[i]*share*.26;
      }
    }
    // Tendon coupling is local to the two intermediate joints. The contact
    // and the base remain planted. For example, X clears the ring finger,
    // and B/V slide behind the index instead of cutting through it.
    function lean(f,x,y) {
      const s=states[f], weight=1-s[7];
      s[0]+=x*weight; s[1]+=y*weight;
      s[2]+=x*.5*weight; s[3]+=y*.46*weight;
    }
    const inside=states.pinky[9], curl=states.ring[9], fan=states.index[9];
    const roll=-states.thumb[9];
    const stretch=states.ring[8];
    // Choose the largest required clearance instead of adding multiple
    // displacements when several keys are held together.
    lean("ring",Math.max(42*inside,14*fan), -14*inside);
    lean("middle",Math.max(30*inside,27*curl,10*fan)-12*roll, -6*curl);
    lean("index",Math.max(43*inside,39*curl,25*stretch)-23*roll, 0);
    lean("pinky",9*fan,-12*fan);
    lean("thumb",-29*fan,-6*fan);
    palm(base,states,offset);
    for(const f of fingers) digits[f](base[f],states[f],tracks[f].key);
    // A very quick click can start and finish between two frames. Complete
    // its contact once before returning, unless another input superseded it.
    let returning=false;
    for(const f of taps.keys()) {
      if(tracks[f].done) {
        taps.delete(f);
        returning=true;
      }
    }
    if (returning) update();
    else if(moving) raf=requestAnimationFrame(tick);
  }

  window.SYNDRA_HAND={
    press(code) {
      if(!owners.has(code) || !poses[code] || !keys.has(code) || held.has(code)) return;
      taps.delete(owners.get(code));
      held.set(code,owners.get(code));
      update();
    },
    release(code) {
      const f=held.get(code);
      if(!held.delete(code)) return;
      const t=tracks[f];
      if(t?.key===code && !t.done)
        taps.set(f,code);
      update();
    },
    reset() { held.clear(); update(true); },
  };
  measure();
  new ResizeObserver(measure).observe(board);
  addEventListener("load",measure,{once:true});
  reduced.addEventListener("change",measure);
})();
