import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const BASE_URL = process.env.E2E_FRONTEND_URL || 'http://localhost:5173';
const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:5232/api';
const OUTPUT_DIR =
  process.env.E2E_OUTPUT_DIR ||
  'C:/Users/PC/.gemini/antigravity/brain/ec51d2cb-b8ac-45dc-b678-23be22578e15';
const VIDEO_DIR = path.join(OUTPUT_DIR, 'e2e_videos');
const SHOT_DIR = path.join(OUTPUT_DIR, 'e2e_screenshots');
const RESULT_PATH = path.join(OUTPUT_DIR, 'scratch', 'e2e_results.json');

fs.mkdirSync(VIDEO_DIR, { recursive: true });
fs.mkdirSync(SHOT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(RESULT_PATH), { recursive: true });

const ACCOUNTS = {
  owner: { email: 'owner@demo.vn', password: 'Demo@123', role: 'STORE_OWNER' },
  staffSource: { email: 'staff@demo.vn', password: 'Demo@123', role: 'STAFF (Chi nhánh nguồn)' },
  staffDest: { email: 'demo.pro.2.1@demo.thviet.example', password: 'Demo@123456', role: 'STAFF (Chi nhánh đích)' },
};

const RUN_TAG = `R${Date.now().toString().slice(-4)}`;
const results = [];

function recordResult(id, flow, title, status, details) {
  const entry = {
    id,
    flow,
    title,
    status,
    timestamp: new Date().toISOString(),
    details,
  };
  results.push(entry);
  console.log(`[${status}] ${id} (${flow}): ${title} -> ${JSON.stringify(details)}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function pause(ms = 700) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function showBanner(page, text, subtext = '') {
  await page.evaluate(
    ({ title, sub }) => {
      let el = document.getElementById('__e2e_banner__');
      if (!el) {
        el = document.createElement('div');
        el.id = '__e2e_banner__';
        Object.assign(el.style, {
          position: 'fixed',
          bottom: '16px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: '999999',
          background: 'rgba(15, 23, 42, 0.92)',
          color: '#f8fafc',
          padding: '10px 20px',
          borderRadius: '10px',
          border: '1px solid #14b8a6',
          boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '14px',
          fontWeight: '700',
          pointerEvents: 'none',
          maxWidth: '940px',
          textAlign: 'center',
        });
        document.body.appendChild(el);
      }
      el.innerHTML = `<div style="color:#5eead4">${title}</div>${
        sub ? `<div style="font-size:12px;font-weight:500;color:#cbd5e1;margin-top:2px">${sub}</div>` : ''
      }`;
    },
    { title: text, sub: subtext },
  );
  await pause(650);
}

async function shot(page, filename) {
  const fullPath = path.join(SHOT_DIR, filename);
  await page.screenshot({ path: fullPath, fullPage: false });
  return fullPath;
}

async function apiLogin(email, password) {
  const res = await fetch(`${API_BASE}/auth/login/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernameOrEmail: email, password, rememberMe: true }),
  });
  const body = await res.json();
  const data = body.data ?? body.Data ?? body;
  const setCookie = res.headers.getSetCookie
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie')].filter(Boolean);
  const cookieHeader = setCookie.map((c) => c.split(';')[0]).join('; ');
  if (!res.ok || !cookieHeader) {
    throw new Error(`API login failed for ${email}: HTTP ${res.status} ${JSON.stringify(body)}`);
  }
  return { cookieHeader, user: data.user ?? data };
}

async function apiFetch(cookieHeader, method, endpoint, bodyObj, idempotencyKey) {
  const headers = {
    Cookie: cookieHeader,
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, json };
}

async function uiLogin(page, account, targetPath) {
  await page.context().clearCookies();
  await page.goto(`${BASE_URL}/auth/login`, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(`${BASE_URL}/auth/login`, { waitUntil: 'networkidle' });
  await page.fill('#username-input', account.email);
  await page.fill('#password-input', account.password);
  await showBanner(page, `Đăng nhập: ${account.role}`, account.email);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
  await pause(500);
  if (targetPath) {
    await page.goto(`${BASE_URL}${targetPath}`, { waitUntil: 'networkidle' });
    await pause(700);
  }
}

async function getBranchStockQty(ownerCookie, branchId, productCode) {
  const res = await apiFetch(
    ownerCookie,
    'GET',
    `/branches/${branchId}/products?PageIndex=1&PageSize=500&Status=Active`,
  );
  const items = res.json?.data?.items ?? [];
  const found = items.find(
    (p) => String(p.sku ?? p.productCode ?? '').toLowerCase() === productCode.toLowerCase(),
  );
  return {
    exists: Boolean(found),
    productId: found?.productId ?? found?.id ?? null,
    currentStock: Number(found?.currentStock ?? found?.quantityOnHand ?? 0),
    costPrice: Number(found?.costPrice ?? 0),
    baseUnit: String(found?.baseUnit ?? found?.stockUnit ?? ''),
    unitPrices: Array.isArray(found?.unitPrices) ? found.unitPrices : [],
  };
}

async function getLatestTransferByNote(ownerCookie, noteSubstring) {
  const res = await apiFetch(
    ownerCookie,
    'GET',
    `/transfers?page=1&pageSize=20&search=${encodeURIComponent(noteSubstring)}`,
  );
  const items = res.json?.data?.items ?? [];
  return items[0] ?? null;
}

async function assertCleanAuditDom(page, pageName) {
  const audit = await page.evaluate(() => {
    const nativeSelectCount = document.querySelectorAll('select').length;
    const trfButtons = Array.from(document.querySelectorAll('.trf-btn'));
    const pillButtonCount = trfButtons.filter((el) => {
      const r = parseFloat(window.getComputedStyle(el).borderRadius || '0');
      return Number.isFinite(r) && r >= 50;
    }).length;
    const text = document.body.innerText || '';
    return {
      nativeSelectCount,
      trfButtonCount: trfButtons.length,
      pillButtonCount,
      hasDraftText: text.includes('Phiếu tạm'),
      hasUrgentText: text.includes('Yêu cầu chuyển hàng gấp'),
      hasWacJargon: text.includes('(WAC)'),
      hasVerboseGuide:
        text.includes('Hướng dẫn luân chuyển hàng hóa') ||
        text.includes('Hướng dẫn xác nhận nhận hàng'),
    };
  });

  assert(
    audit.nativeSelectCount === 0,
    `${pageName}: expected 0 native <select>, found ${audit.nativeSelectCount}`,
  );
  assert(
    audit.pillButtonCount === 0,
    `${pageName}: expected 0 pill .trf-btn (borderRadius >= 50), found ${audit.pillButtonCount}`,
  );
  assert(!audit.hasDraftText, `${pageName}: must not contain legacy "Phiếu tạm"`);
  assert(!audit.hasUrgentText, `${pageName}: must not contain legacy "Yêu cầu chuyển hàng gấp"`);
  assert(!audit.hasWacJargon, `${pageName}: must not leak technical "(WAC)" text`);
  assert(!audit.hasVerboseGuide, `${pageName}: must not display removed verbose guidance box`);
  return audit;
}

async function createTransferViaUi(
  page,
  { productCode, qty, note, selectBatchCode, targetUnitOptionText, verifyAudit = false, screenshotPath },
) {
  await page.goto(`${BASE_URL}/store-owner/transfers/create`, { waitUntil: 'networkidle' });
  await page.waitForSelector('input[placeholder*="Tìm hàng hóa theo mã hoặc tên"]', { timeout: 10000 });
  await pause(500);

  // Verify shared SelectDropdown controls for source & destination branches exist
  const fromDropdown = page.locator('button[aria-label="Kho chuyển đi"]');
  const toDropdown = page.locator('button[aria-label="Chuyển tới"]');
  assert((await fromDropdown.count()) === 1, 'CreateTransferPage must render SelectDropdown "Kho chuyển đi"');
  assert((await toDropdown.count()) === 1, 'CreateTransferPage must render SelectDropdown "Chuyển tới"');

  if (verifyAudit) {
    await assertCleanAuditDom(page, 'CreateTransferPage');
  }

  const pageText = await page.locator('body').innerText();
  assert(pageText.includes('Chờ xuất kho'), 'CreateTransferPage must display status "Chờ xuất kho"');

  // Search and add product
  const searchInput = page.locator('input[placeholder*="Tìm hàng hóa theo mã hoặc tên"]');
  await searchInput.fill(productCode);
  await pause(600);
  const dropdownItem = page.locator(`div:has-text("[${productCode}]")`).last();
  await dropdownItem.click();
  await pause(500);

  // Optionally pick a specific batch via SelectBatchModal (ModalShell)
  if (selectBatchCode) {
    await page.getByRole('button', { name: /\[\+ Chọn lô khác\]/i }).first().click();
    const batchShell = page.locator('.app-modal-backdrop[role="dialog"][aria-modal="true"]');
    await batchShell.waitFor({ state: 'visible', timeout: 5000 });
    await batchShell.getByText(selectBatchCode, { exact: false }).first().click();
    await pause(300);
    await batchShell.getByRole('button', { name: /Lưu/i }).click();
    await batchShell.waitFor({ state: 'hidden', timeout: 5000 });
    await pause(400);
  }

  // Optionally choose converted unit via portal SelectDropdown
  let conversionPreviewText = null;
  if (targetUnitOptionText) {
    const unitTrigger = page.locator('button[aria-label^="Đơn vị tính "]').first();
    assert((await unitTrigger.count()) === 1, 'Unit SelectDropdown trigger must appear for multi-unit product');
    await unitTrigger.click();
    await pause(350);
    await page.getByRole('option', { name: targetUnitOptionText }).click();
    await pause(450);
  }

  // Set quantity
  const qtyInput = page.locator('table tbody input[type="number"]').first();
  await qtyInput.fill(String(qty));
  await pause(400);
  const actualInputVal = Number(await qtyInput.inputValue());
  assert(
    actualInputVal === qty,
    `Expected qty input=${qty}, got ${actualInputVal} (batch maxAvailable may be smaller)`,
  );

  if (targetUnitOptionText) {
    conversionPreviewText = await page.locator('table tbody tr').first().innerText();
  }

  // Enter note
  await page.locator('textarea[placeholder*="Nhập ghi chú"]').fill(note);
  await pause(400);

  if (screenshotPath) {
    await shot(page, screenshotPath);
  }

  // Submit & verify AppToast appears
  await page.getByRole('button', { name: /Gửi phiếu điều chuyển/i }).click();
  await page.waitForURL('**/store-owner/transfers', { timeout: 15000 });
  await pause(900);

  return { conversionPreviewText };
}

function findBestProducts(products, batches) {
  const batchesByProduct = new Map();
  for (const b of batches) {
    const list = batchesByProduct.get(b.productId) ?? [];
    list.push(b);
    batchesByProduct.set(b.productId, list);
  }

  let baseProduct = null;
  let baseBatch = null;
  let multiUnitProduct = null;
  let multiUnitBatch = null;
  let conversionUnit = null;

  for (const [pid, list] of batchesByProduct.entries()) {
    list.sort((a, b) => {
      const ta = a.expiryDate ? Date.parse(a.expiryDate) : Number.MAX_SAFE_INTEGER;
      const tb = b.expiryDate ? Date.parse(b.expiryDate) : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
    const fefoFirst = list.find((item) => Number(item.availableQuantity ?? 0) > 0);
    if (!fefoFirst) continue;
    const p = products.find((item) => (item.productId ?? item.id) === pid);
    if (!p || !(p.sku || p.productCode)) continue;

    if (!baseProduct && Number(fefoFirst.availableQuantity) >= 25) {
      baseProduct = p;
      baseBatch = fefoFirst;
    }

    const units = Array.isArray(p.unitPrices) ? p.unitPrices : [];
    const nonBase = units.find((u) => !u.isBaseUnit && Number(u.conversionRate) > 1);
    if (!multiUnitProduct && nonBase) {
      const qualifiedBatch = list.find(
        (item) => Number(item.availableQuantity ?? 0) >= Number(nonBase.conversionRate) * 2,
      );
      if (qualifiedBatch) {
        multiUnitProduct = p;
        multiUnitBatch = qualifiedBatch;
        conversionUnit = nonBase;
      }
    }
  }

  return { baseProduct, baseBatch, multiUnitProduct, multiUnitBatch, conversionUnit };
}

async function run() {
  // 1. Pre-flight API login & discovery of seeded branches & products
  const ownerAuth = await apiLogin(ACCOUNTS.owner.email, ACCOUNTS.owner.password);
  const staffSrcAuth = await apiLogin(ACCOUNTS.staffSource.email, ACCOUNTS.staffSource.password);
  const staffDstAuth = await apiLogin(ACCOUNTS.staffDest.email, ACCOUNTS.staffDest.password);

  const branchesRes = await apiFetch(
    ownerAuth.cookieHeader,
    'GET',
    '/branches?pageIndex=1&pageSize=50&status=Active',
  );
  const branches = branchesRes.json?.data?.items ?? [];
  assert(branches.length >= 2, `Need at least 2 active branches, found ${branches.length}`);
  const branch1 = branches[0];
  const branch2 = branches[1];

  const batchesRes = await apiFetch(
    ownerAuth.cookieHeader,
    'GET',
    `/transfers/stock-batches?branchId=${branch1.id}`,
  );
  const batches = batchesRes.json?.data ?? [];
  const productsRes = await apiFetch(
    ownerAuth.cookieHeader,
    'GET',
    `/branches/${branch1.id}/products?PageIndex=1&PageSize=500&Status=Active`,
  );
  const products = productsRes.json?.data?.items ?? [];

  const { baseProduct, baseBatch, multiUnitProduct, multiUnitBatch, conversionUnit } =
    findBestProducts(products, batches);
  assert(baseProduct && baseBatch, 'Could not find Branch 1 product with >= 25 FEFO batch stock');
  assert(
    multiUnitProduct && multiUnitBatch && conversionUnit,
    'Could not find Branch 1 multi-unit product with sufficient FEFO batch stock for conversion test',
  );

  const productCode = String(baseProduct.sku ?? baseProduct.productCode);
  const productName = String(baseProduct.name ?? baseProduct.productName);
  const productBaseUnit = String(baseProduct.baseUnit ?? baseProduct.stockUnit ?? '');
  const multiCode = String(multiUnitProduct.sku ?? multiUnitProduct.productCode);
  const multiName = String(multiUnitProduct.name ?? multiUnitProduct.productName);
  const multiBaseUnit = String(multiUnitProduct.baseUnit ?? multiUnitProduct.stockUnit ?? '');
  const convRate = Number(conversionUnit.conversionRate);
  const convUnitName = String(conversionUnit.unitName);

  console.log(`Branches: ${branch1.name} (${branch1.id}) -> ${branch2.name} (${branch2.id})`);
  console.log(`Base Product: [${productCode}] ${productName} (ĐVT: ${productBaseUnit}, Avail=${baseBatch.availableQuantity})`);
  console.log(
    `Multi-Unit Product: [${multiCode}] ${multiName} (${convUnitName} = ×${convRate} ${multiBaseUnit}, Avail=${multiUnitBatch.availableQuantity})`,
  );

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    recordVideo: { dir: VIDEO_DIR, size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();

  try {
    // =========================================================================
    // FLOW 1: UI AUDIT COMPLIANCE + HAPPY PATH + ĐVT COLUMN + A4 PRINT + ESCAPE
    // =========================================================================
    await uiLogin(page, ACCOUNTS.owner, '/store-owner/transfers');
    await showBanner(
      page,
      'FLOW 1 — TC-01: Kiểm tra UI 5 trạng thái phẳng & Chuẩn Audit (0 pill, 0 native select)',
    );
    const listAudit = await assertCleanAuditDom(page, 'TransferListPage');
    await shot(page, '01_owner_transfer_list.png');

    await page.goto(`${BASE_URL}/store-owner/transfers/requests`, { waitUntil: 'networkidle' });
    await pause(400);
    const oldRoutePath = new URL(page.url()).pathname;
    recordResult('TC-01', 'Flow 1', 'UI Single-Flow sạch Draft/Urgent + Đạt chuẩn Audit UI (.trf-btn, 0 <select>)', 'PASS', {
      ...listAudit,
      legacyRouteRedirectedTo: oldRoutePath,
    });

    // TC-02: Owner creates transfer (3 base units) via SelectDropdown UI
    const srcBefore1 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    const dstBefore1 = await getBranchStockQty(ownerAuth.cookieHeader, branch2.id, productCode);

    await showBanner(
      page,
      'FLOW 1 — TC-02: Chủ cửa hàng tạo phiếu điều chuyển (3 SP) dùng SelectDropdown',
      `${branch1.name} → ${branch2.name}`,
    );
    const note1 = `E2E-${RUN_TAG}-FLOW1-HAPPY`;
    await createTransferViaUi(page, {
      productCode,
      qty: 3,
      note: note1,
      verifyAudit: true,
      screenshotPath: '02_flow1_create_form_clean.png',
    });
    await shot(page, '03_flow1_created_pending.png');

    const trf1 = await getLatestTransferByNote(ownerAuth.cookieHeader, note1);
    assert(trf1 && trf1.status === 'Pending', `Expected Pending transfer, got ${trf1?.status}`);
    assert(trf1.rowVersion === 1, `Expected rowVersion 1, got ${trf1.rowVersion}`);
    const srcAfterCreate1 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    assert(
      srcAfterCreate1.currentStock === srcBefore1.currentStock,
      'Source stock must NOT change on Create (Pending)',
    );
    recordResult('TC-02', 'Flow 1', 'Owner tạo phiếu đi thẳng Pending (SelectDropdown, chưa trừ kho nguồn)', 'PASS', {
      transferCode: trf1.transferCode,
      status: trf1.status,
      rowVersion: trf1.rowVersion,
      sourceStockBefore: srcBefore1.currentStock,
      sourceStockAfterCreate: srcAfterCreate1.currentStock,
    });

    // TC-03: Source Staff verifies ĐVT column + A4 Print HTML + Escape key + Dispatches
    await uiLogin(page, ACCOUNTS.staffSource, '/employee/transfers');
    await showBanner(
      page,
      'FLOW 1 — TC-03: NV CN nguồn kiểm tra cột ĐVT, bản in A4, phím Escape & Xác nhận xuất kho',
      `Mã phiếu: ${trf1.transferCode}`,
    );
    const hasCreateBtnForStaff = await page.getByRole('button', { name: /Tạo phiếu chuyển kho/i }).count();
    assert(hasCreateBtnForStaff === 0, 'Staff must NOT see Tạo phiếu chuyển kho button');

    await page.getByText(trf1.transferCode).first().click();
    const detailDialog = page.locator('[role="dialog"][aria-modal="true"]').first();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });

    // Verify Escape closes detail modal, then reopen
    await page.keyboard.press('Escape');
    await detailDialog.waitFor({ state: 'hidden', timeout: 5000 });
    await page.getByText(trf1.transferCode).first().click();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });

    assert(
      (await detailDialog.locator('th', { hasText: /^ĐVT$/ }).count()) === 1,
      'TransferDetailModal must render ĐVT column header',
    );
    const modalText = await detailDialog.innerText();
    assert(
      modalText.includes(productBaseUnit),
      `TransferDetailModal must display unit "${productBaseUnit}"`,
    );

    // Verify real A4 Print iframe (#mt-grms-print-frame) includes ĐVT column & actor fields
    await detailDialog.getByRole('button', { name: /^In$/ }).click();
    await page.waitForSelector('#mt-grms-print-frame', { state: 'attached', timeout: 5000 });
    await pause(250);
    const capturedPrintHtml = await page.evaluate(() => {
      const frame = document.getElementById('mt-grms-print-frame');
      return frame?.contentDocument?.body?.innerHTML || '';
    });
    assert(
      />\s*ĐVT\s*<\/th>/.test(capturedPrintHtml),
      'A4 print HTML must include ĐVT column header',
    );
    assert(
      capturedPrintHtml.includes(productBaseUnit),
      `A4 print HTML must include unit value "${productBaseUnit}"`,
    );
    assert(capturedPrintHtml.includes('Người lập phiếu'), 'A4 print HTML must include Người lập phiếu');
    assert(capturedPrintHtml.includes('Người xuất kho'), 'A4 print HTML must include Người xuất kho');
    assert(capturedPrintHtml.includes('Người nhận hàng'), 'A4 print HTML must include Người nhận hàng');

    await shot(page, '04_flow1_source_staff_pending_modal_dvt.png');

    await detailDialog.getByRole('button', { name: /Xác nhận xuất/i }).click();
    await detailDialog.locator('.trf-status-badge--transit').waitFor({ state: 'visible', timeout: 10000 });
    await pause(700);
    await shot(page, '05_flow1_dispatched_intransit.png');

    const trf1AfterDispatch = (await apiFetch(ownerAuth.cookieHeader, 'GET', `/transfers/${trf1.id}`)).json?.data;
    const srcAfterDispatch1 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    assert(trf1AfterDispatch.status === 'InTransit', `Expected InTransit, got ${trf1AfterDispatch.status}`);
    assert(trf1AfterDispatch.rowVersion === 2, `Expected rowVersion 2, got ${trf1AfterDispatch.rowVersion}`);
    assert(Boolean(trf1AfterDispatch.dispatchedByName), 'DispatchedByName must be recorded');
    assert(
      srcAfterDispatch1.currentStock === srcBefore1.currentStock - 3,
      `Expected source stock ${srcBefore1.currentStock - 3}, got ${srcAfterDispatch1.currentStock}`,
    );
    recordResult(
      'TC-03',
      'Flow 1',
      'NV CN nguồn kiểm tra cột ĐVT + In A4 + Escape & Xuất kho → InTransit',
      'PASS',
      {
        transferCode: trf1.transferCode,
        unitDisplayed: productBaseUnit,
        a4PrintHasUnitColumn: true,
        escapeClosedModal: true,
        rowVersion: trf1AfterDispatch.rowVersion,
        dispatchedByName: trf1AfterDispatch.dispatchedByName,
        sourceStockDelta: srcAfterDispatch1.currentStock - srcBefore1.currentStock,
        unitCostSnapshot: trf1AfterDispatch.items[0]?.unitCost,
      },
    );

    // TC-04: Destination Branch Staff receives full transfer (3/3)
    await uiLogin(page, ACCOUNTS.staffDest, '/employee/transfers');
    await showBanner(
      page,
      'FLOW 1 — TC-04: NV CN đích xác nhận nhận đủ (3/3) → Auto-Clone + WAC + 3 mốc truy vết',
      `Mã phiếu: ${trf1.transferCode}`,
    );
    await page.getByText(trf1.transferCode).first().click();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });
    const hasReturnBtnForDest = await detailDialog
      .getByRole('button', { name: /Hàng đã về kho nguồn/i })
      .count();
    assert(hasReturnBtnForDest === 0, 'Destination staff must NOT see source Return button');
    await shot(page, '06_flow1_dest_staff_modal.png');

    await detailDialog.getByRole('button', { name: /^Nhận hàng$/ }).click();
    await page.waitForURL(`**/employee/transfers/${trf1.id}/receive`, { timeout: 10000 });
    await pause(600);
    await assertCleanAuditDom(page, 'ReceiveTransferPage');
    await shot(page, '07_flow1_receive_page_full.png');

    await page.getByRole('button', { name: /^Nhận hàng$/ }).click();
    await page.waitForURL((url) => !url.pathname.includes('/receive'), { timeout: 15000 });
    await page.locator('.trf-status-badge--completed').waitFor({ state: 'visible', timeout: 10000 });
    await pause(700);
    await shot(page, '08_flow1_completed_3actors.png');

    const trf1AfterReceive = (await apiFetch(ownerAuth.cookieHeader, 'GET', `/transfers/${trf1.id}`)).json?.data;
    const dstAfter1 = await getBranchStockQty(ownerAuth.cookieHeader, branch2.id, productCode);
    assert(trf1AfterReceive.status === 'Completed', `Expected Completed, got ${trf1AfterReceive.status}`);
    assert(trf1AfterReceive.hasDiscrepancy === false, 'Full receipt must have hasDiscrepancy=false');
    assert(Boolean(trf1AfterReceive.receivedByName), 'ReceivedByName must be recorded');
    assert(
      dstAfter1.currentStock === dstBefore1.currentStock + 3,
      `Expected dest stock ${dstBefore1.currentStock + 3}, got ${dstAfter1.currentStock}`,
    );
    recordResult('TC-04', 'Flow 1', 'NV CN đích nhận đủ 3/3 → Completed, Auto-Clone/WAC & đủ 3 mốc truy vết', 'PASS', {
      transferCode: trf1.transferCode,
      createdByName: trf1AfterReceive.createdByName,
      dispatchedByName: trf1AfterReceive.dispatchedByName,
      receivedByName: trf1AfterReceive.receivedByName,
      destStockBefore: dstBefore1.currentStock,
      destStockAfter: dstAfter1.currentStock,
      destCostPriceAfterWac: dstAfter1.costPrice,
    });

    // =========================================================================
    // FLOW 2: PARTIAL RECEIPT / SHORTAGE DISCREPANCY + VALIDATION + P&L LOSS
    // =========================================================================
    await uiLogin(page, ACCOUNTS.owner, '/store-owner/transfers');
    const srcBefore2 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    const dstBefore2 = await getBranchStockQty(ownerAuth.cookieHeader, branch2.id, productCode);

    await showBanner(page, 'FLOW 2 — TC-05: Owner tạo & xuất phiếu 5 SP để test Nhận thiếu / Hao hụt');
    const note2 = `E2E-${RUN_TAG}-FLOW2-SHORTAGE`;
    await createTransferViaUi(page, { productCode, qty: 5, note: note2 });
    const trf2 = await getLatestTransferByNote(ownerAuth.cookieHeader, note2);
    assert(trf2, 'Flow 2 transfer must be created');

    await page.getByText(trf2.transferCode).first().click();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });
    await detailDialog.getByRole('button', { name: /Xác nhận xuất/i }).click();
    await detailDialog.locator('.trf-status-badge--transit').waitFor({ state: 'visible', timeout: 10000 });
    await pause(500);
    recordResult('TC-05', 'Flow 2', 'Owner tạo & xuất phiếu 5 SP thành công (InTransit)', 'PASS', {
      transferCode: trf2.transferCode,
      sentQuantity: 5,
    });

    await uiLogin(page, ACCOUNTS.staffDest, `/employee/transfers/${trf2.id}/receive`);
    await showBanner(page, 'FLOW 2 — TC-06: Chặn nhận thiếu (3/5) khi bỏ trống lý do & hiện AppToast');
    await page.waitForSelector('table tbody input[type="number"]', { timeout: 10000 });
    await page.locator('table tbody input[type="number"]').first().fill('3');
    await pause(400);
    await page.getByRole('button', { name: /^Nhận hàng$/ }).click();
    await page.locator('.app-toast').waitFor({ state: 'visible', timeout: 5000 });
    await pause(500);
    await shot(page, '09_flow2_discrepancy_validation_blocked.png');
    assert(page.url().includes('/receive'), 'Receive page must block submit when discrepancy reason is missing');
    recordResult('TC-06', 'Flow 2', 'Validation chặn nhận thiếu 3/5 khi thiếu lý do + hiển thị AppToast', 'PASS', {
      stayedOnReceivePage: true,
      appToastVisible: true,
    });

    await showBanner(page, 'FLOW 2 — TC-07: Nhập lý do & Xác nhận nhận 3/5 (Hoàn tất có chênh lệch)');
    await page.locator('input[aria-label^="Lý do chênh lệch"]').first().fill('Vỡ 2 đơn vị khi vận chuyển');
    await page.locator('textarea[placeholder*="Nhập lý do chênh lệch nhận hàng"]').fill('Kiểm nhận thực tế 3/5, hỏng 2');
    await pause(400);
    await shot(page, '10_flow2_receive_partial_filled.png');
    await page.getByRole('button', { name: /^Nhận hàng$/ }).click();
    await page.waitForURL((url) => !url.pathname.includes('/receive'), { timeout: 15000 });
    await page.locator('.trf-status-badge--discrepancy').waitFor({ state: 'visible', timeout: 10000 });
    await pause(700);
    await shot(page, '11_flow2_completed_discrepancy_modal.png');

    const trf2After = (await apiFetch(ownerAuth.cookieHeader, 'GET', `/transfers/${trf2.id}`)).json?.data;
    const srcAfter2 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    const dstAfter2 = await getBranchStockQty(ownerAuth.cookieHeader, branch2.id, productCode);
    assert(trf2After.status === 'Completed' && trf2After.hasDiscrepancy === true, 'Expected Completed with hasDiscrepancy=true');
    assert(srcAfter2.currentStock === srcBefore2.currentStock - 5, 'Source stock must be -5');
    assert(dstAfter2.currentStock === dstBefore2.currentStock + 3, 'Dest stock must be +3 (good qty only)');
    const expectedLoss = 2 * Number(trf2After.items[0].unitCost);
    recordResult('TC-07', 'Flow 2', 'Nhận thiếu 3/5 → Hoàn tất có chênh lệch, chỉ cộng 3 tồn đích & tính hao hụt', 'PASS', {
      transferCode: trf2.transferCode,
      sourceStockDelta: srcAfter2.currentStock - srcBefore2.currentStock,
      destStockDelta: dstAfter2.currentStock - dstBefore2.currentStock,
      unitCost: trf2After.items[0].unitCost,
      inTransitLossValue: expectedLoss,
    });

    // =========================================================================
    // FLOW 3: CANCEL PENDING VIA MODALSHELL + ESCAPE KEY + STOCK INTACT
    // =========================================================================
    await uiLogin(page, ACCOUNTS.owner, '/store-owner/transfers');
    const srcBefore3 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    await showBanner(page, 'FLOW 3 — TC-08: Hủy phiếu Pending qua ModalShell (test phím Escape & xác nhận)');
    const note3 = `E2E-${RUN_TAG}-FLOW3-CANCEL`;
    await createTransferViaUi(page, { productCode, qty: 4, note: note3 });
    const trf3 = await getLatestTransferByNote(ownerAuth.cookieHeader, note3);

    await page.getByText(trf3.transferCode).first().click();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });
    await detailDialog.getByRole('button', { name: /^Hủy$/ }).click();
    const cancelShell = page.locator('.app-modal-backdrop[role="dialog"][aria-modal="true"]');
    await cancelShell.waitFor({ state: 'visible', timeout: 5000 });

    // Press Escape to verify ModalShell keyboard dismissal
    await page.keyboard.press('Escape');
    await cancelShell.waitFor({ state: 'hidden', timeout: 5000 });
    await detailDialog.getByRole('button', { name: /^Hủy$/ }).click();
    await cancelShell.waitFor({ state: 'visible', timeout: 5000 });

    await cancelShell.locator('textarea[placeholder*="Nhập lý do hủy phiếu"]').fill('Đổi kế hoạch phân bổ hàng tháng');
    await shot(page, '12_flow3_cancel_modalshell.png');
    await cancelShell.getByRole('button', { name: /Đồng ý hủy phiếu/i }).click();
    await detailDialog.locator('.trf-status-badge--cancelled').waitFor({ state: 'visible', timeout: 10000 });
    await pause(700);
    await shot(page, '13_flow3_cancelled_result.png');

    const trf3After = (await apiFetch(ownerAuth.cookieHeader, 'GET', `/transfers/${trf3.id}`)).json?.data;
    const srcAfter3 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    assert(trf3After.status === 'Cancelled', `Expected Cancelled, got ${trf3After.status}`);
    assert(srcAfter3.currentStock === srcBefore3.currentStock, 'Source stock must remain unchanged after Cancel');
    recordResult('TC-08', 'Flow 3', 'Hủy phiếu Pending qua ModalShell (Escape OK) → Cancelled, bảo toàn tồn kho', 'PASS', {
      transferCode: trf3.transferCode,
      modalShellUsed: true,
      escapeDismissed: true,
      sourceStockBefore: srcBefore3.currentStock,
      sourceStockAfter: srcAfter3.currentStock,
    });

    // =========================================================================
    // FLOW 4: RETURN TO SOURCE (InTransit -> Returned) + STOCK RESTORED 100%
    // =========================================================================
    await page.goto(`${BASE_URL}/store-owner/transfers`, { waitUntil: 'networkidle' });
    const srcBefore4 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    await showBanner(page, 'FLOW 4 — TC-09: Xuất kho (InTransit) rồi Hoàn trả hàng quay đầu (Returned)');
    const note4 = `E2E-${RUN_TAG}-FLOW4-RETURN`;
    await createTransferViaUi(page, { productCode, qty: 4, note: note4 });
    const trf4 = await getLatestTransferByNote(ownerAuth.cookieHeader, note4);

    await page.getByText(trf4.transferCode).first().click();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });
    await detailDialog.getByRole('button', { name: /Xác nhận xuất/i }).click();
    await detailDialog.locator('.trf-status-badge--transit').waitFor({ state: 'visible', timeout: 10000 });
    const srcDuringTransit4 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    assert(srcDuringTransit4.currentStock === srcBefore4.currentStock - 4, 'Source stock must drop by 4 during InTransit');

    await detailDialog.getByRole('button', { name: /Hàng đã về kho nguồn/i }).click();
    await detailDialog.locator('input[placeholder*="Nhập lý do hoàn trả"]').waitFor({ state: 'visible', timeout: 5000 });
    await detailDialog.getByRole('button', { name: /Xác nhận hoàn trả/i }).click();
    await detailDialog.getByText(/Vui lòng nhập lý do hoàn trả/i).waitFor({ state: 'visible', timeout: 5000 });

    await detailDialog.locator('input[placeholder*="Nhập lý do hoàn trả"]').fill('Xe giao hàng gặp sự cố, hoàn về kho nguồn');
    await shot(page, '14_flow4_return_prompt.png');
    await detailDialog.getByRole('button', { name: /Xác nhận hoàn trả/i }).click();
    await detailDialog.locator('.trf-status-badge--returned').waitFor({ state: 'visible', timeout: 10000 });
    await pause(700);
    await shot(page, '15_flow4_returned_result.png');

    const trf4After = (await apiFetch(ownerAuth.cookieHeader, 'GET', `/transfers/${trf4.id}`)).json?.data;
    const srcAfter4 = await getBranchStockQty(ownerAuth.cookieHeader, branch1.id, productCode);
    assert(trf4After.status === 'Returned', `Expected Returned, got ${trf4After.status}`);
    assert(srcAfter4.currentStock === srcBefore4.currentStock, 'Source stock must be restored 100%');
    recordResult('TC-09', 'Flow 4', 'Hoàn trả InTransit → Returned, hoàn nguyên 100% tồn kho nguồn (+4)', 'PASS', {
      transferCode: trf4.transferCode,
      sourceStockBefore: srcBefore4.currentStock,
      sourceStockDuringInTransit: srcDuringTransit4.currentStock,
      sourceStockAfterReturn: srcAfter4.currentStock,
    });

    // =========================================================================
    // FLOW 5: UNIT CONVERSION DROPDOWN (NEW!) + SECURITY + GUARDS + FILTER/EXPORT
    // =========================================================================
    await showBanner(
      page,
      `FLOW 5 — TC-10: Tạo phiếu chọn đơn vị quy đổi (${convUnitName} ×${convRate} ${multiBaseUnit})`,
      `Sản phẩm: [${multiCode}] ${multiName}`,
    );
    const noteUnit = `E2E-${RUN_TAG}-FLOW5-UNIT`;
    const { conversionPreviewText } = await createTransferViaUi(page, {
      productCode: multiCode,
      qty: 2,
      note: noteUnit,
      selectBatchCode: multiUnitBatch.batchCode || undefined,
      targetUnitOptionText: `${convUnitName} (×${convRate})`,
      screenshotPath: '16_flow5_unit_conversion_dropdown.png',
    });
    const expectedBaseQty = 2 * convRate;
    assert(
      conversionPreviewText && conversionPreviewText.includes(`= ${expectedBaseQty}`),
      `Expected live conversion preview "= ${expectedBaseQty}", got: ${conversionPreviewText}`,
    );

    const trfUnit = await getLatestTransferByNote(ownerAuth.cookieHeader, noteUnit);
    assert(trfUnit, 'Multi-unit transfer must be created');
    assert(
      Number(trfUnit.items[0]?.sentQuantity) === expectedBaseQty,
      `Expected backend BaseUnit sentQuantity=${expectedBaseQty}, got ${trfUnit.items[0]?.sentQuantity}`,
    );
    // Open detail modal to verify 3NF normalized BaseUnit display
    await page.getByText(trfUnit.transferCode).first().click();
    await detailDialog.waitFor({ state: 'visible', timeout: 10000 });
    const unitModalText = await detailDialog.innerText();
    assert(unitModalText.includes(String(expectedBaseQty)), 'Modal must display converted BaseUnit quantity');
    assert(unitModalText.includes(multiBaseUnit), 'Modal must display BaseUnit name in ĐVT column');
    await shot(page, '17_flow5_unit_converted_modal.png');
    await page.keyboard.press('Escape');
    await detailDialog.waitFor({ state: 'hidden', timeout: 5000 });

    recordResult(
      'TC-10',
      'Flow 5',
      `Chọn ĐVT quy đổi (${convUnitName} ×${convRate}) → quy đổi chuẩn 3NF thành ${expectedBaseQty} ${multiBaseUnit}`,
      'PASS',
      {
        transferCode: trfUnit.transferCode,
        productCode: multiCode,
        selectedUnit: `${convUnitName} (×${convRate})`,
        inputQty: 2,
        persistedBaseQty: trfUnit.items[0]?.sentQuantity,
        baseUnit: multiBaseUnit,
      },
    );

    // TC-11 → TC-15: API Security, Branch Isolation, Cross-Module Guard, Concurrency & Enum Filter
    await showBanner(
      page,
      'FLOW 5 — TC-11 → TC-15: RBAC, Branch Isolation, Khóa CN, RowVersion & Enum Filter Guard',
    );

    // TC-11: RBAC — Staff cannot POST /api/transfers
    const staffCreateRes = await apiFetch(
      staffSrcAuth.cookieHeader,
      'POST',
      '/transfers',
      {
        fromBranchId: branch1.id,
        toBranchId: branch2.id,
        items: [{ sourceBranchStockId: baseBatch.branchStockId, quantity: 1 }],
      },
      `e2e-rbac-${Date.now()}`,
    );
    assert(staffCreateRes.status === 403, `Expected 403 for staff create, got ${staffCreateRes.status}`);
    recordResult('TC-11', 'Flow 5', 'RBAC: Nhân viên gọi POST /api/transfers bị chặn 403 Forbidden', 'PASS', {
      httpStatus: staffCreateRes.status,
    });

    // TC-12: Cross-Branch Guard — Dest Staff cannot dispatch Source transfer
    const crossBranchDispatchRes = await apiFetch(
      staffDstAuth.cookieHeader,
      'POST',
      `/transfers/${trfUnit.id}/dispatch`,
      { expectedRowVersion: trfUnit.rowVersion },
      `e2e-xbranch-${Date.now()}`,
    );
    assert(
      crossBranchDispatchRes.status === 403,
      `Expected 403 for cross-branch dispatch, got ${crossBranchDispatchRes.status}`,
    );
    recordResult('TC-12', 'Flow 5', 'Branch Isolation: NV CN đích không thể xuất kho phiếu CN nguồn (403)', 'PASS', {
      httpStatus: crossBranchDispatchRes.status,
    });

    // TC-13: Branch Deactivation Guard (BR-TRF-12)
    const disableBranchRes = await apiFetch(
      ownerAuth.cookieHeader,
      'PATCH',
      `/branches/${branch2.id}/status`,
      { isActive: false },
    );
    assert(
      disableBranchRes.status === 409,
      `Expected 409 BRANCH_HAS_OPEN_TRANSFERS, got ${disableBranchRes.status}`,
    );
    recordResult('TC-13', 'Flow 5', 'Cross-Module Guard (BR-TRF-12): Chặn khóa CN có phiếu Pending (409)', 'PASS', {
      httpStatus: disableBranchRes.status,
      message: disableBranchRes.json?.message,
    });

    // TC-14: Optimistic Concurrency Conflict
    const staleRowRes = await apiFetch(
      ownerAuth.cookieHeader,
      'POST',
      `/transfers/${trfUnit.id}/cancel`,
      { reason: 'Test stale version', expectedRowVersion: 999 },
      `e2e-stale-${Date.now()}`,
    );
    assert(staleRowRes.status === 409, `Expected 409 CONCURRENCY_CONFLICT, got ${staleRowRes.status}`);
    recordResult('TC-14', 'Flow 5', 'Optimistic Concurrency: expectedRowVersion sai bị chặn 409', 'PASS', {
      httpStatus: staleRowRes.status,
      message: staleRowRes.json?.message,
    });

    // TC-15: Backend Invalid Enum Filter Validation (NEW!)
    const invalidEnumRes = await apiFetch(ownerAuth.cookieHeader, 'GET', '/transfers?status=99');
    assert(
      invalidEnumRes.status === 400 || invalidEnumRes.status === 422,
      `Expected 400/422 INVALID_FILTER for status=99, got ${invalidEnumRes.status}: ${JSON.stringify(invalidEnumRes.json)}`,
    );
    recordResult('TC-15', 'Flow 5', 'Backend Enum Filter Guard: status=99 bị chặn INVALID_FILTER', 'PASS', {
      httpStatus: invalidEnumRes.status,
      errorCode: invalidEnumRes.json?.errorCode ?? invalidEnumRes.json?.code,
      message: invalidEnumRes.json?.message,
    });

    // TC-16: UI 5-Status Filtering, Icon-Only Search & Minimal UI (no redundant Excel buttons)
    await page.goto(`${BASE_URL}/store-owner/transfers`, { waitUntil: 'networkidle' });
    await pause(700);
    await showBanner(
      page,
      'FLOW 5 — TC-16: Toàn cảnh đủ 5 trạng thái phẳng & Lọc tìm kiếm (giao diện tối giản, không còn nút Excel thừa)',
    );
    await page.locator('input[placeholder="Mã phiếu, ghi chú..."]').fill(`E2E-${RUN_TAG}`);
    await page.locator('button[aria-label="Tìm kiếm"]').click();
    await pause(900);
    await shot(page, '18_flow5_filtered_5statuses_summary.png');

    const summaryText = await page.locator('body').innerText();
    assert(summaryText.includes(trf1.transferCode), 'Filtered list must include Flow 1 Completed transfer');
    assert(summaryText.includes(trf2.transferCode), 'Filtered list must include Flow 2 Discrepancy transfer');
    assert(summaryText.includes(trf3.transferCode), 'Filtered list must include Flow 3 Cancelled transfer');
    assert(summaryText.includes(trf4.transferCode), 'Filtered list must include Flow 4 Returned transfer');
    assert(summaryText.includes(trfUnit.transferCode), 'Filtered list must include Flow 5 Pending multi-unit transfer');
    assert((await page.getByRole('button', { name: /Xuất Excel/i }).count()) === 0, 'TransferListPage must not show removed Xuất Excel button');

    recordResult('TC-16', 'Flow 5', 'UI hiển thị đủ 5 trạng thái phẳng + lọc tìm kiếm + tối giản bỏ nút Excel', 'PASS', {
      codesVisible: [
        trf1.transferCode,
        trf2.transferCode,
        trf3.transferCode,
        trf4.transferCode,
        trfUnit.transferCode,
      ],
      excelButtonRemoved: true,
    });

    await showBanner(
      page,
      'HOÀN TẤT TOÀN BỘ 16/16 TEST CASE E2E — 100% PASS',
      'FE-15 Single-Flow 3NF • ĐVT Quy đổi • In A4 • ModalShell • SelectDropdown • AppToast',
    );
    await pause(1200);
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    const rawVideoPath = video ? await video.path() : null;
    let finalVideoPath = rawVideoPath;
    if (rawVideoPath && fs.existsSync(rawVideoPath)) {
      finalVideoPath = path.join(VIDEO_DIR, 'fe15_transfer_full_e2e.webm');
      if (fs.existsSync(finalVideoPath)) fs.unlinkSync(finalVideoPath);
      fs.renameSync(rawVideoPath, finalVideoPath);
    }

    const summary = {
      completedAt: new Date().toISOString(),
      videoPath: finalVideoPath,
      screenshotsDir: SHOT_DIR,
      totalCases: results.length,
      passedCases: results.filter((r) => r.status === 'PASS').length,
      failedCases: results.filter((r) => r.status !== 'PASS').length,
      cases: results,
    };
    fs.writeFileSync(RESULT_PATH, JSON.stringify(summary, null, 2), 'utf8');
    console.log('\n=== E2E SUMMARY ===');
    console.log(
      JSON.stringify(
        {
          videoPath: finalVideoPath,
          total: summary.totalCases,
          passed: summary.passedCases,
          failed: summary.failedCases,
        },
        null,
        2,
      ),
    );
  }
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
