'use strict';
const form=document.querySelector('#request');
const out=document.querySelector('#request-status'), statusBox=document.querySelector('#feed-status'), entries=document.querySelector('#entries');
const errText={invalid:'Проверь поля формы.',quota:'Дневной лимит учебных заявок исчерпан. Попробуй завтра.',unavailable:'Сервис временно недоступен. Попробуй позже.',agent_error:'Заявка записана, но ответ ИИ пока не получен. Проверь ленту.'};
document.querySelectorAll('[data-bouquet]').forEach(a=>a.addEventListener('click',()=>{form.elements.bouquet.value=a.dataset.bouquet;}));
async function api(route, opts={}) {
  const res=await fetch('?route='+route,{cache:'no-store',...opts});
  const payload=await res.json();
  if(!res.ok) throw Error(errText[payload.error]||'Не получилось выполнить запрос.');
  return payload;
}
form.addEventListener('submit',async e=>{
  e.preventDefault(); const btn=form.querySelector('button'); btn.disabled=true; out.textContent='Отправляю…';
  try {
    const data=await api('apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    out.textContent=data.status==='done' ? 'Заявка №'+data.id.slice(-6)+' принята. Ответ агента уже в ленте.' : 'Заявка №'+data.id.slice(-6)+' записана. Статус ответа смотри в ленте.';
  } catch(e){out.textContent=e.message;} finally{btn.disabled=false;}
});
let active=0, timer;
function show(items){
  entries.replaceChildren();
  for(const entry of items){
    const row=document.createElement('li'), title=document.createElement('strong'), meta=document.createElement('span'), desc=document.createElement('p');
    title.textContent=entry.bouquet+' · '+entry.occasion;
    meta.textContent=new Date(entry.created).toLocaleString('ru-RU')+' · '+entry.budget+' · '+entry.timing+' · №'+entry.id.slice(-6);
    desc.textContent=entry.comment || (entry.status==='pending' && Date.now()-Date.parse(entry.created)<45000?'ИИ обрабатывает заявку…':'Ответ ИИ не получен');
    row.append(title,meta,desc);entries.append(row);
  }
  statusBox.textContent=items.length?'Последние заявки. Лента обновляется автоматически.':'Лента пуста. Отправь тестовую заявку.';
}
function startFeed(){
  const run=++active;clearTimeout(timer);
  if(location.hash!=='#stream' || document.hidden)return;
  async function poll(){
    try{
      const data=await api('feed');
      if(run!==active)return;
      show(data.entries);
    }catch(e){
      if(run!==active)return;
      statusBox.textContent=e.message;
    }
    if(run===active)timer=setTimeout(poll,5000);
  }
  statusBox.textContent='Открываю ленту…';poll();
}
window.addEventListener('hashchange',startFeed);
document.addEventListener('visibilitychange',startFeed);
startFeed();
