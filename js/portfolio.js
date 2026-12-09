(() => {
  const canvas = document.querySelector('[data-signal-canvas]');
  const controls = document.querySelector('[data-signal-controls]');
  if (!canvas || !controls) return;
  const ctx = canvas.getContext('2d');
  if (!ctx || !window.ResizeObserver) return;

  const surface = canvas.parentElement;
  const fallback = surface.querySelector('.signal-fallback');
  const index = document.querySelector('[data-signal-index]');
  const buttons = [...controls.querySelectorAll('button')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const width = 480;
  const height = 390;
  const rows = 42;
  const cols = 100;
  const tau = Math.PI * 2;
  const gaussian = (x, y) => Math.exp(-(x * x + y * y));
  const mix = (a, b, t) => a + (b - a) * t;

  const modes = [
    { label: 'PEAK', sample: [.62, .32], color: ['#618a76', '#98d6a5', '#ecffc0', '#6e9775'] },
    { label: 'NODE', sample: [.79, .2], color: ['#6b8ebd', '#a8d1d9', '#ecffdd', '#72a9a0'] },
    { label: 'CREST', sample: [.66, .28], color: ['#8a749e', '#c4b8ea', '#f0f3cb', '#8baab1'] },
  ];

  const functions = [
    (u, v) => {
      const ridge = 118 * gaussian((u - .61 + v * .02) / .145, (v - .29) / .23);
      const shoulder = 58 * gaussian((u - .34 - v * .09) / .21, (v - .53) / .38);
      const valley = 25 * gaussian((u - .49) / .13, (v - .42) / .29);
      return [
        240 + (u - .5) * (375 + v * 66) + (v - .5) * 8,
        126 + v * 174 - ridge - shoulder + valley + Math.sin(u * tau * 1.22 + v * 2.6) * (11 - v * 5),
      ];
    },
    (u, v) => {
      const angle = u * tau;
      const band = v * tau;
      const tube = 31 + 5 * Math.cos(angle * 3);
      const r = 126 + tube * Math.cos(band);
      const x = r * Math.cos(angle);
      const y = r * Math.sin(angle);
      const z = tube * Math.sin(band) + 32 * Math.sin(angle * 2 - .8);
      return [240 + x * 1.12 + y * .21, 195 + y * .53 - z - x * .25];
    },
    (u, v) => {
      const envelope = Math.pow(Math.sin(Math.PI * u), 1.1);
      const wave = Math.sin(u * tau * 1.75 + v * 2.7 + .25) * 55;
      const echo = Math.sin(u * tau * 3.2 - v * 4.2) * 19;
      return [240 + (u - .5) * 428 + (v - .5) * 24, 126 + v * 138 - (wave + echo) * envelope];
    },
  ];

  const meshes = functions.map(point => {
    const data = new Float32Array(rows * cols * 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [x, y] = point(c / (cols - 1), r / (rows - 1));
        data[(r * cols + c) * 2] = x;
        data[(r * cols + c) * 2 + 1] = y;
      }
    }
    return data;
  });

  const current = meshes[0].slice();
  let startMesh = current;
  let active = 0;
  let started = 0;
  let raf = 0;
  let viewWidth = 0;
  let viewHeight = 0;
  let px = 0;
  let py = 0;
  let aimX = 0;
  let aimY = 0;

  function draw() {
    if (!viewWidth || !viewHeight) return;
    const scale = Math.min(viewWidth / width, viewHeight / height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, viewWidth, viewHeight);
    ctx.setTransform(scale, 0, 0, scale, (viewWidth - width * scale) / 2, (viewHeight - height * scale) / 2);
    ctx.translate(px, py);

    const mode = modes[active];
    const [mx, my] = functions[active](...mode.sample);
    const light = ctx.createRadialGradient(mx, my + 47, 10, mx, my + 47, 134);
    light.addColorStop(0, `${mode.color[1]}26`);
    light.addColorStop(1, `${mode.color[1]}00`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#b4d2a27d';
    ctx.lineWidth = .65;
    [[42, 110], [437, 192], [105, 296], [372, 71]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4);
      ctx.stroke();
    });

    const line = ctx.createLinearGradient(36, 285, 423, 83);
    [0, .35, .69, 1].forEach((stop, i) => line.addColorStop(stop, mode.color[i]));
    ctx.strokeStyle = line;
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      ctx.globalAlpha = (.26 + Math.sin(v * Math.PI) * .52) * (r % 5 === 0 ? 1 : .83);
      ctx.lineWidth = r % 5 === 0 ? 1.03 : .69;
      ctx.beginPath();
      for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 2;
        if (c === 0) ctx.moveTo(current[i], current[i + 1]);
        else ctx.lineTo(current[i], current[i + 1]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = mode.color[2];
    ctx.beginPath();
    ctx.arc(mx, my, 2.5, 0, tau);
    ctx.fill();
    ctx.strokeStyle = '#d4e5c7a6';
    ctx.lineWidth = .65;
    ctx.beginPath();
    ctx.moveTo(mx, my); ctx.lineTo(mx + 12, my - 25); ctx.lineTo(mx + 40, my - 25);
    ctx.stroke();
    ctx.fillStyle = '#d5e7cc';
    ctx.font = '9px monospace';
    ctx.fillText(mode.label, mx + 44, my - 22);
  }

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    viewWidth = canvas.width = Math.round(surface.clientWidth * dpr);
    viewHeight = canvas.height = Math.round(surface.clientHeight * dpr);
    draw();
  }

  function frame(now) {
    raf = 0;
    if (started) {
      const progress = Math.min((now - started) / 570, 1);
      const ease = 1 - (1 - progress) ** 3;
      const end = meshes[active];
      for (let i = 0; i < current.length; i++) current[i] = mix(startMesh[i], end[i], ease);
      if (progress === 1) started = 0;
    }
    px = mix(px, aimX, .14);
    py = mix(py, aimY, .14);
    if (Math.abs(px - aimX) < .045) px = aimX;
    if (Math.abs(py - aimY) < .045) py = aimY;
    draw();
    if (started || px !== aimX || py !== aimY) schedule();
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function select(next) {
    if (next === active) return;
    active = next;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === active)));
    index.textContent = `0${active + 1}`;
    if (reduced.matches) {
      current.set(meshes[active]);
      draw();
    } else {
      startMesh = current.slice();
      started = performance.now();
      schedule();
    }
  }

  buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
  surface.addEventListener('pointermove', event => {
    if (!fine.matches || reduced.matches || event.pointerType !== 'mouse') return;
    const box = surface.getBoundingClientRect();
    aimX = (event.clientX - box.left) / box.width * 13 - 6.5;
    aimY = (event.clientY - box.top) / box.height * 10 - 5;
    schedule();
  });
  surface.addEventListener('pointerleave', () => {
    if (aimX || aimY) {
      aimX = aimY = 0;
      schedule();
    }
  });
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    if (raf) cancelAnimationFrame(raf);
    raf = started = px = py = aimX = aimY = 0;
    current.set(meshes[active]);
    draw();
  });

  canvas.hidden = false;
  resize();
  new ResizeObserver(resize).observe(surface);
  fallback.hidden = true;
  controls.hidden = false;
})();
