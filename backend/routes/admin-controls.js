const { saveDb, applyCustomProductPrices } = require('../../database/db');
const { WORLD_PRODUCTS, SUBSIDIES } = require('../../database/catalog');
const { sanitizeUser, cleanText, sendJson, readBody } = require('../security');
const { STATIC_CATALOG } = require('../services');
const { applyUserPasswordUpdate } = require('../otp');
const { requireRole } = require('./helpers');

function toggleHiddenId(arr, id, shouldHide) {
  const cleanId = cleanText(id, 60);
  if (!cleanId) return arr;
  const set = new Set(Array.isArray(arr) ? arr : []);
  if (shouldHide) set.add(cleanId);
  else set.delete(cleanId);
  return [...set];
}

function mutateArrayItem(list, id, action) {
  const idx = (list || []).findIndex(x => x && String(x.id) === id);
  if (idx < 0) return false;
  if (action === 'delete') {
    list.splice(idx, 1);
  } else {
    list[idx].hidden = action === 'hide';
  }
  return true;
}

async function handleAdminControlRoutes(req, res, { urlPath }) {
  if (urlPath === '/api/admin/content-summary' && req.method === 'GET') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही कंटेंट नियंत्रण देख सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const hProd = new Set(db.hiddenProductIds || []);
    const hYoj = new Set(db.hiddenYojanaIds || []);
    const hSub = new Set(db.hiddenSubsidyIds || []);
    return sendJson(res, 200, {
      ok: true,
      users: (db.users || []).filter(u => u && u.role !== 'admin').map(u => sanitizeUser(u)),
      cropListings: db.cropListings || [],
      feedbacks: db.feedbacks || [],
      vayapariRequests: db.vayapariRequests || [],
      products: applyCustomProductPrices(WORLD_PRODUCTS, db).map(p => ({ ...p, hidden: hProd.has(p.id) })),
      yojanas: STATIC_CATALOG.yojanas.map(y => ({ id: y.id, name: y.name, category: y.category, hidden: hYoj.has(y.id) })),
      subsidies: SUBSIDIES.map(s => ({ id: s.id, name: s.name, category: s.category, hidden: hSub.has(s.id) }))
    }), true;
  }

  if (urlPath === '/api/admin/manage-item' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही आइटम रख या हटा सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const type = cleanText(body.type || '', 40);
    const id = cleanText(body.id || '', 80);
    const action = ['keep', 'hide', 'delete'].includes(body.action) ? body.action : '';
    if (!type || !id || !action) {
      return sendJson(res, 400, { error: 'कृपया प्रकार (type), ID और क्रिया (keep/hide/delete) चुनें।' }), true;
    }

    if (type === 'user') {
      const idx = (db.users || []).findIndex(u => u && u.id === id && u.role !== 'admin');
      if (idx < 0) return sendJson(res, 404, { error: 'उपयोगकर्ता नहीं मिला।' }), true;
      const target = db.users[idx];
      if (action === 'delete') {
        db.users.splice(idx, 1);
        db.vayapariDirectory = (db.vayapariDirectory || []).filter(v => v && v.id !== id && v.phone !== target.phone);
      } else {
        target.suspended = action === 'hide';
        if (action === 'keep' && target.role === 'vayapari') {
          target.verifiedByAdmin = true;
          target.verificationStatus = 'VERIFIED';
        }
      }
      if ((action === 'delete' || action === 'hide') && db.sessions) {
        for (const [tok, uid] of Object.entries(db.sessions)) {
          if (uid === id) delete db.sessions[tok];
        }
      }
    } else if (type === 'cropListing') {
      if (!mutateArrayItem(db.cropListings, id, action)) return sendJson(res, 404, { error: 'फसल लिस्टिंग नहीं मिली।' }), true;
    } else if (type === 'feedback') {
      if (!mutateArrayItem(db.feedbacks, id, action)) return sendJson(res, 404, { error: 'फीडबैक नहीं मिला।' }), true;
    } else if (type === 'vayapariRequest') {
      if (!mutateArrayItem(db.vayapariRequests, id, action)) return sendJson(res, 404, { error: 'व्यापारी अनुरोध नहीं मिला।' }), true;
    } else if (type === 'product') {
      if (!WORLD_PRODUCTS.some(p => p.id === id)) return sendJson(res, 404, { error: 'उत्पाद नहीं मिला।' }), true;
      db.hiddenProductIds = toggleHiddenId(db.hiddenProductIds, id, action !== 'keep');
    } else if (type === 'yojana') {
      if (!STATIC_CATALOG.yojanas.some(y => y.id === id)) return sendJson(res, 404, { error: 'योजना नहीं मिली।' }), true;
      db.hiddenYojanaIds = toggleHiddenId(db.hiddenYojanaIds, id, action !== 'keep');
    } else if (type === 'subsidy') {
      if (!SUBSIDIES.some(s => s.id === id)) return sendJson(res, 404, { error: 'सब्सिडी नहीं मिली।' }), true;
      db.hiddenSubsidyIds = toggleHiddenId(db.hiddenSubsidyIds, id, action !== 'keep');
    } else {
      return sendJson(res, 400, { error: 'अमान्य आइटम प्रकार।' }), true;
    }

    await saveDb(db);
    return sendJson(res, 200, { ok: true, type, id, action }), true;
  }

  if (urlPath === '/api/admin/users/reset-password' && req.method === 'POST') {
    const auth = await requireRole(req, res, 'admin', 'केवल वेबसाइट मालिक (Admin) ही उपयोगकर्ता पासवर्ड रीसेट कर सकते हैं।');
    if (!auth) return true;
    const { db } = auth;
    const body = await readBody(req);
    const userId = cleanText(body.userId || '', 60);
    const newPassword = String(body.newPassword || '').trim();
    const target = (db.users || []).find(u => u && u.id === userId && u.role !== 'admin');
    if (!target) return sendJson(res, 404, { error: 'उपयोगकर्ता नहीं मिला।' }), true;
    const pwRes = applyUserPasswordUpdate(db, target, newPassword);
    if (!pwRes.ok) return sendJson(res, pwRes.status || 400, { error: pwRes.error }), true;
    await saveDb(db);
    return sendJson(res, 200, { ok: true, user: sanitizeUser(target) }), true;
  }

  return false;
}

module.exports = { handleAdminControlRoutes };
