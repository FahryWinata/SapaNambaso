'use strict';

const { buildGoogleMapsDirectionsUrl } = require('./seed');
const { buildThemeCss } = require('../public/theme-utils');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(url, fallback = '#') {
  const str = String(url || '').trim();
  if (!str) return fallback;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(str)) {
    return str;
  }
  return fallback;
}

function formatIndonesianDate(isoString) {
  if (!isoString) return 'Belum tercatat';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date);
}

function getWitaStatus(hoursConfig, nowDate = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(nowDate);

  const map = {};
  for (const p of parts) map[p.type] = p.value;

  const isoDate = `${map.year}-${map.month}-${map.day}`;
  const currentTime = `${map.hour}:${map.minute}`;
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayIndex = weekdayMap[map.weekday] ?? 1;

  const exception = (hoursConfig.exceptions || []).find((ex) => ex.date === isoDate);
  if (exception) {
    if (exception.status === 'closed') {
      return {
        isOpen: false,
        statusLabel: 'Tutup',
        reason: `${exception.title} (${exception.note || 'Hari libur'})`,
        currentTimeWita: `${currentTime} WITA`,
        isoDate
      };
    }
    const open = exception.openTime || '08:00';
    const close = exception.closeTime || '12:00';
    const isOpen = currentTime >= open && currentTime < close;
    return {
      isOpen,
      statusLabel: isOpen ? 'Buka' : 'Tutup',
      reason: `${exception.title}: ${open.replace(':', '.')} s.d. ${close.replace(':', '.')} WITA`,
      currentTimeWita: `${currentTime} WITA`,
      isoDate
    };
  }

  const todayRule = (hoursConfig.weekly || []).find((d) => d.dayIndex === dayIndex);
  if (!todayRule || !todayRule.isOpen) {
    return {
      isOpen: false,
      statusLabel: 'Tutup',
      reason: 'Hari Minggu loket tidak beroperasi',
      currentTimeWita: `${currentTime} WITA`,
      isoDate
    };
  }

  const isOpen = currentTime >= todayRule.openTime && currentTime < todayRule.closeTime;
  return {
    isOpen,
    statusLabel: isOpen ? 'Buka' : 'Tutup',
    reason: isOpen
      ? `Loket beroperasi hingga pukul ${todayRule.closeTime.replace(':', '.')} WITA`
      : `Jadwal hari ini: ${todayRule.displayText}`,
    currentTimeWita: `${currentTime} WITA`,
    isoDate
  };
}

function getMediaById(mediaList, id, fallback) {
  return (mediaList || []).find((m) => m.id === id) || fallback || {
    url: '/assets/placeholders/foto-lokasi.svg',
    alt: 'Penampung gambar resmi Samsat Palu',
    width: 480,
    height: 300
  };
}

function formatShortDateId(isoDate) {
  if (!isoDate) return '';
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return String(isoDate);
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(dt);
}

function renderAnnouncementsCarouselSection(announcements, mediaList, todayIso, sectionTitle) {
  const active = (announcements || []).filter((item) => {
    if (!item.enabled) return false;
    if (item.startDate && todayIso < item.startDate) return false;
    if (item.endDate && todayIso > item.endDate) return false;
    return true;
  });
  if (active.length === 0) return '';

  const fallbackMedia = getMediaById(mediaList, 'media-hero-kantor');
  const slidesHtml = active.map((item, idx) => {
    const img = getMediaById(mediaList, item.imageId, fallbackMedia);
    const hasDates = item.startDate || item.endDate;
    const dateRange = hasDates
      ? [formatShortDateId(item.startDate), formatShortDateId(item.endDate)].filter(Boolean).join(' s.d. ')
      : '';
    const ctaHref = safeUrl(item.ctaUrl, '');
    const isExternal = /^https?:\/\//i.test(ctaHref);
    const ctaHtml = item.ctaLabel && ctaHref
      ? `<a href="${escapeHtml(ctaHref)}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''} class="btn btn-primary btn-sm announcement-cta">${escapeHtml(item.ctaLabel)}</a>`
      : '';
    const isContain = item.imageFit === 'contain';

    return `
      <article class="announcement-slide" data-carousel-slide="${idx}" aria-hidden="${idx === 0 ? 'false' : 'true'}">
        <div class="announcement-slide-media ${isContain ? 'is-contain' : ''}">
          <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || item.title)}" width="${Number(img.width) || 640}" height="${Number(img.height) || 400}" loading="${idx === 0 ? 'eager' : 'lazy'}" decoding="async">
        </div>
        <div class="announcement-slide-body">
          <div class="announcement-meta-row">
            <span class="announcement-category-pill">${escapeHtml(item.category || 'Pengumuman')}</span>
            ${dateRange ? `<span class="announcement-date-text num-tabular">${escapeHtml(dateRange)}</span>` : ''}
          </div>
          <h3>${escapeHtml(item.title || 'Informasi Layanan')}</h3>
          <p>${escapeHtml(item.message || '')}</p>
          ${ctaHtml ? `<div class="announcement-cta-row">${ctaHtml}</div>` : ''}
        </div>
      </article>
    `;
  }).join('');

  const multiSlide = active.length > 1;
  const dotsHtml = multiSlide ? `
    <div class="announcement-controls-bar">
      <div class="announcement-dots" role="tablist" aria-label="Pilih slide pengumuman">
        ${active.map((item, idx) => `
          <button type="button" class="announcement-dot${idx === 0 ? ' is-active' : ''}" data-carousel-dot="${idx}" aria-label="Slide ${idx + 1}: ${escapeHtml(item.title || 'Pengumuman')}" aria-selected="${idx === 0 ? 'true' : 'false'}"></button>
        `).join('')}
      </div>
      <div class="announcement-nav-btns">
        <button type="button" class="announcement-carousel-btn" data-carousel-prev aria-label="Slide pengumuman sebelumnya">
          <svg class="aui-lucide-icon" data-aui-icon="chevron-left" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <button type="button" class="announcement-carousel-btn" data-carousel-next aria-label="Slide pengumuman berikutnya">
          <svg class="aui-lucide-icon" data-aui-icon="chevron-right" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
    </div>
    <div class="announcement-progress" aria-hidden="true"><span class="announcement-progress-bar"></span></div>
  ` : '';

  return `
    <section id="pengumuman" class="announcements-section animate-ui-reveal" aria-labelledby="heading-pengumuman">
      <div class="container">
        <div class="ledger-header">
          <div class="ledger-title-group">
            <h2 id="heading-pengumuman">${escapeHtml(sectionTitle || 'Berita, Event, dan Pengumuman')}</h2>
          </div>
        </div>
        <div class="announcement-carousel" data-announcement-carousel data-slide-count="${active.length}" role="region" aria-roledescription="carousel" aria-label="${escapeHtml(sectionTitle || 'Berita, Event, dan Pengumuman')}">
          <div class="announcement-viewport">
            <div class="announcement-track" data-carousel-track>
              ${slidesHtml}
            </div>
          </div>
          ${dotsHtml}
        </div>
      </div>
    </section>
  `;
}

function renderPublicPage(db, options = {}) {
  const isPreview = Boolean(options.preview);
  const isTaxOnly = Boolean(options.taxOnly);
  const content = isPreview ? db.draftContent : db.publishedContent;
  const mediaList = db.media || [];
  const wita = getWitaStatus(content.hours || {});

  const siteLogo = getMediaById(mediaList, content.identity?.siteLogoId);
  const agencyLogo = getMediaById(mediaList, content.identity?.agencyLogoId);
  const sharePreviewMedia = getMediaById(mediaList, content.identity?.sharePreviewImageId || content.hero?.heroImageId);
  const heroMedia = getMediaById(mediaList, content.hero?.heroImageId);
  const orgMedia = getMediaById(mediaList, content.profile?.orgStructureImageId);
  const announcementsSectionHtml = renderAnnouncementsCarouselSection(
    content.announcements,
    mediaList,
    wita.isoDate,
    content.seo?.sectionTitles?.announcements || 'Berita, Event, dan Pengumuman'
  );

  const activeServices = (content.services || [])
    .filter((s) => s.active !== false)
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const sortedLocations = (content.locations || [])
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const primaryLocation = sortedLocations.find((l) => l.isPrimary) || sortedLocations[0];
  const branchLocations = sortedLocations.filter((l) => l !== primaryLocation);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'GovernmentOrganization',
    name: content.identity?.siteName || 'SAPA NAMBASO',
    alternateName: content.identity?.siteFullName || '',
    description: content.seo?.metaDescription || '',
    email: content.contacts?.email || '',
    telephone: content.contacts?.phoneNumber || '',
    address: primaryLocation ? {
      '@type': 'PostalAddress',
      streetAddress: primaryLocation.address,
      addressLocality: 'Kota Palu',
      addressRegion: 'Sulawesi Tengah',
      addressCountry: 'ID'
    } : undefined
  };

  const taxCheck = content.taxCheck || {};
  const isIntegratedTax = (taxCheck.mode || 'section') !== 'redirect';
  const taxUrl = safeUrl(taxCheck.targetUrl, 'https://bapenda.sultengprov.go.id/pkbv2');
  const taxLabel = escapeHtml(taxCheck.buttonLabel || 'Cek Pajak Kendaraan');
  const taxNavLabel = escapeHtml(taxCheck.navLabel || 'Cek Pajak');
  const taxGuideItems = (Array.isArray(taxCheck.guideItems) && taxCheck.guideItems.length
    ? taxCheck.guideItems
    : [
        'Input nomor polisi tanpa tanda baca atau spasi.',
        'Ketik kode keamanan CAPTCHA sesuai karakter pada gambar.',
        'Data yang tampil mengacu pada basis data resmi SAMSAT Sulawesi Tengah.'
      ]).map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  const headerTaxCtaHtml = isIntegratedTax
    ? `<a href="#cek-pajak" class="btn btn-accent nav-tax-cta" data-focus-tax="1">${taxLabel}</a>`
    : `<a href="${escapeHtml(taxUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-accent nav-tax-cta" data-track-action="cek_pajak">${taxLabel}</a>`;

  const heroTaxCtaHtml = isIntegratedTax
    ? `<a href="#cek-pajak" class="btn btn-hero-primary btn-lg" data-focus-tax="1">${escapeHtml(content.hero?.primaryCtaLabel || taxLabel)}</a>`
    : `<a href="${escapeHtml(taxUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-hero-primary btn-lg" data-track-action="cek_pajak">${escapeHtml(content.hero?.primaryCtaLabel || taxLabel)}</a>`;

  const taxCheckSectionHtml = (isIntegratedTax || isTaxOnly) ? `
    <section id="cek-pajak" class="tax-check-section animate-ui-reveal" aria-labelledby="heading-cek-pajak">
      <div class="container">
        <div class="ledger-header">
          <div class="ledger-title-group">
            <h2 id="heading-cek-pajak">${escapeHtml(taxCheck.sectionTitle || 'Cek Pajak Kendaraan Bermotor')}</h2>
            <p class="ledger-subtitle">${escapeHtml(taxCheck.sectionSubtitle || '')}</p>
          </div>
          <div class="tax-header-actions">
            <button type="button" id="install-tax-app-btn" class="btn btn-secondary tax-install-btn">
              <svg class="aui-lucide-icon" data-aui-icon="download" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>${escapeHtml(taxCheck.installAppLabel || 'Pasang Aplikasi Cek Pajak')}</span>
            </button>
          </div>
        </div>

        <div class="tax-check-grid">
          <div class="tax-left-stack">
            <article class="tax-form-card">
              <div class="tax-card-head">
                <span class="tax-head-icon" aria-hidden="true">
                  <svg class="aui-lucide-icon" data-aui-icon="search" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                </span>
                <h3>${escapeHtml(taxCheck.formTitle || 'Cari Informasi Pajak')}</h3>
              </div>

              <form id="tax-check-form" novalidate>
                <div class="form-group">
                  <label for="tax-plate-number" class="tax-field-label">${escapeHtml(taxCheck.plateLabel || 'NOMOR POLISI (PLAT NOMOR)')} <span class="required-star">*</span></label>
                  <div class="tax-plate-inputs">
                    <input type="text" id="tax-plate-prefix" name="prefix" class="tax-plate-box tax-plate-prefix" value="${escapeHtml(taxCheck.platePrefixDefault || 'DN')}" maxlength="2" autocomplete="off" spellcheck="false" aria-label="Kode wilayah plat nomor" required>
                    <input type="text" id="tax-plate-number" name="number" class="tax-plate-box tax-plate-number num-tabular" inputmode="numeric" maxlength="4" placeholder="${escapeHtml(taxCheck.plateNumberPlaceholder || '1234')}" autocomplete="off" aria-label="Angka nomor polisi" required>
                    <input type="text" id="tax-plate-suffix" name="suffix" class="tax-plate-box tax-plate-suffix" maxlength="3" placeholder="${escapeHtml(taxCheck.plateSuffixPlaceholder || 'XX')}" autocomplete="off" spellcheck="false" aria-label="Huruf seri belakang plat nomor">
                  </div>
                </div>

                <div class="tax-captcha-card">
                  <label for="tax-captcha-input" class="tax-field-label">${escapeHtml(taxCheck.captchaLabel || 'VERIFIKASI KEAMANAN (CAPTCHA)')} <span class="required-star">*</span></label>
                  <div class="tax-captcha-visual-row">
                    <div class="tax-captcha-img-wrap">
                      <img id="tax-captcha-img" alt="Gambar kode keamanan CAPTCHA" width="200" height="56">
                    </div>
                    <button type="button" id="tax-captcha-refresh" class="btn btn-secondary tax-captcha-refresh-btn" aria-label="${escapeHtml(taxCheck.captchaRefreshLabel || 'Ganti kode keamanan')}" title="${escapeHtml(taxCheck.captchaRefreshLabel || 'Ganti kode keamanan')}">
                      <svg class="aui-lucide-icon" data-aui-icon="rotate-cw" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
                    </button>
                  </div>
                  <input type="text" id="tax-captcha-input" name="captchaCode" maxlength="5" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(taxCheck.captchaPlaceholder || 'Ketik 5 karakter kode')}" required>
                </div>

                <div id="tax-form-error" class="tax-form-error" role="alert" hidden></div>

                <button type="submit" id="tax-submit-btn" class="btn tax-submit-btn">
                  <svg class="aui-lucide-icon" data-aui-icon="chevron-right" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                  <span>${escapeHtml(taxCheck.submitLabel || 'PERIKSA TAGIHAN')}</span>
                </button>
              </form>
            </article>

            <aside class="tax-guide-card" aria-label="${escapeHtml(taxCheck.guideTitle || 'Petunjuk Penggunaan')}">
              <h3>${escapeHtml(taxCheck.guideTitle || 'Petunjuk Penggunaan')}</h3>
              <ul class="tax-guide-list">
                ${taxGuideItems}
              </ul>
            </aside>
          </div>

          <article id="tax-result-card" class="tax-result-card" aria-live="polite"
            data-owner-label="${escapeHtml(taxCheck.ownerLabel || 'Nama Pemilik')}"
            data-due-label="${escapeHtml(taxCheck.dueDateLabel || 'Masa Berlaku Pajak')}"
            data-stnk-due-label="${escapeHtml(taxCheck.stnkDueDateLabel || 'Masa Berlaku STNK')}"
            data-breakdown-title="${escapeHtml(taxCheck.breakdownTitle || 'Rincian Tagihan Pajak')}"
            data-total-label="${escapeHtml(taxCheck.totalLabel || 'Total Estimasi Tagihan')}"
            data-notfound-title="${escapeHtml(taxCheck.notFoundTitle || 'Data Kendaraan Tidak Ditemukan')}"
            data-notfound-desc="${escapeHtml(taxCheck.notFoundDescription || '')}"
            data-sim-notice="${escapeHtml(taxCheck.simulationNotice || '')}"
            data-empty-title="${escapeHtml(taxCheck.emptyTitle || 'Pencarian Pajak')}"
            data-empty-desc="${escapeHtml(taxCheck.emptyDescription || '')}">
            <div id="tax-result-body" class="tax-result-body">
              <div class="tax-empty-state">
                <div class="tax-empty-icon" aria-hidden="true">
                  <svg class="aui-lucide-icon" data-aui-icon="file-text" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                </div>
                <h3>${escapeHtml(taxCheck.emptyTitle || 'Pencarian Pajak')}</h3>
                <p>${escapeHtml(taxCheck.emptyDescription || '')}</p>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  ` : '';

  const previewBanner = isPreview ? `
    <div class="preview-banner" role="region" aria-label="Mode pratinjau draf">
      <div class="container preview-banner-inner">
        <p><strong>Mode Pratinjau Draf:</strong> Anda sedang melihat perubahan yang belum diterbitkan ke publik.</p>
        <a href="/admin" class="btn btn-secondary btn-sm">Kembali ke Panel Admin</a>
      </div>
    </div>
  ` : '';

  const weeklyList = content.hours?.weekly || [];
  const weekdayRows = weeklyList.filter((d) => d.dayIndex >= 1 && d.dayIndex <= 5 && d.isOpen);
  const satRow = weeklyList.find((d) => d.dayIndex === 6);
  const sunRow = weeklyList.find((d) => d.dayIndex === 0);

  const weekdayTimeText = weekdayRows.length
    ? `${(weekdayRows[0].openTime || '08:00').replace(':', '.')} - ${(weekdayRows[0].closeTime || '15:00').replace(':', '.')}`
    : '08.00 - 15.00';
  const satTimeText = satRow && satRow.isOpen
    ? `${(satRow.openTime || '08:00').replace(':', '.')} - ${(satRow.closeTime || '12:00').replace(':', '.')}`
    : 'Tutup';
  const sunStatusText = sunRow && sunRow.isOpen
    ? `${(sunRow.openTime || '08:00').replace(':', '.')} - ${(sunRow.closeTime || '12:00').replace(':', '.')}`
    : 'Tutup';

  const hoursTitleClean = String(content.seo?.sectionTitles?.hours || 'Jam Layanan').replace(/\s+WITA\b/gi, '').trim() || 'Jam Layanan';

  const todayIndonesianDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date());

  const exceptionItems = (content.hours?.exceptions || []).map((ex) => `
    <li>
      <strong>${escapeHtml(ex.date)}:</strong> ${escapeHtml(ex.title)} (${ex.status === 'closed' ? 'Tutup' : `${escapeHtml(ex.openTime)} s.d. ${escapeHtml(ex.closeTime)}`})${ex.note ? `, ${escapeHtml(ex.note)}` : ''}
    </li>
  `).join('');

  const servicesHtml = activeServices.map((svc, idx) => {
    const numberTag = String(idx + 1).padStart(2, '0');
    const feeRows = (svc.pnbpFees || []).map((fee) => `
      <tr>
        <td>${escapeHtml(fee.item)}</td>
        <td class="num-tabular"><strong>${escapeHtml(fee.amount)}</strong></td>
        <td>${escapeHtml(fee.note || '')}</td>
      </tr>
    `).join('');
    const reqItems = (svc.requirements || []).map((req) => `
      <li>${escapeHtml(req)}</li>
    `).join('');
    const searchTokens = `${svc.name} ${svc.summary} ${(svc.requirements || []).join(' ')}`.toLowerCase();

    return `
      <article class="service-ledger-item" data-service-id="${escapeHtml(svc.id)}" data-service-name="${escapeHtml(svc.name)}" data-search="${escapeHtml(searchTokens)}">
        <details class="service-details" data-service-track="${escapeHtml(svc.id)}">
          <summary class="service-summary">
            <span class="service-num num-tabular" aria-hidden="true">${numberTag}</span>
            <span class="service-heading-wrap">
              <span class="service-name">${escapeHtml(svc.name)}</span>
              <span class="service-brief">${escapeHtml(svc.summary)}</span>
            </span>
            <span class="service-toggle-icon" aria-hidden="true">
              <svg class="aui-lucide-icon" data-aui-icon="chevron-down" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </span>
          </summary>
          <div class="service-body">
            <div class="service-columns">
              <div class="service-panel">
                <h3>Rincian Biaya (PNBP dan Pajak)</h3>
                <div class="table-scroll">
                  <table class="ledger-table">
                    <thead>
                      <tr>
                        <th scope="col">Komponen</th>
                        <th scope="col">Biaya</th>
                        <th scope="col">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${feeRows || '<tr><td colspan="3">[DATA RESMI DIISI PETUGAS]</td></tr>'}
                    </tbody>
                  </table>
                </div>
              </div>
              <div class="service-panel">
                <h3>Dokumen Persyaratan</h3>
                <ul class="req-list">
                  ${reqItems || '<li>[DATA RESMI DIISI PETUGAS]</li>'}
                </ul>
              </div>
            </div>
          </div>
        </details>
      </article>
    `;
  }).join('');

  const primaryLocHtml = primaryLocation ? (() => {
    const img = getMediaById(mediaList, primaryLocation.imageId);
    const mapHref = safeUrl(primaryLocation.mapUrl || buildGoogleMapsDirectionsUrl(primaryLocation.name, primaryLocation.address));
    return `
      <article class="location-primary-card">
        <div class="location-primary-media">
          <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt)}" width="${Number(img.width) || 640}" height="${Number(img.height) || 420}" loading="lazy" decoding="async">
        </div>
        <div class="location-primary-body">
          <span class="location-role-label">Kantor Induk</span>
          <h3>${escapeHtml(primaryLocation.name)}</h3>
          <p class="location-address">${escapeHtml(primaryLocation.address)}</p>
          <dl class="location-meta-list">
            <div>
              <dt>Layanan tersedia</dt>
              <dd>${escapeHtml(primaryLocation.serviceScope || 'Semua layanan Samsat Palu')}</dd>
            </div>
            <div>
              <dt>Jam operasional</dt>
              <dd>${escapeHtml(primaryLocation.hoursNote || '')}</dd>
            </div>
          </dl>
          <div class="location-actions">
            <a href="${escapeHtml(mapHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" data-track-action="directions" data-location-id="${escapeHtml(primaryLocation.id)}" data-location-name="${escapeHtml(primaryLocation.name)}">Petunjuk Arah Peta</a>
            ${branchLocations.length ? `<button type="button" id="open-branches-btn" class="btn btn-secondary">Lihat Semua Gerai Layanan</button>` : ''}
          </div>
        </div>
      </article>
    `;
  })() : '';

  const branchCardsHtml = branchLocations.map((loc) => {
    const img = getMediaById(mediaList, loc.imageId);
    const mapHref = safeUrl(loc.mapUrl || buildGoogleMapsDirectionsUrl(loc.name, loc.address));
    return `
      <article class="location-card">
        <div class="location-card-media">
          <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt)}" width="${Number(img.width) || 480}" height="${Number(img.height) || 300}" loading="lazy" decoding="async">
        </div>
        <div class="location-card-body">
          <h3>${escapeHtml(loc.name)}</h3>
          <p class="location-address">${escapeHtml(loc.address)}</p>
          <p class="location-scope"><strong>Layanan:</strong> ${escapeHtml(loc.serviceScope || 'Pengesahan Pajak Tahunan')}</p>
          <p class="location-hours"><strong>Jam:</strong> ${escapeHtml(loc.hoursNote || '')}</p>
          <div class="location-actions">
            <a href="${escapeHtml(mapHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" data-track-action="directions" data-location-id="${escapeHtml(loc.id)}" data-location-name="${escapeHtml(loc.name)}">Petunjuk Arah</a>
          </div>
        </div>
      </article>
    `;
  }).join('');

  const orgRolesList = content.profile?.orgRoles || [];
  const officialCardsHtml = orgRolesList.map((r, idx) => {
    const photo = getMediaById(mediaList, r.photoId || 'media-foto-pejabat');
    const holderDisplay = r.holder || '[DATA NAMA PEJABAT DIISI PETUGAS]';
    const roleDisplay = r.role || 'Pejabat Struktural';
    const taglineDisplay = r.tagline || `Mengenal Lebih Dekat ${roleDisplay}`;
    return `
      <article class="official-card" data-official-card="${idx}" tabindex="0" role="button" aria-label="Lihat profil ${escapeHtml(holderDisplay)}">
        <div class="official-card-photo">
          <img src="${escapeHtml(photo.url)}" alt="Foto ${escapeHtml(holderDisplay)}" width="${Number(photo.width) || 320}" height="${Number(photo.height) || 400}" loading="lazy" decoding="async">
        </div>
        <div class="official-card-body">
          <span class="official-role-badge">${escapeHtml(roleDisplay)}</span>
          <h4 class="official-holder-name">${escapeHtml(holderDisplay)}</h4>
          <p class="official-tagline">${escapeHtml(taglineDisplay)}</p>
        </div>
      </article>
    `;
  }).join('');

  const officialPanelsHtml = orgRolesList.map((r, idx) => {
    const photo = getMediaById(mediaList, r.photoId || 'media-foto-pejabat');
    const holderDisplay = r.holder || '[DATA NAMA PEJABAT DIISI PETUGAS]';
    const roleDisplay = r.role || 'Pejabat Struktural';
    const taglineDisplay = r.tagline || `Mengenal Lebih Dekat ${roleDisplay}`;
    const singleDescription = r.bio || r.initiatives || r.philosophy || 'Informasi profil pejabat sedang diperbarui oleh petugas.';

    return `
      <div class="pejabat-showcase-panel" data-official-panel="${idx}" hidden>
        <div class="pejabat-showcase-header">
          <p class="pejabat-showcase-role">${escapeHtml(roleDisplay)}</p>
          <div class="pejabat-divider" aria-hidden="true"><span></span></div>
        </div>
        <div class="pejabat-showcase-grid">
          <div class="pejabat-showcase-photo">
            <img src="${escapeHtml(photo.url)}" alt="Foto resmi ${escapeHtml(holderDisplay)}" width="${Number(photo.width) || 320}" height="${Number(photo.height) || 400}" loading="lazy" decoding="async">
          </div>
          <div class="pejabat-showcase-content">
            <h3 class="pejabat-showcase-name">${escapeHtml(holderDisplay)}</h3>
            <p class="pejabat-showcase-subtitle">${escapeHtml(taglineDisplay)}</p>
            <div class="pejabat-description-box">
              <p>${escapeHtml(singleDescription)}</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const faqHtml = (content.faq || []).map((item) => `
    <details class="faq-item">
      <summary>
        <span>${escapeHtml(item.question)}</span>
        <span class="faq-chevron" aria-hidden="true">
          <svg class="aui-lucide-icon" data-aui-icon="chevron-down" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </span>
      </summary>
      <div class="faq-answer">
        <p>${escapeHtml(item.answer)}</p>
      </div>
    </details>
  `).join('');

  const partnersHtml = (content.partners || []).map((partner) => {
    const logo = getMediaById(mediaList, partner.logoId);
    return `
      <a href="${escapeHtml(safeUrl(partner.url))}" target="_blank" rel="noopener noreferrer" class="partner-item" data-track-action="partner_link" data-action-label="${escapeHtml(partner.name)}">
        <img src="${escapeHtml(logo.url)}" alt="${escapeHtml(logo.alt)}" width="${Number(logo.width) || 180}" height="${Number(logo.height) || 48}" loading="lazy" decoding="async">
        <span class="partner-text">
          <strong>${escapeHtml(partner.name)}</strong>
          <span>${escapeHtml(partner.description)}</span>
        </span>
      </a>
    `;
  }).join('');

  const splashEnabled = Boolean(content.identity?.splashEnabled);
  const splashShowText = content.identity?.splashShowText !== false;
  const splashMedia = getMediaById(mediaList, content.identity?.splashImageId || content.identity?.siteLogoId);
  const splashTitle = content.identity?.splashTitle || 'Selamat Datang di SAPA NAMBASO';
  const splashSubtitle = content.identity?.splashSubtitle || '';
  const splashHtml = splashEnabled ? `
  <div id="sapa-splash" class="sapa-splash" role="status" aria-live="polite" data-duration="3000">
    <div class="sapa-splash-inner">
      <div class="sapa-splash-media">
        <img src="${escapeHtml(splashMedia.url)}" alt="${escapeHtml(splashMedia.alt || splashTitle)}" decoding="async">
      </div>
      ${splashShowText ? `
        <div class="sapa-splash-copy">
          <strong class="sapa-splash-title">${escapeHtml(splashTitle)}</strong>
          ${splashSubtitle ? `<span class="sapa-splash-subtitle">${escapeHtml(splashSubtitle)}</span>` : ''}
        </div>
      ` : ''}
    </div>
  </div>` : '';

  const pwaHeadMetaHtml = `
  <link rel="manifest" href="/manifest-cek-pajak.webmanifest">
  <meta name="theme-color" content="${escapeHtml(content.identity?.themeColor || '#0C3D7D')}">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="${escapeHtml(taxCheck.appShortName || 'Cek Pajak')}">
  <link rel="apple-touch-icon" href="/assets/pwa/cek-pajak-192.png">`;

  const taxInstallDialogHtml = `
  <dialog id="tax-install-dialog" class="civic-dialog glass-dialog" aria-labelledby="tax-install-dialog-title">
    <button type="button" class="glass-close-btn" data-close-dialog="tax-install-dialog" aria-label="Tutup panduan pasang aplikasi">
      <svg class="aui-lucide-icon" data-aui-icon="x" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
    <div class="dialog-header glass-dialog-header">
      <h2 id="tax-install-dialog-title">${escapeHtml(taxCheck.installDialogTitle || 'Pasang Aplikasi Cek Pajak')}</h2>
    </div>
    <div class="dialog-body glass-dialog-body">
      <p>${escapeHtml(taxCheck.installDialogBody || '')}</p>
      ${!isTaxOnly ? `<div style="margin-top:1rem"><a href="/cek-pajak" class="btn btn-accent">${escapeHtml(taxCheck.standaloneOpenAppLabel || 'Buka Tampilan Aplikasi Cek Pajak')}</a></div>` : ''}
    </div>
  </dialog>`;

  const customThemeStyleHtml = (() => {
    const customCss = buildThemeCss(content.identity?.themeColor, content.identity?.themeStyle, content.identity?.themeSecondaryColor);
    return customCss ? `\n  <style id="sapa-custom-theme">\n${customCss}\n  </style>` : '';
  })();

  if (isTaxOnly) {
    return `<!doctype html>
<html lang="id" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(taxCheck.appName || 'Cek Pajak Kendaraan SAPA NAMBASO')}</title>
  <meta name="description" content="${escapeHtml(taxCheck.sectionSubtitle || content.seo?.metaDescription || '')}">
  <link rel="icon" href="${escapeHtml(safeUrl(content.identity?.faviconUrl || siteLogo.url))}">${pwaHeadMetaHtml}
  <link rel="stylesheet" href="/styles.css?v=20261227f">${customThemeStyleHtml}
</head>
<body class="tax-standalone-body" data-tax-standalone="1">
  <a href="#konten-utama" class="skip-link">Langsung ke pencarian pajak</a>
  ${previewBanner}

  <header class="site-header tax-standalone-header">
    <div class="container header-inner">
      <div class="brand-lockup">
        <a href="/cek-pajak" class="brand-link" aria-label="${escapeHtml(taxCheck.appName || 'Cek Pajak Kendaraan SAPA NAMBASO')}">
          <img src="${escapeHtml(siteLogo.url)}" alt="${escapeHtml(siteLogo.alt)}" width="${Number(siteLogo.width) || 180}" height="${Number(siteLogo.height) || 48}" class="brand-logo">
          <span class="brand-site-name">${escapeHtml(content.identity?.siteName || 'SAPA NAMBASO')}</span>
        </a>
      </div>
    </div>
  </header>

  <main id="konten-utama" tabindex="-1" class="tax-standalone-main">
    ${taxCheckSectionHtml}
  </main>

  <footer class="tax-standalone-footer">
    <div class="container">
      <p>${escapeHtml(content.identity?.agencyName || 'UPTB Pendapatan Daerah Wilayah I Palu')}</p>
    </div>
  </footer>

  ${taxInstallDialogHtml}
  <ol id="public-toast-stack" class="public-toast-stack" aria-live="polite" aria-label="Notifikasi status pengiriman"></ol>
  <div id="polite-announcer" class="sr-only" aria-live="polite" aria-atomic="true"></div>
  <script src="/app.js?v=20261227e" defer></script>
</body>
</html>`;
  }

  return `<!doctype html>
<html lang="id" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(content.seo?.pageTitle || 'SAPA NAMBASO | Layanan Samsat Palu')}</title>
  <meta name="description" content="${escapeHtml(content.seo?.metaDescription || '')}">
  <meta property="og:title" content="${escapeHtml(content.seo?.pageTitle || 'SAPA NAMBASO')}">
  <meta property="og:description" content="${escapeHtml(content.seo?.metaDescription || '')}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${escapeHtml(safeUrl(sharePreviewMedia.url))}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${escapeHtml(safeUrl(sharePreviewMedia.url))}">
  <link rel="icon" href="${escapeHtml(safeUrl(content.identity?.faviconUrl || siteLogo.url))}">${pwaHeadMetaHtml}
  <link rel="stylesheet" href="/styles.css?v=20261227f">${customThemeStyleHtml}
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  ${splashHtml}
  <a href="#konten-utama" class="skip-link">Langsung ke konten utama</a>
  ${previewBanner}

  <header class="site-header">
    <div class="container header-inner">
      <div class="brand-lockup">
        <a href="#beranda" class="brand-link" aria-label="Beranda ${escapeHtml(content.identity?.siteName || 'SAPA NAMBASO')}">
          <img src="${escapeHtml(siteLogo.url)}" alt="${escapeHtml(siteLogo.alt)}" width="${Number(siteLogo.width) || 180}" height="${Number(siteLogo.height) || 48}" class="brand-logo">
          <span class="brand-site-name">${escapeHtml(content.identity?.siteName || 'SAPA NAMBASO')}</span>
        </a>
      </div>

      <nav class="desktop-nav" aria-label="Navigasi utama">
        ${isIntegratedTax ? `<a href="#cek-pajak">${taxNavLabel}</a>` : ''}
        ${announcementsSectionHtml ? '<a href="#pengumuman">Pengumuman</a>' : ''}
        <a href="#profil">Profil</a>
        <a href="#layanan">Layanan</a>
        <a href="#jam-layanan">Jam Layanan</a>
        <a href="#lokasi">Lokasi</a>
      </nav>

      <div class="header-actions">
        ${headerTaxCtaHtml}
        <button type="button" id="mobile-menu-btn" class="btn btn-secondary mobile-menu-toggle" aria-expanded="false" aria-controls="mobile-nav-drawer">Menu</button>
      </div>
    </div>

    <div id="mobile-nav-drawer" class="mobile-nav-drawer" hidden>
      <nav aria-label="Navigasi ponsel">
        ${isIntegratedTax ? `<a href="#cek-pajak">${taxNavLabel}</a>` : ''}
        ${announcementsSectionHtml ? '<a href="#pengumuman">Berita &amp; Pengumuman</a>' : ''}
        <a href="#profil">Profil Instansi</a>
        <a href="#layanan">Jenis Layanan</a>
        <a href="#jam-layanan">Jam Layanan</a>
        <a href="#lokasi">Lokasi Kantor</a>
        <a href="#faq">Pertanyaan Umum</a>
      </nav>
    </div>
  </header>

  <main id="konten-utama" tabindex="-1">
    <section id="beranda" class="hero-section">
      <div class="container">
        <div class="hero-showcase">
          <div class="hero-grid">
            <div class="hero-copy">
              <h1>${escapeHtml(content.hero?.title || 'SAPA NAMBASO')}</h1>
              <p class="hero-full-name">${escapeHtml(content.identity?.siteFullName || '')}</p>
              <p class="hero-subtitle">${escapeHtml(content.hero?.subtitle || '')}</p>
              <div class="hero-cta-group">
                ${heroTaxCtaHtml}
                <a href="#lokasi" class="btn btn-hero-secondary btn-lg">${escapeHtml(content.hero?.secondaryLocationLabel || 'Lokasi Kantor')}</a>
                <a href="#kontak" class="btn btn-hero-secondary btn-lg">${escapeHtml(content.hero?.secondaryContactLabel || 'Hubungi Kami')}</a>
                <a href="#pengaduan" class="btn btn-hero-secondary btn-lg">Pengaduan &amp; Saran</a>
              </div>
            </div>
            <div class="hero-dashboard-card">
              <div class="hero-dashboard-top">
                <div class="hero-op-status">
                  <span class="status-badge ${wita.isOpen ? 'status-open' : 'status-closed'}">
                    <span class="status-symbol" aria-hidden="true">${wita.isOpen ? 'BUKA' : 'TUTUP'}</span>
                    <span>${wita.isOpen ? 'Loket beroperasi' : 'Loket tutup'}</span>
                  </span>
                  <span class="hero-op-time num-tabular">${escapeHtml(wita.currentTimeWita)}</span>
                </div>
                <div class="hero-op-office">
                  <span class="hero-op-office-name">${escapeHtml(primaryLocation ? primaryLocation.name : 'Kantor Induk Samsat Palu')}</span>
                  <a href="#jam-layanan" class="hero-op-link">Lihat jadwal</a>
                </div>
              </div>
              <figure class="hero-figure">
                <img src="${escapeHtml(heroMedia.url)}" alt="${escapeHtml(heroMedia.alt)}" width="${Number(heroMedia.width) || 640}" height="${Number(heroMedia.height) || 420}" fetchpriority="high" decoding="sync">
                <figcaption>${escapeHtml(content.hero?.heroCaption || '')}</figcaption>
              </figure>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${taxCheckSectionHtml}

    ${announcementsSectionHtml}

    <section id="jam-layanan" class="hours-section animate-ui-reveal" aria-labelledby="heading-jam">
      <div class="container">
        <div class="ledger-header">
          <div class="ledger-title-group">
            <h2 id="heading-jam">${escapeHtml(hoursTitleClean)}</h2>
          </div>
        </div>

        <div class="hours-compact-shell wita-status-bar" data-hours-config='${escapeHtml(JSON.stringify(content.hours || {}))}'>
          <div class="hours-compact-grid">
            <article class="hours-compact-card hours-live-card">
              <div class="hours-card-top">
                <span class="hours-eyebrow">JAM LAYANAN TERPADU</span>
                <span id="wita-status-badge" class="status-pill ${wita.isOpen ? 'status-open' : 'status-closed'}">
                  <span class="status-dot" aria-hidden="true"></span>
                  <span id="wita-status-text">${wita.isOpen ? 'Loket Buka' : 'Loket Tutup'}</span>
                </span>
              </div>
              <div class="hours-clock-row">
                <strong id="wita-clock-value" class="hours-clock-digits num-tabular">${escapeHtml(wita.currentTimeWita.replace(' WITA', ''))}:00</strong>
              </div>
              <p id="wita-date-value" class="hours-live-date">${escapeHtml(todayIndonesianDate)}</p>
              <p id="wita-status-reason" class="hours-sync-note">${escapeHtml(wita.reason)}</p>
            </article>

            <article class="hours-compact-card">
              <div class="hours-card-head">
                <span class="hours-day-icon" aria-hidden="true">
                  <svg class="aui-lucide-icon" data-aui-icon="calendar" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                </span>
                <h3>Senin - Jumat</h3>
              </div>
              <p class="hours-big-time num-tabular">${escapeHtml(weekdayTimeText)}</p>
              <p class="hours-sub-label">Layanan Penuh</p>
              <p class="hours-card-desc">Pelayanan loket pendaftaran, kasir Bank Sulteng, dan pengesahan STNK.</p>
            </article>

            <article class="hours-compact-card">
              <div class="hours-card-head">
                <span class="hours-day-icon" aria-hidden="true">
                  <svg class="aui-lucide-icon" data-aui-icon="calendar" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                </span>
                <h3>Sabtu</h3>
              </div>
              <p class="hours-big-time num-tabular">${escapeHtml(satTimeText)}</p>
              <p class="hours-sub-label">Setengah Hari</p>
              <p class="hours-card-desc">Fokus pembayaran pajak tahunan di Kantor Induk dan Samsat Drive Thru.</p>
            </article>

            <article class="hours-compact-card hours-closed-card">
              <div class="hours-card-head">
                <span class="hours-day-icon hours-day-icon-closed" aria-hidden="true">
                  <svg class="aui-lucide-icon" data-aui-icon="calendar" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                </span>
                <h3>Minggu &amp; Libur</h3>
              </div>
              <p class="hours-big-time hours-closed-text">${escapeHtml(sunStatusText)}</p>
              <p class="hours-sub-label">Hari Libur Nasional</p>
              <p class="hours-card-desc">${escapeHtml(content.hours?.holidayNote || 'Gunakan e-Samsat Digital Nasional / SIGNAL untuk transaksi di hari libur.')}</p>
            </article>
          </div>
          ${exceptionItems ? `<div class="hours-exception-strip"><strong>Pengecualian Jadwal Terdekat:</strong> <ul class="exception-list">${exceptionItems}</ul></div>` : ''}
        </div>
      </div>
    </section>

    <section id="layanan" class="services-section animate-ui-reveal" aria-labelledby="heading-layanan">
      <div class="container">
        <div class="ledger-header">
          <div class="ledger-title-group">
            <h2 id="heading-layanan">${escapeHtml(content.seo?.sectionTitles?.services || 'Jenis Layanan, Biaya PNBP, dan Persyaratan')}</h2>
          </div>
        </div>
        <p class="section-intro">Ketuk atau pilih nama layanan di bawah untuk membuka rincian tarif PNBP dan dokumen persyaratan yang perlu disiapkan sebelum ke loket.</p>

        <div id="services-list" class="services-ledger">
          ${servicesHtml}
        </div>
      </div>
    </section>

    <section id="profil" class="profile-section animate-ui-reveal" aria-labelledby="heading-profil">
      <div class="container">
        <div class="ledger-header">
          <div class="ledger-title-group">
            <h2 id="heading-profil">${escapeHtml(content.seo?.sectionTitles?.profile || content.profile?.sectionTitle || 'Profil UPTB Pendapatan Daerah Wilayah I Palu')}</h2>
          </div>
        </div>

        <div class="profile-cards-stack">
          <div class="profile-card profile-desc-card">
            <h3 class="profile-card-title text-center">${escapeHtml(content.profile?.aboutTitle || 'UPTB Pendapatan Daerah Wilayah I Palu')}</h3>
            <p class="profile-card-text text-center">${escapeHtml(content.profile?.aboutText || '')}</p>
          </div>

          <div class="profile-vm-grid">
            <div class="profile-card profile-vision-card">
              <h3 class="profile-card-title text-center">Visi</h3>
              <p class="profile-vision-text text-center">${escapeHtml(content.profile?.vision || '')}</p>
            </div>
            <div class="profile-card profile-mission-card">
              <h3 class="profile-card-title text-center">Misi</h3>
              <ol class="mission-list">
                ${(content.profile?.missions || []).map((m) => `<li>${escapeHtml(m)}</li>`).join('')}
              </ol>
            </div>
          </div>

          <div class="profile-card profile-org-card">
            <h3 class="profile-card-title text-center">${escapeHtml(content.profile?.orgStructureTitle || 'Struktur Organisasi')}</h3>
            <figure class="org-figure-centered">
              <img src="${escapeHtml(orgMedia.url)}" alt="${escapeHtml(orgMedia.alt)}" width="${Number(orgMedia.width) || 720}" height="${Number(orgMedia.height) || 400}" loading="lazy" decoding="async">
            </figure>
            <div class="profile-org-actions">
              <button type="button" id="open-pejabat-list-btn" class="btn btn-primary btn-block">Lihat Daftar Pejabat Struktural</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="lokasi" class="locations-section animate-ui-reveal" aria-labelledby="heading-lokasi">
      <div class="container">
        <div class="ledger-header">
          <div class="ledger-title-group">
            <h2 id="heading-lokasi">${escapeHtml(content.seo?.sectionTitles?.locations || 'Lokasi Kantor Induk dan Gerai Samsat Palu')}</h2>
          </div>
        </div>
        ${primaryLocHtml}
      </div>
    </section>

    <section id="kontak" class="contacts-section animate-ui-reveal" aria-labelledby="heading-kontak">
      <div class="container">
        <div class="contacts-header-split">
          <div class="contacts-title-col">
            <h2 id="heading-kontak">Saluran Komunikasi Resmi</h2>
          </div>
          <div class="contacts-desc-col">
            <p>Pilihan kanal komunikasi yang paling sesuai dengan kebutuhan administratif Anda. Respon cepat dilayani oleh petugas loket resmi.</p>
          </div>
        </div>

        <div class="contact-cards-grid">
          <article class="contact-compact-card">
            <div class="contact-card-top">
              <span class="contact-icon-box contact-icon-wa" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.07c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.93-4.37-.15-.19-1.18-1.57-1.18-3 0-1.43.75-2.13 1.01-2.42.27-.29.58-.36.77-.36.2 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.48-.15.17-.3.38-.43.51-.14.15-.29.31-.12.6.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.15.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.69-.17 1.37z"/></svg>
              </span>
              <span class="contact-pill contact-pill-green">Responsif</span>
            </div>
            <h3>WhatsApp Resmi</h3>
            <p class="contact-card-desc">Konsultasi persyaratan berkas, cek status mutasi, dan layanan aduan cepat.</p>
            <p class="contact-card-value num-tabular">${escapeHtml(content.contacts?.whatsappNumber || '')}</p>
            <a href="${escapeHtml(safeUrl(content.contacts?.whatsappUrl))}" target="_blank" rel="noopener noreferrer" class="btn btn-wa-solid contact-card-cta" data-track-action="whatsapp">Chat WhatsApp Sekarang &nearr;</a>
          </article>

          <article class="contact-compact-card">
            <div class="contact-card-top">
              <span class="contact-icon-box" aria-hidden="true">
                <svg class="aui-lucide-icon" data-aui-icon="mail" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22,6 12,13 2,6"/></svg>
              </span>
              <span class="contact-pill">Korespondensi</span>
            </div>
            <h3>Email Resmi</h3>
            <p class="contact-card-desc">Pengiriman berkas dinas, dokumen formal, permohonan dispensasi, dan aduan tertulis.</p>
            <p class="contact-card-value contact-card-email">${escapeHtml(content.contacts?.email || '')}</p>
            <a href="mailto:${escapeHtml(content.contacts?.email || '')}?subject=Layanan%20Samsat%20Palu" class="btn btn-primary contact-card-cta" data-track-action="email">Kirim Pesan Email &blacktriangleright;</a>
          </article>

          <article class="contact-compact-card">
            <div class="contact-card-top">
              <span class="contact-icon-box" aria-hidden="true">
                <svg class="aui-lucide-icon" data-aui-icon="share-2" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
              </span>
              <span class="contact-pill">Informasi</span>
            </div>
            <h3>Media Sosial Resmi</h3>
            <p class="contact-card-desc">Kabar pemutihan denda, jadwal keliling, dan siaran langsung kegiatan UPTB Palu.</p>
            <div class="contact-social-handles">
              <span><strong>Instagram:</strong> ${escapeHtml(content.contacts?.instagramHandle || '')}</span>
              <span><strong>Facebook:</strong> ${escapeHtml(content.contacts?.facebookName || '')}</span>
              <span><strong>TikTok:</strong> ${escapeHtml(content.contacts?.tiktokHandle || content.contacts?.instagramHandle || '')}</span>
            </div>
            <div class="contact-social-pills">
              <a href="${escapeHtml(safeUrl(content.contacts?.instagramUrl))}" target="_blank" rel="noopener noreferrer" class="social-pill-btn social-ig" data-track-action="social_instagram" aria-label="Instagram Resmi">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <defs>
                    <linearGradient id="ig-brand-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                      <stop offset="0%" stop-color="#F58529"/>
                      <stop offset="45%" stop-color="#DD2A7B"/>
                      <stop offset="75%" stop-color="#8134AF"/>
                      <stop offset="100%" stop-color="#515BD4"/>
                    </linearGradient>
                  </defs>
                  <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-brand-grad)"/>
                  <rect x="6.5" y="6.5" width="11" height="11" rx="3.2" fill="none" stroke="#FFFFFF" stroke-width="1.7"/>
                  <circle cx="12" cy="12" r="2.7" fill="none" stroke="#FFFFFF" stroke-width="1.7"/>
                  <circle cx="15.8" cy="8.2" r="0.9" fill="#FFFFFF"/>
                </svg>
                <span>Instagram</span>
              </a>
              <a href="${escapeHtml(safeUrl(content.contacts?.facebookUrl))}" target="_blank" rel="noopener noreferrer" class="social-pill-btn social-fb" data-track-action="social_facebook" aria-label="Facebook Resmi">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" fill="#1877F2"/>
                  <path d="M13.5 13.4h2.1l.4-2.7h-2.5V9.1c0-.8.3-1.4 1.5-1.4h1.1V5.4c-.2 0-.9-.1-1.9-.1-2 0-3.3 1.2-3.3 3.4v2H8.7v2.7h2.2V21c.4.1.7.1 1.1.1s.9 0 1.5-.1v-7.6z" fill="#FFFFFF"/>
                </svg>
                <span>Facebook</span>
              </a>
              <a href="${escapeHtml(safeUrl(content.contacts?.tiktokUrl))}" target="_blank" rel="noopener noreferrer" class="social-pill-btn social-tt" data-track-action="social_tiktok" aria-label="TikTok Resmi">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="6" fill="#0F172A"/>
                  <path d="M16.8 8.7a3.6 3.6 0 0 1-2.6-2.9V5.4h-2.1v8.7a1.9 1.9 0 1 1-1.4-1.8V10a4.2 4.2 0 1 0 3.5 4.1V9.7a5.6 5.6 0 0 0 3.2 1V8.7z" fill="#25F4EE" transform="translate(-0.6,-0.4)"/>
                  <path d="M16.8 8.7a3.6 3.6 0 0 1-2.6-2.9V5.4h-2.1v8.7a1.9 1.9 0 1 1-1.4-1.8V10a4.2 4.2 0 1 0 3.5 4.1V9.7a5.6 5.6 0 0 0 3.2 1V8.7z" fill="#FE2C55" transform="translate(0.6,0.4)"/>
                  <path d="M16.8 8.7a3.6 3.6 0 0 1-2.6-2.9V5.4h-2.1v8.7a1.9 1.9 0 1 1-1.4-1.8V10a4.2 4.2 0 1 0 3.5 4.1V9.7a5.6 5.6 0 0 0 3.2 1V8.7z" fill="#FFFFFF"/>
                </svg>
                <span>TikTok</span>
              </a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section id="pengaduan" class="complaint-section animate-ui-reveal" aria-labelledby="complaint-heading">
      <div class="container">
        <div class="channel-switcher" role="tablist" aria-label="Pilih kanal aspirasi masyarakat">
          <button type="button" role="tab" id="tab-btn-complaint" class="channel-switch-btn is-active" data-channel-target="complaint" aria-selected="true" aria-controls="channel-card-complaint">
            <svg class="aui-lucide-icon" data-aui-icon="message-square" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>Kanal Pengaduan</span>
          </button>
          <button type="button" role="tab" id="tab-btn-suggestion" class="channel-switch-btn" data-channel-target="suggestion" aria-selected="false" aria-controls="channel-card-suggestion">
            <svg class="aui-lucide-icon" data-aui-icon="sparkles" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
            <span>Kanal Saran dan Masukan</span>
          </button>
        </div>

        <div id="channel-card-complaint" class="complaint-card channel-card-panel" role="tabpanel" aria-labelledby="tab-btn-complaint">
          <div class="complaint-header">
            <div class="complaint-badge-row">
              <span class="complaint-icon-badge" aria-hidden="true">
                <svg class="aui-lucide-icon" data-aui-icon="message-square" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              </span>
              <span class="complaint-badge-title">KANAL PENGADUAN PELAYANAN</span>
            </div>
            <h2 id="complaint-heading" class="complaint-main-title">${escapeHtml(content.contacts?.complaintTitle || 'Formulir Pengaduan Pelayanan')}</h2>
            <p class="complaint-intro-text">${escapeHtml(content.contacts?.complaintText || 'Laporkan kendala antrean, ketidaksesuaian pelayanan, atau pungutan tidak resmi pada loket Samsat Palu. Sesuai prinsip perlindungan privasi, formulir ini tidak meminta NIK atau data pribadi rahasia.')}</p>
          </div>

          <form id="complaint-form" class="complaint-form-layout" data-wa-url="${escapeHtml(safeUrl(content.contacts?.whatsappUrl))}">
            <div class="form-row-2col">
              <div class="form-group">
                <label for="complaint-category">Kategori Layanan <span class="required-star">*</span></label>
                <select id="complaint-category" name="category" required>
                  <option value="">Pilih Kategori...</option>
                  <option value="Pajak Tahunan">Pajak Tahunan</option>
                  <option value="Pergantian STNK 5 Tahun">Pergantian STNK 5 Tahun</option>
                  <option value="Mutasi Masuk / Keluar">Mutasi Masuk / Keluar</option>
                  <option value="Kendaraan Baru / Balik Nama">Kendaraan Baru / Balik Nama</option>
                  <option value="Pelayanan Loket / Antrean">Pelayanan Loket / Antrean</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div class="form-group">
                <label for="complaint-location">Lokasi Pelayanan Terkait <span class="required-star">*</span></label>
                <select id="complaint-location" name="location" required>
                  ${sortedLocations.map((loc) => `<option value="${escapeHtml(loc.name)}">${escapeHtml(loc.name)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label for="complaint-subject">Subjek Pengaduan <span class="required-star">*</span></label>
              <input id="complaint-subject" name="subject" type="text" required placeholder="Contoh: Waktu tunggu cetak SKPD agak lama di loket 3">
            </div>

            <div class="form-group">
              <label for="complaint-details">Rincian Laporan / Pengaduan <span class="required-star">*</span></label>
              <textarea id="complaint-details" name="details" rows="4" required placeholder="Tuliskan tanggal kejadian, jam, nama loket bila ada, serta deskripsi keluhan dengan bahasa yang santun..."></textarea>
            </div>

            <div class="form-group form-consent-group">
              <label class="complaint-checkbox-label aui-checkbox-label">
                <input type="checkbox" id="complaint-consent" class="aui-checkbox-input" required>
                <span class="aui-checkbox-box" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                    <path class="aui-checkbox-check" d="M20 6 9 17l-5-5"/>
                  </svg>
                </span>
                <span>Saya menyatakan bahwa laporan pengaduan ini dibuat dengan data yang sebenarnya tanpa muatan SARA, ujaran kebencian, atau hoaks demi evaluasi UPTB Samsat Palu.</span>
              </label>
            </div>

            <div class="complaint-footer-row">
              <span class="complaint-footer-note">Laporan tersimpan langsung di sistem dan ditindaklanjuti petugas</span>
              <button type="submit" class="btn btn-primary btn-submit-aduan">Kirimkan Aduan &blacktriangleright;</button>
            </div>
            <div id="complaint-feedback" class="complaint-feedback-box" hidden aria-live="polite"></div>
          </form>
        </div>

        <div id="channel-card-suggestion" class="complaint-card channel-card-panel" role="tabpanel" aria-labelledby="tab-btn-suggestion" hidden>
          <div class="complaint-header">
            <div class="complaint-badge-row">
              <span class="complaint-icon-badge" aria-hidden="true">
                <svg class="aui-lucide-icon" data-aui-icon="sparkles" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
              </span>
              <span class="complaint-badge-title">KANAL SARAN &amp; MASUKAN WARGA</span>
            </div>
            <h2 id="suggestion-heading" class="complaint-main-title">${escapeHtml(content.contacts?.suggestionTitle || 'Formulir Saran dan Masukan Pelayanan')}</h2>
            <p class="complaint-intro-text">${escapeHtml(content.contacts?.suggestionText || 'Sampaikan ide perbaikan, apresiasi petugas, atau masukan peningkatan kualitas layanan Samsat Palu. Masukan Anda sangat berharga bagi inovasi pelayanan kami.')}</p>
          </div>

          <form id="suggestion-form" class="complaint-form-layout" data-wa-url="${escapeHtml(safeUrl(content.contacts?.whatsappUrl))}">
            <div class="form-row-2col">
              <div class="form-group">
                <label for="suggestion-category">Aspek Layanan <span class="required-star">*</span></label>
                <select id="suggestion-category" name="category" required>
                  <option value="">Pilih Aspek Layanan...</option>
                  <option value="Kenyamanan Ruang Tunggu">Kenyamanan Ruang Tunggu</option>
                  <option value="Kecepatan &amp; Alur Loket">Kecepatan &amp; Alur Loket</option>
                  <option value="Informasi &amp; Layanan Digital">Informasi &amp; Layanan Digital</option>
                  <option value="Sikap &amp; Keramahan Petugas">Sikap &amp; Keramahan Petugas</option>
                  <option value="Fasilitas Parkir &amp; Umum">Fasilitas Parkir &amp; Umum</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div class="form-group">
                <label for="suggestion-location">Lokasi Pelayanan Terkait <span class="required-star">*</span></label>
                <select id="suggestion-location" name="location" required>
                  ${sortedLocations.map((loc) => `<option value="${escapeHtml(loc.name)}">${escapeHtml(loc.name)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label for="suggestion-subject">Topik Saran / Masukan <span class="required-star">*</span></label>
              <input id="suggestion-subject" name="subject" type="text" required placeholder="Contoh: Penambahan petunjuk arah loket cek fisik">
            </div>

            <div class="form-group">
              <label for="suggestion-details">Isi Saran &amp; Masukan <span class="required-star">*</span></label>
              <textarea id="suggestion-details" name="details" rows="4" required placeholder="Tuliskan usulan perbaikan, ide inovasi, atau masukan konstruktif untuk meningkatkan kualitas layanan Samsat Palu..."></textarea>
            </div>

            <div class="form-group form-consent-group">
              <label class="complaint-checkbox-label aui-checkbox-label">
                <input type="checkbox" id="suggestion-consent" class="aui-checkbox-input" required>
                <span class="aui-checkbox-box" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                    <path class="aui-checkbox-check" d="M20 6 9 17l-5-5"/>
                  </svg>
                </span>
                <span>Saya menyampaikan saran dan masukan ini secara konstruktif demi peningkatan mutu pelayanan UPTB Samsat Palu.</span>
              </label>
            </div>

            <div class="complaint-footer-row">
              <span class="complaint-footer-note">Saran tersimpan langsung di sistem untuk evaluasi layanan</span>
              <button type="submit" class="btn btn-primary btn-submit-aduan">Kirimkan Saran &amp; Masukan &blacktriangleright;</button>
            </div>
            <div id="suggestion-feedback" class="complaint-feedback-box" hidden aria-live="polite"></div>
          </form>
        </div>
      </div>
    </section>

    <section id="faq" class="faq-section animate-ui-reveal" aria-labelledby="heading-faq">
      <div class="container">
        <div class="faq-header-centered">
          <span class="faq-badge-pill">
            <svg class="aui-lucide-icon" data-aui-icon="help-circle" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <span>PERTANYAAN WARGA (FAQ)</span>
          </span>
          <h2 id="heading-faq" class="faq-centered-title">${escapeHtml(content.seo?.sectionTitles?.faq || 'Sering Ditanyakan Seputar Pajak Kendaraan')}</h2>
          <p class="faq-centered-subtitle">Temukan jawaban cepat atas pertanyaan administratif paling sering diajukan warga Kota Palu tanpa perlu menunggu antrean loket.</p>
        </div>
        <div class="faq-list-wrap">
          ${faqHtml}
        </div>
      </div>
    </section>

    <section id="mitra" class="partners-section animate-ui-reveal" aria-labelledby="heading-mitra">
      <div class="container">
        <div class="partners-header-split">
          <div class="partners-title-col">
            <span class="partners-badge-pill">KOLABORASI TRIPARTIT</span>
            <h2 id="heading-mitra" class="partners-main-title">${escapeHtml(content.seo?.sectionTitles?.partners || 'Tim Pembina Samsat Terpadu Palu')}</h2>
          </div>
          <div class="partners-desc-col">
            <p>Sinergi 3 instansi pemerintah dalam memberikan kepastian hukum, perlindungan asuransi kecelakaan, serta transparansi penerimaan pajak daerah di Sulawesi Tengah.</p>
          </div>
        </div>

        <div class="partners-tripartite-grid">
          ${(() => {
            const bapendaLogo = getMediaById(mediaList, 'media-partner-bapenda', { url: '/assets/partners/bapenda-sulteng.png', alt: 'Logo Pemerintah Provinsi Sulawesi Tengah dan Bapenda Sulteng' });
            const ditlantasLogo = getMediaById(mediaList, 'media-partner-ditlantas', { url: '/assets/partners/ditlantas.png', alt: 'Logo Ditlantas Korlantas Polri' });
            const jrLogo = getMediaById(mediaList, 'media-partner-jasaraharja', { url: '/assets/partners/jasa-raharja.png', alt: 'Logo PT Jasa Raharja' });
            return `
          <article class="partner-tripartite-card">
            <div class="partner-card-icon-box partner-logo-box">
              <img src="${escapeHtml(bapendaLogo.url)}" alt="${escapeHtml(bapendaLogo.alt)}" loading="lazy" decoding="async">
            </div>
            <div class="partner-card-head">
              <h3>BAPENDA</h3>
              <p class="partner-card-sub">Provinsi Sulawesi Tengah</p>
            </div>
            <p class="partner-card-body">Bertanggung jawab penuh atas pengelolaan Pendapatan Asli Daerah (PAD) melalui PKB dan Bea Balik Nama Kendaraan Bermotor (BBNKB).</p>
            <a href="https://bapenda.sultengprov.go.id" target="_blank" rel="noopener noreferrer" class="partner-card-link">Portal Resmi Bapenda Sulteng &nearr;</a>
          </article>

          <article class="partner-tripartite-card">
            <div class="partner-card-icon-box partner-logo-box">
              <img src="${escapeHtml(ditlantasLogo.url)}" alt="${escapeHtml(ditlantasLogo.alt)}" loading="lazy" decoding="async">
            </div>
            <div class="partner-card-head">
              <h3>DITLANTAS</h3>
              <p class="partner-card-sub">Polda Sulawesi Tengah</p>
            </div>
            <p class="partner-card-body">Regulasi legalitas registrasi, identifikasi nomor kendaraan (TNKB), verifikasi keabsahan STNK, dan pengawasan fisik kendaraan.</p>
            <a href="https://korlantas.polri.go.id" target="_blank" rel="noopener noreferrer" class="partner-card-link">Portal Ditlantas Korlantas Polri &nearr;</a>
          </article>

          <article class="partner-tripartite-card">
            <div class="partner-card-icon-box partner-logo-box">
              <img src="${escapeHtml(jrLogo.url)}" alt="${escapeHtml(jrLogo.alt)}" loading="lazy" decoding="async">
            </div>
            <div class="partner-card-head">
              <h3>PT JASA RAHARJA</h3>
              <p class="partner-card-sub">Cabang Sulawesi Tengah</p>
            </div>
            <p class="partner-card-body">Penyelenggara perlindungan asuransi kecelakaan penumpang dan lalu lintas jalan melalui pengelolaan dana SWDKLLJ terpadu.</p>
            <a href="https://www.jasaraharja.co.id" target="_blank" rel="noopener noreferrer" class="partner-card-link">Website PT Jasa Raharja &nearr;</a>
          </article>`;
          })()}
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-pro-grid">
        <div class="footer-brand-col">
          <div class="footer-brand-row">
            <img src="${escapeHtml(siteLogo.url)}" alt="${escapeHtml(siteLogo.alt)}" width="120" height="32" class="footer-brand-logo">
            <strong>${escapeHtml(content.identity?.siteName || 'SAPA NAMBASO')}</strong>
          </div>
          <p class="footer-brand-desc">${escapeHtml(content.identity?.ownerName || 'Sistem Administrasi Pelayanan Pajak Daerah & Retribusi UPTB Pendapatan Daerah Wilayah I Palu, Bapenda Provinsi Sulawesi Tengah.')}</p>
          <span class="footer-trust-badge">
            <svg class="aui-lucide-icon" data-aui-icon="shield-check" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 11 12 14 15 11"/></svg>
            <span>Pelayanan Prima, Cepat &amp; Akuntabel</span>
          </span>
        </div>

        <div class="footer-col">
          <h3>TAUTAN CEPAT</h3>
          <ul>
            <li><a href="#layanan">Jenis Layanan &amp; Tarif PNBP</a></li>
            <li><a href="${escapeHtml(taxUrl)}" target="_blank" rel="noopener noreferrer">Simulasi Tarif PKB &amp; BBNKB</a></li>
            <li><a href="#layanan">Panduan Pembayaran Digital</a></li>
            <li><a href="#layanan">Syarat Perpanjangan STNK</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3>KANTOR SAMSAT PALU</h3>
          <p class="footer-address">${escapeHtml(primaryLocation ? primaryLocation.address : 'Jl. Moh. Hatta No. 42, Lolu Utara, Kec. Palu Timur, Kota Palu, Sulawesi Tengah 94112')}</p>
          <p class="footer-hotline-label">Hotline / WhatsApp Resmi:</p>
          <a href="${escapeHtml(safeUrl(content.contacts?.whatsappUrl))}" target="_blank" rel="noopener noreferrer" class="footer-hotline-num num-tabular">${escapeHtml(content.contacts?.whatsappNumber || '0821-2854-4041')}</a>
        </div>

        <div class="footer-col">
          <h3>JAM OPERASIONAL PELAYANAN</h3>
          <div class="footer-hours-box">
            <div class="footer-hours-row">
              <strong>Senin - Kamis</strong>
              <span class="num-tabular">08:00 - 14:30 WITA</span>
            </div>
            <div class="footer-hours-row">
              <strong>Jumat</strong>
              <span class="num-tabular">08:00 - 11:30 WITA</span>
            </div>
            <div class="footer-hours-row">
              <strong>Sabtu</strong>
              <span class="num-tabular">08:30 - 12:00 WITA</span>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bottom-bar">
        <p class="footer-copyright">&copy; 2026 UPTB Pendapatan Daerah Wilayah I Palu &bull; Bapenda Provinsi Sulawesi Tengah. Hak Cipta Dilindungi.</p>
        <p class="footer-portal-note">Portal Informasi Layanan Pajak Daerah Resmi Pemerintah Provinsi Sulawesi Tengah</p>
      </div>
    </div>
  </footer>

  <dialog id="pejabat-list-dialog" class="civic-dialog glass-dialog" aria-labelledby="pejabat-list-title">
    <button type="button" class="glass-close-btn" data-close-dialog="pejabat-list-dialog" aria-label="Tutup daftar pejabat">
      <svg class="aui-lucide-icon" data-aui-icon="x" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
    <div class="dialog-header glass-dialog-header">
      <h2 id="pejabat-list-title">Daftar Pejabat Struktural</h2>
    </div>
    <div class="dialog-body glass-dialog-body">
      <div class="official-cards-grid">
        ${officialCardsHtml || '<p class="muted-note">Data pejabat struktural belum ditambahkan.</p>'}
      </div>
    </div>
  </dialog>

  <dialog id="branches-dialog" class="civic-dialog glass-dialog" aria-labelledby="branches-modal-title">
    <button type="button" class="glass-close-btn" data-close-dialog="branches-dialog" aria-label="Tutup daftar gerai">
      <svg class="aui-lucide-icon" data-aui-icon="x" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
    <div class="dialog-header glass-dialog-header">
      <h2 id="branches-modal-title">Seluruh Gerai dan Unit Layanan Samsat Palu</h2>
    </div>
    <div class="dialog-body glass-dialog-body">
      <div class="locations-grid">
        ${branchCardsHtml}
      </div>
    </div>
  </dialog>

  <dialog id="pejabat-detail-dialog" class="civic-dialog glass-dialog pejabat-dialog" aria-labelledby="pejabat-modal-title">
    <button type="button" class="glass-close-btn" data-close-dialog="pejabat-detail-dialog" aria-label="Tutup profil pejabat">
      <svg class="aui-lucide-icon" data-aui-icon="x" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
    <div class="dialog-header glass-dialog-header">
      <h2 id="pejabat-modal-title">Profil Pejabat Struktural</h2>
    </div>
    <div class="dialog-body glass-dialog-body">
      ${officialPanelsHtml}
    </div>
  </dialog>

  <dialog id="privacy-dialog" class="civic-dialog glass-dialog" aria-labelledby="privacy-dialog-title">
    <button type="button" class="glass-close-btn" data-close-dialog="privacy-dialog" aria-label="Tutup kebijakan privasi">
      <svg class="aui-lucide-icon" data-aui-icon="x" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </button>
    <div class="dialog-header glass-dialog-header">
      <h2 id="privacy-dialog-title">Kebijakan Privasi Situs SAPA NAMBASO</h2>
    </div>
    <div class="dialog-body glass-dialog-body">
      <p>SAPA NAMBASO menghormati privasi pengunjung sesuai standar layanan publik:</p>
      <ul class="req-list">
        <li>Situs ini tidak menggunakan cookie pelacak lintas situs.</li>
        <li>Situs ini tidak menyimpan alamat IP utuh pengunjung di basis data.</li>
        <li>Kunjungan dihitung memakai pengenal acak harian yang tidak dapat ditelusuri kembali ke individu.</li>
        <li>Pencarian pajak kendaraan hanya meneruskan nomor polisi untuk pengecekan tagihan sesaat dan tidak menyimpan nomor polisi, NIK, maupun data pribadi warga di basis data situs ini.</li>
      </ul>
    </div>
  </dialog>

  ${taxInstallDialogHtml}

  <ol id="public-toast-stack" class="public-toast-stack" aria-live="polite" aria-label="Notifikasi status pengiriman"></ol>

  <div id="polite-announcer" class="sr-only" aria-live="polite" aria-atomic="true"></div>
  <script src="/app.js?v=20261227e" defer></script>
</body>
</html>`;
}

module.exports = {
  renderPublicPage,
  getWitaStatus,
  escapeHtml
};

