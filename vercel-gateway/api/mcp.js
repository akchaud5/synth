import { Sandbox } from '@vercel/sandbox';
import { timingSafeEqual } from 'node:crypto';
export default async function handler(req,res) {
  if(req.method!=='POST') return res.status(405).end();
  const token=process.env.SYNTH_MCP_TOKEN;
  const supplied=Buffer.from(req.headers.authorization||'');
  const expected=Buffer.from('Bearer '+(token||''));
  if(!token||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)) return res.status(401).end();
  let body;
  try {body=typeof req.body==='string'?JSON.parse(req.body):req.body;} catch {return res.status(400).end();}
  if(!body||Array.isArray(body)||body.jsonrpc!=='2.0') return res.status(400).end();
  if(body.method==='notifications/initialized') return res.status(202).end();
  if(body.method==='initialize') return res.json({jsonrpc:'2.0',id:body.id,result:{protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'synth-gateway',version:'0.1.0'}}});
  if(body.method==='ping') return res.json({jsonrpc:'2.0',id:body.id,result:{}});
  if(!['tools/list','tools/call'].includes(body.method)) return res.json({jsonrpc:'2.0',id:body.id,error:{code:-32601,message:'Method not found'}});
  try {
    const sandbox=await Sandbox.get({name:'synth-compiler'});
    const input=Buffer.from(JSON.stringify(body)+'\n').toString('base64');
    const cmd=await sandbox.runCommand('bash',['-c','printf %s "$1" | base64 -d | "$HOME/synth-bin/synth" mcp --stdio --registry "$HOME/synth-bin/registry/parts"','synth',input]);
    if(cmd.exitCode!==0) throw new Error('Compiler invocation failed');
    const rows=(await cmd.stdout()).split('\n').filter(Boolean);
    const reply=rows.map(x=>{try{return JSON.parse(x)}catch{return null}}).find(x=>x&&x.id===body.id);
    if(!reply) throw new Error('No compiler response');
    return res.json(reply);
  } catch(e) { console.error('Synth execution failed',e.name);return res.status(503).json({jsonrpc:'2.0',id:body.id,error:{code:-32603,message:'Compiler sandbox unavailable or not provisioned'}}); }
}
