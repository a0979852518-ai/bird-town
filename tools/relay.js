// 測試用的小型配對伺服器(Nostr 協定的最小子集),讓連線測試不用碰外面的網路。用法: node tools/relay.js 8124
const { WebSocketServer } = require('ws'), port = +process.argv[2] || 8124, subs = new Map(), log = [];
new WebSocketServer({ port }).on('connection', ws => {
  subs.set(ws, new Map());
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw) } catch { return }
    if (m[0] === 'REQ') {
      subs.get(ws).set(m[1], m.slice(2));
      for (const e of log) if (m.slice(2).some(f => match(f, e))) ws.send(JSON.stringify(['EVENT', m[1], e]));
      ws.send(JSON.stringify(['EOSE', m[1]]));
    } else if (m[0] === 'CLOSE') subs.get(ws).delete(m[1]);
    else if (m[0] === 'EVENT') {
      const e = m[1]; ws.send(JSON.stringify(['OK', e.id, true, '']));
      for (const [c, s] of subs) for (const [id, fs] of s) if (c.readyState === 1 && fs.some(f => match(f, e))) c.send(JSON.stringify(['EVENT', id, e]));
    }
  });
  ws.on('close', () => subs.delete(ws));
});
function match(f, e) {
  if (f.kinds && !f.kinds.includes(e.kind)) return false;
  if (f.since && e.created_at < f.since) return false;
  for (const k in f) if (k[0] === '#' && !e.tags.some(t => t[0] === k.slice(1) && f[k].includes(t[1]))) return false;
  return true;
}
console.log('relay ' + port);
