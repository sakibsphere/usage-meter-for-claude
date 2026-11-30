// Scene artwork shared by the chat box, the popup preview and the website.
// Builds the water layer and the decoration layer (ship, rain, snow, spring, summer, night,
// wind, fog, clouds) and can dress a pair of layers for a given scene and usage level.
(() => {
  const S = (self.CUW = self.CUW || {});

  S.waterMarkup = () => `
      <div class="cuw-water">
        <div class="cuw-wave cuw-w1"></div>
        <div class="cuw-wave cuw-w2"></div>
        <div class="cuw-body"></div>
        <div class="cuw-bubbles"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      </div>`;

  S.decoMarkup = () => {
    const r = (a, b) => a + Math.random() * (b - a);
    const f1 = (n) => n.toFixed(1);

    // Snow
    const flakes = Array.from({ length: 34 }, (_, i) => {
      const big = i % 5 === 0;
      const size = big ? r(9, 15) : r(2, 5.5);
      return `<i class="${big ? 'big' : ''}" style="--x:${f1(r(0, 100))}%;--s:${f1(size)}px;` +
        `--d:${f1(r(5, 12))}s;--delay:-${f1(r(0, 12))}s;--dx:${Math.round(r(-20, 20))}px"></i>`;
    }).join('');

    // Spring: leaves and blossom petals drifting down from the branch (top right)
    const leaves = Array.from({ length: 26 }, (_, i) => {
      const kind = i % 3 === 0 ? 'petal' : i % 3 === 1 ? 'leaf' : 'leaf light';
      return `<i style="--x:${f1(r(38, 96))}%;--s:${f1(r(7, 12))}px;--d:${f1(r(6, 11))}s;--delay:-${f1(r(0, 11))}s;` +
        `--dx:${Math.round(r(-160, -30))}px;--sw:${f1(r(1.6, 3))}s;--rot:${Math.round(r(90, 320))}deg"><b class="${kind}"></b></i>`;
    }).join('');
    const flowers = [12, 31, 55, 74, 90].map((x, i) =>
      `<span class="cuw-flower" style="--x:${x}%;--h:${f1(r(8, 14))}px;--c:${['#f4a7c0', '#ffd166', '#ffffff', '#f7b5d0', '#ffe08a'][i]};--delay:-${f1(r(0, 3))}s"></span>`).join('');

    // Rain
    const drops = Array.from({ length: 56 }, () =>
      `<i style="--x:${f1(r(-5, 105))}%;--l:${f1(r(10, 20))}px;--d:${f1(r(0.55, 1.05))}s;--delay:-${f1(r(0, 1.2))}s"></i>`).join('');
    const splashes = Array.from({ length: 10 }, () =>
      `<span style="--x:${f1(r(4, 96))}%;--d:${f1(r(0.8, 1.6))}s;--delay:-${f1(r(0, 1.6))}s"></span>`).join('');

    // Night
    const stars = Array.from({ length: 40 }, () =>
      `<i style="--x:${f1(r(1, 99))}%;--y:${f1(r(2, 92))}%;--s:${f1(r(1, 2.6))}px;--d:${f1(r(1.8, 4.5))}s;--delay:-${f1(r(0, 4))}s"></i>`).join('');

    // Wind: long streaks racing across, and a few leaves tumbling along with them
    const gusts = Array.from({ length: 22 }, () =>
      `<i style="--y:${f1(r(6, 86))}%;--w:${Math.round(r(34, 110))}px;--d:${f1(r(1.1, 2.6))}s;--delay:-${f1(r(0, 2.6))}s"></i>`).join('');
    const blown = Array.from({ length: 9 }, (_, i) =>
      `<i style="--y:${f1(r(10, 70))}%;--s:${f1(r(6, 10))}px;--d:${f1(r(2.4, 4.6))}s;--delay:-${f1(r(0, 4.6))}s;--dy:${Math.round(r(-18, 26))}px">` +
      `<b class="${i % 2 ? 'light' : ''}"></b></i>`).join('');

    return `
      <div class="cuw-ship-track"><div class="cuw-ship-sail"><div class="cuw-ship-bob">
        <svg viewBox="0 0 48 40" width="56" height="47" class="cuw-ship">
          <path class="flag" d="M24.6 2.2 L31.5 4.4 L24.6 6.6 Z"/>
          <rect class="mast" x="23.2" y="2.2" width="1.6" height="26"/>
          <path class="sail" d="M25.4 6.2 C31 11 35 18 36.6 26 L25.4 26 Z"/>
          <path class="sail2" d="M22.6 9 C18.5 14 14.5 20 12.4 26 L22.6 26 Z"/>
          <path class="hull" d="M5 27.5 H43 C41.5 32 38.5 35 34 35.5 H14 C9.5 35 6.5 32 5 27.5 Z"/>
          <path class="stripe" d="M7.2 30 H40.8 C40.4 30.9 40 31.6 39.5 32.2 H8.5 C8 31.6 7.6 30.9 7.2 30 Z"/>
          <circle class="port" cx="17" cy="33" r="0.9"/><circle class="port" cx="24" cy="33.3" r="0.9"/><circle class="port" cx="31" cy="33" r="0.9"/>
        </svg>
      </div></div></div>

      <div class="cuw-snow cuw-particles">${flakes}</div>

      <div class="cuw-spring">
        <svg class="cuw-branch" viewBox="0 0 160 70" width="170" height="74">
          <path class="wood" d="M160 6 C130 8 112 14 92 24 C78 31 64 34 46 33 C60 30 74 26 86 19 C70 22 58 20 48 14 C62 17 76 17 90 14 C112 8 134 2 160 0 Z"/>
          <path class="wood" d="M104 18 C100 30 94 40 84 48 C92 38 96 28 98 20 Z"/>
          <g class="lv"><ellipse cx="52" cy="30" rx="9" ry="4" transform="rotate(-25 52 30)"/><ellipse cx="66" cy="36" rx="8" ry="3.6" transform="rotate(20 66 36)"/>
            <ellipse cx="86" cy="50" rx="8" ry="3.6" transform="rotate(-50 86 50)"/><ellipse cx="120" cy="20" rx="9" ry="4" transform="rotate(15 120 20)"/>
            <ellipse cx="140" cy="12" rx="8" ry="3.5" transform="rotate(-10 140 12)"/></g>
          <g class="lv2"><ellipse cx="60" cy="18" rx="8" ry="3.4" transform="rotate(-40 60 18)"/><ellipse cx="98" cy="36" rx="7" ry="3.2" transform="rotate(60 98 36)"/>
            <ellipse cx="128" cy="6" rx="7" ry="3" transform="rotate(-20 128 6)"/></g>
          <g class="bl"><circle cx="74" cy="24" r="4.4"/><circle cx="108" cy="12" r="4"/><circle cx="92" cy="44" r="3.8"/><circle cx="46" cy="22" r="3.4"/><circle cx="150" cy="8" r="3.6"/></g>
          <g class="blc"><circle cx="74" cy="24" r="1.5"/><circle cx="108" cy="12" r="1.4"/><circle cx="92" cy="44" r="1.3"/><circle cx="46" cy="22" r="1.2"/><circle cx="150" cy="8" r="1.2"/></g>
        </svg>
        <div class="cuw-leaves cuw-particles">${leaves}</div>
        <div class="cuw-surface">${flowers}</div>
      </div>

      <div class="cuw-rain">
        <div class="cuw-clouds"><span></span><span></span><span></span></div>
        <div class="cuw-drops cuw-particles">${drops}</div>
        <div class="cuw-surface">${splashes}</div>
        <div class="cuw-flash"></div>
      </div>

      <div class="cuw-summer">
        <div class="cuw-sun"><i></i></div>
        <svg class="cuw-gull g1" viewBox="0 0 20 8" width="18" height="7"><path d="M1 6 Q5 0 10 5 Q15 0 19 6"/></svg>
        <svg class="cuw-gull g2" viewBox="0 0 20 8" width="13" height="5"><path d="M1 6 Q5 0 10 5 Q15 0 19 6"/></svg>
        <div class="cuw-surface">${Array.from({ length: 9 }, () => `<span style="--x:${f1(r(4, 96))}%;--d:${f1(r(1.6, 3.2))}s;--delay:-${f1(r(0, 3))}s"></span>`).join('')}</div>
      </div>

      <div class="cuw-night">
        <div class="cuw-sky">${stars}<b class="cuw-shoot"></b></div>
        <div class="cuw-moon"></div>
        <div class="cuw-surface"><span class="cuw-glow"></span></div>
      </div>

      <div class="cuw-wind">
        <div class="cuw-gusts cuw-particles">${gusts}</div>
        <div class="cuw-blown cuw-particles">${blown}</div>
      </div>

      <div class="cuw-fog"><span></span><span></span><span></span></div>

      <div class="cuw-cloudy">
        <div class="cuw-clouds cuw-clouds--soft"><span></span><span></span><span></span><span></span></div>
      </div>
`;
  };

  // Dress an overlay/deco pair: scene, usage (0-100), theme and size, and thin out the
  // particles for low usage the same way the chat box does.
  S.applyScene = (overlay, deco, { scene, pct, warn = 60, danger = 85, theme = 'light', size = 'normal', intensity = 'normal' }) => {
    const lvl = pct >= danger ? 'high' : pct >= warn ? 'mid' : 'low';
    for (const el of [overlay, deco]) {
      Object.assign(el.dataset, { scene, level: lvl, theme, size, intensity, state: 'ok' });
      el.style.setProperty('--cuw-fill', String(pct / 100));
      el.style.setProperty('--cuw-speed', `${Math.max(2.8, 9 - pct * 0.06)}s`);
      el.style.setProperty('--cuw-amp', String(0.7 + pct / 100));
    }
    const water = overlay.querySelector('.cuw-water');
    if (water) for (const p of ['--cuw-fill', '--cuw-speed', '--cuw-amp']) water.style.setProperty(p, overlay.style.getPropertyValue(p));
    deco.querySelectorAll('.cuw-particles').forEach((group) => {
      const all = group.children, base = Math.ceil(all.length * 0.35);
      const count = base + (all.length - base) * (pct / 100);
      for (let i = 0; i < all.length; i++) all[i].classList.toggle('off', i >= count);
    });
  };
})();
