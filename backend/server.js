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

const { ipApiHits, ipAuthHits, checkRateLimit, applySecurityHeaders, sendJson } = require('./security');
const { startBackgroundWatchers } = require('./services');
const { handlePublicRoutes } = require('./routes/public');
const { handleAuthRoutes } = require('./routes/auth');
const { handlePaymentRoutes } = require('./routes/payments');
const { handleAdminRoutes } = require('./routes/admin');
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
  '.ico': 'image/x-icon'
};

const ROUTE_HANDLERS = [
  handlePublicRoutes,
  handleAuthRoutes,
  handlePaymentRoutes,
  handleAdminRoutes,
  handleFarmerRoutes
];

startBackgroundWatchers();

const server = http.createServer(async (req, res) => {
  const urlPath = req.url.split('?')[0];
  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp = (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
  applySecurityHeaders(res, req);

  try {
    const isPaymentWebhook = urlPath === '/api/payments/razorpay/webhook' || urlPath === '/api/payments/cashfree/webhook';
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

    if (urlPath === '/india-locations.js' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=3600'
      });
      return res.end(INDIA_LOCATIONS_SCRIPT);
    }

    const safePath = urlPath === '/' ? '/index.html' : urlPath;
    const filePath = path.join(FRONTEND_DIR, path.normalize(safePath));
    if (!filePath.startsWith(FRONTEND_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: 'सर्वर त्रुटि, कृपया पुनः प्रयास करें।' });
  }
});

server.listen(PORT, () => {
  console.log(`MeraKhet server running at http://localhost:${PORT}`);
});
