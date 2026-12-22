// Server-side feature/access flags controlled by User document + environment variables.
// Defaults are deny-by-default: nobody is an owner and nobody has the coaching tier unless configured.

function parseEnvList(envKey) {
  const raw = String(process.env[envKey] || '');
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isOwnerUser(user) {
  if (!user) return false;
  const names = parseEnvList('OWNER_USERNAMES');
  const ids = parseEnvList('OWNER_USER_IDS');
  if (names.size === 0 && ids.size === 0) return false;
  const uname = String(user.username || '').trim().toLowerCase();
  const uid = String(user._id || user.id || '').trim().toLowerCase();
  return (uname && names.has(uname)) || (uid && ids.has(uid));
}

function hasCoachingTier(user) {
  if (!user) return false;
  if (user.coachingTier === true) return true;
  const names = parseEnvList('COACH_TIER_USERNAMES');
  if (names.size === 0) return false;
  const uname = String(user.username || '').trim().toLowerCase();
  return !!(uname && names.has(uname));
}

module.exports = { isOwnerUser, hasCoachingTier, parseEnvList };
