/* PrintCost — 3D Print Quote Calculator
   Formulas ported 1:1 from Cast_Calculator.xlsx (Calculator + "Don't Change" sheets)
*/

const STORAGE_KEYS = {
  settings: 'printcost_settings_v1',
  products: 'printcost_products_v1',
  calc: 'printcost_calc_v1',
  business: 'printcost_business_v1'
};

const DEFAULT_SETTINGS = {
  printerWattage: 150,   // Don't Change!A15 (purple)
  electricityRate: 25,   // Don't Change!C15 (purple)
  spoolWeight: 1000,     // Don't Change!A4
  printerCost: 50000,    // Don't Change!A21
  printerLife: 5000      // Don't Change!B21
};

const DEFAULT_BUSINESS = {
  logo: '',            // data URL of uploaded logo
  name: '',
  address: '',
  mobile: '',
  email: '',
  instagram: '',
  website: '',
  gst: ''
};

const DEFAULT_CALC = {
  product: '',
  customer: '',
  customerMobile: '',
  customerAddress: '',
  filamentPrice: 1200,   // Calculator!E6 (yellow)
  weight: 60,             // Calculator!E8 (yellow)
  printTime: 3.5,          // Calculator!E10 (yellow)
  postPrintLabour: 200,   // Calculator!E12 (yellow)
  packing: 300            // Calculator!E16 (yellow)
};

const INPUT_FIELDS = [
  { key: 'filamentPrice', label: 'Filament price', unit: 'per 1 kg spool', prefix: '₹', step: '1' },
  { key: 'weight',        label: 'Item weight', unit: 'grams of filament used', prefix: '', suffix: 'g', step: '1' },
  { key: 'printTime',     label: 'Printing time', unit: 'hours on the printer', prefix: '', suffix: 'hr', step: '0.1' },
  { key: 'postPrintLabour', label: 'Post-printing labour', unit: 'cleanup, supports, painting etc.', prefix: '₹', step: '1' },
  { key: 'packing',       label: 'Packing & shipping', unit: 'box, bubble wrap, courier', prefix: '₹', step: '1' },
];

function loadJSON(key, fallback){
  try{
    const raw = localStorage.getItem(key);
    if(!raw) return structuredCloneSafe(fallback);
    return Object.assign(structuredCloneSafe(fallback), JSON.parse(raw));
  }catch(e){ return structuredCloneSafe(fallback); }
}
function structuredCloneSafe(o){ return JSON.parse(JSON.stringify(o)); }
function saveJSON(key, val){ localStorage.setItem(key, JSON.stringify(val)); }

let settings = loadJSON(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
let business = loadJSON(STORAGE_KEYS.business, DEFAULT_BUSINESS);
let calcState = loadJSON(STORAGE_KEYS.calc, DEFAULT_CALC);
let products = (() => {
  try{ const raw = localStorage.getItem(STORAGE_KEYS.products); return raw ? JSON.parse(raw) : []; }
  catch(e){ return []; }
})();

function fmt(n){
  if(!isFinite(n)) n = 0;
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
}
function fmtInt(n){
  if(!isFinite(n)) n = 0;
  return Math.round(n).toLocaleString('en-IN');
}

/* ===== Core calculation — mirrors the spreadsheet exactly ===== */
function computeQuote(calc, cfg){
  const pricePerGram = calc.filamentPrice / cfg.spoolWeight;                 // Don't Change!C4
  const materialCost = ((calc.weight * 0.20) + calc.weight) * pricePerGram;  // Don't Change!C10 (20% wastage buffer)
  const electricityCost = (cfg.printerWattage / 1000) * calc.printTime * cfg.electricityRate; // D15
  const depreciationCost = (cfg.printerCost / cfg.printerLife) * calc.printTime;              // C21
  const totalCost = materialCost + electricityCost + depreciationCost;       // B24
  const lossCompensation = totalCost * 0.5;                                  // B25
  const profitMargin = totalCost * 0.5;                                      // B26
  const mrp = totalCost + lossCompensation + profitMargin + calc.postPrintLabour; // B28 = Calculator!E14
  const roundedMrp = Math.ceil(mrp / 10) * 10 - 1;                           // G14
  const finalMrp = mrp + calc.packing;                                      // E18
  const roundedFinalMrp = Math.ceil(finalMrp / 10) * 10 - 1;                // G18
  const gst = mrp * 0.18;                                                   // E20 (GST computed on MRP, not final MRP)
  const mrpWithGst = finalMrp + gst;                                        // E22
  const roundedMrpWithGst = Math.ceil(mrpWithGst / 10) * 10 - 1;            // G22

  return {
    pricePerGram, materialCost, electricityCost, depreciationCost, totalCost,
    lossCompensation, profitMargin, mrp, roundedMrp, finalMrp, roundedFinalMrp,
    gst, mrpWithGst, roundedMrpWithGst
  };
}

/* ===== Rendering: Calculator view ===== */
const inputRowsEl = document.getElementById('inputRows');
const outputRowsEl = document.getElementById('outputRows');
const productInput = document.getElementById('productInput');
const customerInput = document.getElementById('customerName');
const customerMobileInput = document.getElementById('customerMobile');
const customerAddressInput = document.getElementById('customerAddress');
const suggestList = document.getElementById('suggestList');
const heroAmount = document.getElementById('heroAmount');
const heroSub = document.getElementById('heroSub');

function renderInputRows(){
  inputRowsEl.innerHTML = INPUT_FIELDS.map(f => `
    <div class="input-row">
      <label>${f.label}<span class="unit">${f.unit}</span></label>
      <div class="field">
        ${f.prefix ? `<span class="prefix">${f.prefix}</span>` : ''}
        <input type="number" inputmode="decimal" step="${f.step}" data-key="${f.key}" value="${calcState[f.key]}">
        ${f.suffix ? `<span class="prefix">${f.suffix}</span>` : ''}
      </div>
    </div>
  `).join('');
  inputRowsEl.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', () => {
      const key = inp.dataset.key;
      const v = parseFloat(inp.value);
      calcState[key] = isNaN(v) ? 0 : v;
      saveJSON(STORAGE_KEYS.calc, calcState);
      renderOutputs();
    });
  });
}

function renderOutputs(){
  const q = computeQuote(calcState, settings);

  outputRowsEl.innerHTML = `
    <div class="output-row dim"><span class="lbl">Filament price / gram</span><span class="val">₹${fmt(q.pricePerGram)}</span></div>
    <div class="output-row dim"><span class="lbl">Material cost</span><span class="val">₹${fmt(q.materialCost)}</span></div>
    <div class="output-row dim"><span class="lbl">Electricity cost</span><span class="val">₹${fmt(q.electricityCost)}</span></div>
    <div class="output-row dim"><span class="lbl">Printer depreciation</span><span class="val">₹${fmt(q.depreciationCost)}</span></div>
    <div class="output-row"><span class="lbl">Total production cost</span><span class="val">₹${fmt(q.totalCost)}</span></div>
    <div class="output-row dim"><span class="lbl">Loss compensation (50%)</span><span class="val">₹${fmt(q.lossCompensation)}</span></div>
    <div class="output-row dim"><span class="lbl">Profit margin (50%)</span><span class="val">₹${fmt(q.profitMargin)}</span></div>
    <div class="output-row"><span class="lbl">MRP</span><span class="val">₹${fmt(q.mrp)} <small style="color:var(--muted)">(₹${fmtInt(q.roundedMrp)})</small></span></div>
    <div class="output-row"><span class="lbl">Final MRP <small style="color:var(--muted)">(+ packing)</small></span><span class="val">₹${fmt(q.finalMrp)} <small style="color:var(--muted)">(₹${fmtInt(q.roundedFinalMrp)})</small></span></div>
    <div class="output-row dim"><span class="lbl">GST 18%</span><span class="val">₹${fmt(q.gst)}</span></div>
    <div class="output-row"><span class="lbl">MRP with GST</span><span class="val">₹${fmt(q.mrpWithGst)} <small style="color:var(--muted)">(₹${fmtInt(q.roundedMrpWithGst)})</small></span></div>
  `;

  heroAmount.textContent = fmtInt(q.roundedMrpWithGst);
  heroSub.textContent = `MRP ₹${fmtInt(q.roundedMrp)} + GST 18% ₹${fmt(q.gst)}`;

  return q;
}

/* ===== Product picker on Calculator tab ===== */
productInput.value = calcState.product || '';
customerInput.value = calcState.customer || '';
customerMobileInput.value = calcState.customerMobile || '';
customerAddressInput.value = calcState.customerAddress || '';
productInput.addEventListener('input', () => {
  calcState.product = productInput.value;
  saveJSON(STORAGE_KEYS.calc, calcState);
  renderSuggestions(productInput.value);
});
customerInput.addEventListener('input', () => {
  calcState.customer = customerInput.value;
  saveJSON(STORAGE_KEYS.calc, calcState);
});
customerMobileInput.addEventListener('input', () => {
  calcState.customerMobile = customerMobileInput.value;
  saveJSON(STORAGE_KEYS.calc, calcState);
});
customerAddressInput.addEventListener('input', () => {
  calcState.customerAddress = customerAddressInput.value;
  saveJSON(STORAGE_KEYS.calc, calcState);
});
productInput.addEventListener('focus', () => renderSuggestions(productInput.value));
document.addEventListener('click', (e) => {
  if(!e.target.closest('.product-field')) suggestList.style.display = 'none';
});

function renderSuggestions(query){
  const q = (query || '').trim().toLowerCase();
  const matches = products.filter(p => p.name.toLowerCase().includes(q));
  if(matches.length === 0){
    suggestList.style.display = 'none';
    return;
  }
  suggestList.innerHTML = matches.slice(0, 8).map(p => `
    <div class="suggest-item" data-id="${p.id}">
      <span>${escapeHtml(p.name)}</span>
      <span class="meta">${p.weight ? p.weight+'g' : ''}${p.weight && p.time ? ' · ' : ''}${p.time ? p.time+'hr' : ''}</span>
    </div>
  `).join('');
  suggestList.style.display = 'block';
  suggestList.querySelectorAll('.suggest-item').forEach(el => {
    el.addEventListener('click', () => {
      const p = products.find(x => x.id === el.dataset.id);
      if(!p) return;
      productInput.value = p.name;
      calcState.product = p.name;
      if(p.weight) calcState.weight = p.weight;
      if(p.time) calcState.printTime = p.time;
      saveJSON(STORAGE_KEYS.calc, calcState);
      renderInputRows();
      renderOutputs();
      suggestList.style.display = 'none';
      showToast(`Loaded "${p.name}"`);
    });
  });
}

function escapeHtml(s){
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ===== Share quote (Final MRP excl. GST + incl. GST) ===== */
document.getElementById('shareBtn').addEventListener('click', async () => {
  const q = renderOutputs();
  const name = calcState.product ? calcState.product : 'this item';
  const mrpExclGst = q.roundedFinalMrp;          // Final MRP including packing, excl. GST
  const mrpInclGst = q.roundedMrpWithGst;        // Final MRP including GST
  const text =
`Quote for ${name}

MRP (excl. GST): ₹${fmtInt(mrpExclGst)}
MRP including GST: ₹${fmtInt(mrpInclGst)}

Generated with PrintCost`;
  if(navigator.share){
    try{ await navigator.share({ title: 'Print Quote', text }); }
    catch(e){ /* user cancelled */ }
  } else {
    try{
      await navigator.clipboard.writeText(text);
      showToast('Quote copied to clipboard');
    }catch(e){
      showToast('Could not copy — select text manually');
    }
  }
});

document.getElementById('resetCalcBtn').addEventListener('click', () => {
  calcState = structuredCloneSafe(DEFAULT_CALC);
  saveJSON(STORAGE_KEYS.calc, calcState);
  productInput.value = '';
  customerInput.value = '';
  customerMobileInput.value = '';
  customerAddressInput.value = '';
  renderInputRows();
  renderOutputs();
  showToast('Calculator reset');
});

/* ===== Products view ===== */
const productListEl = document.getElementById('productList');
const productSearch = document.getElementById('productSearch');
const addProductFab = document.getElementById('addProductFab');
const modalBackdrop = document.getElementById('productModalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const pmName = document.getElementById('pm_name');
const pmWeight = document.getElementById('pm_weight');
const pmTime = document.getElementById('pm_time');
let editingId = null;

function uid(){ return 'p_' + Math.random().toString(36).slice(2, 10); }

function renderProducts(){
  const q = (productSearch.value || '').trim().toLowerCase();
  const filtered = products.filter(p => p.name.toLowerCase().includes(q));

  if(products.length === 0){
    productListEl.innerHTML = `
      <div class="empty-state">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20.59 13.41L13.42 20.58a2 2 0 01-2.83 0L2.59 12.58a2 2 0 010-2.83l7.17-7.17A2 2 0 0111.41 2H18a2 2 0 012 2v6.59a2 2 0 01-.41 1.82z"/></svg>
        <p>No products saved yet.<br>Tap + to add the items you print often —<br>you'll be able to search and load them<br>straight into the calculator.</p>
      </div>`;
    return;
  }
  if(filtered.length === 0){
    productListEl.innerHTML = `<div class="empty-state"><p>No products match "${escapeHtml(productSearch.value)}"</p></div>`;
    return;
  }

  productListEl.innerHTML = filtered.map(p => `
    <div class="product-card">
      <div class="info">
        <div class="name">${escapeHtml(p.name)}</div>
        <div class="chips">
          ${p.weight ? `<span class="chip">${p.weight} g</span>` : ''}
          ${p.time ? `<span class="chip">${p.time} hr</span>` : ''}
        </div>
      </div>
      <button class="icon-btn use" data-act="use" data-id="${p.id}" title="Use in calculator">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
      </button>
      <button class="icon-btn" data-act="edit" data-id="${p.id}" title="Edit">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
      </button>
      <button class="icon-btn" data-act="del" data-id="${p.id}" title="Delete">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z"/></svg>
      </button>
    </div>
  `).join('');

  productListEl.querySelectorAll('[data-act="use"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = products.find(x => x.id === btn.dataset.id);
      if(!p) return;
      calcState.product = p.name;
      if(p.weight) calcState.weight = p.weight;
      if(p.time) calcState.printTime = p.time;
      saveJSON(STORAGE_KEYS.calc, calcState);
      switchView('calculator');
      productInput.value = p.name;
      renderInputRows();
      renderOutputs();
      showToast(`Loaded "${p.name}" into calculator`);
    });
  });
  productListEl.querySelectorAll('[data-act="edit"]').forEach(btn => {
    btn.addEventListener('click', () => openProductModal(btn.dataset.id));
  });
  productListEl.querySelectorAll('[data-act="del"]').forEach(btn => {
    btn.addEventListener('click', () => {
      products = products.filter(x => x.id !== btn.dataset.id);
      saveJSON(STORAGE_KEYS.products, products);
      renderProducts();
      showToast('Product deleted');
    });
  });
}

productSearch.addEventListener('input', renderProducts);

function openProductModal(id){
  editingId = id || null;
  if(id){
    const p = products.find(x => x.id === id);
    modalTitle.textContent = 'Edit product';
    pmName.value = p.name;
    pmWeight.value = p.weight || '';
    pmTime.value = p.time || '';
  } else {
    modalTitle.textContent = 'Add product';
    pmName.value = ''; pmWeight.value = ''; pmTime.value = '';
  }
  modalBackdrop.classList.add('open');
  setTimeout(() => pmName.focus(), 50);
}
function closeProductModal(){ modalBackdrop.classList.remove('open'); }

addProductFab.addEventListener('click', () => openProductModal(null));
document.getElementById('modalCancel').addEventListener('click', closeProductModal);
modalBackdrop.addEventListener('click', (e) => { if(e.target === modalBackdrop) closeProductModal(); });

document.getElementById('modalSave').addEventListener('click', () => {
  const name = pmName.value.trim();
  if(!name){ pmName.focus(); return; }
  const weight = pmWeight.value ? parseFloat(pmWeight.value) : null;
  const time = pmTime.value ? parseFloat(pmTime.value) : null;

  if(editingId){
    const p = products.find(x => x.id === editingId);
    p.name = name; p.weight = weight; p.time = time;
  } else {
    products.push({ id: uid(), name, weight, time });
  }
  saveJSON(STORAGE_KEYS.products, products);
  closeProductModal();
  renderProducts();
  showToast(editingId ? 'Product updated' : 'Product added');
});

/* ===== Business settings ===== */
const bizLogoInput = document.getElementById('bizLogoInput');
const bizLogoPreview = document.getElementById('bizLogoPreview');

function renderBusinessFields(){
  document.getElementById('biz_name').value = business.name || '';
  document.getElementById('biz_address').value = business.address || '';
  document.getElementById('biz_mobile').value = business.mobile || '';
  document.getElementById('biz_email').value = business.email || '';
  document.getElementById('biz_instagram').value = business.instagram || '';
  document.getElementById('biz_website').value = business.website || '';
  document.getElementById('biz_gst').value = business.gst || '';
  renderBizLogo();
}
function renderBizLogo(){
  if(business.logo){
    bizLogoPreview.innerHTML = `<img src="${business.logo}" alt="logo">`;
  } else {
    bizLogoPreview.textContent = (business.name || 'P').trim().charAt(0).toUpperCase() || 'P';
  }
}

['name','address','mobile','email','instagram','website','gst'].forEach(key => {
  document.getElementById('biz_' + key).addEventListener('input', (e) => {
    business[key] = e.target.value;
    saveJSON(STORAGE_KEYS.business, business);
    if(key === 'name') renderBizLogo();
  });
});

bizLogoInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    business.logo = reader.result;
    saveJSON(STORAGE_KEYS.business, business);
    renderBizLogo();
    showToast('Logo updated');
  };
  reader.readAsDataURL(file);
});

/* ===== Settings view (machine) ===== */
function renderSettings(){
  document.getElementById('set_printerWattage').value = settings.printerWattage;
  document.getElementById('set_electricityRate').value = settings.electricityRate;
  document.getElementById('set_spoolWeight').value = settings.spoolWeight;
  document.getElementById('set_printerCost').value = settings.printerCost;
  document.getElementById('set_printerLife').value = settings.printerLife;
}
['printerWattage','electricityRate','spoolWeight','printerCost','printerLife'].forEach(key => {
  document.getElementById('set_' + key).addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    settings[key] = isNaN(v) ? 0 : v;
    saveJSON(STORAGE_KEYS.settings, settings);
    renderOutputs();
  });
});

document.getElementById('advToggle').addEventListener('click', () => {
  document.getElementById('advBody').classList.toggle('open');
  document.getElementById('advChevron').style.transform =
    document.getElementById('advBody').classList.contains('open') ? 'rotate(180deg)' : 'rotate(0deg)';
});

document.getElementById('resetSettingsBtn').addEventListener('click', () => {
  settings = structuredCloneSafe(DEFAULT_SETTINGS);
  saveJSON(STORAGE_KEYS.settings, settings);
  renderSettings();
  renderOutputs();
  showToast('Settings reset to defaults');
});

/* ===== Estimate generation ===== */
const estimateModal = document.getElementById('estimateModal');
const estimateSheet = document.getElementById('estimateSheet');
const estimateModalTitle = document.getElementById('estimateModalTitle');
let currentEstimate = { withGst: true, html: '', shareText: '' };

/* ===== Invoice generation ===== */
const invoiceModal = document.getElementById('invoiceModal');
const invoiceSheet = document.getElementById('invoiceSheet');
const invoiceModalTitle = document.getElementById('invoiceModalTitle');
let currentInvoice = { withGst: true, html: '', shareText: '' };

function buildEstimateHtml(withGst){
  const q = computeQuote(calcState, settings);
  const productName = calcState.product && calcState.product.trim() ? escapeHtml(calcState.product.trim()) : 'Custom order';
  const customer = calcState.customer && calcState.customer.trim() ? escapeHtml(calcState.customer.trim()) : '';
  const dateStr = new Date().toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });

  const logoHtml = business.logo
    ? `<div class="es-logo"><img src="${business.logo}" alt="logo"></div>`
    : `<div class="es-logo">${escapeHtml((business.name||'P').trim().charAt(0).toUpperCase()||'P')}</div>`;

  const contacts = [];
  if(business.mobile)    contacts.push(`<span>📞 ${escapeHtml(business.mobile)}</span>`);
  if(business.email)     contacts.push(`<span>✉ ${escapeHtml(business.email)}</span>`);
  if(business.instagram) contacts.push(`<span>📸 ${escapeHtml(business.instagram)}</span>`);
  if(business.website)   contacts.push(`<span>🌐 ${escapeHtml(business.website)}</span>`);
  const contactsHtml = contacts.length ? `<div class="es-contacts">${contacts.join('')}</div>` : '';
  const addrHtml = business.address ? `<div class="es-addr">${escapeHtml(business.address)}</div>` : '';
  const gstHtml = business.gst ? `<div class="es-gst">GST No: <b>${escapeHtml(business.gst)}</b></div>` : '';

  // Table: product name + price. Price shown depends on withGst.
  const unitPrice = withGst ? q.roundedMrpWithGst : q.roundedFinalMrp;
  const priceLabel = withGst ? 'Price' : 'Price';

  let totalsHtml = '';
  if(withGst){
    const totalGst = q.gst;
    const sgst = totalGst * 0.5;
    const igst = totalGst * 0.5;
    totalsHtml = `
      <div class="es-totals">
        <div class="es-totrow"><span>Total</span><span>₹${fmtInt(q.roundedFinalMrp)}</span></div>
        <div class="es-totrow"><span>GST (18%)</span><span>₹${fmtInt(totalGst)}</span></div>
        <div class="es-totrow sub"><span>SGST</span><span>₹${fmtInt(sgst)}</span></div>
        <div class="es-totrow sub"><span>IGST</span><span>₹${fmtInt(igst)}</span></div>
      </div>`;
  } else {
    totalsHtml = `
      <div class="es-totals">
        <div class="es-totrow"><span>Total Amount (excl. GST)</span><span>₹${fmtInt(q.roundedFinalMrp)}</span></div>
      </div>`;
  }

  const finalAmount = withGst ? q.roundedMrpWithGst : q.roundedFinalMrp;

  return `
    <div class="es-topbar">
      ${logoHtml}
      <div>
        <div class="es-bizname">${escapeHtml(business.name || 'Your Business')}</div>
        ${addrHtml}
        ${contactsHtml}
        ${gstHtml}
      </div>
    </div>
    <div class="es-title">ESTIMATE</div>
    <div class="es-meta">
      <span>Date: ${dateStr}</span>
      ${customer ? `<span>Customer: ${customer}</span>` : '<span>&nbsp;</span>'}
    </div>
    <table class="es-table">
      <thead><tr><th>Product</th><th class="r">${priceLabel}</th></tr></thead>
      <tbody>
        <tr><td class="name">${productName}</td><td class="r">₹${fmtInt(unitPrice)}</td></tr>
      </tbody>
    </table>
    ${totalsHtml}
    <div class="es-final">
      <div class="lbl">${withGst ? 'Total Amount (incl. GST)' : 'Final Total'}</div>
      <div class="amt">₹${fmtInt(finalAmount)}</div>
    </div>
    <div class="es-note">This is a computer generated estimate and does not require a signature.</div>
  `;
}

function buildEstimateShareText(withGst){
  const q = computeQuote(calcState, settings);
  const productName = calcState.product && calcState.product.trim() ? calcState.product.trim() : 'Custom order';
  const finalAmount = withGst ? q.roundedMrpWithGst : q.roundedFinalMrp;
  let lines = [];
  lines.push(`ESTIMATE${business.name ? ' — ' + business.name : ''}`);
  if(calcState.customer && calcState.customer.trim()) lines.push(`Customer: ${calcState.customer.trim()}`);
  lines.push(`Product: ${productName}`);
  if(withGst){
    lines.push(`MRP (excl. GST): ₹${fmtInt(q.roundedFinalMrp)}`);
    lines.push(`GST 18%: ₹${fmtInt(q.gst)}`);
    lines.push(`Total (incl. GST): ₹${fmtInt(q.roundedMrpWithGst)}`);
  } else {
    lines.push(`Total Amount (excl. GST): ₹${fmtInt(q.roundedFinalMrp)}`);
  }
  lines.push(`Final Amount: ₹${fmtInt(finalAmount)}`);
  if(business.gst) lines.push(`GST No: ${business.gst}`);
  return lines.join('\n');
}

function openEstimate(withGst){
  currentEstimate.withGst = withGst;
  currentEstimate.html = buildEstimateHtml(withGst);
  currentEstimate.shareText = buildEstimateShareText(withGst);
  estimateSheet.innerHTML = currentEstimate.html;
  estimateModalTitle.textContent = withGst ? 'Estimate (with GST)' : 'Estimate (without GST)';
  estimateModal.classList.add('open');
}

document.getElementById('estimateWithGstBtn').addEventListener('click', () => { renderOutputs(); openEstimate(true); });
document.getElementById('estimateNoGstBtn').addEventListener('click', () => { renderOutputs(); openEstimate(false); });

document.getElementById('estimatePrintBtn').addEventListener('click', () => {
  const printArea = document.getElementById('printArea');
  printArea.innerHTML = `<div class="estimate-sheet">${currentEstimate.html}</div>`;
  // A tiny delay lets the image (logo) paint before the print dialog opens.
  setTimeout(() => window.print(), 60);
});

document.getElementById('estimateShareBtn').addEventListener('click', async () => {
  const text = currentEstimate.shareText;
  if(navigator.share){
    try{ await navigator.share({ title: 'Estimate', text }); }
    catch(e){ /* user cancelled */ }
  } else {
    try{
      await navigator.clipboard.writeText(text);
      showToast('Estimate copied to clipboard');
    }catch(e){
      showToast('Could not copy — select text manually');
    }
  }
});

estimateModal.addEventListener('click', (e) => { if(e.target === estimateModal) estimateModal.classList.remove('open'); });

/* ===== Invoice generation ===== */
function buildInvoiceHtml(withGst){
  const q = computeQuote(calcState, settings);
  const productName = calcState.product && calcState.product.trim() ? escapeHtml(calcState.product.trim()) : 'Custom order';
  const customer = calcState.customer && calcState.customer.trim() ? escapeHtml(calcState.customer.trim()) : '';
  const customerMobile = calcState.customerMobile && calcState.customerMobile.trim() ? escapeHtml(calcState.customerMobile.trim()) : '';
  const customerAddress = calcState.customerAddress && calcState.customerAddress.trim() ? escapeHtml(calcState.customerAddress.trim()) : '';
  const dateStr = new Date().toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
  const invoiceNo = 'INV-' + Date.now().toString(36).toUpperCase();

  const logoHtml = business.logo
    ? `<div class="es-logo"><img src="${business.logo}" alt="logo"></div>`
    : `<div class="es-logo">${escapeHtml((business.name||'P').trim().charAt(0).toUpperCase()||'P')}</div>`;

  const contacts = [];
  if(business.mobile)    contacts.push(`<span>📞 ${escapeHtml(business.mobile)}</span>`);
  if(business.email)     contacts.push(`<span>✉ ${escapeHtml(business.email)}</span>`);
  if(business.instagram) contacts.push(`<span>📸 ${escapeHtml(business.instagram)}</span>`);
  if(business.website)   contacts.push(`<span>🌐 ${escapeHtml(business.website)}</span>`);
  const contactsHtml = contacts.length ? `<div class="es-contacts">${contacts.join('')}</div>` : '';
  const addrHtml = business.address ? `<div class="es-addr">${escapeHtml(business.address)}</div>` : '';
  const gstHtml = business.gst ? `<div class="es-gst">GST No: <b>${escapeHtml(business.gst)}</b></div>` : '';

  const unitPrice = withGst ? q.roundedMrpWithGst : q.roundedFinalMrp;
  const priceLabel = withGst ? 'Amount' : 'Amount';

  let totalsHtml = '';
  if(withGst){
    const totalGst = q.gst;
    const sgst = totalGst * 0.5;
    const igst = totalGst * 0.5;
    totalsHtml = `
      <div class="es-totals">
        <div class="es-totrow"><span>Total</span><span>₹${fmtInt(q.roundedFinalMrp)}</span></div>
        <div class="es-totrow"><span>GST (18%)</span><span>₹${fmtInt(totalGst)}</span></div>
        <div class="es-totrow sub"><span>SGST</span><span>₹${fmtInt(sgst)}</span></div>
        <div class="es-totrow sub"><span>IGST</span><span>₹${fmtInt(igst)}</span></div>
      </div>`;
  } else {
    totalsHtml = `
      <div class="es-totals">
        <div class="es-totrow"><span>Total Amount (excl. GST)</span><span>₹${fmtInt(q.roundedFinalMrp)}</span></div>
      </div>`;
  }

  const finalAmount = withGst ? q.roundedMrpWithGst : q.roundedFinalMrp;

  // Customer details block
  let customerHtml = '';
  if(customer || customerMobile || customerAddress){
    customerHtml = `
      <div class="es-customer">
        <div class="es-cust-title">Bill To</div>
        ${customer ? `<div class="es-cust-name">${customer}</div>` : ''}
        ${customerMobile ? `<div class="es-cust-detail">📞 ${customerMobile}</div>` : ''}
        ${customerAddress ? `<div class="es-cust-detail">📍 ${customerAddress}</div>` : ''}
      </div>`;
  }

  return `
    <div class="es-topbar">
      ${logoHtml}
      <div>
        <div class="es-bizname">${escapeHtml(business.name || 'Your Business')}</div>
        ${addrHtml}
        ${contactsHtml}
        ${gstHtml}
      </div>
    </div>
    <div class="es-title">INVOICE</div>
    <div class="es-meta" style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px;">
      <span>Invoice No: ${invoiceNo}</span>
      <span>Date: ${dateStr}</span>
    </div>
    ${customerHtml}
    <table class="es-table">
      <thead><tr><th>Description</th><th class="r">${priceLabel}</th></tr></thead>
      <tbody>
        <tr><td class="name">${productName}</td><td class="r">₹${fmtInt(unitPrice)}</td></tr>
      </tbody>
    </table>
    ${totalsHtml}
    <div class="es-final">
      <div class="lbl">${withGst ? 'Total Amount (incl. GST)' : 'Final Total'}</div>
      <div class="amt">₹${fmtInt(finalAmount)}</div>
    </div>
    <div class="es-note">This is a computer generated invoice hence no need of signature.</div>
  `;
}

function buildInvoiceShareText(withGst){
  const q = computeQuote(calcState, settings);
  const productName = calcState.product && calcState.product.trim() ? calcState.product.trim() : 'Custom order';
  const finalAmount = withGst ? q.roundedMrpWithGst : q.roundedFinalMrp;
  let lines = [];
  lines.push(`INVOICE${business.name ? ' — ' + business.name : ''}`);
  lines.push(`Invoice No: INV-${Date.now().toString(36).toUpperCase()}`);
  lines.push(`Date: ${new Date().toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}`);
  if(calcState.customer && calcState.customer.trim()){
    lines.push(`Bill To: ${calcState.customer.trim()}`);
    if(calcState.customerMobile && calcState.customerMobile.trim()) lines.push(`Mobile: ${calcState.customerMobile.trim()}`);
    if(calcState.customerAddress && calcState.customerAddress.trim()) lines.push(`Address: ${calcState.customerAddress.trim()}`);
  }
  lines.push(`Product: ${productName}`);
  if(withGst){
    lines.push(`Subtotal (Product + Packing): ₹${fmtInt(q.roundedFinalMrp)}`);
    lines.push(`GST 18%: ₹${fmtInt(q.gst)}`);
    lines.push(`Total (incl. GST): ₹${fmtInt(q.roundedMrpWithGst)}`);
  } else {
    lines.push(`Total Amount (excl. GST): ₹${fmtInt(q.roundedFinalMrp)}`);
  }
  lines.push(`Final Amount: ₹${fmtInt(finalAmount)}`);
  if(business.gst) lines.push(`GST No: ${business.gst}`);
  return lines.join('\n');
}

function openInvoice(withGst){
  currentInvoice.withGst = withGst;
  currentInvoice.html = buildInvoiceHtml(withGst);
  currentInvoice.shareText = buildInvoiceShareText(withGst);
  invoiceSheet.innerHTML = currentInvoice.html;
  invoiceModalTitle.textContent = withGst ? 'Invoice (with GST)' : 'Invoice (without GST)';
  invoiceModal.classList.add('open');
}

document.getElementById('invoiceWithGstBtn').addEventListener('click', () => { renderOutputs(); openInvoice(true); });
document.getElementById('invoiceNoGstBtn').addEventListener('click', () => { renderOutputs(); openInvoice(false); });

document.getElementById('invoicePrintBtn').addEventListener('click', () => {
  const printArea = document.getElementById('printArea');
  printArea.innerHTML = `<div class="estimate-sheet">${currentInvoice.html}</div>`;
  setTimeout(() => window.print(), 60);
});

document.getElementById('invoiceShareBtn').addEventListener('click', async () => {
  const text = currentInvoice.shareText;
  if(navigator.share){
    try{ await navigator.share({ title: 'Invoice', text }); }
    catch(e){ /* user cancelled */ }
  } else {
    try{
      await navigator.clipboard.writeText(text);
      showToast('Invoice copied to clipboard');
    }catch(e){
      showToast('Could not copy — select text manually');
    }
  }
});

invoiceModal.addEventListener('click', (e) => { if(e.target === invoiceModal) invoiceModal.classList.remove('open'); });

/* ===== Tab navigation ===== */
function switchView(name){
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-' + name).classList.add('active');
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  addProductFab.style.display = name === 'products' ? 'flex' : 'none';
  if(name === 'products') renderProducts();
  if(name === 'settings') renderBusinessFields();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

/* ===== Toast ===== */
let toastTimer;
function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ===== Init ===== */
renderInputRows();
renderOutputs();
renderSettings();

/* ===== PWA install support ===== */
if('serviceWorker' in navigator){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
