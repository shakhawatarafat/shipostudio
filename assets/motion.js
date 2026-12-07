/* SHIPO Studio — no content is hidden while the motion libraries load. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 900px) and (pointer: fine) and (hover: hover)');
  const q = (selector, root = document) => [...root.querySelectorAll(selector)];
  const seen = new WeakSet();
  const playing = new Set();
  const targets = new Map();
  let observer, lenis, tick, progressTrigger, gsap, trigger, active = false, progressFrame = 0;
  const progress = document.createElement('div');
  progress.className = 'shipo-reading-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.append(progress);
  q('.projects, .navlinks, textarea, select').forEach(el => el.setAttribute('data-lenis-prevent', ''));
  const add = (el, delay = 0, hero = false) => { if (el && !targets.has(el)) targets.set(el, {delay, hero}); };
  const hero = document.querySelector('main > .hero, main > .ai-hero, main .hero, main .ai-hero');
  if (hero) {
    q('.marketing-path, .eyebrow, h1, .hero-side > p, .hero-copy > p, .ai-hero-grid > div:first-child > p, .hero-actions, .ai-hero-note', hero).forEach((el, i) => add(el, Math.min(i * 75, 260), true));
    q('.hero-foot > div, .marketing-channels', hero).forEach((el,i)=>add(el, 100+i*65,true));
    q('.growth-panel, .ai-diagram', hero).forEach(el=>add(el,140,true));
    q('.growth-line, .ai-diagram > .ai-node, .ai-connector, .ai-node-pair, .ai-diagram-foot', hero).forEach((el,i)=>add(el, 280+Math.min(i*85,420),true));
  }
  q('main section').filter(el=>el!==hero).forEach(section => {
    q('.sectionhead, .sliderhead, .team-intro, .faq > div:first-child, .formgrid > div:first-child, .advantages > div:first-child, .appfoot, .ai-stack, .ai-bridge', section).forEach(el=>add(el));
    q('.divisions, .services-list, .apps, .team, .process, .ai-services, .ai-cases, .industries, .advantages > ul, .projects', section).forEach(group=>[...group.children].forEach((el,i)=>add(el, (i % 3)*65)));
    q('.faq details', section).forEach((el,i)=>add(el,(i%3)*50));
    q('.formgrid > form, .contact .hero-actions', section).forEach(el=>add(el,90));
  });
  function play(el, opts) {
    if (seen.has(el) || reduced.matches || el.contains(document.activeElement)) return;
    seen.add(el);
    const distance = opts.hero ? 16 : 18;
    const delay = opts.delay / 1000;
    // Animate from a readable state; never leave hidden content if JS is interrupted.
    if (gsap) {
      let animation;
      animation = gsap.fromTo(el, {opacity: .48, y: distance}, {opacity: 1, y: 0, duration: opts.hero ? .8 : .65, delay, ease: 'power3.out', clearProps:'opacity,transform', onComplete:()=>playing.delete(animation)});
      playing.add(animation);
    } else if (el.animate) {
      const animation = el.animate([{opacity:.48, transform:`translateY(${distance}px)`},{opacity:1,transform:'translateY(0)'}], {duration:opts.hero?800:650, delay:opts.delay, easing:'cubic-bezier(.2,.7,.2,1)', fill:'backwards'});
      playing.add(animation);
      animation.onfinish=animation.oncancel=()=>playing.delete(animation);
    }
  }
  function renderProgress() {
    progressFrame=0;
    const total=document.documentElement.scrollHeight-innerHeight;
    progress.style.transform=`scaleX(${total>0?Math.min(1,Math.max(0,scrollY/total)):0})`;
  }
  const requestProgress=()=>{ if(!progressFrame)progressFrame=requestAnimationFrame(renderProgress); };
  function start() {
    if(active || reduced.matches)return;
    active=true;
    window.addEventListener('scroll',requestProgress,{passive:true});
    window.addEventListener('resize',requestProgress,{passive:true});
    requestProgress();
    if ('IntersectionObserver' in window) {
      observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){observer.unobserve(entry.target);play(entry.target,targets.get(entry.target));}}),{threshold:0.08,rootMargin:'0px 0px -5% 0px'});
    }
    targets.forEach((opts,el)=>{
      if(seen.has(el))return;
      const rect=el.getBoundingClientRect();
      if(rect.bottom<0){seen.add(el);return;}
      if(opts.hero && rect.top<innerHeight && rect.bottom>0)play(el,opts);
      else if(observer)observer.observe(el);
    });
  }
  function stopSmooth() {
    if(lenis){lenis.destroy();lenis=null;}
    if(tick && gsap){gsap.ticker.remove(tick);tick=null;}
  }
  function smooth() {
    if(!active || reduced.matches || !desktop.matches || !window.Lenis || lenis)return;
    // Touch scrolling, keyboard input, and nested controls retain their native behavior.
    try {
      lenis=new window.Lenis({duration:1.05,smoothWheel:true,syncTouch:false,autoRaf:!gsap, anchors:false, prevent:node=>node instanceof Element && Boolean(node.closest('[data-lenis-prevent], input, select, textarea, [contenteditable]'))});
      if(gsap){tick=time=>lenis?.raf(time*1000);gsap.ticker.add(tick);if(trigger)lenis.on('scroll',trigger.update);}
    } catch {stopSmooth();}
  }
  function stop() {
    active=false; observer?.disconnect(); observer=null; stopSmooth();
    progressTrigger?.kill(); progressTrigger=null;
    for(const anim of playing){if(anim.kill){const el=anim.targets()[0];anim.kill();gsap.set(el,{clearProps:'opacity,transform'});}else anim.cancel();}
    playing.clear();
    window.removeEventListener('scroll',requestProgress);window.removeEventListener('resize',requestProgress);
    if(progressFrame)cancelAnimationFrame(progressFrame);progressFrame=0;
  }
  function sync() {if(reduced.matches){stop();return;}start();if(desktop.matches)smooth();else stopSmooth();}
  document.addEventListener('click',e=>{
    if(!lenis || e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
    const a=e.target.closest('a[href^="#"]');if(!a || a.hasAttribute('download') || (a.target && a.target!=='_self'))return;
    const hash=a.getAttribute('href'); if(!hash || hash==='#')return;
    let target;try{target=document.getElementById(decodeURIComponent(hash.slice(1)));}catch{return;}
    if(!target)return;
    e.preventDefault();
    if(location.hash!==hash)history.pushState(null,'',hash);
    if(!target.hasAttribute('tabindex')){target.setAttribute('tabindex','-1');target.addEventListener('blur',()=>target.removeAttribute('tabindex'),{once:true});}
    target.focus({preventScroll:true});
    const nav=document.querySelector('.nav');lenis.scrollTo(target,{offset:-(nav?.getBoundingClientRect().height || 80)-14,duration:.95});
  });
  document.addEventListener('focusin',e=>{for(const anim of playing){const el=anim.targets?anim.targets()[0]:anim.effect?.target;if(el?.contains(e.target)){if(anim.progress)anim.progress(1);else anim.finish();}}});
  reduced.addEventListener('change',sync);desktop.addEventListener('change',sync);
  sync();
  // Pinned versions; load in parallel without blocking the page. Native motion remains functional if CDN fails.
  function load(url){return new Promise(resolve=>{const s=document.createElement('script');s.src=url;s.async=true;s.onload=()=>resolve(true);s.onerror=()=>resolve(false);document.head.append(s);});}
  if(!reduced.matches){
    const core=load('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js').then(ok=>{if(ok && window.gsap){gsap=window.gsap;return load('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js');}return false;});
    const scrolling=load('https://cdn.jsdelivr.net/npm/lenis@1.3.17/dist/lenis.min.js');
    Promise.all([core,scrolling]).then(()=>{
      if(gsap && window.ScrollTrigger){trigger=window.ScrollTrigger;gsap.registerPlugin(trigger);}
      if(!active || reduced.matches)return;
      if(trigger){progressTrigger=trigger.create({start:0,end:'max',onUpdate:requestProgress});trigger.refresh();}
      smooth();
    }).catch(()=>{});
  }
})();
