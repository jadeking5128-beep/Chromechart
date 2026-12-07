'use strict';

function getCredentials(method = 'GET', env = process.env) {
  const base = String(env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const verb = String(method || 'GET').toUpperCase();
  const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(verb);
  const key = readOnly
    ? (env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY)
    : env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return null;
  return { base, key };
}

module.exports = { getCredentials };
