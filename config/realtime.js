// Keeps the open "live" connections (Server-Sent Events) of logged-in users in memory.
// When something changes for a user, send() tells their browser to refresh.
const clients = new Map(); // userId -> Set of response objects

function addClient(userId, res) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId).add(res);
}

function removeClient(userId, res) {
  const set = clients.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clients.delete(userId);
}

// type 'new' = a new notification exists, 'refresh' = just reload the page data
function send(userId, type) {
  const set = clients.get(userId);
  if (!set) return;
  for (const res of set) {
    try { res.write('data: ' + JSON.stringify({ type }) + '\n\n'); } catch (err) { /* connection closed */ }
  }
}

module.exports = { addClient, removeClient, send };
