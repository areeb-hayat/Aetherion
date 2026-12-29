// A line to the page of the app started by app.sh
export async function page(port = Number(process.env.APP_PORT || 9333)) {
  const pg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const p = new Map(), errs = [], on = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { p.get(d.id)?.(d); p.delete(d.id); } else if (on.has(d.method)) on.get(d.method)(d.params); else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 400)); };
  const c = (method, params = {}) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = async (e) => { const r = await c('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) return `JSERR ${(r.result.exceptionDetails.exception?.description || '').slice(0, 300)}`; return r.result?.result?.value; };
  await c('Runtime.enable'); await c('Page.enable');
  const click = async (x, y) => { for (const [type, o] of [['mouseMoved', {}], ['mousePressed', { button: 'left', buttons: 1, clickCount: 1 }], ['mouseReleased', { button: 'left', clickCount: 1 }]]) await c('Input.dispatchMouseEvent', { type, x, y, ...o }); };
  return { c, js, on, click, sleep, errs, close: () => ws.close() };
}
