/* Dorva interactive TV stage and UI polish */
(() => {
  const prefersReducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Apple rubber-band resistance past drag edges */
  function rubberband(overshoot, dimension, constant = 0.55) {
    return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
  }

  /* Apple WWDC 2018 momentum projection */
  function project(velocityPxPerSec, decelerationRate = 0.995) {
    return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
  }

  /* Interruptible damped spring driven by requestAnimationFrame */
  function createSpring({ response = 0.34, damping = 1.0, onUpdate }) {
    let value = 0;
    let velocity = 0;
    let target = 0;
    let rafId = null;
    let lastTime = 0;

    const omega = (2 * Math.PI) / response;
    const stiffness = omega * omega;
    const dampingCoeff = 2 * damping * omega;

    function step(now) {
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const displacement = value - target;
      const accel = -stiffness * displacement - dampingCoeff * velocity;
      velocity += accel * dt;
      value += velocity * dt;

      onUpdate(value);

      if (Math.abs(velocity) < 0.25 && Math.abs(value - target) < 0.25) {
        value = target;
        velocity = 0;
        onUpdate(value);
        rafId = null;
        lastTime = 0;
        return;
      }
      rafId = requestAnimationFrame(step);
    }

    return {
      get value() {
        return value;
      },
      stop() {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        lastTime = 0;
      },
      jump(next) {
        this.stop();
        value = next;
        target = next;
        velocity = 0;
        onUpdate(value);
      },
      to(next, initialVelocity = null) {
        target = next;
        if (initialVelocity !== null) {
          velocity = initialVelocity;
        }
        if (prefersReducedMotion()) {
          this.jump(next);
          return;
        }
        if (rafId === null) {
          lastTime = 0;
          rafId = requestAnimationFrame(step);
        }
      },
    };
  }

  /* Sample catalog using open public titles only (no third-party copyrighted art) */
  const STAGE_DATA = {
    live: {
      railIndex: 0,
      badge: "Live TV",
      items: [
        { tag: "LIVE · 1080p", name: "World News Desk", sub: "Category: News · Channel 01", progress: 100 },
        { tag: "LIVE · 4K", name: "Nature Horizon", sub: "Category: Documentary · Channel 04", progress: 100 },
        { tag: "LIVE · 1080p", name: "City Weather", sub: "Category: Local · Channel 07", progress: 100 },
        { tag: "LIVE · 1080p", name: "Classical Concert Hall", sub: "Category: Music · Channel 12", progress: 100 },
        { tag: "LIVE · 720p", name: "Science Forum", sub: "Category: Education · Channel 15", progress: 100 },
      ],
    },
    movies: {
      railIndex: 1,
      badge: "Movies",
      items: [
        { tag: "Resume · 42m left", name: "Sintel", sub: "Open Cinema · 2010 · 4K", progress: 38 },
        { tag: "Movie · 1080p", name: "Tears of Steel", sub: "Sci-Fi Short · 2012 · HD", progress: 0 },
        { tag: "Resume · 6m left", name: "Big Buck Bunny", sub: "Animation · 2008 · 60fps", progress: 72 },
        { tag: "Movie · 4K", name: "Spring", sub: "Animation · 2019 · 4K", progress: 0 },
        { tag: "Watched", name: "Cosmos Laundromat", sub: "Animation · 2015 · HD", progress: 100 },
      ],
    },
    series: {
      railIndex: 2,
      badge: "Series",
      items: [
        { tag: "S01 E02 · Next up", name: "Open Studio Diaries", sub: "Auto-play next episode enabled", progress: 64 },
        { tag: "S02 E01 · 24m", name: "Field Acoustics", sub: "3 Seasons · Audio: English", progress: 18 },
        { tag: "S01 E04 · 31m", name: "Night Observatory", sub: "1 Season · Subtitles off", progress: 0 },
        { tag: "S01 E06 · Watched", name: "Coastline Archive", sub: "1 Season · Complete", progress: 100 },
        { tag: "S03 E02 · 28m", name: "Workshop Notes", sub: "3 Seasons · Audio: Arabic", progress: 45 },
      ],
    },
  };

  function initTvStage() {
    const segmented = document.querySelector("[data-segmented]");
    const overlay = document.querySelector("[data-segmented-overlay]");
    const tabButtons = Array.from(document.querySelectorAll("[data-stage-tab]"));
    const railButtons = Array.from(document.querySelectorAll("[data-rail-tab]"));
    const stagePanel = document.getElementById("tv-stage-panel");
    const viewport = document.querySelector("[data-tv-viewport]");
    const track = document.querySelector("[data-tv-track]");
    const spotlight = document.querySelector("[data-tv-spotlight]");
    const badgeEl = document.querySelector("[data-spotlight-badge]");
    const titleEl = document.querySelector("[data-spotlight-title]");
    const metaEl = document.querySelector("[data-spotlight-meta]");

    if (!segmented || !overlay || !viewport || !track) return;

    const keys = ["live", "movies", "series"];
    let activeKey = "live";
    let focusedIndex = 0;

    let minX = 0;
    const maxX = 0;

    const spring = createSpring({
      response: 0.34,
      damping: 1.0,
      onUpdate(x) {
        track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      },
    });

    function computeBounds() {
      const overflow = track.scrollWidth - viewport.clientWidth;
      minX = overflow > 0 ? -overflow : 0;
    }

    function updateClipOverlay(index, instant) {
      const count = tabButtons.length;
      const leftPct = (index / count) * 100;
      const rightPct = ((count - 1 - index) / count) * 100;
      overlay.dataset.instant = instant ? "true" : "false";
      overlay.style.clipPath = `inset(0 ${rightPct.toFixed(3)}% 0 ${leftPct.toFixed(3)}% round 999px)`;
    }

    function updateSpotlight(item, badge, instant) {
      if (!spotlight || !badgeEl || !titleEl || !metaEl) return;
      if (instant || prefersReducedMotion()) {
        badgeEl.textContent = badge;
        titleEl.textContent = item.name;
        metaEl.textContent = `${item.tag} · ${item.sub}`;
        return;
      }
      spotlight.classList.add("is-swapping");
      window.setTimeout(() => {
        badgeEl.textContent = badge;
        titleEl.textContent = item.name;
        metaEl.textContent = `${item.tag} · ${item.sub}`;
        spotlight.classList.remove("is-swapping");
      }, 95);
    }

    function focusCard(index, { instant = false } = {}) {
      const cards = Array.from(track.querySelectorAll(".tv-card"));
      if (!cards.length) return;
      focusedIndex = Math.max(0, Math.min(index, cards.length - 1));
      cards.forEach((card, i) => {
        card.dataset.focused = i === focusedIndex ? "true" : "false";
      });

      const section = STAGE_DATA[activeKey];
      updateSpotlight(section.items[focusedIndex], section.badge, instant);

      computeBounds();
      const activeCard = cards[focusedIndex];
      const desired = -(activeCard.offsetLeft - 8);
      const clamped = Math.max(minX, Math.min(maxX, desired));
      if (instant) {
        spring.jump(clamped);
      } else {
        spring.to(clamped);
      }
    }

    function renderCards(key, { instant = false } = {}) {
      const section = STAGE_DATA[key];
      if (!section) return;
      activeKey = key;

      tabButtons.forEach((btn, i) => {
        const selected = btn.dataset.stageTab === key;
        btn.setAttribute("aria-selected", String(selected));
        btn.tabIndex = selected ? 0 : -1;
        if (selected) {
          updateClipOverlay(i, instant);
          if (stagePanel && btn.id) stagePanel.setAttribute("aria-labelledby", btn.id);
        }
      });

      railButtons.forEach((btn) => {
        btn.setAttribute("aria-selected", String(btn.dataset.railTab === key));
      });

      track.innerHTML = "";
      section.items.forEach((item, idx) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "tv-card";
        card.dataset.focused = idx === 0 ? "true" : "false";
        card.innerHTML = `
          <div>
            <div class="tv-card-tag">${item.tag}</div>
            <div class="tv-card-name">${item.name}</div>
            <div class="tv-card-sub">${item.sub}</div>
          </div>
          <div class="tv-progress" aria-hidden="true">
            <div class="tv-progress-fill" style="width:${item.progress}%"></div>
          </div>
        `;
        card.addEventListener("click", () => {
          if (didDrag) return;
          focusCard(idx);
        });
        track.appendChild(card);
      });

      spring.jump(0);
      focusCard(0, { instant: true });
    }

    tabButtons.forEach((btn, index) => {
      btn.addEventListener("click", () => {
        renderCards(btn.dataset.stageTab, { instant: false });
      });

      /* Keyboard navigation skips transition delay so arrow presses feel immediate */
      btn.addEventListener("keydown", (e) => {
        let next = index;
        if (e.key === "ArrowRight") next = (index + 1) % tabButtons.length;
        else if (e.key === "ArrowLeft") next = (index - 1 + tabButtons.length) % tabButtons.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabButtons.length - 1;
        else return;

        e.preventDefault();
        tabButtons[next].focus();
        renderCards(keys[next], { instant: true });
      });
    });

    railButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        renderCards(btn.dataset.railTab, { instant: false });
      });
    });

    /* Direct 1:1 pointer drag with momentum projection and rubber-banding */
    let dragging = false;
    let didDrag = false;
    let pointerId = null;
    let startClientX = 0;
    let startTrackX = 0;
    let samples = [];

    viewport.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || dragging) return;
      computeBounds();
      spring.stop();
      dragging = true;
      didDrag = false;
      pointerId = e.pointerId;
      startClientX = e.clientX;
      startTrackX = spring.value;
      samples = [{ x: e.clientX, t: performance.now() }];
      viewport.setPointerCapture(pointerId);
    });

    viewport.addEventListener("pointermove", (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      const dx = e.clientX - startClientX;
      if (Math.abs(dx) > 8) didDrag = true;

      const raw = startTrackX + dx;
      let next = raw;
      if (raw > maxX) {
        next = maxX + rubberband(raw - maxX, viewport.clientWidth);
      } else if (raw < minX) {
        next = minX - rubberband(minX - raw, viewport.clientWidth);
      }
      spring.jump(next);

      const now = performance.now();
      samples.push({ x: e.clientX, t: now });
      if (samples.length > 5) samples.shift();
    });

    function endDrag(e) {
      if (!dragging || e.pointerId !== pointerId) return;
      dragging = false;
      if (viewport.hasPointerCapture(pointerId)) {
        viewport.releasePointerCapture(pointerId);
      }
      pointerId = null;

      if (!didDrag) return;

      let velocity = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = (last.t - first.t) / 1000;
        if (dt > 0.005) velocity = (last.x - first.x) / dt;
      }

      const projected = spring.value + project(velocity, 0.994);
      const clamped = Math.max(minX, Math.min(maxX, projected));
      spring.to(clamped, velocity);

      window.setTimeout(() => {
        didDrag = false;
      }, 40);
    }

    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);

    window.addEventListener("resize", () => {
      computeBounds();
      const clamped = Math.max(minX, Math.min(maxX, spring.value));
      spring.jump(clamped);
    });

    renderCards("live", { instant: true });
  }

  /* Copy support email with subtle blur morph */
  function initCopyEmail() {
    const btn = document.querySelector("[data-copy-email]");
    const label = document.querySelector("[data-copy-label]");
    const status = document.querySelector("[data-copy-status]");
    if (!btn || !label) return;

    let resetTimer = null;

    function swapLabel(nextText) {
      if (prefersReducedMotion()) {
        label.textContent = nextText;
        return;
      }
      label.classList.add("is-morphing");
      window.setTimeout(() => {
        label.textContent = nextText;
        label.classList.remove("is-morphing");
      }, 110);
    }

    btn.addEventListener("click", async () => {
      const email = btn.dataset.copyEmail;
      try {
        await navigator.clipboard.writeText(email);
        swapLabel("Copied");
        if (status) status.textContent = `Copied ${email} to clipboard.`;
      } catch {
        swapLabel("Select email above");
        if (status) status.textContent = `Copy failed. Select ${email} manually.`;
      }
      if (resetTimer) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        swapLabel("Copy email");
      }, 2200);
    });
  }

  /* Staggered viewport reveals without blocking interaction */
  function initReveals() {
    const nodes = Array.from(document.querySelectorAll(".reveal"));
    if (!nodes.length) return;

    if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
      nodes.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -48px 0px", threshold: 0.08 }
    );

    nodes.forEach((el) => observer.observe(el));
  }

  initTvStage();
  initCopyEmail();
  initReveals();
})();
