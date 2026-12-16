const menu=document.querySelector('.menu');
if(menu)menu.addEventListener('click',()=>menu.setAttribute('aria-expanded',document.querySelector('#nav').classList.toggle('open')));
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
 document.querySelectorAll('[data-filter]').forEach(item=>item.setAttribute('aria-pressed',item===button));
 document.querySelectorAll('[data-tag]').forEach(card=>card.hidden=button.dataset.filter!=='All'&&card.dataset.tag!==button.dataset.filter);
}));
const search=document.querySelector('#find');
if(search)search.addEventListener('input',()=>{
 const query=search.value.trim().toLowerCase();
 const entries=[...document.querySelectorAll('[data-find]')];
 entries.forEach(entry=>entry.hidden=!entry.dataset.find.toLowerCase().includes(query));
 const count=entries.filter(entry=>!entry.hidden).length;
 document.querySelector('#matches').textContent=count?count+' treatment area'+(count===1?'':'s')+' found':'No matches. Try a broader term or call the clinic.';
});

function selectFolio(button, allowCollapse = true){
 const expand = !allowCollapse || button.getAttribute("aria-expanded") !== "true";
 const folio=button.closest('.folio');
 for(const control of folio.querySelectorAll('.folio-select')){
  const selected=expand && control===button;
  control.setAttribute('aria-expanded',String(selected));
  document.getElementById(control.getAttribute('aria-controls')).hidden=!selected;
 }
 if (!expand) return;
 const image=folio.querySelector('.folio-art img');
 if (!image) return;
 const reference = document.querySelector('.visual-directory a[href="'+button.parentElement.querySelector('.folio-panel a').getAttribute('href')+'"] img');
 if (reference) { image.src = reference.src; image.alt = reference.alt; }
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)image.animate([{opacity:.5},{opacity:1}],{duration:400});
}
document.querySelectorAll('.folio-select').forEach(button=>button.addEventListener('click',()=>selectFolio(button)));
if(search)search.addEventListener('input',()=>{
 const first=document.querySelector('.folio-entry:not([hidden]) .folio-select');
 if(first)selectFolio(first, false);
});
