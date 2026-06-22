/**
 * app.js — Property Inventory Form
 *
 * HOW TO CONNECT TO GOOGLE SHEETS + DRIVE
 * ----------------------------------------
 * 1. Open your Google Sheet → Extensions → Apps Script.
 * 2. Paste the contents of Code.gs into the editor.
 * 3. Click Deploy → New deployment → Web App.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL and paste it below as SHEET_ENDPOINT.
 *
 * PHOTO UPLOAD FLOW
 * -----------------
 * Step 1 — The photo is uploaded as base64 to the Apps Script endpoint.
 *           The script saves it to Google Drive and returns a shareable link.
 * Step 2 — The form data (including the Drive link) is posted to the same
 *           endpoint, which appends a new row to the Sheet.
 */

const SHEET_ENDPOINT = 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE';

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

// ── All fields are optional — no validation required ──────────────────────────
function validateForm() {
  return true;
}

// ── Toast helper ──────────────────────────────────────────────────────────────
let toastTimer;
function showToast(message, type = 'success') {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast ${type} show`;
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 4000);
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

// Camera button → trigger camera input
btnCamera.addEventListener('click', () => photoCameraInput.click());
photoCameraInput.addEventListener('change', () => handleFileChosen(photoCameraInput.files[0]));

// Gallery button → trigger gallery input
btnGallery.addEventListener('click', () => photoGalleryInput.click());
photoGalleryInput.addEventListener('change', () => handleFileChosen(photoGalleryInput.files[0]));

// Remove photo
photoRemove.addEventListener('click', () => {
  selectedPhotoFile = null;
  photoCameraInput.value = '';
  photoGalleryInput.value = '';
  photoPreview.src = '';
  photoPreviewWrap.hidden = true;
  photoStatus.textContent = '';
  photoStatus.className = 'photo-status';
});

// ── Upload photo to Google Drive via Apps Script ──────────────────────────────
async function uploadPhoto(file) {
  photoStatus.textContent = '⏳ Uploading photo…';
  photoStatus.className = 'photo-status uploading';

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      // ev.target.result is "data:image/jpeg;base64,/9j/..."
      const dataUrl   = ev.target.result;
      const base64    = dataUrl.split(',')[1];
      const mimeType  = file.type || 'image/jpeg';
      const fileName  = file.name || `photo_${Date.now()}.jpg`;

      try {
        const resp = await fetch(SHEET_ENDPOINT, {
          method: 'POST',
          // cors mode so we can read the JSON response (Drive link)
          mode: 'cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            action:   'uploadPhoto',
            fileName,
            mimeType,
            base64,
          }).toString(),
        });

        const json = await resp.json();
        if (json.status === 'success') {
          photoStatus.textContent = '✅ Photo uploaded!';
          photoStatus.className = 'photo-status done';
          resolve(json.fileUrl);
        } else {
          throw new Error(json.message || 'Upload failed');
        }
      } catch (err) {
        photoStatus.textContent = '⚠️ Photo upload failed — form will submit without it.';
        photoStatus.className = 'photo-status fail';
        resolve(''); // non-blocking: submit form anyway
      }
    };
    reader.onerror = () => {
      photoStatus.textContent = '⚠️ Could not read photo file.';
      photoStatus.className = 'photo-status fail';
      resolve('');
    };
    reader.readAsDataURL(file);
  });
}

// ── Build payload ─────────────────────────────────────────────────────────────
function buildPayload(photoUrl = '') {
  return {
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
    photoUrl,
    timestamp:    new Date().toLocaleString(),
  };
}

// ── Submit handler ────────────────────────────────────────────────────────────
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (SHEET_ENDPOINT === 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE') {
    showToast('⚠️ Set your Google Apps Script URL in app.js first.', 'error');
    return;
  }

  // Loading state
  submitBtn.disabled = true;
  submitBtn.classList.add('loading');

  try {
    // Step 1 — upload photo if one was chosen
    let photoUrl = '';
    if (selectedPhotoFile) {
      photoUrl = await uploadPhoto(selectedPhotoFile);
    }

    // Step 2 — submit form data (no-cors for the sheet row write)
    const payload = buildPayload(photoUrl);
    const body    = new URLSearchParams(payload);

    await fetch(SHEET_ENDPOINT, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    showToast('✅ Record saved to Google Sheets!', 'success');
    form.reset();
    totalInput.value = '';
    // Reset photo UI
    selectedPhotoFile = null;
    photoCameraInput.value = '';
    photoGalleryInput.value = '';
    photoPreview.src = '';
    photoPreviewWrap.hidden = true;
    photoStatus.textContent = '';
    photoStatus.className = 'photo-status';

  } catch (err) {
    console.error('Submission error:', err);
    showToast('❌ Submission failed. Check your connection.', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.classList.remove('loading');
  }
});

// ── Reset clears the total amount and photo ───────────────────────────────────
resetBtn.addEventListener('click', () => {
  setTimeout(() => {
    totalInput.value = '';
    selectedPhotoFile = null;
    photoCameraInput.value = '';
    photoGalleryInput.value = '';
    photoPreview.src = '';
    photoPreviewWrap.hidden = true;
    photoStatus.textContent = '';
    photoStatus.className = 'photo-status';
  }, 0);
});
