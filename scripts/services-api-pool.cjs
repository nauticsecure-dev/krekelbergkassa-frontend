// Available-worker dispatcher for independent real PHP processes. A busy PHP
// worker never gets a second queued request while another process is available.
const http=require('node:http'),fs=require('node:fs');
const [port,stopFile,...ports]=process.argv.slice(2);const workers=ports.map(Number).map(port=>({port,busy:false}));
if(!Number(port)||workers.length<2)throw Error('At least two independent workers are required');
const pending=[];
function dispatch(){for(const worker of workers){if(worker.busy)continue;let row;while(pending.length&&!row){const item=pending.shift();if(!item.response.destroyed)row=item;}if(!row)break;worker.busy=true;let finished=false;
 const done=()=>{if(finished)return;finished=true;worker.busy=false;dispatch();};
 const upstream=http.request({hostname:'127.0.0.1',port:worker.port,path:row.request.url,method:row.request.method,agent:false,headers:{...row.request.headers,connection:'close'}},incoming=>{row.response.writeHead(incoming.statusCode,incoming.headers);incoming.pipe(row.response);incoming.on('end',done);incoming.on('error',done);});
 upstream.on('error',()=>{if(!row.response.headersSent)row.response.writeHead(502);row.response.end();done();});row.request.pipe(upstream);
}}
const server=http.createServer((request,response)=>{if(pending.length>=100){response.writeHead(503).end();return;}pending.push({request,response});dispatch();});
server.listen(Number(port),'127.0.0.1',()=>console.log('Available-worker PHP gateway ready'));
setInterval(()=>{if(fs.existsSync(stopFile)){server.close();process.exit(0);}},500);
