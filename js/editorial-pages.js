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
    let scrollable = 1;
    let progressRaf = 0;
    let lastPct = -1;
    const measureScrollable = () => {
      scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    const paintProgress = () => {
      progressRaf = 0;
      const pct = Math.max(0, Math.min(100, (window.scrollY / scrollable) * 100));
      const rounded = Math.round(pct * 10) / 10;
      if (rounded === lastPct) return;
      lastPct = rounded;
      progressFill.style.width = `${rounded.toFixed(1)}%`;
    };
    const queueProgress = () => {
      if (!progressRaf) progressRaf = window.requestAnimationFrame(paintProgress);
    };
    const remeasure = () => {
      measureScrollable();
      queueProgress();
    };
    window.addEventListener('scroll', queueProgress, { passive: true });
    window.addEventListener('resize', remeasure, { passive: true });
    window.addEventListener('load', remeasure, { once: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(document.body);
    measureScrollable();
    paintProgress();
  }

  /* -------------------------------------- Hybrid POMDP Scenario Explorer */
  const pomdpRoot = $('[data-pomdp-demo]');
  if (pomdpRoot) {
    const scenarios = {
      lte: {
        context: [
          ['Network', 'Weak LTE · 240 ms delay'],
          ['Battery', '18% left'],
          ['Student', 'Knows the basics, but hesitating more'],
        ],
        pedagogy: 'Step-by-step hint',
        pedagogySub: 'Gives one small clue so the student can keep going.',
        compute: 'On the phone',
        computeSub: 'Runs a small model on the phone instead of waiting for the network.',
        avatar: 'Simple still avatar',
        avatarSub: 'Saves battery. Still clear to read.',
        latencyMs: 142,
        gainLabel: '+38% expected learning gain',
        explain:
          'The network is slow and the battery is low. A tutor that only uses the cloud would pass 500 ms. This tutor runs the hint on the phone and drops the fancy avatar. The student still gets a useful reply in time.',
      },
      wifi: {
        context: [
          ['Network', 'Campus Wi-Fi · 26 ms delay'],
          ['Battery', '82% and charging'],
          ['Student', 'Stuck after two wrong answers in a row'],
        ],
        pedagogy: 'Worked example',
        pedagogySub: 'Solves a similar problem step by step, then asks the student to try again.',
        compute: 'Phone + cloud',
        computeSub: 'The phone tracks progress. The cloud plans a richer explanation.',
        avatar: 'Animated avatar',
        avatarSub: 'Shows friendly reactions to keep the student motivated.',
        latencyMs: 384,
        gainLabel: '+46% expected learning gain',
        explain:
          'The Wi-Fi is fast and the student is stuck. The tutor uses the cloud for a fuller hint and turns on the animated avatar. The reply still lands well under 500 ms.',
      },
      offline: {
        context: [
          ['Network', 'Offline · on a bus'],
          ['Battery', '54% left'],
          ['Student', 'Strong grasp · quick review'],
        ],
        pedagogy: 'Quick memory check',
        pedagogySub: 'Short questions bring back ideas the student already learned.',
        compute: 'All on the phone',
        computeSub: 'Needs no network. A small model and saved notes do the work.',
        avatar: 'Subtle motion',
        avatarSub: 'A small animation confirms the answer and saves battery.',
        latencyMs: 88,
        gainLabel: '+41% remembered later',
        explain:
          'A quick review needs no cloud power. The phone does all the work, so the reply is almost instant — even on a bus with no signal.',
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
        message = 'Good Wi-Fi. The tutor can use the cloud for a richer hint and a full avatar.';
        bubbleText = 'Worked example ready';
      } else if (rtt < 220) {
        turn = 210 + Math.round(rtt * 0.55);
        label = 'City LTE';
        message = 'Mobile data is OK. The tutor splits the work between the phone and the cloud to reply fast.';
        bubbleText = 'Step-by-step hint';
        state = 'ok';
      } else if (rtt < 420) {
        turn = 280 + Math.round((rtt - 200) * 0.45);
        label = 'Weak LTE';
        message = 'The network is slowing down. The tutor moves the work onto the phone to stay fast.';
        bubbleText = 'Hint made on phone';
        state = 'warn';
      } else if (rtt < 650) {
        turn = 390 + Math.round((rtt - 400) * 0.35);
        label = 'Busy cell';
        message = 'The cloud is too slow now. The tutor gives a short, simple prompt and skips the avatar.';
        bubbleText = 'Quick memory check';
        state = 'warn';
      } else {
        turn = 520 + Math.round((rtt - 650) * 0.5);
        label = 'No signal';
        message = 'Too slow. Even the phone cannot keep up now. A fragile tutor would leave the student waiting.';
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
            ? 'over the 500 ms goal'
            : state === 'warn'
              ? 'close to the 500 ms goal'
              : 'under the 500 ms goal';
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
