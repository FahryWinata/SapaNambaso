/*  */'use strict';

(function () {
  function isRunningStandalone() {
    return Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone === true
    );
  }

  if (isRunningStandalone() && window.location.pathname === '/') {
    window.location.replace('/cek-pajak');
    return;
  }

  if (window.matchMedia) {
    const standaloneMql = window.matchMedia('(display-mode: standalone)');
    if (standaloneMql.addEventListener) {
      standaloneMql.addEventListener('change', (ev) => {
        if (ev.matches && window.location.pathname !== '/cek-pajak') {
          window.location.replace('/cek-pajak');
        }
      });
    }
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  const htmlEl = document.documentElement;
  const announcer = document.getElementById('polite-announcer');

  (function initSplashScreen() {
    const splashEl = document.getElementById('sapa-splash');
    if (!splashEl) return;

    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      splashEl.remove();
      return;
    }

    let dismissed = false;
    let timerId = null;

    function dismissSplash() {
      if (dismissed) return;
      dismissed = true;
      if (timerId) window.clearTimeout(timerId);
      splashEl.classList.add('is-leaving');
      const cleanup = () => {
        if (splashEl.parentNode) splashEl.remove();
      };
      splashEl.addEventListener('transitionend', cleanup, { once: true });
      window.setTimeout(cleanup, 480);
    }

    const duration = Math.max(800, Number(splashEl.getAttribute('data-duration')) || 3000);
    timerId = window.setTimeout(dismissSplash, duration);
  })();

  function announce(message) {
    if (!announcer) return;
    announcer.textContent = '';
    window.requestAnimationFrame(() => {
      announcer.textContent = message;
    });
  }

  function detectClientMeta() {
    const ua = navigator.userAgent || '';
    let device = 'Komputer';
    if (/Mobi|Android|iPhone/i.test(ua) || window.innerWidth < 640) {
      device = 'Ponsel';
    } else if (/iPad|Tablet/i.test(ua) || (window.innerWidth >= 640 && window.innerWidth < 1024)) {
      device = 'Tablet';
    }

    let os = 'Lainnya';
    if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let browser = 'Lainnya';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua)) browser = 'Safari';

    let source = 'Langsung';
    const ref = document.referrer || '';
    if (ref) {
      if (/google|bing|duckduckgo|yahoo/i.test(ref)) source = 'Mesin Pencari';
      else if (/instagram|tiktok|facebook|t\.co|x\.com/i.test(ref)) source = 'Media Sosial';
      else source = 'Tautan Situs Lain';
    }

    return { device, os, browser, source };
  }

  const sessionKey = 'sapa_session_id';
  let sessionId = window.sessionStorage.getItem(sessionKey);
  if (!sessionId) {
    sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(sessionKey, sessionId);
  }

  const clientMeta = detectClientMeta();

  function trackEvent(payload) {
    const body = JSON.stringify({
      sessionId,
      page: window.location.pathname,
      ...clientMeta,
      ...payload
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/analytics/event', blob);
      return;
    }
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true
    }).catch(() => { });
  }

  // Theme toggle (R-21, R-34)
  const themeBtn = document.getElementById('theme-toggle');
  function applyTheme(theme) {
    htmlEl.setAttribute('data-theme', theme);
    window.localStorage.setItem('sapa_theme', theme);
    if (themeBtn) {
      const isDark = theme === 'dark';
      themeBtn.setAttribute('aria-pressed', String(isDark));
      const label = isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';
      themeBtn.setAttribute('aria-label', label);
      themeBtn.setAttribute('title', label);
      const iconSwap = themeBtn.querySelector('.theme-icon-swap');
      if (!iconSwap) {
        themeBtn.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
      }
    }
  }

  window.localStorage.removeItem('sapa_theme');
  applyTheme('light');

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.startViewTransition(() => {
          applyTheme(next);
        });
      } else {
        applyTheme(next);
      }
      announce(next === 'dark' ? 'Tema gelap diaktifkan.' : 'Tema terang diaktifkan.');
    });
  }

  // Mobile menu drawer (R-03, R-32)
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-nav-drawer');

  function setMenuOpen(open) {
    if (!mobileMenuBtn || !mobileDrawer) return;
    mobileMenuBtn.setAttribute('aria-expanded', String(open));
    mobileMenuBtn.textContent = open ? 'Tutup Menu' : 'Menu';
    mobileDrawer.hidden = !open;
  }

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener('click', () => {
      const currentlyOpen = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
      setMenuOpen(!currentlyOpen);
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setMenuOpen(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileMenuBtn.getAttribute('aria-expanded') === 'true') {
        setMenuOpen(false);
        mobileMenuBtn.focus();
      }
    });
  }

  // Real-time WITA clock & open/closed evaluation (F6)
  const witaBar = document.querySelector('.wita-status-bar');
  const clockEl = document.getElementById('wita-clock-value');
  const badgeEl = document.getElementById('wita-status-badge');
  const statusTextEl = document.getElementById('wita-status-text');
  const reasonEl = document.getElementById('wita-status-reason');

  function updateWitaStatus() {
    if (!witaBar || !clockEl) return;
    let hoursConfig = null;
    try {
      hoursConfig = JSON.parse(witaBar.getAttribute('data-hours-config') || '{}');
    } catch {
      return;
    }

    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Makassar',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).formatToParts(now);

    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const isoDate = `${map.year}-${map.month}-${map.day}`;
    const currentTime = `${map.hour}:${map.minute}`;
    const currentClock = `${map.hour}:${map.minute}:${map.second}`;
    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayIndex = weekdayMap[map.weekday] ?? 1;

    clockEl.textContent = currentClock;
    const dateEl = document.getElementById('wita-date-value');
    if (dateEl) {
      dateEl.textContent = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Makassar',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(now);
    }

    let isOpen = false;
    let reason = '';
    const exception = (hoursConfig.exceptions || []).find((ex) => ex.date === isoDate);
    if (exception) {
      if (exception.status === 'closed') {
        isOpen = false;
        reason = `${exception.title} (${exception.note || 'Hari libur'})`;
      } else {
        const open = exception.openTime || '08:00';
        const close = exception.closeTime || '12:00';
        isOpen = currentTime >= open && currentTime < close;
        reason = `${exception.title}: ${open.replace(':', '.')} s.d. ${close.replace(':', '.')} WITA`;
      }
    } else {
      const todayRule = (hoursConfig.weekly || []).find((d) => d.dayIndex === dayIndex);
      if (!todayRule || !todayRule.isOpen) {
        isOpen = false;
        reason = 'Hari Minggu loket tidak beroperasi';
      } else {
        isOpen = currentTime >= todayRule.openTime && currentTime < todayRule.closeTime;
        reason = isOpen
          ? `Loket beroperasi hingga pukul ${todayRule.closeTime.replace(':', '.')} WITA`
          : `Jadwal hari ini: ${todayRule.displayText}`;
      }
    }

    if (badgeEl && statusTextEl && reasonEl) {
      badgeEl.classList.toggle('status-open', isOpen);
      badgeEl.classList.toggle('status-closed', !isOpen);
      statusTextEl.textContent = isOpen ? 'Loket Buka' : 'Loket Tutup';
      reasonEl.textContent = reason;
    }
  }

  updateWitaStatus();
  window.setInterval(updateWitaStatus, 1000);

  // Service search filter & search query tracking (F13, G12)
  const searchInput = document.getElementById('cari-layanan');
  const resetSearchBtn = document.getElementById('reset-cari-layanan');
  const emptyResetBtn = document.getElementById('empty-reset-search');
  const emptyBox = document.getElementById('services-empty');
  const emptyMsg = document.getElementById('services-empty-msg');
  const serviceItems = Array.from(document.querySelectorAll('.service-ledger-item'));
  let searchTimer = null;

  function filterServices() {
    if (!searchInput) return;
    const q = searchInput.value.trim().toLowerCase();
    if (resetSearchBtn) resetSearchBtn.hidden = q.length === 0;

    let visibleCount = 0;
    for (const item of serviceItems) {
      const haystack = `${item.getAttribute('data-search') || ''} ${item.textContent.toLowerCase()}`;
      const matches = !q || haystack.includes(q);
      item.hidden = !matches;
      if (matches) visibleCount += 1;
    }

    if (emptyBox && emptyMsg) {
      emptyBox.hidden = visibleCount > 0;
      if (visibleCount === 0) {
        emptyMsg.textContent = `Tidak ada layanan yang cocok dengan kata kunci "${searchInput.value.trim()}".`;
      }
    }

    window.clearTimeout(searchTimer);
    if (q.length >= 2) {
      searchTimer = window.setTimeout(() => {
        trackEvent({ type: 'search', searchQuery: q });
      }, 650);
    }
  }

  function clearSearch() {
    if (!searchInput) return;
    searchInput.value = '';
    filterServices();
    searchInput.focus();
  }

  if (searchInput) {
    searchInput.addEventListener('input', filterServices);
  }
  if (resetSearchBtn) resetSearchBtn.addEventListener('click', clearSearch);
  if (emptyResetBtn) emptyResetBtn.addEventListener('click', clearSearch);

  // Smooth Accordion Animation (eliminates snappy jump, Apple-grade fluid expand/collapse)
  function initSmoothAccordion(detailsEl) {
    const summary = detailsEl.querySelector('summary');
    const content = detailsEl.querySelector('.service-body') || detailsEl.querySelector('.faq-answer');
    if (!summary || !content) return;

    let heightAnimation = null;
    let contentAnimation = null;
    let isClosing = false;
    let isExpanding = false;

    summary.addEventListener('click', (e) => {
      e.preventDefault();
      const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (isReduced) {
        detailsEl.open = !detailsEl.open;
        return;
      }

      detailsEl.style.overflow = 'hidden';

      if (isClosing || !detailsEl.open) {
        // Expand
        detailsEl.style.height = `${detailsEl.offsetHeight}px`;
        detailsEl.open = true;
        window.requestAnimationFrame(() => {
          isExpanding = true;
          const startHeight = `${detailsEl.offsetHeight}px`;
          const endHeight = `${summary.offsetHeight + content.offsetHeight}px`;

          if (heightAnimation) heightAnimation.cancel();
          if (contentAnimation) contentAnimation.cancel();

          // Animate UI transition.disclosure: 350ms on ease.soft
          heightAnimation = detailsEl.animate({
            height: [startHeight, endHeight]
          }, {
            duration: 350,
            easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)'
          });

          // Content un-blurs and fades in from blur.disclosure
          contentAnimation = content.animate({
            opacity: [0, 1],
            filter: ['blur(2px)', 'blur(0px)']
          }, {
            duration: 350,
            easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)'
          });

          heightAnimation.onfinish = () => {
            detailsEl.open = true;
            heightAnimation = null;
            contentAnimation = null;
            isExpanding = false;
            detailsEl.style.height = '';
            detailsEl.style.overflow = '';
            const card = detailsEl.closest('.service-ledger-item');
            if (card) {
              trackEvent({
                type: 'service_open',
                serviceId: card.getAttribute('data-service-id'),
                serviceName: card.getAttribute('data-service-name')
              });
            }
          };
          heightAnimation.oncancel = () => { isExpanding = false; };
        });
      } else if (isExpanding || detailsEl.open) {
        // Collapse
        isClosing = true;
        const startHeight = `${detailsEl.offsetHeight}px`;
        const endHeight = `${summary.offsetHeight}px`;

        if (heightAnimation) heightAnimation.cancel();
        if (contentAnimation) contentAnimation.cancel();

        heightAnimation = detailsEl.animate({
          height: [startHeight, endHeight]
        }, {
          duration: 300,
          easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)'
        });

        contentAnimation = content.animate({
          opacity: [1, 0],
          filter: ['blur(0px)', 'blur(2px)']
        }, {
          duration: 250,
          easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)'
        });

        heightAnimation.onfinish = () => {
          detailsEl.open = false;
          heightAnimation = null;
          contentAnimation = null;
          isClosing = false;
          detailsEl.style.height = '';
          detailsEl.style.overflow = '';
        };
        heightAnimation.oncancel = () => { isClosing = false; };
      }
    });
  }

  document.querySelectorAll('.service-details, .faq-item').forEach(initSmoothAccordion);

  // Dialog helpers using native <dialog> with Animate UI motion (R-26, R-32)
  function openDialogById(id) {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    dlg.classList.remove('closing');
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', 'true');
    }
  }

  function closeDialogById(id) {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    if (dlg.classList.contains('closing')) return;
    if (!dlg.hasAttribute('open') && !dlg.open) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
      return;
    }
    dlg.classList.add('closing');
    setTimeout(() => {
      dlg.classList.remove('closing');
      if (typeof dlg.close === 'function') {
        dlg.close();
      } else {
        dlg.removeAttribute('open');
      }
    }, 190);
  }

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeDialogById(btn.getAttribute('data-close-dialog'));
    });
  });

  // Close dialog on clicking backdrop outside card with smooth Animate UI dismissal
  document.querySelectorAll('dialog').forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      const rect = dlg.getBoundingClientRect();
      const clickedInside = (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      );
      if (!clickedInside) {
        closeDialogById(dlg.id);
      }
    });

    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeDialogById(dlg.id);
    });
  });

  // Animate UI Scroll Reveals (recipes/page.md)
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          revealObserver.unobserve(entry.target);
        }
      });
    }, {
      rootMargin: '0px 0px -40px 0px',
      threshold: 0.08
    });

    document.querySelectorAll('.animate-ui-reveal').forEach((el) => {
      revealObserver.observe(el);
    });
  } else {
    document.querySelectorAll('.animate-ui-reveal').forEach((el) => {
      el.classList.add('in-view');
    });
  }

  const openPrivacyBtn = document.getElementById('open-privacy-btn');
  if (openPrivacyBtn) {
    openPrivacyBtn.addEventListener('click', () => openDialogById('privacy-dialog'));
  }

  const openPejabatListBtn = document.getElementById('open-pejabat-list-btn');
  if (openPejabatListBtn) {
    openPejabatListBtn.addEventListener('click', () => openDialogById('pejabat-list-dialog'));
  }

  const openBranchesBtn = document.getElementById('open-branches-btn');
  if (openBranchesBtn) {
    openBranchesBtn.addEventListener('click', () => openDialogById('branches-dialog'));
  }

  // Interactive Pejabat Detail Showcase Modal
  function openOfficialShowcase(idx) {
    const panels = document.querySelectorAll('#pejabat-detail-dialog .pejabat-showcase-panel');
    let matched = false;
    panels.forEach((panel) => {
      const isTarget = panel.getAttribute('data-official-panel') === String(idx);
      panel.hidden = !isTarget;
      if (isTarget) matched = true;
    });
    if (matched) {
      openDialogById('pejabat-detail-dialog');
    }
  }

  document.querySelectorAll('.official-card').forEach((card) => {
    function triggerOfficial() {
      const idx = card.getAttribute('data-official-card');
      if (idx !== null) openOfficialShowcase(idx);
    }
    card.addEventListener('click', triggerOfficial);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerOfficial();
      }
    });
  });

  // Channel Switcher (Kanal Pengaduan vs Kanal Saran dan Masukan) & Shared Form Handler
  const channelButtons = Array.from(document.querySelectorAll('.channel-switch-btn[data-channel-target]'));
  const channelPanels = {
    complaint: document.getElementById('channel-card-complaint'),
    suggestion: document.getElementById('channel-card-suggestion')
  };

  function activateChannel(targetKey) {
    channelButtons.forEach((btn) => {
      const isSelected = btn.getAttribute('data-channel-target') === targetKey;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });
    Object.entries(channelPanels).forEach(([key, panel]) => {
      if (!panel) return;
      panel.hidden = key !== targetKey;
    });
  }

  channelButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      activateChannel(btn.getAttribute('data-channel-target'));
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = channelButtons[(idx + 1) % channelButtons.length];
        next?.focus();
        activateChannel(next?.getAttribute('data-channel-target'));
      }
    });
  });

  function showPublicToast({ title, message }) {
    const stack = document.getElementById('public-toast-stack');
    if (!stack) return;
    const item = document.createElement('li');
    item.className = 'public-toast-item';
    item.setAttribute('role', 'status');
    item.innerHTML = `
      <span class="aui-toast-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path class="aui-check-path" d="M20 6 9 17l-5-5"/>
        </svg>
      </span>
      <div class="public-toast-copy">
        <strong class="public-toast-title"></strong>
        <p class="public-toast-message"></p>
      </div>
    `;
    item.querySelector('.public-toast-title').textContent = title;
    item.querySelector('.public-toast-message').textContent = message;
    stack.appendChild(item);

    window.setTimeout(() => {
      item.classList.add('is-leaving');
      item.addEventListener('animationend', () => item.remove(), { once: true });
      window.setTimeout(() => {
        if (item.parentNode) item.remove();
      }, 260);
    }, 4200);
  }

  function bindFeedbackChannelForm({
    formId,
    feedbackId,
    prefix,
    channel,
    dialogTitle,
    successText,
    consentErrorText
  }) {
    const formEl = document.getElementById(formId);
    const feedbackEl = document.getElementById(feedbackId);
    if (!formEl || !feedbackEl) return;

    const submitBtn = formEl.querySelector('button[type="submit"]');
    const defaultBtnText = submitBtn ? submitBtn.textContent : '';

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const category = (document.getElementById(`${prefix}-category`)?.value || '').trim();
      const loc = (document.getElementById(`${prefix}-location`)?.value || '').trim();
      const subject = (document.getElementById(`${prefix}-subject`)?.value || '').trim();
      const details = (document.getElementById(`${prefix}-details`)?.value || '').trim();
      const consent = Boolean(document.getElementById(`${prefix}-consent`)?.checked);

      if (!category || !loc || !subject || !details || !consent) {
        feedbackEl.hidden = false;
        feedbackEl.className = 'complaint-feedback complaint-feedback-error complaint-field-full';
        feedbackEl.textContent = consentErrorText;
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Mengirim...';
      }

      try {
        const res = await fetch('/api/public/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel, category, location: loc, subject, details, consent })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Gagal mengirim ke server. Silakan coba lagi.');
        }

        feedbackEl.hidden = true;
        feedbackEl.textContent = '';

        showPublicToast({ title: dialogTitle, message: successText });
        announce(`${dialogTitle}. ${successText}`);
        formEl.reset();
      } catch (err) {
        feedbackEl.hidden = false;
        feedbackEl.className = 'complaint-feedback complaint-feedback-error complaint-field-full';
        feedbackEl.textContent = err.message || 'Terjadi kesalahan saat mengirim.';
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = defaultBtnText;
        }
      }
    });
  }

  bindFeedbackChannelForm({
    formId: 'complaint-form',
    feedbackId: 'complaint-feedback',
    prefix: 'complaint',
    channel: 'complaint',
    dialogTitle: 'Pengaduan Berhasil Terkirim',
    successText: 'Terima kasih. Laporan pengaduan Anda telah tersimpan di sistem SAPA NAMBASO untuk ditindaklanjuti petugas.',
    consentErrorText: 'Mohon lengkapi seluruh kolom bertanda (*) dan centang pernyataan kebenaran laporan.'
  });

  bindFeedbackChannelForm({
    formId: 'suggestion-form',
    feedbackId: 'suggestion-feedback',
    prefix: 'suggestion',
    channel: 'suggestion',
    dialogTitle: 'Saran & Masukan Terkirim',
    successText: 'Terima kasih. Saran dan masukan Anda telah tersimpan untuk peningkatan layanan UPTB Samsat Palu.',
    consentErrorText: 'Mohon lengkapi seluruh kolom bertanda (*) dan centang pernyataan persetujuan.'
  });

  // QR Dialog (F12)
  const qrSvgContainer = document.getElementById('qr-svg-container');
  const qrTargetLabel = document.getElementById('qr-target-label');
  document.querySelectorAll('.qr-trigger').forEach((btn) => {
    btn.addEventListener('click', async () => {
      let targetUrl = btn.getAttribute('data-qr-url') || '/';
      if (targetUrl.startsWith('/')) {
        targetUrl = window.location.origin + targetUrl;
      }
      const title = btn.getAttribute('data-qr-title') || 'Tautan SAPA NAMBASO';
      if (qrTargetLabel) qrTargetLabel.textContent = `${title}: ${targetUrl}`;
      if (qrSvgContainer) qrSvgContainer.textContent = 'Membuat kode QR...';
      openDialogById('qr-dialog');

      try {
        const res = await fetch(`/api/public/qr?url=${encodeURIComponent(targetUrl)}`);
        if (!res.ok) throw new Error('Gagal membuat QR');
        const svgText = await res.text();
        if (qrSvgContainer) {
          const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
          const svgNode = doc.documentElement;
          qrSvgContainer.replaceChildren(document.importNode(svgNode, true));
        }
      } catch {
        if (qrSvgContainer) qrSvgContainer.textContent = 'Gagal memuat kode QR. Silakan gunakan tombol Petunjuk Arah.';
      }
    });
  });

  // Track action clicks (G9, G10)
  document.querySelectorAll('[data-track-action]').forEach((el) => {
    el.addEventListener('click', () => {
      trackEvent({
        type: 'action_click',
        actionName: el.getAttribute('data-track-action'),
        locationId: el.getAttribute('data-location-id') || null,
        locationName: el.getAttribute('data-location-name') || null
      });
    });
  });

  // Track initial pageview, performance load time (G13), and section visibility (G7)
  const seenSections = new Set();
  const pageStart = performance.now();

  window.addEventListener('load', () => {
    const navTiming = performance.getEntriesByType('navigation')[0];
    const loadMs = navTiming ? Math.round(navTiming.loadEventEnd || performance.now()) : Math.round(performance.now());
    trackEvent({ type: 'pageview', loadMs });
  });

  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.target.id && !seenSections.has(entry.target.id)) {
          seenSections.add(entry.target.id);
          const idx = Array.from(document.querySelectorAll('main > section')).indexOf(entry.target);
          const total = document.querySelectorAll('main > section').length || 1;
          const scrollDepth = Math.round(((idx + 1) / total) * 100);
          trackEvent({ type: 'section_view', section: entry.target.id, scrollDepth });
        }
      }
    }, { threshold: 0.35 });

    document.querySelectorAll('main > section[id]').forEach((sec) => sectionObserver.observe(sec));
  }

  // Announcements & Events auto-playing carousel
  document.querySelectorAll('[data-announcement-carousel]').forEach((carousel) => {
    const track = carousel.querySelector('[data-carousel-track]');
    const slides = Array.from(carousel.querySelectorAll('[data-carousel-slide]'));
    const dots = Array.from(carousel.querySelectorAll('[data-carousel-dot]'));
    const prevBtn = carousel.querySelector('[data-carousel-prev]');
    const nextBtn = carousel.querySelector('[data-carousel-next]');
    const progressBar = carousel.querySelector('.announcement-progress-bar');

    if (!track || slides.length <= 1) return;

    let activeIdx = 0;
    let timerId = null;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const INTERVAL_MS = 5500;

    function resetProgressAnimation() {
      if (!progressBar) return;
      progressBar.style.animation = 'none';
      // Force reflow so keyframe animation restarts cleanly
      void progressBar.offsetWidth;
      progressBar.style.animation = '';
    }

    function goToSlide(idx, restartProgress = true) {
      activeIdx = (idx + slides.length) % slides.length;
      track.style.transform = `translate3d(-${activeIdx * 100}%, 0, 0)`;
      slides.forEach((slide, i) => {
        slide.setAttribute('aria-hidden', i === activeIdx ? 'false' : 'true');
      });
      dots.forEach((dot, i) => {
        const isSelected = i === activeIdx;
        dot.classList.toggle('is-active', isSelected);
        dot.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      });
      if (restartProgress) resetProgressAnimation();
    }

    function stopAutoPlay() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      carousel.classList.add('is-paused');
    }

    function startAutoPlay() {
      if (reducedMotion) {
        carousel.classList.add('is-paused');
        return;
      }
      stopAutoPlay();
      carousel.classList.remove('is-paused');
      resetProgressAnimation();
      timerId = setInterval(() => {
        goToSlide(activeIdx + 1, true);
      }, INTERVAL_MS);
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        goToSlide(activeIdx - 1, true);
        startAutoPlay();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        goToSlide(activeIdx + 1, true);
        startAutoPlay();
      });
    }

    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        const idx = Number(dot.getAttribute('data-carousel-dot') || 0);
        goToSlide(idx, true);
        startAutoPlay();
      });
    });

    carousel.addEventListener('mouseenter', stopAutoPlay);
    carousel.addEventListener('mouseleave', startAutoPlay);
    carousel.addEventListener('focusin', stopAutoPlay);
    carousel.addEventListener('focusout', (e) => {
      if (!carousel.contains(e.relatedTarget)) startAutoPlay();
    });

    let touchStartX = 0;
    carousel.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    carousel.addEventListener('touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) >= 45) {
        goToSlide(dx > 0 ? activeIdx - 1 : activeIdx + 1, true);
        startAutoPlay();
      }
    }, { passive: true });

    startAutoPlay();
  });

  // Integrated Vehicle Tax Check Section (#cek-pajak)
  const installTaxBtn = document.getElementById('install-tax-app-btn');
  let deferredTaxInstallPrompt = null;

  if (installTaxBtn) {
    if (isRunningStandalone()) {
      installTaxBtn.hidden = true;
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredTaxInstallPrompt = e;
    });

    window.addEventListener('appinstalled', () => {
      deferredTaxInstallPrompt = null;
      installTaxBtn.hidden = true;
    });

    installTaxBtn.addEventListener('click', async () => {
      if (deferredTaxInstallPrompt) {
        deferredTaxInstallPrompt.prompt();
        try {
          const choice = await deferredTaxInstallPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            deferredTaxInstallPrompt = null;
          }
        } catch {
          // Ignore prompt cancellation errors
        }
        return;
      }
      openDialogById('tax-install-dialog');
    });
  }

  const taxForm = document.getElementById('tax-check-form');
  if (taxForm) {
    const prefixInput = document.getElementById('tax-plate-prefix');
    const numberInput = document.getElementById('tax-plate-number');
    const suffixInput = document.getElementById('tax-plate-suffix');
    const captchaImg = document.getElementById('tax-captcha-img');
    const captchaRefreshBtn = document.getElementById('tax-captcha-refresh');
    const captchaInput = document.getElementById('tax-captcha-input');
    const errorBox = document.getElementById('tax-form-error');
    const submitBtn = document.getElementById('tax-submit-btn');
    const resultCard = document.getElementById('tax-result-card');
    const resultBody = document.getElementById('tax-result-body');

    let currentCaptchaId = '';
    let captchaLoading = false;

    function escHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function setTaxError(msg) {
      if (!errorBox) return;
      if (!msg) {
        errorBox.hidden = true;
        errorBox.textContent = '';
      } else {
        errorBox.hidden = false;
        errorBox.textContent = msg;
      }
    }

    async function loadTaxCaptcha(clearInput = false) {
      if (captchaLoading) return;
      captchaLoading = true;
      if (captchaRefreshBtn) captchaRefreshBtn.disabled = true;
      try {
        const res = await fetch('/api/public/tax-captcha', { cache: 'no-store' });
        const data = await res.json();
        if (res.ok && data.captchaId && data.imageDataUrl) {
          currentCaptchaId = data.captchaId;
          if (captchaImg) captchaImg.src = data.imageDataUrl;
          if (clearInput && captchaInput) captchaInput.value = '';
        }
      } catch {
        // Leave existing state if transient network error occurs
      } finally {
        captchaLoading = false;
        if (captchaRefreshBtn) captchaRefreshBtn.disabled = false;
      }
    }

    // Lazy-load CAPTCHA when section becomes visible or user clicks Cek Pajak CTA
    const taxSectionEl = document.getElementById('cek-pajak');
    if (taxSectionEl && 'IntersectionObserver' in window) {
      const capObserver = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          capObserver.disconnect();
          if (!currentCaptchaId) loadTaxCaptcha(false);
        }
      }, { rootMargin: '120px 0px' });
      capObserver.observe(taxSectionEl);
    } else {
      loadTaxCaptcha(false);
    }

    document.querySelectorAll('[data-focus-tax="1"]').forEach((link) => {
      link.addEventListener('click', () => {
        if (!currentCaptchaId) loadTaxCaptcha(false);
        setTimeout(() => {
          if (numberInput) numberInput.focus();
        }, 320);
      });
    });

    if (prefixInput) {
      prefixInput.addEventListener('input', () => {
        prefixInput.value = prefixInput.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
      });
    }
    if (numberInput) {
      numberInput.addEventListener('input', () => {
        numberInput.value = numberInput.value.replace(/[^0-9]/g, '').slice(0, 4);
        if (numberInput.value.length === 4 && suffixInput) {
          suffixInput.focus();
        }
      });
    }
    if (suffixInput) {
      suffixInput.addEventListener('input', () => {
        suffixInput.value = suffixInput.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
      });
    }
    if (captchaInput) {
      captchaInput.addEventListener('input', () => {
        captchaInput.value = captchaInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      });
    }
    if (captchaRefreshBtn) {
      captchaRefreshBtn.addEventListener('click', () => {
        setTaxError('');
        loadTaxCaptcha(true);
        if (captchaInput) captchaInput.focus();
      });
    }

    function renderTaxResult(resData) {
      if (!resultBody || !resultCard) return;
      const ownerLbl = resultCard.getAttribute('data-owner-label') || 'Nama Pemilik';
      const dueLbl = resultCard.getAttribute('data-due-label') || 'Masa Berlaku Pajak';
      const stnkDueLbl = resultCard.getAttribute('data-stnk-due-label') || 'Masa Berlaku STNK';
      const breakdownTitle = resultCard.getAttribute('data-breakdown-title') || 'Rincian Tagihan Pajak';
      const totalLbl = resultCard.getAttribute('data-total-label') || 'Total Estimasi Tagihan';
      const notFoundTitle = resultCard.getAttribute('data-notfound-title') || 'Data Kendaraan Tidak Ditemukan';
      const notFoundDesc = resultCard.getAttribute('data-notfound-desc') || '';
      const simNotice = resultCard.getAttribute('data-sim-notice') || '';

      if (!resData || !resData.found) {
        resultBody.innerHTML = `
          <div class="tax-empty-state">
            <div class="tax-empty-icon" aria-hidden="true">
              <svg class="aui-lucide-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
            </div>
            <h3>${escHtml(notFoundTitle)}</h3>
            <p><strong>${escHtml(resData?.plateDisplay || '')}</strong>: ${escHtml(notFoundDesc)}</p>
          </div>
        `;
        return;
      }

      const simBannerHtml = resData.isSimulation && simNotice
        ? `<div class="tax-sim-banner">${escHtml(simNotice)}</div>`
        : '';
      const statusClass = resData.isLate ? 'status-closed' : 'status-open';
      const feeRowsHtml = (resData.items || []).map((item) => `
        <div class="tax-fee-row">
          <span class="tax-fee-label">${escHtml(item.label)}</span>
          <span class="tax-fee-amount num-tabular">${escHtml(item.amountFormatted)}</span>
        </div>
      `).join('');

      resultBody.innerHTML = `
        <div class="tax-result-panel">
          ${simBannerHtml}
          <div class="tax-result-head">
            <span class="tax-plate-badge num-tabular">${escHtml(resData.plateDisplay)}</span>
            <span class="status-pill ${statusClass}">
              <span class="status-dot" aria-hidden="true"></span>
              <span>${escHtml(resData.taxStatus || 'AKTIF')}</span>
            </span>
          </div>

          <div class="tax-owner-grid">
            <div class="tax-info-box">
              <span class="tax-info-label">${escHtml(ownerLbl)}</span>
              <strong class="tax-info-value">${escHtml(resData.ownerName || '-')}</strong>
            </div>
            <div class="tax-info-box">
              <span class="tax-info-label">${escHtml(dueLbl)}</span>
              <strong class="tax-info-value num-tabular">${escHtml(resData.dueDate || '-')}</strong>
            </div>
            <div class="tax-info-box">
              <span class="tax-info-label">${escHtml(stnkDueLbl)}</span>
              <strong class="tax-info-value num-tabular">${escHtml(resData.stnkDueDate || '-')}</strong>
            </div>
          </div>

          <h3 class="tax-breakdown-title">${escHtml(breakdownTitle)}</h3>
          <div class="tax-fee-list">
            ${feeRowsHtml}
          </div>

          <div class="tax-total-row">
            <span class="tax-total-label">${escHtml(totalLbl)}</span>
            <strong class="tax-total-value num-tabular">${escHtml(resData.totalFormatted || 'Rp 0')}</strong>
          </div>
          <p class="tax-checked-meta num-tabular">Diperiksa pada ${escHtml(resData.checkedAtWita || '')}</p>
        </div>
      `;
    }

    taxForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      setTaxError('');

      const prefix = (prefixInput?.value || 'DN').trim().toUpperCase();
      const number = (numberInput?.value || '').trim();
      const suffix = (suffixInput?.value || '').trim().toUpperCase();
      const captchaCode = (captchaInput?.value || '').trim().toUpperCase();

      if (!/^[A-Z]{1,2}$/.test(prefix) || !/^\d{1,4}$/.test(number)) {
        setTaxError('Mohon isi Nomor Polisi kendaraan dengan benar (contoh: DN 1234 XX).');
        if (numberInput) numberInput.focus();
        return;
      }
      if (!currentCaptchaId || captchaCode.length < 5) {
        setTaxError('Mohon ketik 5 karakter kode CAPTCHA pada gambar.');
        if (captchaInput) captchaInput.focus();
        return;
      }

      const origHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Memeriksa tagihan...';
      }

      try {
        const res = await fetch('/api/public/tax-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prefix,
            number,
            suffix,
            captchaId: currentCaptchaId,
            captchaCode,
            sessionId
          })
        });
        const data = await res.json();
        if (!res.ok) {
          setTaxError(data.error || 'Gagal memeriksa tagihan pajak kendaraan.');
          if (data.refreshCaptcha) {
            await loadTaxCaptcha(true);
            if (captchaInput) captchaInput.focus();
          }
          return;
        }
        renderTaxResult(data.result);
        await loadTaxCaptcha(true);
      } catch {
        setTaxError('Terjadi gangguan jaringan. Silakan coba beberapa saat lagi.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origHtml;
        }
      }
    });
  }

  window.addEventListener('pagehide', () => {
    const durationMs = Math.round(performance.now() - pageStart);
    trackEvent({ type: 'session_end', durationMs });
  });
})();

