'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function loadLocalEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const CAPTCHA_CHARSET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const MAX_CAPTCHA_STORE = 1000;
const captchaStore = new Map();

function pruneExpiredCaptchas() {
  const now = Date.now();
  for (const [id, entry] of captchaStore.entries()) {
    if (!entry || now > entry.expiresAt) {
      captchaStore.delete(id);
    }
  }
  while (captchaStore.size >= MAX_CAPTCHA_STORE) {
    const oldestKey = captchaStore.keys().next().value;
    if (!oldestKey) break;
    captchaStore.delete(oldestKey);
  }
}

function createTaxCaptcha() {
  pruneExpiredCaptchas();
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += CAPTCHA_CHARSET[crypto.randomInt(0, CAPTCHA_CHARSET.length)];
  }
  const captchaId = crypto.randomBytes(16).toString('hex');
  captchaStore.set(captchaId, {
    code,
    expiresAt: Date.now() + CAPTCHA_TTL_MS
  });

  const strokeColors = ['#7DD3FC', '#94A3B8', '#60A5FA', '#BAE6FD'];
  const textColors = ['#075985', '#0C3D7D', '#0F172A'];
  const noiseLines = [];
  for (let i = 0; i < 4; i += 1) {
    const x1 = crypto.randomInt(4, 45);
    const y1 = crypto.randomInt(8, 48);
    const cx = crypto.randomInt(60, 140);
    const cy = crypto.randomInt(6, 50);
    const x2 = crypto.randomInt(150, 196);
    const y2 = crypto.randomInt(8, 48);
    const color = strokeColors[i % strokeColors.length];
    noiseLines.push(`<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.75"/>`);
  }

  const noiseDots = [];
  for (let i = 0; i < 10; i += 1) {
    const dx = crypto.randomInt(10, 190);
    const dy = crypto.randomInt(8, 48);
    const r = (crypto.randomInt(10, 22) / 10).toFixed(1);
    noiseDots.push(`<circle cx="${dx}" cy="${dy}" r="${r}" fill="#64748B" opacity="0.35"/>`);
  }

  const charNodes = code.split('').map((ch, idx) => {
    const x = 28 + idx * 35 + crypto.randomInt(-3, 4);
    const y = crypto.randomInt(32, 41);
    const rot = crypto.randomInt(-15, 16);
    const color = textColors[crypto.randomInt(0, textColors.length)];
    return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="ui-monospace, 'Cascadia Mono', Consolas, monospace" font-size="25" font-weight="800" fill="${color}">${ch}</text>`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 56" width="200" height="56"><rect x="0.5" y="0.5" width="199" height="55" rx="8" fill="#F0F9FF" stroke="#BAE6FD"/>${noiseLines.join('')}${noiseDots.join('')}${charNodes}</svg>`;
  const imageDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;

  return {
    captchaId,
    imageDataUrl,
    expiresInSec: Math.round(CAPTCHA_TTL_MS / 1000)
  };
}

function verifyAndConsumeTaxCaptcha(captchaId, userCode) {
  const id = String(captchaId || '').trim();
  if (!id) return false;
  const entry = captchaStore.get(id);
  if (!entry) return false;
  captchaStore.delete(id);
  if (Date.now() > entry.expiresAt) return false;
  const normalized = String(userCode || '').trim().toUpperCase();
  return normalized.length === 5 && normalized === entry.code;
}

function parsePlateInput(body) {
  const prefix = String(body?.prefix || 'DN').trim().toUpperCase().replace(/[^A-Z]/g, '');
  const number = String(body?.number || '').trim().replace(/[^0-9]/g, '');
  const suffix = String(body?.suffix || '').trim().toUpperCase().replace(/[^A-Z]/g, '');

  if (!/^[A-Z]{1,2}$/.test(prefix) || !/^\d{1,4}$/.test(number) || !/^[A-Z]{0,3}$/.test(suffix)) {
    return {
      ok: false,
      error: 'Format Nomor Polisi tidak valid. Contoh: DN 1234 XX.'
    };
  }

  return {
    ok: true,
    prefix,
    number,
    suffix,
    compact: `${prefix}${number}${suffix}`,
    display: [prefix, number, suffix].filter(Boolean).join(' ')
  };
}

function formatIdr(amount) {
  const num = Number(amount) || 0;
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(num))}`;
}

function extractIsoDateKey(val) {
  const match = String(val || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function getTodayWitaKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());
}

function needsFiveYearStnkRenewal(p) {
  const sdStnkKey = extractIsoDateKey(p?.knd_sd_stnk);
  if (!sdStnkKey) return false;
  const todayKey = extractIsoDateKey(p?.today) || getTodayWitaKey();
  const masalakuKey = extractIsoDateKey(p?.masalaku_awal);
  const sdNextKey = extractIsoDateKey(p?.sd);
  return Boolean(
    (todayKey && sdStnkKey <= todayKey)
    || (masalakuKey && masalakuKey >= sdStnkKey)
    || (sdNextKey && sdNextKey > sdStnkKey)
  );
}

function formatIndoDate(rawDate) {
  const str = String(rawDate || '').trim();
  if (!str) return '-';
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (!Number.isNaN(utcNoon.getTime())) {
      return new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Makassar',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      }).format(utcNoon);
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Makassar',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(parsed);
  }
  return str;
}

function getWitaTimestamp() {
  return `${new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date())} WITA`;
}

// Strict allowlist extractor: drops all PII (NIK, address, chassis, engine, BPKB, phone, id).
function normalizeLiveApiResponse(raw, display, meta = {}) {
  const p = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
  if (!p || typeof p !== 'object' || p.found === false || p.status === 'not_found') {
    return { found: false, isSimulation: false, plateDisplay: display };
  }

  const ownerName = String(p.knd_nama || p.nama_pemilik || p.ownerName || p.nama || '-').trim();
  const dueDate = formatIndoDate(p.masalaku_awal || p.tgl_jatuh_tempo || p.dueDate || p.masa_pajak);
  const stnkDueDate = formatIndoDate(meta.currentStnkRaw || p.knd_sd_stnk || p.tgl_stnk_berlaku);

  const pkbProv = Number(p.tpkb ?? p.pkb_p_prov ?? p.pokok_pkb ?? 0);
  const dendaPkbProv = Number(p.tpkb_d ?? p.pkb_pd_prov ?? p.denda_pkb ?? 0);
  const opsenPkb = Number(p.tpkb_op ?? p.pkb_p_opsen ?? 0);
  const dendaOpsenPkb = Number(p.tpkb_d_op ?? p.pkb_pd_opsen ?? 0);
  const swdklljPokok = Number(p.tsw ?? p.pokok_swdkllj ?? 0) + Number(p.tsw_tg ?? 0);
  const swdklljDenda = Number(p.tsw_d ?? p.denda_swdkllj ?? 0) + Number(p.tsw_tg_d ?? 0);
  const admStnk = Number(p.adm_stnk ?? 0);
  const admTnkb = Number(p.adm_tnkb ?? 0);
  const pnbp = Number(p.tpnbp ?? ((admStnk + admTnkb) || p.pnbp || 0));
  const bbnTotal = Number(p.bbn_1 ?? 0) + Number(p.bbn_1d ?? 0) + Number(p.tbbn_op ?? 0);

  const items = [
    { label: 'Pokok PKB Provinsi', amountFormatted: formatIdr(pkbProv) },
    { label: 'Denda PKB Provinsi', amountFormatted: formatIdr(dendaPkbProv) },
    { label: 'Pokok Opsen PKB (Kab/Kota)', amountFormatted: formatIdr(opsenPkb) },
    { label: 'Denda Opsen PKB (Kab/Kota)', amountFormatted: formatIdr(dendaOpsenPkb) }
  ];
  if (bbnTotal > 0) {
    items.push({ label: 'Bea Balik Nama (BBNKB & Opsen)', amountFormatted: formatIdr(bbnTotal) });
  }
  items.push(
    { label: 'Pokok SWDKLLJ (Jasa Raharja)', amountFormatted: formatIdr(swdklljPokok) },
    { label: 'Denda SWDKLLJ', amountFormatted: formatIdr(swdklljDenda) }
  );

  if (admStnk > 0 || admTnkb > 0) {
    items.push(
      { label: 'PNBP Penerbitan STNK (5 Tahunan)', amountFormatted: formatIdr(admStnk) },
      { label: 'PNBP Penerbitan TNKB / Plat Nomor', amountFormatted: formatIdr(admTnkb) }
    );
    const extraPnbp = pnbp - (admStnk + admTnkb);
    if (extraPnbp > 0) {
      items.push({ label: 'PNBP Administrasi Lainnya', amountFormatted: formatIdr(extraPnbp) });
    }
  } else {
    items.push({ label: 'PNBP Pengesahan STNK Tahunan', amountFormatted: formatIdr(pnbp) });
  }

  const computedTotal = pkbProv + dendaPkbProv + opsenPkb + dendaOpsenPkb + bbnTotal + swdklljPokok + swdklljDenda + pnbp;
  const total = Number(p.total ?? p.totalTagihan ?? computedTotal);
  const lateMonths = Number(p.bl || 0) + Number(p.th || 0) * 12;
  const lateDays = Number(p.hr || 0);
  const hasTaxBill = pkbProv > 0 || opsenPkb > 0 || swdklljPokok > 0 || dendaPkbProv > 0 || dendaOpsenPkb > 0 || swdklljDenda > 0;
  const taxLate = Boolean(dendaPkbProv > 0 || dendaOpsenPkb > 0 || swdklljDenda > 0 || (hasTaxBill && (lateMonths > 0 || lateDays > 0)));
  const stnkLate = Boolean(meta.stnkExpired || meta.isFiveYearRenewal);
  const isLate = Boolean(p.isLate ?? (taxLate || stnkLate));

  let taxStatus = 'AKTIF';
  if (taxLate && meta.stnkExpired) taxStatus = 'PAJAK & STNK JATUH TEMPO';
  else if (meta.stnkExpired) taxStatus = 'STNK 5 TAHUN JATUH TEMPO';
  else if (taxLate) taxStatus = 'JATUH TEMPO';
  else if (meta.isFiveYearRenewal) taxStatus = 'WAKTUNYA GANTI STNK 5 TAHUN';

  return {
    found: true,
    isSimulation: false,
    plateDisplay: display,
    ownerName,
    taxStatus,
    isLate,
    dueDate,
    stnkDueDate,
    isFiveYearRenewal: Boolean(meta.isFiveYearRenewal),
    items,
    totalFormatted: formatIdr(total),
    checkedAtWita: getWitaTimestamp()
  };
}

async function fetchSamInfo(apiUrl, headers, compact, dafJns) {
  const reqUrl = new URL(apiUrl);
  reqUrl.searchParams.set('nopol', compact.toLowerCase());
  reqUrl.searchParams.set('daf_jns', String(dafJns || '12').trim());
  const res = await fetch(reqUrl.toString(), {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(10000)
  });
  if (res.status === 404) {
    return { notFound: true };
  }
  if (!res.ok) {
    throw new Error('Layanan basis data pajak sedang tidak merespons. Silakan coba beberapa saat lagi.');
  }
  const rawText = await res.text();
  if (!rawText || /data tidak ditemukan/i.test(rawText)) {
    return { notFound: true };
  }
  try {
    return { payload: JSON.parse(rawText) };
  } catch {
    throw new Error('Format respons basis data pajak tidak valid. Silakan coba beberapa saat lagi.');
  }
}

async function lookupVehicleTax({ prefix, number, suffix, compact, display }) {
  loadLocalEnv();
  const apiUrl = String(process.env.BAPENDA_TAX_API_URL || '').trim();
  const apiKey = String(process.env.BAPENDA_TAX_API_KEY || '').trim();
  const apiMethod = String(process.env.BAPENDA_TAX_API_METHOD || 'GET').trim().toUpperCase();
  const defaultDafJns = String(process.env.BAPENDA_TAX_DAF_JNS || '12').trim();

  if (apiUrl) {
    const headers = { Accept: 'application/json' };
    if (apiKey) {
      const headerName = String(process.env.BAPENDA_TAX_API_HEADER || 'X-API-Key').trim();
      headers[headerName] = apiKey;
    }

    if (apiMethod === 'POST') {
      let res;
      try {
        headers['Content-Type'] = 'application/json';
        res = await fetch(apiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            nopol: compact,
            platPrefix: prefix,
            platNomor: number,
            platSeri: suffix
          }),
          signal: AbortSignal.timeout(10000)
        });
      } catch {
        throw new Error('Layanan basis data pajak sedang tidak merespons. Silakan coba beberapa saat lagi.');
      }
      if (res.status === 404) {
        return { found: false, isSimulation: false, plateDisplay: display };
      }
      if (!res.ok) {
        throw new Error('Layanan basis data pajak sedang tidak merespons. Silakan coba beberapa saat lagi.');
      }
      const rawText = await res.text();
      if (!rawText || /data tidak ditemukan/i.test(rawText)) {
        return { found: false, isSimulation: false, plateDisplay: display };
      }
      const payload = JSON.parse(rawText);
      return normalizeLiveApiResponse(payload, display);
    }

    let firstResult;
    try {
      firstResult = await fetchSamInfo(apiUrl, headers, compact, defaultDafJns);
    } catch (err) {
      if (err && err.message && err.message.startsWith('Format respons')) throw err;
      throw new Error('Layanan basis data pajak sedang tidak merespons. Silakan coba beberapa saat lagi.');
    }

    if (firstResult.notFound) {
      return { found: false, isSimulation: false, plateDisplay: display };
    }

    const raw12 = firstResult.payload;
    const p12 = raw12?.data && typeof raw12.data === 'object' ? raw12.data : raw12;
    const sdStnkKey = extractIsoDateKey(p12?.knd_sd_stnk);
    const todayKey = extractIsoDateKey(p12?.today) || getTodayWitaKey();
    const stnkExpired = Boolean(sdStnkKey && todayKey && sdStnkKey <= todayKey);

    if (p12 && defaultDafJns === '12' && needsFiveYearStnkRenewal(p12)) {
      try {
        const renewalResult = await fetchSamInfo(apiUrl, headers, compact, '13');
        if (renewalResult.payload) {
          return normalizeLiveApiResponse(renewalResult.payload, display, {
            currentStnkRaw: p12.knd_sd_stnk,
            isFiveYearRenewal: true,
            stnkExpired
          });
        }
      } catch {
        // Fallback cleanly to annual inquiry payload if daf_jns=13 fails transiently
      }
    }

    return normalizeLiveApiResponse(raw12, display, {
      currentStnkRaw: p12?.knd_sd_stnk,
      isFiveYearRenewal: false,
      stnkExpired
    });
  }

  // Boilerplate simulation path when BAPENDA_TAX_API_URL is not configured.
  if (number === '0000') {
    return {
      found: false,
      isSimulation: true,
      plateDisplay: display
    };
  }

  const hashBytes = crypto.createHash('sha256').update(compact).digest();
  const ownerPool = [
    'MOHAMMAD RIZKY PRATAMA',
    'NI LUH PUTU SARI',
    'ANDI KURNIAWAN',
    'SITI RAHMAWATI',
    'HENDRA WIJAYA'
  ];
  const ownerName = ownerPool[hashBytes[0] % ownerPool.length];
  const isTwoWheel = (hashBytes[1] % 2) === 0;
  const pkbProv = isTwoWheel
    ? 200000 + (hashBytes[2] % 5) * 40000
    : 750000 + (hashBytes[2] % 6) * 140000;
  const opsenPkb = Math.round(pkbProv * 0.66);
  const isLate = (hashBytes[3] % 4) === 0;
  const dendaPkbProv = isLate ? Math.round(pkbProv * 0.03) : 0;
  const dendaOpsenPkb = isLate ? Math.round(opsenPkb * 0.03) : 0;
  const swdklljPokok = isTwoWheel ? 35000 : 143000;
  const swdklljDenda = isLate ? 35000 : 0;
  const pnbp = 0;
  const total = pkbProv + dendaPkbProv + opsenPkb + dendaOpsenPkb + swdklljPokok + swdklljDenda + pnbp;

  const dueDay = 1 + (hashBytes[4] % 27);
  const dueMonthOffset = isLate ? -1 : (1 + (hashBytes[5] % 10));
  const dueDateObj = new Date(Date.now() + dueMonthOffset * 30 * 24 * 60 * 60 * 1000);
  dueDateObj.setDate(dueDay);
  const dueDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(dueDateObj);
  const stnkDueObj = new Date(dueDateObj.getTime() + 365 * 24 * 60 * 60 * 1000);
  const stnkDueDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(stnkDueObj);

  return {
    found: true,
    isSimulation: true,
    plateDisplay: display,
    ownerName,
    taxStatus: isLate ? 'JATUH TEMPO' : 'AKTIF',
    isLate,
    dueDate,
    stnkDueDate,
    isFiveYearRenewal: false,
    items: [
      { label: 'Pokok PKB Provinsi', amountFormatted: formatIdr(pkbProv) },
      { label: 'Denda PKB Provinsi', amountFormatted: formatIdr(dendaPkbProv) },
      { label: 'Pokok Opsen PKB (Kab/Kota)', amountFormatted: formatIdr(opsenPkb) },
      { label: 'Denda Opsen PKB (Kab/Kota)', amountFormatted: formatIdr(dendaOpsenPkb) },
      { label: 'Pokok SWDKLLJ (Jasa Raharja)', amountFormatted: formatIdr(swdklljPokok) },
      { label: 'Denda SWDKLLJ', amountFormatted: formatIdr(swdklljDenda) },
      { label: 'PNBP Pengesahan STNK Tahunan', amountFormatted: formatIdr(pnbp) }
    ],
    totalFormatted: formatIdr(total),
    checkedAtWita: getWitaTimestamp()
  };
}

module.exports = {
  loadLocalEnv,
  createTaxCaptcha,
  verifyAndConsumeTaxCaptcha,
  parsePlateInput,
  lookupVehicleTax
};
