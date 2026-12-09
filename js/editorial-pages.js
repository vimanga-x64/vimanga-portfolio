/* ==========================================================================
   Editorial Subpage Interactions (ai.html & about.html)
   - Scroll reading progress hairline
   - Interactive Hybrid POMDP controller scenario switcher (ai.html)
   - Interactive 3-photo stack switcher (about.html)
   ========================================================================== */

(() => {
  'use strict';

  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];

  /* --------------------------------------------------- Reading Progress */
  const progressFill = $('[data-read-progress]');
  if (progressFill) {
    const updateProgress = () => {
      const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, (window.scrollY / scrollable) * 100));
      progressFill.style.width = `${pct.toFixed(1)}%`;
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    updateProgress();
  }

  /* -------------------------------------- Hybrid POMDP Scenario Explorer */
  const pomdpRoot = $('[data-pomdp-demo]');
  if (pomdpRoot) {
    const scenarios = {
      lte: {
        context: [
          ['Network', 'Weak LTE (240 ms RTT)'],
          ['Battery', '18% remaining'],
          ['Learner state', 'Moderate mastery · rising hesitation'],
        ],
        pedagogy: 'Scaffolded Hint',
        pedagogySub: 'Breaks the step into one targeted cue without stalling the flow.',
        compute: 'On-Device Quantized',
        computeSub: 'Skips unstable cellular round-trip to keep responsiveness predictable.',
        avatar: 'Static Crisp 2D',
        avatarSub: 'Preserves battery while keeping visual warmth and readability.',
        latencyMs: 142,
        gainLabel: '+38% expected gain',
        explain:
          'When cellular latency spikes and battery drops, a cloud-only tutor blows past the 500 ms threshold. The DQN policy shifts inference locally and trims avatar rendering so the learner gets an immediate, useful hint.',
      },
      wifi: {
        context: [
          ['Network', 'Campus Wi-Fi (26 ms RTT)'],
          ['Battery', '82% charging'],
          ['Learner state', 'Struggling · two consecutive misses'],
        ],
        pedagogy: 'Worked Example',
        pedagogySub: 'Steps through a parallel problem before asking the learner to retry.',
        compute: 'Hybrid Edge + Cloud',
        computeSub: 'Local state tracking paired with deeper cloud pedagogical synthesis.',
        avatar: 'Full Reactive Avatar',
        avatarSub: 'Expressive feedback reinforces encouragement during tough concepts.',
        latencyMs: 384,
        gainLabel: '+46% expected gain',
        explain:
          'With healthy Wi-Fi headroom and clear signs of learner frustration, the policy spends its latency budget on richer cloud reasoning and expressive feedback — still staying comfortably below 500 ms.',
      },
      offline: {
        context: [
          ['Network', 'Offline (Transit)'],
          ['Battery', '54% remaining'],
          ['Learner state', 'High mastery · quick review sprint'],
        ],
        pedagogy: 'Rapid Recall Check',
        pedagogySub: 'Short spaced-repetition prompts keep momentum high.',
        compute: '100% On-Device Edge',
        computeSub: 'Zero network dependency; local policy + compact cache handle the turn.',
        avatar: 'Lightweight Micro-Anim',
        avatarSub: 'Subtle confirmation motion at minimal GPU cost.',
        latencyMs: 88,
        gainLabel: '+41% retention lift',
        explain:
          'A review sprint does not need cloud horsepower. Keeping pedagogy, compute, and rendering lightweight delivers near-instant turns anywhere — even on a bus with no signal.',
      },
    };

    const tabs = $$('[data-pomdp-tab]', pomdpRoot);
    const ctxEl = $('[data-pomdp-context]', pomdpRoot);
    const pedEl = $('[data-pomdp-pedagogy]', pomdpRoot);
    const pedSubEl = $('[data-pomdp-pedagogy-sub]', pomdpRoot);
    const compEl = $('[data-pomdp-compute]', pomdpRoot);
    const compSubEl = $('[data-pomdp-compute-sub]', pomdpRoot);
    const avEl = $('[data-pomdp-avatar]', pomdpRoot);
    const avSubEl = $('[data-pomdp-avatar-sub]', pomdpRoot);
    const latEl = $('[data-pomdp-latency]', pomdpRoot);
    const gainEl = $('[data-pomdp-gain]', pomdpRoot);
    const barEl = $('[data-pomdp-bar]', pomdpRoot);
    const explainEl = $('[data-pomdp-explain]', pomdpRoot);

    const renderScenario = (key) => {
      const s = scenarios[key];
      if (!s) return;
      tabs.forEach((btn) => {
        btn.setAttribute('aria-selected', String(btn.dataset.pomdpTab === key));
      });
      if (ctxEl) {
        ctxEl.innerHTML = s.context
          .map(([k, v]) => `<span>${k}: <strong>${v}</strong></span>`)
          .join('');
      }
      if (pedEl) pedEl.textContent = s.pedagogy;
      if (pedSubEl) pedSubEl.textContent = s.pedagogySub;
      if (compEl) compEl.textContent = s.compute;
      if (compSubEl) compSubEl.textContent = s.computeSub;
      if (avEl) avEl.textContent = s.avatar;
      if (avSubEl) avSubEl.textContent = s.avatarSub;
      if (latEl) latEl.textContent = `${s.latencyMs} ms`;
      if (gainEl) gainEl.textContent = s.gainLabel;
      if (barEl) {
        const pct = Math.min(100, Math.round((s.latencyMs / 600) * 100));
        barEl.style.width = `${pct}%`;
      }
      if (explainEl) explainEl.textContent = s.explain;
    };

    tabs.forEach((btn) => {
      btn.addEventListener('click', () => renderScenario(btn.dataset.pomdpTab));
    });
    renderScenario('lte');
  }

  /* -------------------------------------------- About Photo Deck Switcher */
  const deck = $('[data-photo-deck]');
  if (deck) {
    const slides = $$('[data-photo-slide]', deck);
    const tabs = $$('[data-photo-tab]', deck);
    const frame = $('[data-photo-frame]', deck);
    let idx = 0;

    const show = (next) => {
      idx = ((next % slides.length) + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('is-active', i === idx));
      tabs.forEach((t, i) => t.setAttribute('aria-selected', String(i === idx)));
    };

    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
    });

    frame?.addEventListener('click', () => show(idx + 1));
    frame?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        show(idx + 1);
      }
    });
  }

  /* -------------------------------------------- Latency scrubber (ai.html) */
  const latRoot = $('[data-latency-demo]');
  if (latRoot) {
    const range = $('[data-lat-range]', latRoot);
    const chip = $('[data-live-chip]', latRoot);
    const netLabel = $('[data-net-label]', latRoot);
    const rttEl = $('[data-lat-ms]', latRoot);
    const turnEl = $('[data-turn-ms]', latRoot);
    const verdict = $('[data-lat-verdict]', latRoot);
    const verdictText = verdict?.querySelector('span') || verdict;
    const note = $('[data-lat-note]', latRoot);
    const phone = $('[data-lat-phone]', latRoot);
    const bubble = $('[data-lat-bubble]', latRoot);
    const wifi = $('[data-lat-wifi]', latRoot);
    const bars = $$('[data-lat-bars] i', latRoot);
    const batt = $('[data-lat-batt] b', latRoot);

    const paint = (raw) => {
      const t = Math.max(0, Math.min(100, Number(raw) || 0)) / 100;
      // RTT grows non-linearly toward "dead air"
      const rtt = Math.round(18 + Math.pow(t, 1.55) * 820);
      // Policy adapts: local compute as RTT climbs, until even local can't save it
      let turn;
      let label;
      let message;
      let bubbleText;
      let state = 'ok';

      if (rtt < 80) {
        turn = 160 + Math.round(rtt * 0.7);
        label = 'Campus Wi-Fi';
        message = 'Healthy Wi-Fi. The policy spends budget on a richer cloud hint and a full avatar.';
        bubbleText = 'Worked example ready';
      } else if (rtt < 220) {
        turn = 210 + Math.round(rtt * 0.55);
        label = 'City LTE';
        message = 'Cellular is fine. Hybrid edge+cloud keeps the turn snappy without dumping pedagogy.';
        bubbleText = 'Scaffolded hint';
        state = 'ok';
      } else if (rtt < 420) {
        turn = 280 + Math.round((rtt - 200) * 0.45);
        label = 'Weak LTE';
        message = 'Round-trip is getting expensive. Policy flips to on-device quantized inference.';
        bubbleText = 'On-device hint…';
        state = 'warn';
      } else if (rtt < 650) {
        turn = 390 + Math.round((rtt - 400) * 0.35);
        label = 'Congested cell';
        message = 'Cloud is abandoned. A lightweight local recall check keeps the learner moving.';
        bubbleText = 'Local recall check';
        state = 'warn';
      } else {
        turn = 520 + Math.round((rtt - 650) * 0.5);
        label = 'Dead air';
        message = 'Past the SLO. Even the local path is starving. This is where a fragile tutor gives up.';
        bubbleText = 'Still waiting…';
        state = 'fail';
      }

      if (rttEl) rttEl.textContent = String(rtt);
      if (turnEl) turnEl.textContent = String(turn);
      if (netLabel) netLabel.textContent = label;
      if (note) note.textContent = message;
      if (bubble) bubble.textContent = bubbleText;

      if (chip) {
        chip.classList.toggle('is-warn', state === 'warn');
        chip.classList.toggle('is-fail', state === 'fail');
      }
      if (verdict) {
        verdict.classList.toggle('is-warn', state === 'warn');
        verdict.classList.toggle('is-fail', state === 'fail');
      }
      if (verdictText) {
        verdictText.textContent =
          state === 'fail'
            ? 'breaks 500 ms SLO'
            : state === 'warn'
              ? 'tight but under 500 ms'
              : 'passes 500 ms SLO';
      }
      if (phone) {
        phone.classList.toggle('is-slow', state === 'warn');
        phone.classList.toggle('is-fail', state === 'fail');
      }

      const barCount = state === 'fail' ? 0 : state === 'warn' ? 2 : rtt < 100 ? 4 : 3;
      bars.forEach((bar, i) => {
        bar.style.opacity = i < barCount ? '1' : '0.22';
        bar.style.background = state === 'fail' ? 'var(--ac-coral)' : state === 'warn' ? 'var(--ac-amber)' : '#f4f4f6';
      });
      if (wifi) {
        wifi.style.opacity = state === 'fail' ? '0.2' : state === 'warn' ? '0.45' : '1';
        wifi.style.color = state === 'fail' ? 'var(--ac-coral)' : state === 'warn' ? 'var(--ac-amber)' : '#f4f4f6';
      }
      if (batt) {
        const pct = state === 'fail' ? 18 : state === 'warn' ? 34 : 72;
        batt.style.width = `${pct}%`;
        batt.style.background = pct < 25 ? 'var(--ac-coral)' : pct < 40 ? 'var(--ac-amber)' : 'var(--ac-mint)';
      }
    };

    range?.addEventListener('input', () => paint(range.value));
    paint(range?.value ?? 18);
  }

  /* -------------------------------------------- Habit chips */
  const habits = $$('[data-habit]');
  if (habits.length) {
    habits.forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        habits.forEach((h) => h.classList.toggle('is-active', h === btn));
      });
      btn.addEventListener('focus', () => {
        habits.forEach((h) => h.classList.toggle('is-active', h === btn));
      });
      btn.addEventListener('click', () => {
        habits.forEach((h) => h.classList.toggle('is-active', h === btn));
      });
    });
  }
})();
