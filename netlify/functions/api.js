const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
const env = () => ({ url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''), anon: process.env.SUPABASE_ANON_KEY || '', service: process.env.SUPABASE_SERVICE_ROLE_KEY || '', site: (process.env.URL || process.env.DEPLOY_PRIME_URL || 'https://aeroseva.netlify.app').replace(/\/$/, '') });
async function sb(path, key, options={}) { const {url}=env(); const r=await fetch(`${url}${path}`,{...options,headers:{apikey:key,Authorization:`Bearer ${options.token || key}`,'Content-Type':'application/json',...(options.headers||{})}}); const text=await r.text(); let data={};try{data=text?JSON.parse(text):{}}catch{data={message:text}} if(!r.ok) throw new Error(data.msg||data.message||data.error_description||data.error||`Supabase request failed (${r.status})`);return data; }
function adminAllowed(email){const configured=(process.env.ADMIN_EMAILS||'aeroseva2026@gmail.com').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);return configured.includes(String(email||'').toLowerCase());}
async function currentUser(token){const {url,anon}=env();const r=await fetch(`${url}/auth/v1/user`,{headers:{apikey:anon,Authorization:`Bearer ${token}`}});const u=await r.json().catch(()=>({}));if(!r.ok||!u.email||!adminAllowed(u.email))throw new Error('Admin access denied. Please use your authorized admin account.');return u;}
exports.handler=async(event)=>{
 if(event.httpMethod==='OPTIONS')return {statusCode:204,headers,body:''};
 try{
  const {url,anon,service,site}=env();if(!url||!anon||!service)return reply(500,{error:'Backend configuration missing. Check existing Netlify Supabase environment variables.'});
  const action=event.queryStringParameters?.action||'';let body={};try{body=event.body?JSON.parse(event.body):{}}catch{return reply(400,{error:'Invalid request body.'});}
  if(action==='track'&&event.httpMethod==='GET'){
   const bill=(event.queryStringParameters?.bill||'').trim();if(!bill)return reply(400,{error:'Enter a bill number.'});
   const rows=await sb(`/rest/v1/shipment_mappings?select=bill_no,carrier,awb&bill_no=eq.${encodeURIComponent(bill)}&limit=1`,service);
   return reply(200,{mapping:rows[0]||null});
  }
  if(action==='login'&&event.httpMethod==='POST'){
   const user=await sb('/auth/v1/token?grant_type=password',anon,{method:'POST',body:JSON.stringify({email:body.email,password:body.password})});
   if(!adminAllowed(user.user?.email))return reply(403,{error:'This account is not authorized as an Aero Seva admin.'});
   return reply(200,{access_token:user.access_token,token_type:user.token_type});
  }
  if(action==='recovery'&&event.httpMethod==='POST'){
   const email=String(body.email||'').trim().toLowerCase();if(!adminAllowed(email))return reply(200,{message:'If this email is registered, a recovery email will be sent.'});
   await sb(`/auth/v1/recover?redirect_to=${encodeURIComponent(`${site}/admin/`)}`,anon,{method:'POST',body:JSON.stringify({email})});return reply(200,{message:'Recovery email requested.'});
  }
  if(action==='update-password'&&event.httpMethod==='POST'){
   const token=(event.headers.authorization||event.headers.Authorization||'').replace(/^Bearer\s+/i,'');if(!token)return reply(401,{error:'Recovery session missing. Open the latest recovery email link.'});
   const u=await currentUser(token);if(!adminAllowed(u.email))return reply(403,{error:'Admin access denied.'});
   await sb('/auth/v1/user',anon,{method:'PUT',token,body:JSON.stringify({password:body.password})});return reply(200,{message:'Password updated.'});
  }
  const token=(event.headers.authorization||event.headers.Authorization||'').replace(/^Bearer\s+/i,'');if(!token)return reply(401,{error:'Please sign in again.'});await currentUser(token);
  if(action==='list'&&event.httpMethod==='GET'){
   const rows=await sb('/rest/v1/shipment_mappings?select=id,bill_no,carrier,awb,updated_at&order=updated_at.desc',service);return reply(200,{mappings:rows});
  }
  if(action==='save'&&event.httpMethod==='POST'){
   const bill=String(body.bill_no||'').trim(),carrier=String(body.carrier||'').trim(),awb=String(body.awb||'').trim();if(!bill||!carrier||!awb)return reply(400,{error:'Bill number, service provider and AWB are all required.'});
   const row={bill_no:bill,carrier,awb,updated_at:new Date().toISOString()};let path='/rest/v1/shipment_mappings';let method='POST';let prefer='return=representation';
   if(body.id){path+=`?id=eq.${encodeURIComponent(body.id)}`;method='PATCH';}else{path+='?on_conflict=bill_no';prefer='resolution=merge-duplicates,return=representation';}
   const saved=await sb(path,service,{method,body:JSON.stringify(row),headers:{Prefer:prefer}});return reply(200,{mapping:saved[0]||null});
  }
  if(action==='delete'&&event.httpMethod==='POST'){
   if(!body.id)return reply(400,{error:'Mapping ID is required.'});await sb(`/rest/v1/shipment_mappings?id=eq.${encodeURIComponent(body.id)}`,service,{method:'DELETE'});return reply(200,{deleted:true});
  }
  return reply(404,{error:'Unknown API action.'});
 }catch(err){return reply(400,{error:err.message||'Something went wrong.'});}
};
