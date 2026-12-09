// Loopback-only gateway to real PHP workers for the Windows recording runtime.
// PHP's development server cannot serve concurrent requests on Windows.
const http = require('node:http');
const [port, ...workers] = process.argv.slice(2).map(Number);
if (!port || workers.length < 2 || workers.some(value => !value)) throw Error('Worker ports required');
let next = 0;
http.createServer((request, response) => {
  const worker = workers[next++ % workers.length];
  const upstream = http.request({ hostname:'127.0.0.1', port:worker, path:request.url,
    method:request.method, agent:false, headers:{...request.headers, connection:'close'} }, incoming => {
    response.writeHead(incoming.statusCode, incoming.headers); incoming.pipe(response);
  });
  upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); });
  request.pipe(upstream);
}).listen(port, '127.0.0.1', () => process.stdout.write('Real Laravel worker gateway ready\n'));
