(() => {
 const form=document.getElementById('support-form'), connection=document.getElementById('connection'), submit=document.getElementById('submit'), error=document.getElementById('form-error');
 let widget=null, token='', sending=false;
 function problem(text){error.textContent=text;error.hidden=false;}
 function setConnectionFailure(){connection.textContent='The support form is temporarily unavailable. Please use the support email listed on this page.';connection.hidden=false;form.hidden=true;}
 function reset(){token='';submit.disabled=true;if(widget!==null&&window.turnstile)window.turnstile.reset(widget);}
 async function init(){
  try{
   const res=await fetch('./api',{cache:'no-store',headers:{Accept:'application/json'}}), cfg=await res.json();
   if(!res.ok||!cfg.ready||typeof cfg.sitekey!=='string')return setConnectionFailure();
   const script=document.createElement('script');
   script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
   script.async=true;
   script.onerror=setConnectionFailure;
   script.onload=()=>{try{
    form.hidden=false;connection.hidden=true;
    widget=window.turnstile.render('#turnstile',{sitekey:cfg.sitekey,action:'tummio_support',callback:value=>{token=value;submit.disabled=sending;},'expired-callback':()=>{token='';submit.disabled=true;},'error-callback':()=>{token='';submit.disabled=true;problem('The verification could not load. Refresh the page and try again.');}});
   }catch{setConnectionFailure();}};
   document.head.append(script);
  }catch{setConnectionFailure();}
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(sending||!token||!form.reportValidity())return;
  error.hidden=true;const data=new FormData(form);const screenshot=data.get('screenshot');
  if(screenshot?.size>5*1024*1024){problem('Choose a screenshot smaller than 5 MB.');return;}
  sending=true;submit.disabled=true;submit.textContent='Sending…';
  data.set('cf-turnstile-response',token);
  try{
    const res=await fetch('./api',{method:'POST',body:data}), out=await res.json();
    if(!res.ok||!out.ok){problem(out.message||'Request could not be sent. Try again or use our support email.');return;}
    document.getElementById('success-message').textContent='Your reference is '+out.ticket+'. '+(out.acknowledged?'An acknowledgment email has been accepted for delivery.':'We could not send the acknowledgment email. Keep your reference.');
    form.hidden=true;document.getElementById('success').hidden=false; form.reset();
  }catch{problem('We could not confirm the request. Please check your email or contact support before retrying.');}
  finally{sending=false;submit.textContent='Send support request';reset();}
 });
 init();
})();
