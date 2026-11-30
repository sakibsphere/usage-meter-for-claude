// Pet artwork: three species, five looks each, drawn as naturalistic side-view SVG with
// soft fur shading. Each look has a standing pose (walking, running or flying) and a
// resting pose (sleeping). Legs are two jointed pieces so the gait looks natural.
(() => {
  const PETS = {
    cat: {
      name: 'Cat',
      variants: {
        persian: { name: 'Persian', p1: '#e9dcc6', p2: '#fbf4e6', p3: '#e7a9a2', eye: '#d79a2b', traits: ['fluffy', 'flat'] },
        tabby: { name: 'Tabby', p1: '#c98445', p2: '#efd3a8', p3: '#e49a92', eye: '#7da23a', stripe: '#6f3f1c', traits: ['stripes'] },
        black: { name: 'Black cat', p1: '#2b2a30', p2: '#3a3840', p3: '#b97c88', eye: '#e3c13c', lid: '#cfcad6' },
        siamese: { name: 'Siamese', p1: '#ecdfc9', p2: '#f6eddc', pt: '#5a4034', p3: '#cf9f96', eye: '#4a8fcf', traits: ['points'] },
        grey: { name: 'Grey', p1: '#8b929d', p2: '#c9ced5', p3: '#dc9fa3', eye: '#d7a636', traits: ['tabbyfaint'], stripe: '#5f6670' },
      },
    },
    dog: {
      name: 'Dog',
      variants: {
        golden: { name: 'Golden retriever', p1: '#d29a47', p2: '#efcc8c', ear: '#b27528', traits: ['floppy', 'feather'] },
        corgi: { name: 'Corgi', p1: '#d98a3c', p2: '#fff3e0', ear: '#c97a2a', traits: ['pointy', 'short', 'socks', 'stub'] },
        husky: { name: 'Husky', p1: '#7f8999', p2: '#f4f6f9', ear: '#58626f', mask: '#58626f', eye: '#69a9d8', traits: ['pointy', 'mask', 'socks', 'curl'] },
        pug: { name: 'Pug', p1: '#dcc093', p2: '#dcc093', ear: '#43342b', mask: '#43342b', traits: ['floppy', 'flat', 'pugmask', 'curl', 'compact'] },
        dalmatian: { name: 'Dalmatian', p1: '#f4f1ea', p2: '#ffffff', ear: '#26242a', spots: '#26242a', traits: ['floppy', 'spots'] },
      },
    },
    bird: {
      name: 'Bird',
      variants: {
        parrot: { name: 'Parrot', p1: '#37a357', p2: '#9ad36a', wing: '#237f43', hd: '#df4a45', beak: '#f0a22c', traits: ['parrot'] },
        canary: { name: 'Canary', p1: '#f1c936', p2: '#f8e27c', wing: '#d9ad1d', beak: '#ea8a3a' },
        bluebird: { name: 'Bluebird', p1: '#4580d0', p2: '#f2eee6', wing: '#2b5da6', beak: '#34343a' },
        sparrow: { name: 'Sparrow', p1: '#9c7048', p2: '#e6d8c2', wing: '#6a4a31', hd: '#86654a', beak: '#4c3c2f', traits: ['bib'] },
        cockatiel: { name: 'Cockatiel', p1: '#a8aeb8', p2: '#ecd95c', wing: '#7b828d', hd: '#f2e063', ck: '#ee8040', crest: '#f2e063', beak: '#c7a87a', traits: ['crest', 'cheek'] },
      },
    },
  };

  const has = (v, t) => (v.traits || []).includes(t);

  // ----- colour helpers -----
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (a) => '#' + a.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lighten = (c, t) => mix(c, '#ffffff', t);
  const darken = (c, t) => mix(c, '#000000', t);

  let uid = 0;
  const grad = (id, c, top = 0.16, bottom = 0.22) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighten(c, top)}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${darken(c, bottom)}"/></linearGradient>`;
  // One shading for the whole animal (drawing coordinates), so legs blend into the body
  const coat = (id, c, top = 0.18, bottom = 0.26) =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="62"><stop offset="0" stop-color="${lighten(c, top)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${darken(c, bottom)}"/></linearGradient>`;
  // Darker colour on the lower legs only (Siamese points, white socks)
  const fade = (id, from, to) =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="58"><stop offset="0" stop-color="${from}"/><stop offset=".55" stop-color="${mix(from, to, 0.75)}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;

  // ----- jointed legs -----
  // A foreleg: upper part from the shoulder, lower part (with the paw) hanging from the knee.
  // The lower piece starts with a round knee cap, so the joint stays seamless while it folds.
  const r1 = (n) => Math.round(n * 100) / 100;
  function lowerLeg(x, knee, gy, w) {
    const k = w * 0.62, m2 = knee + (gy - knee) * 0.5;
    return `M${r1(x - k)} ${knee}A${r1(k)} ${r1(k)} 0 0 1 ${r1(x + k)} ${knee}C${r1(x + w * 0.56)} ${r1(m2)} ${r1(x + w * 0.5)} ${gy - 3.4} ${r1(x + w * 0.56)} ${gy - 2.9}` +
      `C${r1(x + w * 1.55)} ${gy - 2.7} ${r1(x + w * 1.7)} ${gy} ${r1(x + w * 0.6)} ${gy}L${r1(x - w * 0.9)} ${gy}C${r1(x - w * 1.45)} ${gy} ${r1(x - w * 1.25)} ${gy - 2.1} ${r1(x - w * 0.55)} ${gy - 2.9}` +
      `C${r1(x - w * 0.5)} ${gy - 3.5} ${r1(x - w * 0.58)} ${r1(m2)} ${r1(x - k)} ${knee}Z`;
  }
  function foreLeg(x, top, knee, gy, w = 3.4) {
    const mid = top + (knee - top) * 0.5, b = w * 0.7;
    const up = `M${r1(x - w)} ${top - 4}C${r1(x - w - 0.5)} ${r1(mid)} ${r1(x - b - 0.2)} ${knee - 2} ${r1(x - b)} ${knee}A${r1(b)} ${r1(b)} 0 0 0 ${r1(x + b)} ${knee}C${r1(x + b + 0.2)} ${knee - 2} ${r1(x + w + 0.5)} ${r1(mid)} ${r1(x + w)} ${top - 4}Z`;
    return { up, lo: lowerLeg(x, knee, gy, w), kneeY: knee };
  }
  // A hind leg: a broad thigh that tapers to the hock, then the foot hanging from it.
  function hindLeg(x, top, hock, gy, w = 5.6) {
    const f = w * 0.58;
    const up = `M${r1(x - w)} ${top - 4}C${r1(x - w - 2.4)} ${top + 5} ${r1(x - f - 0.6)} ${hock - 3} ${r1(x - f * 0.7)} ${hock}A${r1(f * 0.7)} ${r1(f * 0.7)} 0 0 0 ${r1(x + f * 0.7)} ${hock}C${r1(x + f + 0.8)} ${hock - 3} ${r1(x + w + 1.4)} ${top + 4} ${r1(x + w)} ${top - 4}Z`;
    return { up, lo: lowerLeg(x, hock, gy, f), kneeY: hock };
  }
  const legGroup = (leg, x, top, cls, fill, shift = 0, sockFill) => `
  <g transform="translate(${shift} 0)"><g class="leg ${cls}" style="--ox:${x}px;--oy:${top + 1}px"><path d="${leg.up}" fill="${fill}"/>
    <g class="shin" style="--ox:${x}px;--oy:${leg.kneeY}px"><path d="${leg.lo}" fill="${sockFill || fill}"/></g></g></g>`;

  // ----- body outlines (torso, neck and head in one piece) -----
  const catBody = (flat) =>
    `M17 31C22 25 36 24 47 26C54 27 58 28 62 25C64 23 65 20 66 17C67 13 70 11 73 11C76 11 78 13 79 16` +
    (flat
      ? 'C79.4 18.4 80.6 20.2 81.6 22C83.4 23 83.6 25.6 82 27C80.4 28.2 78.4 28.4 77 29'
      : 'C80 18 82 20 84 22C86 23.5 86 26 84 27.5C82 29 79 28.8 77 29') +
    `C74 29.5 71 31 69 35C67.5 40 66 44 61 46C52 49 38 49 30 47.5C22 46 15 41 15.5 35C15.7 33 16.2 32 17 31Z`;

  const dogBody = (flat) =>
    `M13 33C18 27 32 26 44 27C52 27.5 58 27 62 24C64.5 22 66 19.5 67.5 17C68.5 14 71 12.5 74 12.5C77 12.5 79 14 80 16.5` +
    (flat
      ? 'C80.6 18 81.4 19.6 83 21C85 22 86 23.4 85.6 25.4C85.2 27.4 83.6 28.4 81.6 28.6C80 28.8 78.4 29.4 77.4 30.2'
      : 'C81 18.5 82.5 19.8 85 20.6C88 21.5 90.5 22.5 91 25C91.4 27.5 89.5 28.6 87 28.8C84 29 81 29.6 78.5 30') +
    `C75.5 31 73 33 71 36.5C68.5 41 66 45 61 47C52 50 38 50 28 48C19 46.5 11 41 11.6 36C11.8 34.5 12.4 33.6 13 33Z`;

  // ----- cat -----
  function cat(v) {
    const id = `c${++uid}`;
    const flat = has(v, 'flat'), fluffy = has(v, 'fluffy'), points = has(v, 'points');
    const pt = v.pt || v.p1;                       // paws, ears, tail tip
    const body = catBody(flat);
    const fur = `url(#${id}f)`, far = `url(#${id}d)`, belly = `url(#${id}b)`;
    const legFill = points ? `url(#${id}p)` : fur;
    const tailC = points ? pt : v.p1;
    const stripe = v.stripe || darken(v.p1, 0.4);
    const eyeX = flat ? 75.2 : 75.6;
    const noseX = flat ? 82.4 : 84.6, noseY = flat ? 24 : 23.4;
    const F = foreLeg(61, 40, 51, 61, 3.3), H = hindLeg(27, 39, 51.5, 61, 5.6);
    const marks = has(v, 'stripes') || has(v, 'tabbyfaint');
    const sOp = has(v, 'tabbyfaint') ? 0.28 : 0.85;
    return `
<defs>${coat(`${id}f`, v.p1)}${coat(`${id}d`, darken(v.p1, 0.16), 0.06, 0.2)}${grad(`${id}b`, v.p2, 0.1, 0.04)}${fade(`${id}p`, v.p1, pt)}
  <clipPath id="${id}c"><path d="${body}"/></clipPath>
  <radialGradient id="${id}e" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="${lighten(v.eye, 0.4)}"/><stop offset=".6" stop-color="${v.eye}"/><stop offset="1" stop-color="${darken(v.eye, 0.45)}"/></radialGradient></defs>
<g class="stand">
  <g class="tail" style="--ox:17px;--oy:34px">
    <path d="M17 34C8 35 4 26 8 18C9.6 15 11.4 13.4 13.6 12.4" fill="none" stroke="${darken(tailC, 0.14)}" stroke-width="${fluffy ? 7.4 : 4.6}" stroke-linecap="round"/>
    <path d="M17 33.2C8.6 34 5 26 8.6 18.4C10 15.6 11.6 14 13.6 13" fill="none" stroke="${tailC}" stroke-width="${fluffy ? 5 : 2.8}" stroke-linecap="round"/>
    ${marks ? `<path d="M17 34C8 35 4 26 8 18C9.6 15 11.4 13.4 13.6 12.4" fill="none" stroke="${stripe}" stroke-opacity="${sOp}" stroke-width="4.8" stroke-dasharray="2.2 4" stroke-linecap="butt"/>` : ''}
  </g>
  ${legGroup(H, 27, 38, 'a', far, 7)}
  ${legGroup(F, 61, 39, 'b', far, -7)}
  <path d="${body}" fill="${fur}"/>
  <g clip-path="url(#${id}c)">
    <ellipse cx="46" cy="48.6" rx="24" ry="4.4" fill="${belly}" opacity=".5"/>
    <path d="M17 31C22 25 36 24 47 26C54 27 58 28 62 25" fill="none" stroke="${lighten(v.p1, 0.4)}" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>
    ${marks ? `<g fill="none" stroke="${stripe}" stroke-opacity="${sOp}" stroke-width="2.2" stroke-linecap="round"><path d="M24 25C27 30 27 36 24 42M31 24.6C34.4 30 34.4 37 31 44M38 24.6C41.6 30 41.6 37 38 44.4M45 26C48 31 48 36 45.4 41M52 27C54 30 54 33 52.4 36"/><path d="M71.4 12.4V17M67.6 14.4C68.6 16 68.8 17.6 68.2 19M75.4 12C75.2 14 75.6 15.6 76.6 17"/></g>` : ''}
    ${points ? `<ellipse cx="80" cy="22" rx="8" ry="7.4" fill="${pt}" opacity=".62"/>` : ''}
    <g stroke="${darken(v.p1, 0.35)}" stroke-opacity=".12" stroke-width=".7" fill="none" stroke-linecap="round"><path d="M22 34q3 2 4 6M30 30q3 3 3 7M40 32q3 3 3 8M50 31q3 3 2 7M56 36q2 2 1 6"/></g>
    ${fluffy ? `<path d="M62 33C58 40 60 47 66 48C70 46 72 40 69 34Z" fill="${lighten(v.p2, 0.3)}" opacity=".9"/>` : ''}
  </g>
  ${fluffy ? `<path d="M65.4 34.6C62 40 63 46.6 67.4 47.8C70.6 46.6 72 42 70.6 36.8C69 34.4 67 34 65.4 34.6Z" fill="${lighten(v.p2, 0.35)}" opacity=".85"/>` : ''}
  ${legGroup(H, 27, 38, 'b', legFill, 0)}
  ${legGroup(F, 61, 39, 'a', legFill, 0)}
  <g class="head">
    <path class="ear" d="M67.6 14.6L68.2 4.8L75.2 11.2Z" fill="${points ? pt : v.p1}"/>
    <path d="M69.4 12.6L69.7 8L73 11Z" fill="${v.p3}" opacity=".9"/>
    <path class="ear" d="M72.8 11L79.4 5.2L80.6 13.6Z" fill="${darken(points ? pt : v.p1, 0.2)}"/>
    <g transform="translate(${eyeX + 0.4} 17.1) scale(1.22) translate(${-(eyeX + 0.4)} -17.1)"><g class="eyes">
      <path d="M${eyeX - 2.3} 17.4C${eyeX - 1} 15.3 ${eyeX + 1.6} 15 ${eyeX + 3.2} 16.8C${eyeX + 1.8} 18.8 ${eyeX - 0.8} 19.2 ${eyeX - 2.3} 17.4Z" fill="url(#${id}e)"/>
      <ellipse cx="${eyeX + 0.9}" cy="17.1" rx=".75" ry="1.5" fill="#15131a"/>
      <circle cx="${eyeX + 0.1}" cy="16.4" r=".45" fill="#fff" opacity=".9"/>
      <path d="M${eyeX - 2.5} 17.4C${eyeX - 1} 15 ${eyeX + 1.8} 14.8 ${eyeX + 3.4} 16.8" fill="none" stroke="#1b1920" stroke-width=".7" stroke-linecap="round"/>
    </g></g>
    <path d="M${noseX - 1.4} ${noseY - 0.8}L${noseX + 1.5} ${noseY}L${noseX - 0.6} ${noseY + 1.7}Z" fill="${v.p3}"/>
    <path d="M${noseX - 0.4} ${noseY + 1.6}C${noseX - 1.6} ${noseY + 3.4} ${noseX - 3.6} ${noseY + 3.6} ${noseX - 5} ${noseY + 2.6}" fill="none" stroke="${darken(v.p1, 0.5)}" stroke-opacity=".7" stroke-width=".6" stroke-linecap="round"/>
    <g stroke="#fff" stroke-opacity=".75" stroke-width=".45" fill="none" stroke-linecap="round"><path d="M${noseX - 3} ${noseY + 1}L${noseX + 9} ${noseY - 2}M${noseX - 3} ${noseY + 1.8}L${noseX + 9.4} ${noseY + 1}M${noseX - 3} ${noseY + 2.6}L${noseX + 8} ${noseY + 5}"/></g>
  </g>
</g>
<g class="curl">
  <path d="M13 56C7 60 24 63 52 62" fill="none" stroke="${darken(tailC, 0.14)}" stroke-width="${fluffy ? 7 : 4.6}" stroke-linecap="round"/>
  <path d="M12 54C11 44 22 38 38 38C54 38 66 43 68 52C69 58 66 61 60 61L20 61C14 61 12 58 12 54Z" fill="${fur}"/>
  <g clip-path="url(#${id}k)">
    <path d="M12 54C11 44 22 38 38 38C54 38 66 43 68 52C69 58 66 61 60 61L20 61C14 61 12 58 12 54Z" fill="none"/>
    ${marks ? `<g fill="none" stroke="${stripe}" stroke-opacity="${sOp}" stroke-width="2.2" stroke-linecap="round"><path d="M22 40C25 46 25 52 22 58M30 38.6C33 45 33 52 30 59M38 38C41 45 41 52 38 59M46 38.6C49 44 49 50 46 56"/></g>` : ''}
  </g>
  <path d="M20 40C28 37 44 37 56 41" fill="none" stroke="${lighten(v.p1, 0.4)}" stroke-opacity=".45" stroke-width="1.6" stroke-linecap="round"/>
  <g class="chead">
    <path d="M60 47L60.8 38.4L67 44Z" fill="${points ? pt : v.p1}"/><path d="M69 44L75.4 38.6L76.4 47Z" fill="${darken(points ? pt : v.p1, 0.15)}"/>
    <path d="M58 56C58 48 62 44 68 44C74 44 78.6 48 78.6 54C78.6 59 75 61 68 61C62 61 58 59 58 56Z" fill="${legFill}"/>
    ${points ? `<ellipse cx="68.6" cy="55" rx="6.6" ry="5.2" fill="${pt}" opacity=".6"/>` : ''}
    <path d="M62.4 52.6q1.8 1.7 3.6 0M70 52.6q1.8 1.7 3.6 0" fill="none" stroke="${v.lid || '#1d1b20'}" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M67 55.4h2.6l-1.3 1.6z" fill="${v.p3}"/>
    <ellipse cx="73" cy="60" rx="5.4" ry="2.3" fill="${legFill}"/><ellipse cx="62.6" cy="60" rx="4.6" ry="2.1" fill="${legFill}"/>
  </g>
</g>
<defs><clipPath id="${id}k"><path d="M12 54C11 44 22 38 38 38C54 38 66 43 68 52C69 58 66 61 60 61L20 61C14 61 12 58 12 54Z"/></clipPath></defs>`;
  }

  // ----- dog -----
  function dog(v) {
    const id = `d${++uid}`;
    const flat = has(v, 'flat'), pointy = has(v, 'pointy'), short = has(v, 'short'), spots = has(v, 'spots');
    const feather = has(v, 'feather'), socks = has(v, 'socks'), mask = has(v, 'mask'), pug = has(v, 'pugmask');
    const compact = has(v, 'compact');
    const drop = short ? 8 : compact ? 2 : 0;              // body sits lower on short legs
    const body = dogBody(flat);
    const fur = `url(#${id}f)`, far = `url(#${id}d)`, belly = `url(#${id}b)`;
    const gy = 61, topY = 40 + drop;
    const kneeF = Math.round(topY + (gy - topY) * 0.52), hockH = Math.round(topY + (gy - topY) * 0.56);
    const F = foreLeg(61, topY, kneeF, gy, short ? 3.6 : 3.7), H = hindLeg(27, topY - 1, hockH, gy, short ? 5.6 : 6);
    const sock = socks ? `url(#${id}s)` : fur;
    const earC = v.ear || v.p1;
    const eyeX = 76.2, eyeY = 17.6;
    const noseX = flat ? 84.6 : 89.4, noseY = flat ? 23.6 : 22.8;
    const tail = has(v, 'curl')
      ? `M13 36C6 36 5 28 10 25C13.4 23.4 16 25.4 15.4 28.4`
      : has(v, 'stub') ? `M12.6 36C9.4 35.6 8 33.4 8.6 31`
      : feather ? `M13 35C6 36 2.6 28 5.6 20.4`
      : `M13 35C6.6 35 3.6 27.6 6.6 20.6`;
    const earPath = pointy
      ? `<path class="ear" d="M68.4 14.4L70 3.6L76.4 11.4Z" fill="${earC}"/><path d="M70.2 11.8L70.8 7.2L73.8 10.4Z" fill="${v.p3 || '#e6a2a6'}" opacity=".7"/><path class="ear" d="M73.2 11L80 4.6L80.6 13.6Z" fill="${darken(earC, 0.2)}"/>`
      : `<path class="ear" d="M69.4 13C65 14.4 63.6 22.6 66.4 28.6C69.6 28.6 72.4 23 72 14.6Z" fill="${earC}"/>`;
    return `
<defs>${coat(`${id}f`, v.p1)}${coat(`${id}d`, darken(v.p1, 0.18), 0.06, 0.2)}${grad(`${id}b`, v.p2, 0.1, 0.05)}${fade(`${id}s`, v.p1, v.p2)}
  <clipPath id="${id}c"><path d="${body}"/></clipPath>
  <radialGradient id="${id}e" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${lighten(v.eye || '#6b4a2a', 0.35)}"/><stop offset="1" stop-color="${darken(v.eye || '#6b4a2a', 0.5)}"/></radialGradient></defs>
<g class="stand">
  <g transform="translate(0 ${drop})"><g class="tail" style="--ox:13px;--oy:35px">
    <path d="${tail}" fill="none" stroke="${darken(v.p1, 0.15)}" stroke-width="${feather ? 6.6 : has(v, 'curl') || has(v, 'stub') ? 4.6 : 4.2}" stroke-linecap="round"/>
    <path d="${tail}" fill="none" stroke="${feather ? v.p2 : v.p1}" stroke-width="${feather ? 4 : 2.6}" stroke-linecap="round" stroke-opacity=".9"/>
  </g></g>
  ${legGroup(H, 27, topY - 1, 'a', far, 7)}
  ${legGroup(F, 61, topY, 'b', far, -7)}
  <g transform="translate(0 ${drop})">
    <path d="${body}" fill="${fur}"/>
    <g clip-path="url(#${id}c)">
      <ellipse cx="50" cy="49.8" rx="24" ry="4.6" fill="${belly}" opacity=".6"/>
      ${socks || feather ? `<path d="M60 36C66 38 72 42 70 50L56 50C56 44 56 40 60 36Z" fill="${v.p2}" opacity="${feather ? 0.5 : 0.95}"/>` : ''}
      ${socks && has(v, 'pointy') && !mask ? `<path d="M64 28C70 28 76 30 80 30C84 30 90 30 92 31L92 21 L80 20Z" fill="${v.p2}" opacity=".0"/>` : ''}
      <path d="M13 33C18 27 32 26 44 27C52 27.5 58 27 62 24" fill="none" stroke="${lighten(v.p1, 0.4)}" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>
      ${spots ? `<g fill="${v.spots}"><circle cx="20" cy="33" r="2.6"/><circle cx="29" cy="30" r="2.1"/><circle cx="38" cy="35" r="2.8"/><circle cx="46" cy="30.6" r="2"/><circle cx="52" cy="37" r="2.4"/><circle cx="25" cy="41" r="2"/><circle cx="34" cy="43" r="1.8"/><circle cx="59" cy="31" r="1.9"/><circle cx="72" cy="20" r="1.8"/><circle cx="76" cy="14.4" r="1.6"/><circle cx="14" cy="38" r="2"/></g>` : ''}
      ${mask ? `<path d="M68 12C73 8 80 11 81 17C79 17 76 18.4 74 21.6C72 23 70 22 68 17Z" fill="${v.mask}" opacity=".9"/><path d="M78 21C82 21 86 22 90 24.4C88 28 82 29.6 77 30Z" fill="${v.p2}"/><path d="M75 15C77.6 17.4 77 21 74 24Z" fill="${v.p2}" opacity=".95"/>` : ''}
      ${pug ? `<path d="M76 16C80 16 84 19 86 23C86 28 82 30 77 30.6C73 29 72 20 76 16Z" fill="${v.mask}" opacity=".95"/>` : ''}
      <g stroke="${darken(v.p1, 0.4)}" stroke-opacity=".1" stroke-width=".7" fill="none" stroke-linecap="round"><path d="M22 34q3 2 4 6M30 31q3 3 3 7M40 33q3 3 3 8M50 32q3 3 2 7M56 37q2 2 1 6"/></g>
    </g>
  </g>
  ${legGroup(H, 27, topY - 1, 'b', fur, 0, sock)}
  ${legGroup(F, 61, topY, 'a', fur, 0, sock)}
  <g class="head" transform="translate(0 ${drop})">
    ${earPath}
    <g transform="translate(${eyeX} ${eyeY}) scale(1.2) translate(${-eyeX} ${-eyeY})"><g class="eyes">
      <ellipse cx="${eyeX}" cy="${eyeY}" rx="1.9" ry="1.8" fill="url(#${id}e)"/>
      <circle cx="${eyeX + 0.3}" cy="${eyeY}" r=".95" fill="#15121a"/><circle cx="${eyeX - 0.2}" cy="${eyeY - 0.6}" r=".42" fill="#fff"/>
      <path d="M${eyeX - 2.4} ${eyeY - 0.8}C${eyeX - 1} ${eyeY - 2.6} ${eyeX + 1.4} ${eyeY - 2.6} ${eyeX + 2.5} ${eyeY - 1}" fill="none" stroke="${darken(earC, 0.5)}" stroke-width=".6" stroke-linecap="round"/>
    </g></g>
    <ellipse cx="${noseX}" cy="${noseY}" rx="${flat ? 2 : 2.3}" ry="${flat ? 1.7 : 1.8}" fill="#1f1a1c"/>
    <ellipse cx="${noseX - 0.7}" cy="${noseY - 0.6}" rx=".7" ry=".4" fill="#fff" opacity=".4"/>
    <path d="M${noseX - 1} ${noseY + 2}C${noseX - 4} ${noseY + 5} ${noseX - 8} ${noseY + 5} ${noseX - 10} ${noseY + 3.4}" fill="none" stroke="#1f1a1c" stroke-opacity=".65" stroke-width=".7" stroke-linecap="round"/>
    <path class="tongue" d="M${noseX - 6} ${noseY + 4.6}C${noseX - 6.4} ${noseY + 8.6} ${noseX - 3.6} ${noseY + 8.6} ${noseX - 3.8} ${noseY + 4.4}Z" fill="#e0707f"/>
  </g>
</g>
<g class="curl">
  <path d="M10 56C6 60 18 63 40 62" fill="none" stroke="${darken(v.p1, 0.15)}" stroke-width="4.6" stroke-linecap="round"/>
  <path d="M10 55C9 44 22 39 40 39C56 39 66 44 67 52C68 58 66 61 60 61L18 61C12 61 10 58 10 55Z" fill="${fur}"/>
  ${spots ? `<g fill="${v.spots}" clip-path="url(#${id}k)"><circle cx="20" cy="48" r="2.6"/><circle cx="30" cy="44" r="2.2"/><circle cx="40" cy="50" r="2.8"/><circle cx="50" cy="45" r="2"/><circle cx="26" cy="56" r="2"/><circle cx="46" cy="55" r="2.2"/></g>` : ''}
  <path d="M18 41C28 38 46 38 58 42" fill="none" stroke="${lighten(v.p1, 0.4)}" stroke-opacity=".45" stroke-width="1.6" stroke-linecap="round"/>
  <g class="chead">
    ${pointy ? `<path d="M62 50L63.4 41L69.4 46Z" fill="${earC}"/>` : `<path d="M64 46C60 47 59 55 62 58.4C65.4 57.6 67.6 52 66.6 46Z" fill="${earC}"/>`}
    <path d="M62 52C63 46 68 43 73 44C77 45 79 48 81 50C85 51 89 53 89 56C89 60 85 61 81 61L68 61C63 61 61 57 62 52Z" fill="${socks && mask ? fur : fur}"/>
    ${mask ? `<path d="M63 50C64 46 68 44 72 44.6C74 46 74 49 72 51C68 51 65 51 63 50Z" fill="${v.mask}" opacity=".9"/>` : ''}
    ${pug ? `<path d="M76 50C80 50 84 52 86 55C86 59 83 60.4 79 60.6C75 59 74 53 76 50Z" fill="${v.mask}"/>` : `<path d="M78 53C82 53 87 54 89 56C89 60 85 61 81 61L77 61Z" fill="${v.p2}" opacity=".85"/>`}
    <circle cx="88" cy="55.4" r="1.7" fill="#1f1a1c"/>
    <path d="M70 50.8q1.8 1.6 3.6 0" fill="none" stroke="${darken(earC, 0.55)}" stroke-width="1.1" stroke-linecap="round"/>
    <ellipse cx="76" cy="60.2" rx="6" ry="2" fill="${sock}"/>
  </g>
</g>
<defs><clipPath id="${id}k"><path d="M10 55C9 44 22 39 40 39C56 39 66 44 67 52C68 58 66 61 60 61L18 61C12 61 10 58 10 55Z"/></clipPath></defs>`;
  }

  // ----- bird -----
  function bird(v) {
    const id = `b${++uid}`;
    const crest = has(v, 'crest'), cheek = has(v, 'cheek'), bib = has(v, 'bib'), parrot = has(v, 'parrot');
    const hd = v.hd || v.p1;
    const blob = 'M15 46C13 37 21 29 34 27C45 25.5 52 27 56.6 23C59.6 19.4 64 16 69 16C74.4 16 77.4 19.4 77.2 23.4C77 27.4 73.4 29.6 70 31.6C66 34 64 38 59 42C52 48 38 52 28 51C21 50.4 16 49 15 46Z';
    const wingFolded = 'M23 35C32 30 45 31 52 38C48 47 35 51 27 47C22 44 20 39 23 35Z';
    const wingSpread = 'M46 33C40 20 46 8 62 3C58 12 58 22 58 34Z';
    const sleepBody = 'M14 52C12 40 24 31 38 31C52 31 62 38 62 49C62 57 54 61 40 61C26 61 15 58 14 52Z';
    return `
<defs>${grad(`${id}f`, v.p1, 0.18, 0.2)}${grad(`${id}h`, hd, 0.16, 0.18)}${grad(`${id}w`, v.wing, 0.12, 0.28)}${grad(`${id}b`, v.p2, 0.1, 0.06)}
  <clipPath id="${id}c"><path d="${blob}"/></clipPath><clipPath id="${id}z"><path d="${sleepBody}"/></clipPath></defs>
<g class="stand">
  <g class="wing spread far" style="--ox:46px;--oy:34px"><path d="${wingSpread}" fill="${darken(v.wing, 0.25)}" transform="translate(-4 2)"/></g>
  <path class="btail" d="M16 42L1.6 49.4L4 53.4L18 48.6Z" fill="url(#${id}w)"/>
  <path class="btail" d="M17 45L4.4 55.6L8 57.4L19.4 51Z" fill="${darken(v.wing, 0.2)}"/>
  <g class="leg a" style="--ox:38px;--oy:49px"><path d="M38 49V59.6M34.6 60.4L38 59.2L41.4 60.4M36 59.6L38 59.2" stroke="${darken(v.beak, 0.1)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>
  <g class="leg b" style="--ox:46px;--oy:48px"><path d="M46 48V59.6M42.6 60.4L46 59.2L49.4 60.4" stroke="${darken(v.beak, 0.1)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>
  <path d="${blob}" fill="url(#${id}f)"/>
  <g clip-path="url(#${id}c)">
    <ellipse cx="52" cy="42" rx="18" ry="11" fill="url(#${id}b)" opacity=".95" transform="rotate(-18 52 42)"/>
    <path d="M56 22C60 18 64 16 69 16C74.4 16 77.4 19.4 77.2 23.4C77 27 74 29 71 31C66 33 60 30 56 22Z" fill="url(#${id}h)"/>
    ${parrot ? `<path d="M60 26C64 26 68 30 66 36C62 34 60 30 60 26Z" fill="${v.p2}" opacity=".9"/>` : ''}
    ${bib ? `<path d="M64 28C68 28 72 29 72 32C68 36 64 36 62 32Z" fill="#3b2e26" opacity=".85"/>` : ''}
    <path d="M17 44C22 34 34 28 48 29" fill="none" stroke="${lighten(v.p1, 0.45)}" stroke-opacity=".5" stroke-width="1.4"/>
  </g>
  ${cheek ? `<ellipse cx="68.4" cy="23.6" rx="2.8" ry="2.4" fill="${v.ck}"/>` : ''}
  ${crest ? `<path d="M64 17C60 9 66 5 69 9C69.6 6 74 6 72 14" fill="${v.crest}" stroke="${darken(v.crest, 0.25)}" stroke-width=".5"/>` : ''}
  <g class="wing folded" style="--ox:36px;--oy:36px">
    <path d="${wingFolded}" fill="url(#${id}w)"/>
    <g stroke="${darken(v.wing, 0.35)}" stroke-opacity=".5" stroke-width=".6" fill="none" stroke-linecap="round"><path d="M28 38C36 36 44 38 48 41M27 42C34 41 42 43 46 45"/></g>
  </g>
  <g class="wing spread near" style="--ox:46px;--oy:34px"><path d="${wingSpread}" fill="url(#${id}w)"/><path d="M50 30C50 22 53 14 60 8" fill="none" stroke="${lighten(v.wing, 0.4)}" stroke-opacity=".45" stroke-width="1"/></g>
  <g class="head">
    <path d="M76.4 20.2L86.6 23.8L76.6 27Z" fill="${v.beak}"/><path d="M76.4 23.9L86.6 23.8L76.6 27Z" fill="${darken(v.beak, 0.18)}"/>
    <g class="eyes"><circle cx="72" cy="21.4" r="1.9" fill="#17151a"/><circle cx="72.6" cy="20.8" r=".62" fill="#fff"/></g>
  </g>
</g>
<g class="curl">
  <path d="M16 54L2.4 58.4L5 61L18 58.4Z" fill="url(#${id}w)"/>
  <path d="${sleepBody}" fill="url(#${id}f)"/>
  <g clip-path="url(#${id}z)"><ellipse cx="42" cy="56" rx="22" ry="8" fill="url(#${id}b)" opacity=".9"/><path d="M16 46C22 36 38 32 52 34" fill="none" stroke="${lighten(v.p1, 0.45)}" stroke-opacity=".5" stroke-width="1.4"/></g>
  <path d="M20 42C28 36 46 38 54 48C46 56 30 56 22 50C19 47 18 44 20 42Z" fill="url(#${id}w)"/>
  <g class="chead">
    ${crest ? `<path d="M52 33C49 27 55 23 58 28C58.6 25 62 25 61 31" fill="${v.crest}" stroke="${darken(v.crest, 0.25)}" stroke-width=".5"/>` : ''}
    <circle cx="57" cy="41" r="8" fill="url(#${id}h)"/>
    ${cheek ? `<circle cx="57.6" cy="43.4" r="2.4" fill="${v.ck}"/>` : ''}
    <path d="M63 39.8L69 41.8L63 44Z" fill="${v.beak}"/>
    <path d="M56 39.6q1.6 1.7 3.2 0" fill="none" stroke="#17151a" stroke-width="1.1" stroke-linecap="round"/>
  </g>
</g>`;
  }

  const ART = { cat, dog, bird };

  // Returns the SVG for one look, or '' for an unknown one
  function petMarkup(type, variant) {
    const t = PETS[type];
    const v = t && (t.variants[variant] || null);
    if (!v) return '';
    return `<svg class="cuw-pet-svg" viewBox="0 0 96 64" data-type="${type}" data-traits="${(v.traits || []).join(' ')}" aria-hidden="true" focusable="false">${ART[type](v)}</svg>`;
  }

  const petName = (type, variant) => {
    const t = PETS[type];
    const v = t && t.variants[variant];
    return v ? (type === 'cat' && variant !== 'black' ? `${v.name} cat` : v.name) : '';
  };

  const firstVariant = (type) => (PETS[type] ? Object.keys(PETS[type].variants)[0] : '');

  self.CUW = Object.assign(self.CUW || {}, { PETS, petMarkup, petName, firstVariant });
})();
