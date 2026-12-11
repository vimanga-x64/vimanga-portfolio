import { expose, lenses, mountMovingLightbar } from './light-field.js?v=3';
import { installWorkShowcase } from './work-showcase.js?v=25';

const pad = n => String(n).padStart(2, '0');

// Draw a family of cross-sections through a twisted ring; each lens has a
// different winding. Kept as vector paths so the little display stays crisp.
function filament(channel) {
  const paths = [];
  for (let strand = 0; strand < 18; strand++) {
    let d = '';
    const phase = strand * 2 * Math.PI / 18;
    for (let i = 0; i <= 160; i++) {
      const t = i * Math.PI / 80;
      const r = 43 + 14 * Math.cos(t * (3 + channel) + phase);
      const x = r * Math.cos(t), y = r * Math.sin(t);
      const h = 16 * Math.sin(t * (3 + channel) + phase);
      d += `${i ? 'L' : 'M'}${(76 + 1.1*x - .24*y).toFixed(1)},${(40 + .16*x + .45*y + .83*h).toFixed(1)}`;
    }
    paths.push(`<path d="${d}Z"/>`);
  }
  return paths.join('');
}

class SignalConsole extends HTMLElement {
  connectedCallback() {
    if (this.querySelector('.synth')) return;
    this.innerHTML = `<div class="synth">
      <i class="fixing f1"></i><i class="fixing f2"></i><i class="fixing f3"></i><i class="fixing f4"></i>
      <div class="synth-name"><span>Chromatone<span class="reg">Ⅰ</span></span><small>VU OPTICS<br>MODEL · 01</small></div>
      <div class="synth-middle">
        <div class="scope" aria-hidden="true">
          <div class="scope-head"><span>CH.<b data-channel>01</b></span><span>◉ OPTICAL</span></div>
          <svg viewBox="0 0 152 80" class="filament" preserveAspectRatio="xMidYMid meet"></svg>
          <div class="scope-foot"><span data-lens-label>PRISM</span><i></i></div>
        </div>
        <div class="tuner"><span>LENS SELECT</span><button class="dial" type="button" aria-label="Select next light channel"><i></i></button><span class="dial-marks" aria-hidden="true"><span>Ⅰ</span><span>Ⅱ</span><span>Ⅲ</span></span></div>
      </div>
      <div class="synth-bottom"><div class="patch-keys" role="group" aria-label="Light channel">${lenses.map((lens,i) =>
        `<button type="button" data-channel-key="${i}" style="--key-color:${lens.ink}"><i></i>${lens.name}</button>`).join('')}</div>
        <div class="grille" aria-hidden="true"></div></div>
    </div>`;
  }
  tune(channel) {
    this.style.setProperty('--phosphor', lenses[channel].ink);
    /* 26° matches the mark centers under a 17.2cqw dial. */
    this.style.setProperty('--angle', `${180 + (1 - channel) * 26}deg`);
    this.querySelector('[data-channel]').textContent = pad(channel + 1);
    this.querySelector('[data-lens-label]').textContent = lenses[channel].name.toUpperCase();
    this.querySelector('.filament').innerHTML = filament(channel);
    this.querySelectorAll('[data-channel-key]').forEach((key,i) => key.setAttribute('aria-pressed', String(i === channel)));
  }
}
customElements.define('signal-console', SignalConsole);

function installRig(rig) {
  const consoleEl = rig.querySelector('signal-console');
  const display = rig.querySelector('[data-light-field]');
  const studio = rig.classList.contains('studio-room');
  const fromUrl = new URLSearchParams(location.search).get('lens');
  const state = { channel: Math.max(0, lenses.findIndex(lens => lens.name.toLowerCase() === fromUrl)), spread: 100, exposure: 100 };
  const isLight = () => !studio && document.documentElement.dataset.theme === 'light';
  const lightbar = mountMovingLightbar(display, { ...state, paper: isLight(), studio });

  function syncLight() {
    lightbar.update({ ...state, paper: isLight() });
  }
  function tune(channel) {
    state.channel = channel;
    const {name, ink} = lenses[channel];
    consoleEl.tune(channel);
    rig.style.setProperty('--lens-ink', ink);
    const link = rig.querySelector('[data-studio-link]');
    if (link) link.href = `light-studio.html?lens=${name.toLowerCase()}`;
    const caption = rig.querySelector('[data-plate-name]');
    if (caption) caption.textContent = `${pad(channel + 1)} · ${name}`;
    syncLight();
  }
  consoleEl.querySelector('.dial').addEventListener('click', () => tune((state.channel + 1) % lenses.length));
  consoleEl.querySelectorAll('[data-channel-key]').forEach((key,i) => key.addEventListener('click', () => tune(i)));
  rig.querySelectorAll('[data-param]').forEach(input => {
    const output = rig.querySelector(`[data-value="${input.dataset.param}"]`);
    input.addEventListener('input', () => {
      state[input.dataset.param] = Number(input.value);
      output.value = `${input.value}%`;
      syncLight();
    });
  });
  tune(state.channel);
  if (!studio) new MutationObserver(syncLight).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });

  const mount = consoleEl.parentElement;
  const canTilt = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  mount.addEventListener('pointermove', e => {
    if (!canTilt.matches) return;
    const r = mount.getBoundingClientRect();
    mount.style.setProperty('--roll', `${6 * ((e.clientX-r.left)/r.width-.5)}deg`);
    mount.style.setProperty('--pitch', `${5 * (.5-(e.clientY-r.top)/r.height)}deg`);
  });
  mount.addEventListener('pointerleave', () => {
    mount.style.removeProperty('--roll');
    mount.style.removeProperty('--pitch');
  });
  const save = rig.querySelector('[data-save]');
  if (!save) return;
  save.disabled = false;
  save.addEventListener('click', async () => {
    const status = rig.querySelector('[data-save-status]');
    const settings = { ...state };
    save.disabled = true;
    status.textContent = 'Exposing the print…';
    try {
      await new Promise(resolve => setTimeout(resolve, 30));
      const output = document.createElement('canvas');
      output.width = 1920;
      output.height = 1080;
      const context = output.getContext('2d'), frame = context.createImageData(1920,1080);
      expose(frame.data, 1920, 1080, settings);
      context.putImageData(frame,0,0);
      const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Empty print');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `chromatone-${lenses[settings.channel].name.toLowerCase()}-${settings.spread}-${settings.exposure}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      status.textContent = 'Your PNG is ready to download.';
    } catch {
      status.textContent = 'The print could not be exported. Please try again.';
    } finally {
      save.disabled = false;
    }
  });
}

document.querySelectorAll('[data-light-rig]').forEach(installRig);
document.querySelectorAll('.work-grid').forEach(installWorkShowcase);
