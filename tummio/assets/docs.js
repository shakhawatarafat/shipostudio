(() => {
 const input=document.getElementById('doc-search'); if(!input)return;
 const sections=[...document.querySelectorAll('.content section')], links=[...document.querySelectorAll('.side nav a')], noResults=document.getElementById('no-results');
 input.addEventListener('input',()=>{
   const q=input.value.trim().toLowerCase();let count=0;
   for(const s of sections){s.hidden=!!q&&!s.textContent.toLowerCase().includes(q); if(!s.hidden)count++;}
   for(const a of links){a.hidden=!!document.getElementById(a.hash.slice(1))?.hidden;}
   noResults.hidden=count!==0;
 });
})();
