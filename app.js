(()=>{
  'use strict';
  const data=window.MENU_DATA;
  const oneWeekMode=new URLSearchParams(location.search||'').get('edition')==='week1';
  const CALORIE_BASE=2000;
  const calorieStorageKey='seasonka-calorie-profile';
  const defaultProfile={sex:'female',age:30,height:165,weight:65,activity:'1.375',goal:'maintain'};
  const activityFactors={1.2:1.2,1.375:1.375,1.55:1.55,1.725:1.725,1.9:1.9};
  const goalFactors={loss:.85,maintain:1,gain:1.1};
  const state={week:1,people:1,view:'menu',query:'',expanded:false,prepReturn:null,calorieProfile:null,calorieTarget:CALORIE_BASE,calorieFactor:1};
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const weekNames={1:'Первая неделя',2:'Вторая неделя',3:'Третья неделя'};
  const peopleSelect=$('#peopleSelect');
  const fractions={'½':.5,'¼':.25,'¾':.75,'⅓':1/3,'⅔':2/3};
  const choiceKey=week=>`seasonka-choice-${week}`;
  const peopleWord=n=>n===1?'человек':n>=2&&n<=4?'человека':'человек';
  const plural=(n,one,few,many)=>{const m10=n%10,m100=n%100;return m100>=11&&m100<=14?many:m10===1?one:m10>=2&&m10<=4?few:many};
  function splitIngredient(text){return String(text).split(/;\s*/).flatMap(part=>part.split(/,\s+(?=[\p{L}][^,;]{0,55}(?:—\s*\d|\d+(?:[.,]\d+)?\s*(?:г|мл|кг|шт\.?|ст\.?\s*л|ч\.?\s*л)))/u)).map(x=>x.trim()).filter(Boolean)}
  const checkedKey=(week,people)=>`seasonka-week-${week}-people-${people}`;
  const selectionKey=(week,people)=>`seasonka-selected-${week}-people-${people}`;
  function migrateIngredientChoices(){
    const migrationKey='seasonka-ingredient-audit-v1';
    if(localStorage.getItem(migrationKey))return;
    const remap={
      '1-1-1':i=>i<6?i:i<12?null:i-6,
      '1-2-1':i=>i<2?i:i<5?2:i-2,
      '1-4-1':i=>i===15?null:i,
      '2-1-1':i=>i<2?i:i<6?null:i-4,
      '3-2-2':i=>i<12?i:i<14?null:i-2
    };
    const move=record=>{
      const updated={};
      Object.entries(record||{}).forEach(([key,value])=>{
        const match=key.match(/^(\d+-\d+-\d+)-(\d+)-(\d+)(.*)$/);
        if(!match||!remap[match[1]]){updated[key]=value;return}
        const next=remap[match[1]](+match[2]);
        if(next!==null)updated[`${match[1]}-${next}-${match[3]}${match[4]}`]=value;
      });
      return updated;
    };
    for(let week=1;week<=3;week++){
      const key=choiceKey(week),choice=loadJSON(key,null);
      if(choice){choice.ingredients=move(choice.ingredients);choice.excluded=move(choice.excluded);localStorage.setItem(key,JSON.stringify(choice))}
      for(let people=1;people<=4;people++){
        const selectedKey=selectionKey(week,people),selected=loadJSON(selectedKey,null);
        if(selected)localStorage.setItem(selectedKey,JSON.stringify(move(selected)));
      }
    }
    localStorage.setItem(migrationKey,'1');
  }
  function readCalorieProfile(){
    try{return JSON.parse(localStorage.getItem(calorieStorageKey)||'null')}catch{return null}
  }
  function calculateCalories(profile){
    const age=Number(profile.age),height=Number(profile.height),weight=Number(profile.weight);
    const bmr=profile.sex==='male'?10*weight+6.25*height-5*age+5:10*weight+6.25*height-5*age-161;
    const activity=activityFactors[profile.activity]||1.375;
    const goal=goalFactors[profile.goal]??1;
    return Math.max(1200,Math.min(5000,Math.round((bmr*activity*goal)/50)*50));
  }
  function formatNumber(value){return String(Math.round(value))}
  function formatQuantity(value){return value>0&&value<0.5?'менее 1':formatNumber(value)}
  function formatCalories(value){return Math.round(value/50)*50}
  function calorieMultiplier(){return state.calorieFactor||1}
  function scaleText(text,people,factor=calorieMultiplier()){
    const multiplier=people*factor;
    const number='(?:\\d+\\/\\d+|\\d+(?:[.,]\\d+)?|[½¼¾⅓⅔])';
    const quantity=new RegExp('(?<![\\d/.,–-])('+number+')(?:\\s*[–-]\\s*('+number+'))?(\\s*)(?:(готов\\p{L}*)\\s+)?(мл|кг|г|л|шт\\.?|ст\\.?\\s*л\\.?|ч\\.?\\s*л\\.?|стол\\p{L}*\\s+ложк\\p{L}*|чай\\p{L}*\\s+ложк\\p{L}*|ложк\\p{L}*|пуч\\p{L}*|веточ\\p{L}*|кусоч\\p{L}*|бан\\p{L}*|штук\\p{L}*|яйц\\p{L}*|котлет\\p{L}*|порци\\p{L}*|зубчик\\p{L}*|упак\\p{L}*)(?![\\p{L}\\p{N}])','giu');
    const nounForms={банка:['банка','банки','банок'],яйцо:['яйцо','яйца','яиц'],котлета:['котлета','котлеты','котлет'],порция:['порция','порции','порций'],зубчик:['зубчик','зубчика','зубчиков'],упаковка:['упаковка','упаковки','упаковок'],штука:['штука','штуки','штук']};
    const numeric=raw=>{
      const [numerator,denominator='1']=raw.replace(',','.').split('/');
      return fractions[raw]??Number(numerator)/Number(denominator);
    };
    const dimensions=new RegExp('(?<![\\d/.,–-])('+number+')(?:\\s*[–-]\\s*('+number+'))?\\s*(см|час(?:а|ов)?)(?![\\p{L}\\p{N}])','giu');
    const instructions=String(text).replace(dimensions,(match,left,right,unit)=>{
      if(!/[.,]/.test(left+(right||'')))return match;
      const conversion=unit.toLowerCase()==='см'?10:60;
      const amount=right?`${formatNumber(numeric(left)*conversion)}–${formatNumber(numeric(right)*conversion)}`:formatNumber(numeric(left)*conversion);
      return `${amount} ${conversion===10?'мм':'минут'}`;
    });
    return instructions.replace(quantity,(match,left,right,space,adjective,unit,index,whole)=>{
      const lower=unit.toLowerCase();
      const conversion=lower==='кг'||lower==='л'?1000:1;
      const packageSize=/(?:бан\p{L}*|упак\p{L}*)\s+по\s*$/iu.test(whole.slice(Math.max(0,index-30),index));
      const scale=conversion*(packageSize?1:multiplier);
      const first=numeric(left)*scale,last=right?numeric(right)*scale:first;
      const roundedFirst=Math.round(first),roundedLast=Math.round(last);
      let amount=formatQuantity(first);
      if(right&&roundedFirst!==roundedLast){
        amount=roundedFirst===0?`до ${formatNumber(last)}`:`${formatNumber(first)}–${formatNumber(last)}`;
      }
      const key=lower.startsWith('бан')?'банка':lower.startsWith('яйц')?'яйцо':lower.startsWith('котлет')?'котлета':lower.startsWith('порци')?'порция':lower.startsWith('зубчик')?'зубчик':lower.startsWith('упак')?'упаковка':lower.startsWith('штук')?'штука':lower;
      const forms=nounForms[key];
      const displayUnit=lower==='кг'?'г':lower==='л'?'мл':forms?plural(roundedLast||2,...forms):unit;
      const displayAdjective=adjective?(roundedLast===0?'готовой':plural(roundedLast,'готовая','готовые','готовых'))+' ':'';
      return `${amount}${space||' '}${displayAdjective}${displayUnit}`;
    });
  }
  function loadJSON(key,fallback={}){try{return JSON.parse(localStorage.getItem(key)||'null')||fallback}catch{return fallback}}
  function saveChoice(choice){localStorage.setItem(choiceKey(state.week),JSON.stringify(choice))}
  function current(){return data.weeks[state.week]}
  function currentChoice(){return loadJSON(choiceKey(state.week),{recipes:{},ingredients:{},excluded:{}})}
  function renderCalorieCalculator(){
    const profile=state.calorieProfile||defaultProfile;
    const target=state.calorieTarget;
    const applied=!!state.calorieProfile;
    $('#calorieCalculator').innerHTML=`<div class="calorie-copy"><p class="eyebrow">ШАГ 01 · НАСТРОЙ КАЛОРАЖ</p><h2 id="calorieTitle">Сначала — твой ориентир</h2><p>Заполни короткую анкету. Калькулятор рассчитает дневной калораж, а книга автоматически пересчитает количества продуктов и порций.</p></div><form class="calorie-form" id="calorieForm"><label><span>Пол</span><select name="sex"><option value="female" ${profile.sex==='female'?'selected':''}>Женщина</option><option value="male" ${profile.sex==='male'?'selected':''}>Мужчина</option></select></label><label><span>Возраст, лет</span><input name="age" type="number" min="14" max="90" value="${formatNumber(profile.age)}" required></label><label><span>Рост, см</span><input name="height" type="number" min="120" max="230" value="${formatNumber(profile.height)}" required></label><label><span>Вес, кг</span><input name="weight" type="number" min="35" max="250" step="1" value="${formatNumber(profile.weight)}" required></label><label><span>Активность</span><select name="activity"><option value="1.2" ${profile.activity==='1.2'?'selected':''}>Минимальная</option><option value="1.375" ${profile.activity==='1.375'?'selected':''}>Низкая</option><option value="1.55" ${profile.activity==='1.55'?'selected':''}>Средняя</option><option value="1.725" ${profile.activity==='1.725'?'selected':''}>Высокая</option><option value="1.9" ${profile.activity==='1.9'?'selected':''}>Очень высокая</option></select></label><label><span>Цель</span><select name="goal"><option value="loss" ${profile.goal==='loss'?'selected':''}>Снижение веса</option><option value="maintain" ${profile.goal==='maintain'?'selected':''}>Поддержание</option><option value="gain" ${profile.goal==='gain'?'selected':''}>Набор</option></select></label><button type="submit" class="calorie-submit">Рассчитать и применить</button><button type="button" class="calorie-reset" id="resetCalories">Вернуться к 2000 ккал</button></form><div class="calorie-result" aria-live="polite"><div><span class="calorie-result-label">${applied?'Твой целевой калораж':'Пока базовый ориентир книги'}</span><strong>${formatCalories(target)} <small>ккал / день</small></strong></div><div class="calorie-result-meta">Количества продуктов пересчитаны под твой калораж и округлены до целых.</div></div><p class="calorie-note">Это ориентировочный расчёт, а не медицинское назначение. При изменении данных просто нажми кнопку ещё раз.</p>`;
    $('#calorieForm').onsubmit=e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      const next={sex:String(form.get('sex')),age:Number(form.get('age')),height:Number(form.get('height')),weight:Number(form.get('weight')),activity:String(form.get('activity')),goal:String(form.get('goal'))};
      const nextTarget=calculateCalories(next);
      state.calorieProfile=next;state.calorieTarget=nextTarget;state.calorieFactor=nextTarget/CALORIE_BASE;
      localStorage.setItem(calorieStorageKey,JSON.stringify({...next,target:nextTarget}));
      render();
      $('#calorieCalculator').scrollIntoView({behavior:'smooth',block:'start'});
    };
    $('#resetCalories').onclick=()=>{
      state.calorieProfile=null;state.calorieTarget=CALORIE_BASE;state.calorieFactor=1;
      localStorage.removeItem(calorieStorageKey);
      render();
      $('#calorieCalculator').scrollIntoView({behavior:'smooth',block:'start'});
    };
  }
  const savedProfile=readCalorieProfile();
  migrateIngredientChoices();
  if(savedProfile&&savedProfile.target){state.calorieProfile=savedProfile;state.calorieTarget=Number(savedProfile.target);state.calorieFactor=state.calorieTarget/CALORIE_BASE}
  function renderSwitch(){
    const availableWeeks=oneWeekMode?[1]:Object.keys(data.weeks).map(Number);
    $('#weekSwitch').innerHTML=oneWeekMode?'<span class="week-only-label">Первая неделя · 7 дней</span>':availableWeeks.map(n=>
      `<button class="week-btn ${n===state.week?'active':''}" data-week="${n}" aria-pressed="${n===state.week}">Неделя 0${n}</button>`).join('');
    $$('[data-week]').forEach(b=>b.onclick=()=>{state.week=+b.dataset.week;render()})
  }
  function renderEditionCopy(){
    if(!oneWeekMode)return;
    const setText=(selector,text)=>{const element=$(selector);if(element)element.textContent=text};
    setText('.hero-copy>p:not(.eyebrow)','Рецепты, покупки и заготовки на первую неделю.');
    setText('#introTitle','Твой план на первую неделю');
    setText('.intro-heading>p:last-child','Рассчитай калораж, а затем пользуйся первой неделей: книга сама пересчитает продукты, порции и покупки.');
  }
  function renderIntro(){
    const w=current(),days=w.days.length,total=w.days.reduce((a,d)=>a+d.meals.length,0);
    const art=state.week===1?'cod.jpg':state.week===2?'chicken.jpg':'cover.jpg';
    const mealWord=total%10===1&&total%100!==11?'блюдо':total%10>=2&&total%10<=4&&!(total%100>=12&&total%100<=14)?'блюда':'блюд';
    $('#weekIntro').innerHTML=`<div><h2>${weekNames[state.week]}</h2><p>${formatCalories(state.calorieTarget)} ккал / день · количества пересчитаны под твой ориентир</p></div><div class="week-visual"><img src="${art}" alt="Иллюстрация к меню недели"></div>`;
    $('#recipeCount').textContent=total;
    const baseCount=w.groceries.reduce((a,g)=>a+g.items.length,0),choice=currentChoice();
    const picked=Object.keys(choice.recipes).filter(k=>choice.recipes[k]).length+Object.keys(choice.ingredients).filter(k=>choice.ingredients[k]).length;
    $('#shoppingCount').textContent=baseCount
  }
  function dailyPrepId(prep,key){return prep?.id||`prep-${state.week}-${key}`}
  function prepBlockId(kind,index){return `prep-block-${state.week}-${kind==='end'?'end':index}`}
  function prepLink(prep,target,kicker,kind='tomorrow'){
    if(!prep?.items?.length)return '';
    return `<a class="prep-reference ${kind==='start'?'prep-reference-start':''}" href="#prep" data-prep-link="${esc(target)}"><span class="prep-kicker">${esc(kicker)}</span><strong>${esc(prep.title)}</strong><span class="prep-reference-action">Открыть в заготовках →</span></a>`
  }
  function menuPrepRow(prep,kind='tomorrow',target){
    if(!prep?.items?.length)return '';
    const kicker=kind==='start'?'СТАРТ НЕДЕЛИ':kind==='morning'?'УТРОМ · НА СЕГОДНЯ':'ВЕЧЕРОМ · НА ЗАВТРА';
    return `<tr class="menu-prep-row ${kind==='start'?'menu-prep-start':''} ${kind==='morning'?'menu-prep-morning':''}"><td colspan="4">${prepLink(prep,target,kicker,kind)}</td></tr>`
  }
  function recipePrepBlock(prep,kind='tomorrow',target){
    if(!prep?.items?.length)return '';
    const label=kind==='start'?'ПЕРЕД НАЧАЛОМ НЕДЕЛИ':kind==='morning'?'УТРОМ':'ПОСЛЕ УЖИНА';
    return prepLink(prep,target,label,kind)
  }
  function recipeWeeklyPrepBlock(block,kind='midweek',target){
    if(!block?.items?.length)return '';
    return prepLink(block,target,block.kicker||(kind==='start'?'ДЕНЬ ЗАГОТОВОК':'ВЕЧЕРНЯЯ ЗАГОТОВКА'),kind)
  }
  function renderMenu(){
    const week=current(),rows=[];
    rows.push(menuPrepRow(week.weekStartPrep,'start',dailyPrepId(week.weekStartPrep,'start')));
    week.days.forEach((d,di)=>{
      rows.push(menuPrepRow(d.morningPrep,'morning',dailyPrepId(d.morningPrep,`day-${di}-morning`)));
      rows.push(`<tr><td>${esc(d.name)}</td>${['Завтрак','Обед','Ужин'].map(slot=>{const m=d.meals.find(x=>x.slot===slot);const mi=m?d.meals.indexOf(m):-1;return `<td>${m?`<a class="meal-link" href="#recipe-${state.week}-${di}-${mi}" data-jump="${state.week}-${di}-${mi}"><small>${slot}</small>${esc(m.title)}</a>`:'—'}</td>`}).join('')}</tr>`);
      rows.push(menuPrepRow(d.tomorrowPrep,'tomorrow',dailyPrepId(d.tomorrowPrep,`day-${di}-tomorrow`)));
      if(di===2&&week.prepBlocks?.[1])rows.push(menuPrepRow(week.prepBlocks[1],'tomorrow',prepBlockId('midweek',1)));
      if(di===6&&week.endPrepBlock)rows.push(menuPrepRow(week.endPrepBlock,'tomorrow',prepBlockId('end','end')));
    });
    $('#menuGrid').innerHTML=rows.join('');
    $$('[data-jump]').forEach(a=>a.onclick=e=>{e.preventDefault();state.view='recipes';renderView();setTimeout(()=>{const el=$('#recipe-'+a.dataset.jump);if(el){el.open=true;el.scrollIntoView({behavior:'smooth',block:'center'})}},50)})
  }
  function ingredientId(di,mi,ii){return `${state.week}-${di}-${mi}-${ii}`}
  function renderRecipes(){
    const q=state.query.toLowerCase().trim(),choice=currentChoice();
    const week=current(),dayContent=week.days.map((d,di)=>{
      const cards=d.meals.map((m,mi)=>{
        if(q&&!m.title.toLowerCase().includes(q)&&!m.ingredients.join(' ').toLowerCase().includes(q))return '';
        const recipeId=`${state.week}-${di}-${mi}`,recipeSelected=!!choice.recipes[recipeId],servings=Math.round(m.portionBase*state.people*calorieMultiplier());
        const ingredientRows=m.ingredients.map((item,ii)=>splitIngredient(item).map((part,si)=>{
          const id=`${ingredientId(di,mi,ii)}-${si}`,checked=(recipeSelected&&!choice.excluded[id])||!!choice.ingredients[id];
          return `<label class="recipe-ingredient ${checked?'is-selected':''}"><input type="checkbox" data-ingredient="${id}" ${checked?'checked':''}><span>${esc(scaleText(part,state.people))}</span></label>`
        }).join(''));
        let offset=0;
        const ingredients=m.ingredientSections?m.ingredientSections.map(({title,count})=>{
          const rows=ingredientRows.slice(offset,offset+count).join('');
          offset+=count;
          return `<section class="ingredient-section"><h5>${esc(title)}</h5>${rows}</section>`;
        }).join(''):ingredientRows.join('');
        const source=m.source?`<p class="recipe-origin">Эта порция — из <a href="#recipe-${m.source.week}-${m.source.day}-${m.source.meal}" data-source-id="${m.source.week}-${m.source.day}-${m.source.meal}" data-source-week="${m.source.week}">${esc(m.source.label)}</a>. Если готовой порции нет, открой источник и приготовь по нему одну порцию; готовые веса смотри в списке ингредиентов.</p>`:'';
        const prepSources=(m.prepSources?.length?m.prepSources:(m.prepSource?[m.prepSource]:[]));
        const prepSource=prepSources.map(item=>'<p class="recipe-origin">'+esc(item.label)+' — <a href="#'+esc(item.id)+'" data-prep-source="'+esc(item.id)+'">открыть шаг заготовки</a>.</p>').join('');
        const photo=m.image?`<img class="recipe-photo" src="${esc(m.image)}" alt="${esc(m.title)}" loading="lazy">`:'';
        const servingAmount=formatNumber(servings),servingWord=plural(servings,'порция','порции','порций');
        return `<details class="recipe-card ${recipeSelected?'recipe-picked':''}" id="recipe-${recipeId}"><summary><span class="slot">${esc(m.slot)}</span><span class="recipe-name">${esc(m.title)}</span><span class="recipe-meta">${esc(m.time)}</span><span class="chevron" aria-hidden="true"></span></summary><div class="recipe-actions"><button class="add-recipe ${recipeSelected?'selected':''}" data-recipe="${recipeId}" aria-pressed="${recipeSelected}">${recipeSelected?'✓ Ингредиенты добавлены':'＋ Добавить ингредиенты в покупки'}</button></div><div class="recipe-body"><div class="recipe-badges"><span>${servingAmount} ${servingWord}${m.slot==='Ужин'?' (ужин + обед)':''}</span></div>${photo}${source}${prepSource}<div class="recipe-columns"><div><h4>Ингредиенты <small>отметь нужные</small></h4><div class="recipe-ingredients">${ingredients}</div></div><div><h4>Приготовление</h4><ol>${m.steps.map(x=>`<li>${esc(scaleText(x,state.people))}</li>`).join('')}</ol>${m.notes.length?`<div class="recipe-notes">${m.notes.map(x=>`<p>${esc(scaleText(x,state.people))}</p>`).join('')}</div>`:''}</div></div></div></details>`
      }).join('');
      const weeklyPrep=!q&&di===2&&week.prepBlocks?.[1]?recipeWeeklyPrepBlock(week.prepBlocks[1],'midweek',prepBlockId('midweek',1)):'';
      const endPrep=!q&&di===6&&week.endPrepBlock?recipeWeeklyPrepBlock(week.endPrepBlock,'end',prepBlockId('end','end')):'';
      return cards?`${q?'':recipePrepBlock(d.morningPrep,'morning',dailyPrepId(d.morningPrep,`day-${di}-morning`))}<article class="day-group"><div class="day-title"><h3>${esc(d.name)}</h3><span>${d.meals.length} блюда</span></div><div class="recipe-list">${cards}</div></article>${q?'':recipePrepBlock(d.tomorrowPrep,'tomorrow',dailyPrepId(d.tomorrowPrep,`day-${di}-tomorrow`))}${weeklyPrep}${endPrep}`:''
    }).join('');
    $('#recipeDays').innerHTML=(q?'':recipeWeeklyPrepBlock(week.prepBlocks?.[0],'start',prepBlockId('start',0)))+(dayContent||'<div class="empty-search">Ничего не нашлось. Попробуй другое название или ингредиент.</div>');
    $$('[data-source-id]').forEach(a=>a.onclick=e=>{e.preventDefault();state.week=+a.dataset.sourceWeek;state.query='';document.querySelector('#recipeSearch').value='';state.view='recipes';render();setTimeout(()=>{const el=$('#recipe-'+a.dataset.sourceId);if(el){el.open=true;el.scrollIntoView({behavior:'smooth',block:'center'})}},50)});
    $$('[data-prep-source]').forEach(a=>a.onclick=e=>{
      e.preventDefault();
      const origin=a.closest('.recipe-card');
      const step=document.getElementById(a.dataset.prepSource);
      if(!origin||!step)return;
      state.prepReturn={week:state.week,view:'recipes',recipe:origin.id,query:state.query,scrollY:window.scrollY};
      state.view='prep';
      renderView();
      for(let p=step;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
      $('#prepReturn').focus({preventScroll:true});
      step.scrollIntoView({behavior:'smooth',block:'center'});
    });
    $$('[data-recipe]').forEach(button=>button.onclick=()=>{
      const choice=currentChoice(),id=button.dataset.recipe;
      if(choice.recipes[id])delete choice.recipes[id];else choice.recipes[id]=true;
      saveChoice(choice);
      const selected=!!choice.recipes[id],card=button.closest('.recipe-card');
      button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',selected);button.textContent=selected?'✓ Ингредиенты добавлены':'＋ Добавить ингредиенты в покупки';card.classList.toggle('recipe-picked',selected);
      card.querySelectorAll('[data-ingredient]').forEach(input=>{const ingredient=input.dataset.ingredient,checked=(selected&&!choice.excluded[ingredient])||!!choice.ingredients[ingredient];input.checked=checked;input.closest('.recipe-ingredient').classList.toggle('is-selected',checked)});
      renderGroceries();renderIntro()
    });
    $$('[data-ingredient]').forEach(input=>input.onchange=()=>{
      const choice=currentChoice(),id=input.dataset.ingredient,selectedRecipe=choice.recipes[id.split('-').slice(0,3).join('-')];
      if(selectedRecipe){if(input.checked)delete choice.excluded[id];else choice.excluded[id]=true}
      else if(input.checked)choice.ingredients[id]=true;else delete choice.ingredients[id];
      saveChoice(choice);input.closest('.recipe-ingredient').classList.toggle('is-selected',input.checked);renderGroceries();renderIntro()
    })
  }
  function normalizeName(text){
    let name=String(text).split(/[—–]/)[0].toLowerCase().replace(/\([^)]*\)/g,' ').replace(/\b(?:готов\w*|отварн\w*|запеч\w*|обжаренн\w*|приготовленн\w*)\b/gu,' ').replace(/[0-9.,½¼¾⅓⅔]+/g,' ').replace(/[^\p{L}\s-]/gu,' ').replace(/\s+/g,' ').trim();
    const aliases=[[/курин(ое|ая|ый)\s+(филе|грудка)/,'курица'],[/филе\s+курин(ое|ой)/,'курица'],[/яйца?/,'яйцо'],[/огурц(ы|а)/,'огурец'],[/томаты?/,'томат'],[/шампиньоны?/,'шампиньон'],[/грецкие\s+орехи?/,'грецкий орех'],[/масло\s+оливковое/,'оливковое масло']];
    for(const [pattern,replacement] of aliases)name=name.replace(pattern,replacement);
    return name
  }
  function selectedIngredients(){
    const choice=currentChoice(),out=[];
    current().days.forEach((day,di)=>day.meals.forEach((meal,mi)=>{
      const rid=`${state.week}-${di}-${mi}`,recipeSelected=!!choice.recipes[rid];
      meal.ingredients.forEach((item,ii)=>splitIngredient(item).forEach((part,si)=>{
        const id=`${ingredientId(di,mi,ii)}-${si}`,selected=(recipeSelected&&!choice.excluded[id])||!!choice.ingredients[id];
        if(!selected)return;
        // Components already cooked in a previous meal or prep block belong to
        // that meal's shopping list, not to a second shopping entry here.
        const name=part.split(/[—–]/)[0].trim();
        if(/(?:^|\s)(?:готов\p{L}*|запечён\p{L}*|отварн\p{L}*|тушён\p{L}*|обжаренн\p{L}*|припущенн\p{L}*)(?=$|\s)/iu.test(name)||/^(?:маринованн\p{L}*\s+дайкон|морковь\s+по-корейски|каджи-намуль|кимчи-стайл|грибной\s+банчан)/iu.test(name)||/(?:из\s+(?:ужина|заготовки)|уже\s+(?:в|использован|добавлен))/iu.test(part))return;
        const shoppingItems=meal.shoppingComponents?.[ii]&&si===0?meal.shoppingComponents[ii]:[part];
        shoppingItems.forEach((shoppingItem,ci)=>out.push({
          id:shoppingItems.length===1?id:`${id}-prep-${ci}`,
          item:shoppingItem,recipe:meal.title,day:day.name,name:normalizeName(shoppingItem)
        }));
      }))
    }));
    return out
  }
  function groceryMatches(item,selectedName){
    const groceryName=normalizeName(item);
    return groceryName===selectedName||groceryName.includes(selectedName)||selectedName.includes(groceryName)
  }
  function renderGroceries(){
    const w=current(),key=checkedKey(state.week,state.people),checked=loadJSON(key,{}),selected=selectedIngredients(),selectionChecks=loadJSON(selectionKey(state.week,state.people),{});
    const extraKey='seasonka-week3-day15-independent',extraItems=w.optionalDay15Groceries||[];
    const extraOn=state.week===3&&localStorage.getItem(extraKey)==='1';
    const independent=state.week===3?`<div class="independent-week-shopping"><h3>Начинаешь с третьей недели?</h3><p>Обед дня 15 готовится из ужина дня 14 во второй неделе. Поэтому продукты для него не входят в основной список третьей недели. Готовая кимчи 50 г уже есть в списке ниже.</p><label class="independent-toggle"><input id="independentDay15" type="checkbox" ${extraOn?'checked':''}> Добавить продукты для обеда дня 15</label>${extraOn?`<div class="independent-items">${extraItems.map((item,i)=>`<label class="check-item ${checked['extra-'+i]?'checked':''}"><input type="checkbox" data-extra-check="extra-${i}" ${checked['extra-'+i]?'checked':''}><span>${esc(scaleText(item,state.people))}</span></label>`).join('')}</div>`:''}</div>`:'';
    $('#listSummary').innerHTML=`<strong>Список на ${state.people} ${peopleWord(state.people)}</strong><span>${formatCalories(state.calorieTarget)} ккал / день на человека · количества округлены до целых · Молочные продукты можно заменить на аналоги на растительной основе · <button class="quiet-button" id="clearChecks">Снять отметки</button></span>`;
    $('#clearChecks').onclick=()=>{localStorage.removeItem(key);localStorage.removeItem(selectionKey(state.week,state.people));renderGroceries()};
    $('#selectedShopping').innerHTML=independent+(selected.length?`<div class="selected-shopping-head"><div><p class="eyebrow">ТВОЙ ВЫБОР</p><h3>Ингредиенты выбранных рецептов <span>${selected.length}</span></h3></div><button class="quiet-button" id="clearSelection">Очистить выбор</button></div><p class="selected-note">Эти продукты добавлены сюда автоматически. Совпадения также подсвечены в общем списке ниже.</p><div class="selected-items">${selected.map(item=>`<label class="selected-item ${selectionChecks[item.id]?'checked':''}"><input type="checkbox" data-selected-check="${item.id}" ${selectionChecks[item.id]?'checked':''}><span><strong>${esc(scaleText(item.item,state.people))}</strong><small>${esc(item.day)} · ${esc(item.recipe)}</small></span></label>`).join('')}</div>`:'');
    const extraToggle=$('#independentDay15');if(extraToggle)extraToggle.onchange=()=>{localStorage.setItem(extraKey,extraToggle.checked?'1':'0');renderGroceries()};
    $$('[data-extra-check]').forEach(input=>input.onchange=()=>{checked[input.dataset.extraCheck]=input.checked;localStorage.setItem(key,JSON.stringify(checked));input.closest('.check-item').classList.toggle('checked',input.checked)});
    $('#shoppingCount').textContent=w.groceries.reduce((n,g)=>n+g.items.length,0)+(extraOn?extraItems.length:0);
    const clearSelection=$('#clearSelection');if(clearSelection)clearSelection.onclick=()=>{localStorage.removeItem(choiceKey(state.week));localStorage.removeItem(selectionKey(state.week,state.people));renderRecipes();renderGroceries();renderIntro()};
    $$('[data-selected-check]').forEach(input=>input.onchange=()=>{selectionChecks[input.dataset.selectedCheck]=input.checked;localStorage.setItem(selectionKey(state.week,state.people),JSON.stringify(selectionChecks));input.closest('.selected-item').classList.toggle('checked',input.checked)});
    $('#groceryGroups').innerHTML=w.groceries.map((g,gi)=>`<details class="grocery-group" open><summary>${esc(g.name)} <span>${g.items.length} позиций</span></summary><div class="grocery-items">${g.items.map((it,ii)=>{const id=gi+'-'+ii,matching=selected.filter(x=>groceryMatches(it,x.name));return `<label class="check-item ${checked[id]?'checked':''} ${matching.length?'recipe-match':''}"><input type="checkbox" data-id="${id}" ${checked[id]?'checked':''}><span>${esc(scaleText(it,state.people))}${matching.length?`<small class="match-label">Выбранный рецепт${matching.length>1?'ы':''}: ${matching.map(m=>esc(m.recipe)).filter((v,i,a)=>a.indexOf(v)===i).join(', ')}</small>`:''}</span></label>`}).join('')}</div></details>`).join('');
    $$('#groceryGroups input').forEach(c=>c.onchange=()=>{checked[c.dataset.id]=c.checked;localStorage.setItem(key,JSON.stringify(checked));c.closest('.check-item').classList.toggle('checked',c.checked)})
  }
  function renderPrep(){
    const week=current(),blocks=[...(week.prepBlocks||[]),...(week.endPrepBlock?[week.endPrepBlock]:[])];
    const mainBlocks=blocks.map((b,i)=>{
      let group='',groups=[],content=[];
      const flush=()=>{
        if(content.length)groups.push(`<details class="prep-subgroup" ${groups.length===0?'open':''}><summary>${esc(group||'Подготовка')}</summary><div class="prep-subgroup-body">${content.join('')}</div></details>`);
        group='';content=[];
      };
      b.items.forEach(x=>{
        if(x.style==='HEADING_4'){flush();group=x.text;return}
        const text=x.text.replace(/^•\s*/,'');
        const step=text.match(/^(\d+)\.\s*(.*)$/s);
        const id=x.id?` id="${esc(x.id)}"`:'';
        content.push(step?`<div class="prep-step"${id}><span>${step[1]}</span><p>${esc(scaleText(step[2],state.people))}</p></div>`:text.startsWith('•')?`<p class="prep-ingredient"${id}>${esc(scaleText(text.slice(1).trim(),state.people))}</p>`:`<p${id}>${esc(scaleText(text,state.people))}</p>`);
      });
      flush();
      return `<details id="${prepBlockId(i===blocks.length-1&&week.endPrepBlock?'end':'block',i)}" class="prep-block" ${i===0?'open':''}><summary>${esc(b.title)}</summary><div class="prep-lines">${groups.join('')}</div></details>`;
    }).join('');
    const timeline=[{prep:week.weekStartPrep,key:'start'},...week.days.flatMap((day,di)=>[{prep:day.morningPrep,key:`day-${di}-morning`},{prep:day.tomorrowPrep,key:`day-${di}-tomorrow`}])].filter(x=>x.prep?.items?.length);
    const dailyBlock=timeline.length?`<details class="prep-block daily-prep-block" open><summary>Хронология заготовок <span class="prep-count">${timeline.length} точек</span></summary><div class="prep-lines">${timeline.map(({prep,key},index)=>`<details id="${esc(dailyPrepId(prep,key))}" class="prep-subgroup" ${index===0?'open':''}><summary>${esc(prep.title)}</summary><div class="prep-subgroup-body"><ol class="daily-prep-list">${prep.items.map(item=>`<li>${esc(scaleText(item,state.people))}</li>`).join('')}</ol></div></details>`).join('')}</div></details>`:'';
    $('#prepBlocks').innerHTML=mainBlocks+dailyBlock;
  }
  function renderEntries(entries){return entries.map(x=>x.style.startsWith('HEADING')?`<h4>${esc(x.text)}</h4>`:x.style==='SUBTITLE'?`<p class="front-subtitle">${esc(x.text)}</p>`:`<p>${esc(x.text)}</p>`).join('')}
  function renderView(){
    $$('.view').forEach(v=>v.classList.toggle('active',v.id===state.view));
    $$('.view-tab').forEach(v=>{v.classList.toggle('active',v.dataset.view===state.view);v.setAttribute('aria-pressed',v.dataset.view===state.view)});
    $$('.topnav a').forEach(v=>v.classList.toggle('current',v.dataset.view===state.view));
    const returnButton=$('#prepReturn');
    returnButton.hidden=state.view!=='prep'||!state.prepReturn;
    if(!returnButton.hidden){
      const {week,recipe,view}=state.prepReturn;
      const day=recipe?+recipe.split('-')[2]:null;
      returnButton.textContent=recipe?'← Вернуться к рецепту · '+data.weeks[week].days[day].name.toLowerCase():view==='recipes'?'← Вернуться к рецептам':'← Вернуться к меню';
    }
    history.replaceState(null,'',(location.pathname||'')+(location.search||'')+'#'+state.view)
  }
  function bindPrepLinks(){
    $$('[data-prep-link]').forEach(a=>a.onclick=e=>{
      e.preventDefault();
      const target=document.getElementById(a.dataset.prepLink);
      if(!target)return;
      if(state.view!=='prep')state.prepReturn={week:state.week,view:state.view,recipe:null,query:state.query,scrollY:window.scrollY,openRecipes:$$('#recipeDays .recipe-card[open]').map(card=>card.id)};
      state.view='prep';
      renderView();
      for(let p=target;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
      target.scrollIntoView({behavior:'smooth',block:'center'});
    })
  }
  function render(){renderEditionCopy();renderCalorieCalculator();renderSwitch();renderIntro();renderMenu();renderRecipes();renderGroceries();renderPrep();renderView();bindPrepLinks()}
  $$('.view-tab').forEach(b=>b.onclick=()=>{state.view=b.dataset.view;renderView()});
  $$('.topnav a').forEach(a=>a.onclick=e=>{e.preventDefault();state.view=a.dataset.view;renderView();document.querySelector('#'+state.view).scrollIntoView({behavior:'smooth'})});
  $('#prepReturn').onclick=()=>{
    const origin=state.prepReturn;
    if(!origin)return;
    state.prepReturn=null;
    state.week=origin.week;
    state.query=origin.query;
    $('#recipeSearch').value=origin.query;
    state.view=origin.view;
    render();
    for(const id of origin.openRecipes||[]){const card=document.getElementById(id);if(card)card.open=true}
    const recipe=document.getElementById(origin.recipe);
    if(recipe){
      recipe.open=true;
      recipe.querySelector('summary').focus({preventScroll:true});
      recipe.scrollIntoView({behavior:'smooth',block:'start'});
    }else window.scrollTo({top:origin.scrollY,behavior:'smooth'});
  };
  function saveWeekMenu(){
    const week=current(),number=state.week;
    const title=`Меню, заготовки и рецепты · неделя ${number} · Soft / Super Power`;
    const logoUrl=new URL('soft-super-power-logo.png',location.href).href;
    const menu=week.days.map((day,di)=>`<section class="day"><h2>${esc(/^День\s+\d+/i.test(day.name)?day.name:`День ${(number-1)*7+di+1} · ${day.name}`)}</h2><dl>${day.meals.map(m=>`<div><dt>${esc(m.slot)}</dt><dd>${esc(m.title)}</dd></div>`).join('')}</dl></section>`).join('');
    const prepBlock=block=>{
      if(!block?.items?.length)return '';
      return `<section class="prep-group"><h3>${esc(block.title)}</h3>${block.items.map(item=>{
        const content=typeof item==='string'?item:item.text;
        return item.style?.startsWith('HEADING')?`<h4>${esc(content)}</h4>`:`<p>${esc(scaleText(content,state.people))}</p>`;
      }).join('')}</section>`;
    };
    const timedPrep=prep=>prep?.items?.length?`<section class="prep-group"><h3>${esc(prep.title)}</h3><ol>${prep.items.map(item=>`<li>${esc(scaleText(item,state.people))}</li>`).join('')}</ol></section>`:'';
    // The opening checklist sometimes mirrors the full prep block already printed above.
    const startPrep=week.weekStartPrep;
    const normalizePrepStep=text=>String(text).replace(/^\s*\d+\.\s*/,'').trim();
    const startPrepIsDuplicate=!!startPrep?.items?.length&&(week.prepBlocks||[]).some(block=>{
      if(block.title!==startPrep.title)return false;
      const detailedSteps=(block.items||[]).filter(item=>!item.style?.startsWith('HEADING')).map(item=>normalizePrepStep(typeof item==='string'?item:item.text));
      return detailedSteps.length===startPrep.items.length&&detailedSteps.every((step,i)=>step===normalizePrepStep(startPrep.items[i]));
    });
    const prep=[...(week.prepBlocks||[]).map(prepBlock),
      startPrepIsDuplicate?'':timedPrep(startPrep),
      ...week.days.flatMap(day=>[timedPrep(day.morningPrep),timedPrep(day.tomorrowPrep)]),
      prepBlock(week.endPrepBlock)].filter(Boolean).join('');
    const recipes=week.days.map((day,di)=>`<section class="recipe-day"><h3>${esc(day.name)}</h3>${day.meals.map(meal=>{
      const sections=meal.ingredientSections;
      let offset=0;
      const ingredientList=items=>`<ul>${items.flatMap(item=>splitIngredient(item)).map(item=>`<li>${esc(scaleText(item,state.people))}</li>`).join('')}</ul>`;
      const ingredients=sections?.length?sections.map(section=>{
        const items=meal.ingredients.slice(offset,offset+section.count);offset+=section.count;
        return `<h5>${esc(section.title)}</h5>${ingredientList(items)}`;
      }).join('')+ingredientList(meal.ingredients.slice(offset)):ingredientList(meal.ingredients);
      const portions=Math.round((meal.portionBase||1)*state.people*calorieMultiplier());
      const sources=meal.source?`<p class="source">Готовая порция из ${esc(meal.source.label)}. Если заготовки нет, смотри рецепт указанного блюда.</p>`:'';
      const prepSources=(meal.prepSources?.length?meal.prepSources:(meal.prepSource?[meal.prepSource]:[])).map(item=>`<p class="source">${esc(item.label)} — смотри раздел «Заготовки».</p>`).join('');
      return `<article class="recipe"><h4>${esc(meal.slot)} · ${esc(meal.title)}</h4><p class="recipe-meta">${esc(meal.time||'')} · ${portions} ${plural(portions,'порция','порции','порций')}${meal.slot==='Ужин'?' (ужин + обед)':''}</p>${sources}${prepSources}<h5>Ингредиенты</h5>${ingredients}<h5>Приготовление</h5><ol>${(meal.steps||[]).map(step=>`<li>${esc(scaleText(step,state.people))}</li>`).join('')}</ol>${meal.notes?.length?`<div class="recipe-notes">${meal.notes.map(note=>`<p>${esc(scaleText(note,state.people))}</p>`).join('')}</div>`:''}</article>`;
    }).join('')}</section>`).join('');
    const groceries=week.groceries.map(g=>`<section class="group"><h2>${esc(g.name)}</h2><ul>${g.items.map(item=>`<li><span class="box"></span>${esc(scaleText(item,state.people))}</li>`).join('')}</ul></section>`).join('');
    const extraOn=number===3&&localStorage.getItem('seasonka-week3-day15-independent')==='1';
    const extra=extraOn&&week.optionalDay15Groceries?.length?`<section class="group"><h2>Если начинаешь с третьей недели · обед дня 15</h2><ul>${week.optionalDay15Groceries.map(item=>`<li><span class="box"></span>${esc(scaleText(item,state.people))}</li>`).join('')}</ul></section>`:'';
    const page=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>
      *{box-sizing:border-box}body{font:15px/1.5 system-ui,-apple-system,Arial,sans-serif;color:#253126;max-width:850px;margin:0 auto;padding:24px;background:white}
      h1{font-size:30px;line-height:1.2;margin:0 0 8px}h2{font-size:17px;margin:0 0 9px}.meta{color:#59645a;margin:0 0 26px}.eyebrow{letter-spacing:.13em;text-transform:uppercase;color:#658245;font-size:11px;font-weight:700}.pdf-logo{width:215px;max-width:100%;height:auto;display:block;margin:0 0 18px}
      .toolbar{display:flex;gap:12px;align-items:center;margin-bottom:22px}.toolbar button{background:#4b663c;color:white;border:0;border-radius:10px;padding:12px 18px;font:inherit;font-weight:700;cursor:pointer}.toolbar span{color:#59645a;font-size:13px}
      .sheet{margin:22px 0 34px}.sheet>h2{font-size:23px;border-bottom:2px solid #cbd9ae;padding-bottom:8px;margin-bottom:15px}
      .day{padding:10px 0;border-bottom:1px solid #dce3d6;break-inside:avoid}.day h2{margin:0 0 7px}dl{margin:0}dl div{display:grid;grid-template-columns:80px 1fr;gap:10px;padding:2px 0}dt{color:#667168}dd{margin:0}
      .prep-group,.recipe-day{margin:0 0 24px}.prep-group h3,.recipe-day h3{font-size:19px;margin:18px 0 8px;border-bottom:1px solid #dce3d6;padding-bottom:5px}.prep-group h4{font-size:15px;margin:13px 0 4px}.prep-group p{margin:4px 0 9px}.prep-group ol,.recipe ol{padding-left:24px}.prep-group li,.recipe li{margin:0 0 7px;break-inside:avoid}.recipe{margin:15px 0 23px;break-inside:auto}.recipe h4{font-size:16px;margin:0 0 4px;break-after:avoid}.recipe h5{font-size:14px;margin:10px 0 4px;break-after:avoid}.recipe-meta,.source{color:#59645a;font-size:13px;margin:3px 0 8px}.recipe ul{margin:0;padding-left:22px}.recipe-notes{border-left:2px solid #cbd9ae;padding-left:12px}.recipe-notes p{margin:6px 0}
      .group{break-inside:avoid;margin:0 0 18px}.group h2{border-bottom:1px solid #dce3d6;padding-bottom:4px}.shopping ul{margin:0;padding:0;list-style:none;columns:2;column-gap:28px}.shopping li{break-inside:avoid;margin:0 0 5px;display:flex;gap:8px}.box{display:inline-block;width:12px;height:12px;min-width:12px;border:1px solid #8e9d88;margin-top:4px;border-radius:2px}
      .note{font-size:12px;color:#59645a;margin:10px 0 0}
      @media(max-width:650px){body{padding:18px}.shopping ul{columns:1}h1{font-size:25px}.toolbar{display:block}.toolbar span{display:block;margin-top:8px}}
      @media print{@page{size:A4;margin:15mm}body{padding:0;max-width:none;font-size:10pt;print-color-adjust:exact}.toolbar{display:none}.sheet{margin:20px 0}.sheet>h2{break-after:avoid}.sheet.shopping{break-before:page}.shopping ul{columns:2}.day{padding:7px 0}.recipe{break-inside:auto}.recipe h4,.recipe h5,.prep-group h3,.prep-group h4{break-after:avoid}li{orphans:2;widows:2}}
    </style></head><body><div class="toolbar"><button onclick="window.print()">Сохранить как PDF / распечатать</button><span>В окне печати выбери «Сохранить как PDF».</span></div>
    <img class="pdf-logo" src="${esc(logoUrl)}" alt="Soft / Super Power"><p class="eyebrow">#sekta · Soft / Super Power 2026 · Неделя ${number}</p><h1>${esc(title)}</h1><p class="meta">${formatCalories(state.calorieTarget)} ккал в день на человека · ${state.people} ${peopleWord(state.people)} · количества пересчитаны и округлены до целых</p>
    <section class="sheet"><h2>Меню недели</h2>${menu}</section>
    <section class="sheet shopping"><h2>Список покупок</h2><p class="note">Молочные продукты можно заменить на аналоги на растительной основе.${number<3?' Продукты для заготовок следующей недели ищи в списке покупок следующей недели.':''}</p>${groceries}${extra}</section>
    <section class="sheet prep"><h2>Заготовки</h2>${prep}</section>
    <section class="sheet recipes"><h2>Рецепты недели</h2>${recipes}</section>
    </body></html>`;
    const printWindow=window.open('','_blank');
    if(!printWindow){alert('Разреши открытие вкладки, чтобы сохранить меню.');return}
    printWindow.document.open();
    // Register after document.open(), which clears existing listeners, and before document.close().
    printWindow.addEventListener('load',()=>printWindow.requestAnimationFrame(()=>printWindow.requestAnimationFrame(()=>printWindow.print())),{once:true});
    printWindow.document.write(page);
    printWindow.document.close();
    printWindow.focus();
  }
  $('#saveWeekMenu').onclick=saveWeekMenu;
  peopleSelect.onchange=()=>{state.people=+peopleSelect.value;render()};
  $('#recipeSearch').oninput=e=>{state.query=e.target.value;renderRecipes()};
  $('#toggleRecipes').onclick=()=>{state.expanded=!state.expanded;$('#toggleRecipes').textContent=state.expanded?'Свернуть все':'Развернуть все';renderRecipes()};
  const initial=location.hash.slice(1),deepRecipe=initial.match(/^recipe-(\d+)-(\d+)-(\d+)$/);if(deepRecipe){state.week=+deepRecipe[1];state.view='recipes'}else if(['menu','shopping','prep','recipes'].includes(initial))state.view=initial;
  render();
  if(deepRecipe){const recipeId=deepRecipe.slice(1).join('-'),card=$('#recipe-'+recipeId);if(card){card.open=true;requestAnimationFrame(()=>card.scrollIntoView({behavior:'smooth',block:'start'}))}}
})();

