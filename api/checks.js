import { db } from '../lib/db.js';
import { body, guard, json, session } from '../lib/auth.js';
import { saveChecks } from '../lib/checks.js';

export const PUT = guard(async (request) => {
  const who = await session(request);
  if (!who) return json({ error: 'login' }, 401);
  const data = await body(request, 200_000);
  if (!Array.isArray(data?.changes) || data.changes.length > 200) return json({ error: 'changes' }, 400);
  return json({ saved: await saveChecks(await db(), who.user, data.changes) });
});
