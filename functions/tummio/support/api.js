const MAX_FILE=5*1024*1024, MAX_BODY=MAX_FILE+128*1024;
const RECIPIENT='shakhawatarafat@gmail.com';
function response(status, data) {
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
function error(status,message){return response(status,{ok:false,message});}
function hosts(env){return String(env.SUPPORT_ALLOWED_HOSTS||'shipostudio.com,www.shipostudio.com').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);}
function allowed(request, env){return hosts(env).includes(new URL(request.url).hostname.toLowerCase());}
function ready(env){return Boolean(env.RESEND_API_KEY&&env.SUPPORT_FROM&&env.TURNSTILE_SECRET_KEY&&env.TURNSTILE_SITE_KEY);}
function validEmail(s){return s.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)&&!/[\r\n]/.test(s);}
function field(data,key){const value=data.get(key);return typeof value==='string'?value.trim():'';}
function validUrl(s){try{const u=new URL(s);return s.length<=500&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password;}catch{return false;}}
async function boundedForm(request){
 const declared=Number(request.headers.get('Content-Length')||0);
 if(declared>MAX_BODY)throw new Error('too_large');
 if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('multipart/form-data'))throw new Error('bad_type');
 if(!request.body)throw new Error('bad_body');
 const reader=request.body.getReader();let length=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;
  if(length>MAX_BODY){await reader.cancel();throw new Error('too_large');}chunks.push(value);
 }
 const bytes=new Uint8Array(length);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}
 return new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
}
function imageType(bytes,type){
 const at=(at,...items)=>items.every((v,i)=>bytes[at+i]===v);
 if(type==='image/png'&&at(0,137,80,78,71,13,10,26,10))return 'png';
 if(type==='image/jpeg'&&at(0,255,216,255))return 'jpg';
 if(type==='image/webp'&&at(0,82,73,70,70)&&at(8,87,69,66,80))return 'webp';
 return null;
}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
async function validateToken(token, request, env){
 if(!token||token.length>2048)return false;
 const body=new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token});
 const ip=request.headers.get('CF-Connecting-IP');if(ip)body.set('remoteip',ip);
 const result=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body});
 if(!result.ok)return false;
 const d=await result.json();
 return d.success===true&&d.action==='tummio_support'&&hosts(env).includes(String(d.hostname||'').toLowerCase());
}
async function sendMail(env,payload,key){
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(payload)});
 if(!r.ok)return false;
 const data=await r.json();return typeof data.id==='string'&&data.id.length>0;
}
export async function onRequestGet({request,env}){
 if(!allowed(request,env))return error(403,'This host is not configured for support.');
 if(!ready(env))return response(503,{ready:false});
 return response(200,{ready:true,sitekey:env.TURNSTILE_SITE_KEY});
}
export async function onRequestPost({request,env}){
 if(!allowed(request,env)||request.headers.get('Origin')!==new URL(request.url).origin)return error(403,'Open the support page directly and try again.');
 if(!ready(env))return error(503,'The support form is not configured. Please use the support email.');
 let data;
 try{data=await boundedForm(request);}catch(e){return error(e.message==='too_large'?413:400,'Invalid form or attachment. Screenshots must be 5 MB or smaller.');}
 if(field(data,'website'))return error(400,'The request could not be accepted.');
 const name=field(data,'name'), email=field(data,'email'), store=field(data,'store'), version=field(data,'version'), subject=field(data,'subject'), message=field(data,'message');
 if(!name||name.length>150||!validEmail(email)||!validUrl(store)||version.length>80||subject.length>150||message.length<10||message.length>12000)return error(400,'Provide your name, valid email, store URL and clear issue description.');
 let attachment=null;const file=data.get('screenshot');
 if(file&&typeof file!=='string'&&file.size){
  if(file.size>MAX_FILE)return error(413,'Choose one screenshot smaller than 5 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer()),ext=imageType(bytes,file.type);
  if(!ext)return error(400,'Only valid PNG, JPG or WebP screenshots are accepted.');
  attachment={filename:'screenshot.'+ext,content:base64(bytes),content_type:file.type};
 }else if(typeof file==='string'&&file)return error(400,'Invalid screenshot.');
 try{if(!await validateToken(field(data,'cf-turnstile-response'),request,env))return error(400,'Verification expired or failed. Please verify again.');}
 catch{return error(503,'Verification is temporarily unavailable. Try again later.');}
 const ticket='TUM-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
 const to=env.SUPPORT_TO||RECIPIENT;
 if(!validEmail(to))return error(503,'Support email is not configured.');
 const text=['Theme: Tummio','Reference: '+ticket,'Name: '+name,'Email: '+email,'Store URL: '+store,'Theme version: '+version,'Subject: '+subject,'','Issue:',message].join('\n');
 let submitted;
 try{submitted=await sendMail(env,{from:env.SUPPORT_FROM,to:[to],reply_to:email,subject:'Tummio support '+ticket,text,...(attachment?{attachments:[attachment]}:{})},ticket+'-request');}
 catch{return error(502,'We could not confirm the request. Contact support before retrying.');}
 if(!submitted)return error(502,'The mail provider did not accept the request. Please use our support email.');
 let acknowledged=false;
 try{acknowledged=await sendMail(env,{from:env.SUPPORT_FROM,to:[email],reply_to:to,subject:'Tummio support acknowledgement: '+ticket,text:'Thank you for contacting Shipo Studio about Tummio.\n\nYour support reference is '+ticket+'. We aim to respond within two business days. If you send further information, include this reference.\n\nShipo Studio',headers:{'Auto-Submitted':'auto-replied'}},ticket+'-receipt');}catch{}
 return response(200,{ok:true,ticket,acknowledged});
}
