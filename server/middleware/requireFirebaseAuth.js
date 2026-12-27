const firebaseAdmin = require('../services/firebaseAdmin');

/**
 * Verifies a Firebase ID token from `Authorization: Bearer <token>`.
 * Attaches the decoded token to `req.firebaseUser`.
 *
 * When Firebase Admin credentials are not configured:
 * - Returns 503 in production (fail closed).
 * - Calls `next()` in non-production environments if `allowUnconfiguredDev` is true.
 */
function createRequireFirebaseAuth({ allowUnconfiguredDev = false } = {}) {
  return async function requireFirebaseAuth(req, res, next) {
    if (!firebaseAdmin.isConfigured || !firebaseAdmin.auth) {
      if (allowUnconfiguredDev && process.env.NODE_ENV !== 'production') {
        return next();
      }
      return res.status(503).json({ error: 'Authentication service is not configured.' });
    }

    const authHeader = req.get('authorization') || '';
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return res.status(401).json({ error: 'Missing or invalid Authorization header.' });
    }

    try {
      req.firebaseUser = await firebaseAdmin.auth.verifyIdToken(token);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  };
}

module.exports = {
  requireFirebaseAuth: createRequireFirebaseAuth(),
  requireFirebaseAuthIfConfigured: createRequireFirebaseAuth({ allowUnconfiguredDev: true }),
};
