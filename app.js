/**
 * app.js — Property Inventory Form
 *
 * HOW TO CONNECT TO GOOGLE SHEETS + DRIVE
 * ----------------------------------------
 * 1. Open your Google Sheet → Extensions → Apps Script.
 * 2. Paste the contents of Code.gs into the editor.
 * 3. Fill in SPREADSHEET_ID and DRIVE_FOLDER_ID in Code.gs.
 * 4. Click Deploy → New deployment → Web App.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Authorize when prompted (Sheets + Drive permissions).
 * 6. Copy the Web App URL and paste it below as SHEET_ENDPOINT.
 *
 * GITHUB PAGES NOTE
 * -----------------
 * GitHub Pages is a plain static host — it cannot proxy requests.
 * All data (including the photo as base64) is sent in ONE no-cors POST
 * directly to the Apps Script endpoint, which handles both the Drive
 * upload and the Sheet row write server-side.
 * Because no-cors blocks reading the response, the form shows an
 * optimistic success message after sending.
 */

const SHEET_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzzNwY5Z53NJ_KvA9d4m-caQReoWYn0_CK6TZTyb6SfqtySL4jXlPMVHuZ4fsN02IlGuA/exec';

// ── DOM refs ──────────────────────────────────────────────────────────────────
const form             = document.getElementById('inventoryForm');
const submitBtn        = document.getElementById('submitBtn');
const resetBtn         = document.getElementById('resetBtn');
const qtyInput         = document.getElementById('quantity');
const unitInput        = document.getElementById('unitCost');
const totalInput       = document.getElementById('totalAmount');
const toast            = document.getElementById('toast');
const photoCameraInput = document.getElementById('photoCameraInput');
const photoGalleryInput= document.getElementById('photoGalleryInput');
const btnCamera        = document.getElementById('btnCamera');
const btnGallery       = document.getElementById('btnGallery');
const photoPreviewWrap = document.getElementById('photoPreviewWrap');
const photoPreview     = document.getElementById('photoPreview');
const photoRemove      = document.getElementById('photoRemove');
const photoStatus      = document.getElementById('photoStatus');

// Tracks whichever file was last selected (camera or gallery)
let selectedPhotoFile = null;

// ── Auto-calculate Total Amount ───────────────────────────────────────────────
function calcTotal() {
  const qty  = parseFloat(qtyInput.value)  || 0;
  const unit = parseFloat(unitInput.value) || 0;
  totalInput.value = (qty * unit).toFixed(2);
}

qtyInput.addEventListener('input', calcTotal);
unitInput.addEventListener('input', calcTotal);

// ── Toast helper ──────────────────────────────────────────────────────────────
let toastTimer;
function showToast(message, type = 'success') {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast ${type} show`;
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
}

// ── Photo preview ─────────────────────────────────────────────────────────────
const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

function handleFileChosen(file) {
  if (!file) return;
  if (file.size > MAX_PHOTO_BYTES) {
    showToast('❌ Photo exceeds 10 MB. Please choose a smaller image.', 'error');
    return;
  }
  selectedPhotoFile = file;
  const reader = new FileReader();
  reader.onload = (ev) => {
    photoPreview.src = ev.target.result;
    photoPreviewWrap.hidden = false;
    photoStatus.textContent = '';
    photoStatus.className = 'photo-status';
  };
  reader.readAsDataURL(file);
}

btnCamera.addEventListener('click',  () => photoCameraInput.click());
btnGallery.addEventListener('click', () => photoGalleryInput.click());
photoCameraInput.addEventListener('change',  () => handleFileChosen(photoCameraInput.files[0]));
photoGalleryInput.addEventListener('change', () => handleFileChosen(photoGalleryInput.files[0]));

photoRemove.addEventListener('click', resetPhoto);

function resetPhoto() {
  selectedPhotoFile = null;
  photoCameraInput.value  = '';
  photoGalleryInput.value = '';
  photoPreview.src = '';
  photoPreviewWrap.hidden = true;
  photoStatus.textContent = '';
  photoStatus.className = 'photo-status';
}

// ── Read file as base64 ───────────────────────────────────────────────────────
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = (ev) => resolve(ev.target.result.split(',')[1]); // strip data: prefix
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── Build payload ─────────────────────────────────────────────────────────────
async function buildPayload() {
  const payload = {
    action:       'submitForm',
    article:      document.getElementById('article').value.trim(),
    description:  document.getElementById('description').value.trim(),
    serialNo:     document.getElementById('serialNo').value.trim(),
    propertyNo:   document.getElementById('propertyNo').value.trim(),
    refParIcs:    document.getElementById('refParIcs').value.trim(),
    poNo:         document.getElementById('poNo').value.trim(),
    iarNo:        document.getElementById('iarNo').value.trim(),
    dateAcquired: document.getElementById('dateAcquired').value,
    quantity:     document.getElementById('quantity').value,
    unitCost:     document.getElementById('unitCost').value,
    totalAmount:  totalInput.value,
    location:     document.getElementById('location').value.trim(),
    remarks:      document.getElementById('remarks').value.trim(),
    timestamp:    new Date().toLocaleString(),
  };

  // Attach photo as base64 if one was chosen
  if (selectedPhotoFile) {
    payload.photoBase64 = await fileToBase64(selectedPhotoFile);
    payload.photoName   = selectedPhotoFile.name || `photo_${Date.now()}.jpg`;
    payload.photoMime   = selectedPhotoFile.type || 'image/jpeg';
  }

  return payload;
}

// ── Submit handler ────────────────────────────────────────────────────────────
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (SHEET_ENDPOINT === 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE') {
    showToast('⚠️ Paste your Apps Script Web App URL into app.js first.', 'error');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.classList.add('loading');
  if (selectedPhotoFile) {
    photoStatus.textContent = '⏳ Sending…';
    photoStatus.className = 'photo-status uploading';
  }

  try {
    const payload = await buildPayload();
    const body    = new URLSearchParams(payload);

    // Single no-cors POST — Apps Script handles Drive upload + Sheet write
    await fetch(SHEET_ENDPOINT, {
      method:  'POST',
      mode:    'no-cors',   // required for cross-origin calls from GitHub Pages
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    body.toString(),
    });

    // no-cors means the response is opaque — we can't inspect it.
    // Show optimistic success; failures surface only in the Apps Script logs.
    showToast('✅ Record submitted to Google Sheets!', 'success');
    if (selectedPhotoFile) {
      photoStatus.textContent = '✅ Photo sent!';
      photoStatus.className = 'photo-status done';
    }

    form.reset();
    totalInput.value = '';
    resetPhoto();

  } catch (err) {
    console.error('Submission error:', err);
    showToast('❌ Submission failed. Check your connection.', 'error');
    photoStatus.textContent = '';
    photoStatus.className = 'photo-status';
  } finally {
    submitBtn.disabled = false;
    submitBtn.classList.remove('loading');
  }
});

// ── Reset button ──────────────────────────────────────────────────────────────
resetBtn.addEventListener('click', () => {
  setTimeout(() => {
    totalInput.value = '';
    resetPhoto();
  }, 0);
});
