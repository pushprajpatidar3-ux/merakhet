const http = require('http');
const fs = require('fs');
const path = require('path');

// Load project-root .env without external dependencies; existing process env vars win.
(function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env) && m[2] !== '') process.env[m[1]] = m[2];
  }
})();

const { ipApiHits, ipAuthHits, getClientIp, resolveSafeStaticPath, isAllowedCsrfRequest, checkRateLimit, applySecurityHeaders, sendCompressed, sendStaticFile, sendJson } = require('./security');
const { startBackgroundWatchers } = require('./services');
const { handlePublicRoutes } = require('./routes/public');
const { handleAuthRoutes } = require('./routes/auth');
const { handlePaymentRoutes } = require('./routes/payments');
const { handleAdminRoutes } = require('./routes/admin');
const { handleAdminControlRoutes } = require('./routes/admin-controls');
const { handleOtpRoutes } = require('./routes/otp');
const { handleFarmerRoutes } = require('./routes/farmer');
const INDIA_LOCATIONS = require('../database/india-locations');

const INDIA_LOCATIONS_SCRIPT = `(function(){
  var data = ${JSON.stringify({ states: INDIA_LOCATIONS.states, popularVillages: INDIA_LOCATIONS.popularVillages })};
  data.parseDistrictEntry = function(entry) {
    var parts = String(entry || '').split('|');
    return { en: parts[0], hi: parts[1] || parts[0] };
  };
  window.MK_INDIA_LOCATIONS = data;
})();`;

const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

const ROUTE_HANDLERS = [
  handlePublicRoutes,
  handleAuthRoutes,
  handlePaymentRoutes,
  handleAdminRoutes,
  handleAdminControlRoutes,
  handleOtpRoutes,
  handleFarmerRoutes
];

startBackgroundWatchers();

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const clientIp = getClientIp(req);
  applySecurityHeaders(res, req);

  try {
    const isPaymentWebhook = urlPath === '/api/payments/razorpay/webhook' || urlPath === '/api/payments/cashfree/webhook';
    if (urlPath.startsWith('/api/') && !isPaymentWebhook && !isAllowedCsrfRequest(req)) {
      return sendJson(res, 403, { error: 'सुरक्षा त्रुटि (CSRF): अमान्य मूल (Origin) से अनुरोध अस्वीकार किया गया।' });
    }
    if (urlPath.startsWith('/api/auth/') && req.method === 'POST' && urlPath !== '/api/auth/logout' && !checkRateLimit(ipAuthHits, clientIp, 12, 60 * 1000)) {
      return sendJson(res, 429, { error: 'बहुत अधिक लॉगिन प्रयास — कृपया 1 मिनट बाद पुनः प्रयास करें।' });
    }
    if (urlPath.startsWith('/api/') && urlPath !== '/api/market/live' && !isPaymentWebhook && !checkRateLimit(ipApiHits, clientIp, 60, 60 * 1000)) {
      return sendJson(res, 429, { error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया 1 मिनट बाद प्रयास करें।' });
    }

    const ctx = { urlPath, port: PORT };
    for (const handler of ROUTE_HANDLERS) {
      if (await handler(req, res, ctx)) return;
    }

    const isVersioned = String(req.url || '').includes('?v=');
    if (urlPath === '/india-locations.js' && req.method === 'GET') {
      const locCache = isVersioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400';
      return sendCompressed(req, res, 200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': locCache }, INDIA_LOCATIONS_SCRIPT);
    }

    const resolved = resolveSafeStaticPath(urlPath, FRONTEND_DIR);
    if (!resolved.ok) {
      res.writeHead(resolved.status);
      return res.end(resolved.status === 400 ? 'Bad URL' : 'Forbidden');
    }
    if (fs.existsSync(resolved.filePath) && fs.statSync(resolved.filePath).isFile()) {
      const ext = path.extname(resolved.filePath).toLowerCase();
      const cacheHdr = isVersioned && /\.(js|css)$/i.test(ext)
        ? 'public, max-age=31536000, immutable'
        : /\.(html|js|css|webmanifest)$/i.test(ext) ? 'no-cache, must-revalidate' : 'public, max-age=86400';
      return sendStaticFile(req, res, resolved.filePath, MIME_TYPES[ext] || 'application/octet-stream', cacheHdr);
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    if (err && (err.statusCode === 400 || err.statusCode === 413)) return sendJson(res, err.statusCode, { error: err.message });
    console.error(err);
    sendJson(res, 500, { error: 'सर्वर त्रुटि, कृपया पुनः प्रयास करें।' });
  }
});

server.listen(PORT, () => {
  console.log(`MeraKhet server running at http://localhost:${PORT}`);
});
