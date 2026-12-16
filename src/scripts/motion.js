const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const stage = document.querySelector('.campaign-stage');
if (stage) {
 const controls = [...stage.querySelectorAll('.campaign-picker button')];
 const choose = button => {
  if (button.getAttribute('aria-pressed') === 'true') return;
  for (const control of controls) {
   const active = control === button;
   control.setAttribute('aria-pressed', String(active));
   const panel = document.getElementById(control.getAttribute('aria-controls'));
   panel.hidden = !active;
   if (active && !reduceMotion.matches) {
    panel.querySelector('.campaign-photo').animate([{opacity:.65,transform:'scale(1.045)'},{opacity:1,transform:'scale(1)'}],{duration:850,easing:'ease-out'});
    panel.querySelector('.campaign-type').animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:500,easing:'ease-out'});
   }
  }
 };
 controls.forEach(button => button.addEventListener('click', () => choose(button)));
}
const nav = document.querySelector('.reader aside nav');
if (nav) {
 const links = [...nav.querySelectorAll('a[href^="#"]')];
 const sections = links.map(link => document.querySelector(link.hash));
 const meter = document.querySelector('.reading-meter span');
 const article = document.querySelector('.reader article');
 let ticking = false;
 function updateReading() {
  const threshold = window.innerHeight * .33;
  let current = 0;
  sections.forEach((section,index) => { if (section && section.getBoundingClientRect().top <= threshold) current = index; });
  links.forEach((link,index) => { if(index===current) link.setAttribute('aria-current','location'); else link.removeAttribute('aria-current'); });
  const rect = article.getBoundingClientRect();
  const amount = Math.max(0,Math.min(1,(threshold-rect.top)/Math.max(1,rect.height-threshold)));
  meter.style.transform = 'scaleX('+amount+')';
  ticking = false;
 }
 const schedule = () => { if(!ticking){ticking=true;requestAnimationFrame(updateReading);} };
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);updateReading();
}
if ('IntersectionObserver' in window && !reduceMotion.matches) {
 const observer = new IntersectionObserver(entries => {
  for (const entry of entries) if(entry.isIntersecting) {
   const element = entry.target;
   if(!reduceMotion.matches) element.animate([{opacity:.65,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:620,easing:'cubic-bezier(.2,.7,.2,1)'});
   observer.unobserve(element);
  }
 },{threshold:.12});
 document.querySelectorAll('.studio-img,.visit-feature,.directory-block,.photo-chapter img,.concern-ribbon,.journal-story,.collection-notes figure,.home-journal>h2,.travel-cover>div,.page-answers>h2').forEach(el=>observer.observe(el));
}
const coverArt = document.querySelector('.paper-cover .cover-art');
if (coverArt && !reduceMotion.matches) {
 let scheduled = false;
 const drift = () => {
  if (!scheduled) {
   scheduled = true;
   requestAnimationFrame(() => {
    const offset = reduceMotion.matches ? 0 : Math.min(24, Math.max(0,scrollY) * .055);
    coverArt.style.transform = 'translateY('+offset+'px)';
    scheduled = false;
   });
  }
 };
 addEventListener('scroll',drift,{passive:true});
 reduceMotion.addEventListener('change',drift);
}
