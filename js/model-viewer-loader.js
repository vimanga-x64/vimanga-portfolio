(() => {
  'use strict';

  const allModels = [...document.querySelectorAll('model-viewer')];
  if (!allModels.length) return;

  const isLoaderModel = model => Boolean(model.closest('#loader, .loader'));
  const connection = navigator.connection || null;
  // On phones, reduced-motion or data-saving connections, skip the heavy 3D
  // breakfast still life in the landing loader; its label and counter stay.
  const leanLoader = (
    window.matchMedia('(max-width: 760px)').matches ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    Boolean(connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || '')))
  );
  const loaderModels = allModels.filter(isLoaderModel);
  const skipLoader = leanLoader && loaderModels.length > 0;
  if (skipLoader) {
    document.documentElement.classList.add('loader-lean');
    loaderModels.forEach(model => {
      model.removeAttribute('src');
      model.removeAttribute('data-src');
    });
  }
  const models = skipLoader ? allModels.filter(model => !isLoaderModel(model)) : allModels;
  if (!models.length) return;

  const configureRuntime = () => {
    const ModelViewerElement = window.customElements?.get('model-viewer');
    if (!ModelViewerElement) return;
    // Keep all 3D models at full crisp resolution by default; only legacy large
    // multi-laptop cards render at half scale so scrolling stays smooth.
    ModelViewerElement.minimumRenderScale = 1;
    models.forEach(model => {
      try {
        model.minimumRenderScale = model.classList.contains('project-laptop-model') ? 0.5 : 1;
      } catch (_) {}
      applyPlayback(model);
    });
  };

  let runtimeRequested = false;
  const loadRuntime = () => {
    if (window.customElements?.get('model-viewer')) {
      configureRuntime();
      return;
    }
    if (runtimeRequested) return;
    runtimeRequested = true;
    const onError = target => {
      runtimeRequested = false;
      target.remove();
    };
    // The work gallery can ask for the same runtime; reuse its script tag.
    const existing = document.querySelector('script[data-model-viewer-runtime]');
    if (existing) {
      existing.addEventListener('error', () => onError(existing), { once: true });
      window.customElements.whenDefined('model-viewer').then(configureRuntime);
      return;
    }

    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
    script.dataset.modelViewerRuntime = 'true';
    script.addEventListener('load', () => {
      window.customElements.whenDefined('model-viewer').then(configureRuntime);
    }, { once: true });
    script.addEventListener('error', () => onError(script), { once: true });
    document.head.appendChild(script);
  };

  const modelVisible = new WeakMap();
  let scrolling = false;
  let scrollTimer = 0;

  const applyPlayback = model => {
    const playing = Boolean(modelVisible.get(model)) && !scrolling && !document.hidden;
    if (playing) {
      if (model.hasAttribute('data-wants-auto-rotate')) model.setAttribute('auto-rotate', '');
      model.resume?.();
    } else {
      if (model.hasAttribute('auto-rotate')) {
        model.setAttribute('data-wants-auto-rotate', '');
        model.removeAttribute('auto-rotate');
      }
      model.pause?.();
    }
  };

  const pauseOffscreenWork = model => {
    if (!('IntersectionObserver' in window)) return;
    // Keep the splash cup spinning for the whole loading sequence.
    if (isLoaderModel(model)) return;

    const rotationObserver = new IntersectionObserver(entries => {
      modelVisible.set(model, Boolean(entries[0]?.isIntersecting));
      applyPlayback(model);
    }, { threshold: 0.08, rootMargin: '80px 0px' });
    modelVisible.set(model, false);
    applyPlayback(model);
    model.addEventListener('load', () => applyPlayback(model), { once: true });
    rotationObserver.observe(model);
  };

  window.addEventListener('scroll', () => {
    if (!scrolling) {
      scrolling = true;
      models.forEach(applyPlayback);
    }
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      scrolling = false;
      models.forEach(applyPlayback);
    }, 140);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => models.forEach(applyPlayback));

  // Parse a model or the runtime only once the page has stopped scrolling,
  // so a fast scroll past the footer never blocks a frame.
  const afterScroll = (fn) => {
    if (!scrolling) { fn(); return; }
    window.setTimeout(() => afterScroll(fn), 150);
  };

  // Keep src off the network until the model is near the viewport. model-viewer's
  // native loading="lazy" still competes once the runtime is up; this gates fetch.
  const deferHeavySources = () => {
    if (!('IntersectionObserver' in window)) return;

    const deferred = models.filter(model => {
      if (isLoaderModel(model)) return false;
      if (model.getAttribute('loading') === 'eager') return false;
      const src = model.getAttribute('src');
      if (!src) return false;
      model.setAttribute('data-src', src);
      model.removeAttribute('src');
      return true;
    });

    if (!deferred.length) return;

    const renderScale = model => model.classList.contains('project-laptop-model') ? 0.5 : 1;

    const hydrate = model => {
      const src = model.getAttribute('data-src');
      if (!src || model.getAttribute('src')) return;
      try {
        model.minimumRenderScale = renderScale(model);
      } catch (_) {}
      model.setAttribute('src', src);
      model.removeAttribute('data-src');
    };

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        // The project laptop is warmed during idle so arriving at the section
        // does not parse the model on the same frame as the scroll.
        if (entry.target.classList.contains('project-laptop-model')) return;
        afterScroll(() => hydrate(entry.target));
      });
    }, { rootMargin: '120px 0px', threshold: 0.01 });

    deferred.forEach(model => observer.observe(model));
    return hydrate;
  };

  const hydrateModel = deferHeavySources();

  const needsEagerRuntime = models.some(model => (
    model.getAttribute('loading') === 'eager' || isLoaderModel(model)
  ));

  const warmProjectLaptop = () => {
    loadRuntime();
    if (typeof hydrateModel === 'function') {
      models.forEach(model => {
        if (model.classList.contains('project-laptop-model')) hydrateModel(model);
      });
    }
  };

  const scheduleWarm = () => {
    const start = () => {
      const run = deadline => {
        const idleEnough = !deadline || typeof deadline.timeRemaining !== 'function' || deadline.timeRemaining() >= 12;
        if (scrolling || !idleEnough) {
          window.setTimeout(run, 200);
          return;
        }
        warmProjectLaptop();
      };
      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1800 });
      else window.setTimeout(run, 900);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
  };

  if (needsEagerRuntime || !('IntersectionObserver' in window)) {
    loadRuntime();
    models.forEach(pauseOffscreenWork);
    return;
  }

  // Warm early only on pages that have the project laptop cards. Other pages
  // (like the telephone booth in the footer) load the runtime near the model.
  if (models.some(model => model.classList.contains('project-laptop-model'))) {
    scheduleWarm();
  }

  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    afterScroll(loadRuntime);
  }, { threshold: 0, rootMargin: '160px 0px' });

  models.forEach(model => {
    if (!model.classList.contains('project-laptop-model')) observer.observe(model);
    pauseOffscreenWork(model);
  });
  window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
})();
