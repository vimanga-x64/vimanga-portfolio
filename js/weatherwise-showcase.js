(() => {
  const desk = document.querySelector('[data-ww-desk]');
  if (!desk) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fineHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (reducedMotion || !fineHover) return;

  let raf = 0;
  let px = 0;
  let py = 0;
  let curX = 0;
  let curY = 0;
  let active = false;

  const apply = () => {
    desk.style.setProperty('--ww-px', curX.toFixed(3));
    desk.style.setProperty('--ww-py', curY.toFixed(3));
  };

  const tick = () => {
    const targetX = active ? px : 0;
    const targetY = active ? py : 0;
    const k = active ? 0.1 : 0.14;

    curX += (targetX - curX) * k;
    curY += (targetY - curY) * k;
    apply();

    const settling =
      Math.abs(targetX - curX) > 0.004 ||
      Math.abs(targetY - curY) > 0.004;

    if (active || settling) {
      raf = requestAnimationFrame(tick);
    } else {
      raf = 0;
      curX = 0;
      curY = 0;
      apply();
    }
  };

  const start = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  // Measure outside the frame loop: the tick only writes CSS variables.
  const aim = (event) => {
    const rect = desk.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    px = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    py = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  };

  desk.addEventListener('pointerenter', (event) => {
    active = true;
    aim(event);
    start();
  });

  desk.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    aim(event);
    active = true;
    start();
  }, { passive: true });

  const end = () => {
    active = false;
    start();
  };

  desk.addEventListener('pointerleave', end);
  desk.addEventListener('pointercancel', end);
})();
