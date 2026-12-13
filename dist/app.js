for(const type of ['gesturestart','gesturechange']){
  document.addEventListener(type,event=>event.preventDefault(),{passive:false});
}

const CATALOG = [
  {name:'Яндекс Плюс',nameEn:'Yandex Plus',searchAliases:['яндекс плюс'],url:'https://plus.yandex.ru',logo:'Я',a:'#fff0c2',b:'#ffe09a',ink:'#d27a00'},
  {name:'СберПрайм',nameEn:'SberPrime',searchAliases:['сбер прайм'],url:'https://sberprime.sber.ru',logo:'С',a:'#d8f8e8',b:'#a9ebc7',ink:'#168953',localIconFirst:true},
  {name:'VK Музыка',nameEn:'VK Music',searchAliases:['вк музыка'],url:'https://music.vk.com',logo:'VK',a:'#dceaff',b:'#bad4ff',ink:'#3978dc'},
  {name:'Звук',nameEn:'Zvuk',searchAliases:['звук'],url:'https://zvuk.com',logo:'З',a:'#f4e1ff',b:'#e5c5ff',ink:'#9b55ca'},
  {name:'Кинопоиск',nameEn:'Kinopoisk',searchAliases:['кинопоиск'],url:'https://www.kinopoisk.ru',logo:'К',a:'#ffe4c6',b:'#ffcf9b',ink:'#c67718'},
  {name:'Okko',nameEn:'Okko',searchAliases:['окко'],url:'https://okko.tv',logo:'O',a:'#e7e7ff',b:'#c8c8ff',ink:'#5758bd'},
  {name:'Иви',nameEn:'Ivi',searchAliases:['иви'],url:'https://www.ivi.ru',logo:'ivi',a:'#ffe1e9',b:'#ffc4d3',ink:'#d84d6e'},
  {name:'Wink',nameEn:'Wink',searchAliases:['винк'],url:'https://wink.ru',logo:'W',a:'#ffe2e8',b:'#ffc4d1',ink:'#c84e6a'},
  {name:'iCloud+',nameEn:'iCloud+',searchAliases:['айклауд','айклауд плюс'],url:'https://www.icloud.com',logo:'☁',a:'#e5f4ff',b:'#c3e7ff',ink:'#229ee4'},
  {name:'ChatGPT Plus',nameEn:'ChatGPT Plus',searchAliases:['чатгпт плюс','чат гпт плюс'],url:'https://chatgpt.com',logo:'✳',a:'#e4f5ed',b:'#c3e9d6',ink:'#16855e'},
  {name:'Spotify',nameEn:'Spotify',searchAliases:['спотифай','спотифи'],url:'https://www.spotify.com',logo:'≋',a:'#dff8e5',b:'#b6eac4',ink:'#188a48'},
  {name:'Netflix',nameEn:'Netflix',searchAliases:['нетфликс'],url:'https://www.netflix.com',logo:'N',a:'#ffe4e4',b:'#ffcaca',ink:'#db2626'},
  {name:'YouTube Premium',nameEn:'YouTube Premium',searchAliases:['ютуб премиум'],url:'https://www.youtube.com/premium',logo:'▶',a:'#ffe5e5',b:'#ffcaca',ink:'#e43a3a'},
  {name:'Apple Music',nameEn:'Apple Music',searchAliases:['эпл мьюзик','эппл музыка'],url:'https://music.apple.com',logo:'♫',a:'#ffe2ee',b:'#ffc6da',ink:'#d64480'},
  {name:'Microsoft 365',nameEn:'Microsoft 365',searchAliases:['майкрософт 365','майкрософт офис'],url:'https://www.microsoft.com/microsoft-365',logo:'▦',a:'#e2efff',b:'#c9e0ff',ink:'#277bc7'},
  {name:'Google One',nameEn:'Google One',searchAliases:['гугл ван','гугл уан'],url:'https://one.google.com',logo:'G',a:'#e7f0ff',b:'#c9ddff',ink:'#4285f4'},
  {name:'Disney+',nameEn:'Disney+',searchAliases:['дисней плюс'],url:'https://www.disneyplus.com',logo:'D+',a:'#e4e8ff',b:'#c5ceff',ink:'#4557bb'},
  {name:'Amazon Prime Video',nameEn:'Amazon Prime Video',searchAliases:['амазон прайм видео','прайм видео'],url:'https://www.primevideo.com',logo:'P',a:'#def5ff',b:'#b9e9ff',ink:'#1686bb'},
  ...((window.EXTRA_CATALOG)||[])
];

const LOCAL_ICON_ALIASES = {
  'яндексплюс':'YandexPlus.jpg', 'amazonprimevideo':'PrimeVideo.jpg',
  'сберпрайм':'SberPrime.jpg', 'vkмузыка':'VKMusic.jpg', 'звук':'Zvuk.jpeg',
  'кинопоиск':'Kinopoisk.jpeg', 'иви':'IVI.jpg', 'chatgptplus':'ChatGPT.jpg',
  'discord':'Disscord.png', 'дискорд':'Disscord.png', 'strava':'Strave.jpg',
  'яндексфудплюс':'YandexFoodPlue.jpg'
};

let LOCAL_ICON_INDEX = new Map();
function localIconPath(file){return `./icons/${encodeURIComponent(file)}`}
function localIconFor(name){const key=normalizeServiceName(name),file=LOCAL_ICON_ALIASES[key];return file?localIconPath(file):LOCAL_ICON_INDEX.get(key)||''}

async function loadLocalIconIndex(){
  try{
    const response=await fetch('./icons/manifest.json');
    if(!response.ok)return;
    const manifest=await response.json();
    const entries=(manifest.files||[]).filter(file=>typeof file==='string'&&!file.includes('/')&&/\.(?:png|jpe?g|webp)$/i.test(file));
    LOCAL_ICON_INDEX=new Map(entries.map(file=>[normalizeServiceName(file.replace(/\.[^.]+$/,'')),localIconPath(file)]));
    renderList();
    renderArchive();
    if(document.body.classList.contains('catalog-open'))renderCatalogList($('#catalog-search')?.value||'');
  }catch{}
}

const STORAGE_KEY='subscription-prototype-v1';
const NOTIFIED_KEY_PREFIX='subscription-notified-';
const PUSH_DEVICE_KEY='subio-push-device-v1';
const PUSH_SYNC_URL='/api/sync-reminders';
let pushSyncTimer;
let lastPushSyncPayload='';
let pushReminderSyncError=false;
let pushReminderScheduledCount=null;
const DAY=86400000;
const SUPPORTED_CURRENCIES=['RUB','USD','EUR'];
const appLanguage=()=>state?.language==='ru'||state?.language==='en'?state.language:(/^ru(?:-|$)/i.test(navigator.language||'')?'ru':'en');
const appLocale=()=>appLanguage()==='ru'?'ru-RU':'en-US';
const money=(value,currency)=>{
  const digits=currency==='RUB'?0:2;
  const formatted=new Intl.NumberFormat(appLocale(),{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
  if(currency==='RUB')return `${formatted} ₽`;
  if(currency==='EUR')return appLanguage()==='en'?`€${formatted}`:`${formatted} €`;
  return appLanguage()==='en'?`$${formatted}`:`${formatted} $`;
};
const dateText=value=>new Intl.DateTimeFormat(appLocale(),{day:'numeric',month:'short'}).format(new Date(value+'T12:00:00')).replace('.','');
const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const isValidDateKey=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [year,month,day]=value.split('-').map(Number);const date=new Date(value+'T12:00:00');return Number.isFinite(date.getTime())&&date.getFullYear()===year&&date.getMonth()+1===month&&date.getDate()===day};
const dateDay=value=>isValidDateKey(value)?Number(value.slice(8,10)):null;
const isValidBillingDay=value=>Number.isInteger(value)&&value>=1&&value<=31;
const iso=(offset=0)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+offset);return dateKey(d)};

function svgIcon(name){
  const icons={
    chevronLeft:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    chevronRight:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    edit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    close:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    external:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5m0-5-9 9M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
    spark:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3m0 12v3M3 12h3m12 0h3m-2.6-6.4-2.1 2.1m-8.6 8.6-2.1 2.1m0-12.8 2.1 2.1m8.6 8.6 2.1 2.1"/></svg>',
    bell:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>'
  };
  return icons[name]||'';
}

function getPushDeviceId(){
  try{
    let id=localStorage.getItem(PUSH_DEVICE_KEY);
    if(!id){id=crypto.randomUUID();localStorage.setItem(PUSH_DEVICE_KEY,id)}
    return id;
  }catch{return''}
}

function buildPushReminderJobs(){
  const jobs=[],now=Date.now(),limit=now+366*DAY;
  for(const sub of state.subscriptions){
    if(sub.archived||!['active','trial','cancelled'].includes(sub.status))continue;
    let date=subscriptionDate(sub);
    if(!isValidDateKey(date))continue;
    const alerts=[...new Set((Array.isArray(sub.alerts)?sub.alerts:[]).filter(n=>[0,1,2].includes(n)))];
    if(!alerts.length)continue;
    const recurring=sub.status==='active'&&sub.auto===true&&sub.period!=='once';
    let guard=0;
    while(guard++<1100){
      const eventTime=new Date(`${date}T12:00:00`).getTime();
      if(!Number.isFinite(eventTime)||eventTime>limit+3*DAY)break;
      if(date>=iso(0)){
        for(const alert of alerts){
          const localReminder=new Date(`${date}T09:00:00`);
          localReminder.setDate(localReminder.getDate()-alert);
          localReminder.setHours(9,0,0,0);
          const dueAt=localReminder.getTime();
          if(dueAt<now-12*60*60*1000||dueAt>limit)continue;
          const whenEn=alert===0?'today':`in ${alert} ${alert===1?'day':'days'}`;
          const when=appLanguage()==='en'?whenEn:(alert===0?'сегодня':`через ${alert} ${plural(alert,['день','дня','дней'])}`);
          const service=subscriptionName(sub);
          const amount=sub.status==='trial'?'':` · ${money(sub.price,sub.currency)}`;
          const title=sub.status==='trial'?(appLanguage()==='en'?'Trial ending':'Заканчивается пробный период'):(appLanguage()==='en'?'Subscription renewal':'Скоро списание за подписку');
          const body=sub.status==='trial'
            ?(appLanguage()==='en'?`${service}: trial ends ${when}`:`${service}: пробный период заканчивается ${when}`)
            :(appLanguage()==='en'?`${service}: renewal ${when}${amount}`:`${service}: продление ${when}${amount}`);
          const titleEn=sub.status==='trial'?'Trial ending':'Subscription renewal';
          const bodyEn=sub.status==='trial'?`${service}: trial ends ${whenEn}`:`${service}: renewal ${whenEn}${amount}`;
          jobs.push({id:`v2:${sub.id}:${date}:${alert}`,dueAt:new Date(dueAt).toISOString(),title,titleEn,body,bodyEn,url:location.origin+'/'});
        }
      }
      if(!recurring)break;
      const next=advanceDate(date,sub);
      if(next===date||!isValidDateKey(next))break;
      date=next;
    }
    if(jobs.length>=1600)return jobs.slice(0,1600);
  }
  return jobs;
}

async function syncPushReminders(oneSignal=window.SubioOneSignal){
  const deviceId=getPushDeviceId();
  if(!deviceId)return false;
  const subscription=oneSignal?.User?.PushSubscription;
  const subscriptionId=state.notificationsEnabled!==false&&subscription?.optedIn?subscription.id:null;
  const payload={deviceId,subscriptionId:subscriptionId||null,enabled:!!subscriptionId,jobs:subscriptionId?buildPushReminderJobs():[]};
  const serialized=JSON.stringify(payload);
  if(serialized===lastPushSyncPayload){
    pushReminderSyncError=false;
    updateNotificationsNote();
    return true;
  }
  try{
    const response=await fetch(PUSH_SYNC_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:serialized,credentials:'same-origin'});
    if(!response.ok)throw new Error(`Push schedule sync failed (${response.status})`);
    const result=await response.json();
    if(result?.ok!==true||!Number.isInteger(result.scheduled)||result.scheduled<0)throw new Error('Push schedule response was invalid');
    lastPushSyncPayload=serialized;
    pushReminderScheduledCount=result.scheduled;
    pushReminderSyncError=false;
    updateNotificationsNote();
    return true;
  }catch(error){
    pushReminderSyncError=true;
    pushReminderScheduledCount=null;
    updateNotificationsNote();
    throw error;
  }
}

function schedulePushSync(){
  clearTimeout(pushSyncTimer);
  pushSyncTimer=setTimeout(()=>{
    if(!getPushDeviceId())return;
    syncPushReminders().catch(error=>console.warn('Не удалось обновить расписание push-напоминаний',error));
  },1800);
}

function waitForPushSubscription(oneSignal,timeout=18000){
  const subscription=oneSignal?.User?.PushSubscription;
  if(subscription?.optedIn&&subscription.id)return Promise.resolve(subscription.id);
  return new Promise(resolve=>{
    const finish=id=>{clearTimeout(timer);subscription?.removeEventListener('change',changed);resolve(id||null)};
    const changed=event=>{const current=event.current||{};if(current.optedIn&&current.id)finish(current.id)};
    const timer=setTimeout(()=>finish(null),timeout);
    subscription?.addEventListener('change',changed);
    if(subscription?.optedIn&&subscription.id)finish(subscription.id);
  });
}

const initialData=()=>({
  formModelVersion:2,
  currency:'RUB',
  theme:'system',
  language:'system',
  rate:null,
  eurRate:null,
  rateDate:null,
  rateSourceAt:null,
  rateFetchedAt:null,
  rateManual:false,
  addPosition:'right',
  showPeriod:true,
  showComment:false,
  showIcons:true,
  notificationsEnabled:true,
  dismissedRemindersDate:null,
  navTransparency:20,
  filter:'all',
  query:'',
  tab:'main',
  sortAsc:true,
  subscriptions:[],
  customCatalog:[]
});

let state;
function save(){
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
    schedulePushSync();
    return true;
  }catch{
    toast('Не удалось сохранить: память браузера заполнена');
    return false;
  }
}

try{state=JSON.parse(localStorage.getItem(STORAGE_KEY))||initialData()}catch{state=initialData()}
if(typeof state.navTransparency!=='number'||!Number.isFinite(state.navTransparency))state.navTransparency=20;
state.navTransparency=Math.min(70,Math.max(0,state.navTransparency));
if(!['system','light','dark'].includes(state.theme))state.theme='system';
if(!['system','ru','en'].includes(state.language))state.language='system';
if(!SUPPORTED_CURRENCIES.includes(state.currency))state.currency='RUB';
if(!['all','active','soon'].includes(state.filter))state.filter='all';
if(typeof state.sortAsc!=='boolean')state.sortAsc=true;
if(typeof state.eurRate!=='number'||!Number.isFinite(state.eurRate)||state.eurRate<=0)state.eurRate=null;
state.customCatalog=normalizeCatalogItems(state.customCatalog);
if(state.formModelVersion!==2){for(const s of state.subscriptions||[]){if(s.status==='done'&&!s.archived)s.archived=true;if(s.status==='trial')s.price=0}state.formModelVersion=2;save()}

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const APP_TRANSLATIONS=window.SUBSCRIPTION_I18N?.en||{};
const APP_TRANSLATIONS_REVERSE=Object.fromEntries(Object.entries(APP_TRANSLATIONS).map(([ru,en])=>[en,ru]));
const originalUiText=new WeakMap(),originalUiAttributes=new WeakMap();

function translateText(value,language=appLanguage()){
  const text=String(value??''),trimmed=text.trim();
  if(!trimmed)return text;
  let translated=language==='en'?(APP_TRANSLATIONS[trimmed]||''):(APP_TRANSLATIONS_REVERSE[trimmed]||'');
  if(!translated&&language==='en'){
    let match;
    if((match=trimmed.match(/^(\d+)\s+(?:подписка|подписки|подписок)$/)))translated=`${match[1]} ${Number(match[1])===1?'subscription':'subscriptions'}`;
    else if((match=trimmed.match(/^(\d+) встроенных · (\d+) добавлено вами$/)))translated=`${match[1]} built in · ${match[2]} added by you`;
    else if((match=trimmed.match(/^Пробный период до:\s*(.+)$/)))translated=`Trial ends: ${match[1]}`;
    else if((match=trimmed.match(/^Действует до:\s*(.+)$/)))translated=`Active until: ${match[1]}`;
    else if((match=trimmed.match(/^Действовала до:\s*(.+)$/)))translated=`Was active until: ${match[1]}`;
    else if((match=trimmed.match(/^Следующее продление:\s*(.+)$/)))translated=`Next renewal: ${match[1]}`;
    else if((match=trimmed.match(/^Завершена ·\s*(.+)$/)))translated=`Completed · ${match[1]}`;
    else if((match=trimmed.match(/^дата прошла на (\d+) (день|дня|дней) · (.+)$/)))translated=`overdue by ${match[1]} ${Number(match[1])===1?'day':'days'} · ${match[3]}`;
    else if((match=trimmed.match(/^раз в (\d+) дн\.$/)))translated=`every ${match[1]} days`;
    else if((match=trimmed.match(/^Каждые (\d+) дней$/)))translated=`Every ${match[1]} days`;
    else if((match=trimmed.match(/^за (\d+) дн\.$/)))translated=`${match[1]} day${Number(match[1])===1?'':'s'} before`;
    else if((match=trimmed.match(/^«(.+)» исчезнет из подсказок\. Уже созданные подписки останутся\.$/)))translated=`“${match[1]}” will no longer appear in suggestions. Existing subscriptions will stay.`;
    else if((match=trimmed.match(/^Будет импортировано подписок: (\d+)\. Текущий список заменится данными из копии\.$/)))translated=`${match[1]} subscriptions will be imported. Your current list will be replaced with the backup.`;
    else if((match=trimmed.match(/^Изменить (.+)$/)))translated=`Edit ${match[1]}`;
    else if((match=trimmed.match(/^Удалить (.+)$/)))translated=`Delete ${match[1]}`;
  }
  if(!translated&&language==='ru'){
    let match;
    if((match=trimmed.match(/^(\d+) (?:subscription|subscriptions)$/)))translated=`${match[1]} ${plural(Number(match[1]),['подписка','подписки','подписок'])}`;
    else if((match=trimmed.match(/^(\d+) built in · (\d+) added by you$/)))translated=`${match[1]} встроенных · ${match[2]} добавлено вами`;
    else if((match=trimmed.match(/^Trial ends:\s*(.+)$/)))translated=`Пробный период до: ${match[1]}`;
    else if((match=trimmed.match(/^Active until:\s*(.+)$/)))translated=`Действует до: ${match[1]}`;
    else if((match=trimmed.match(/^Was active until:\s*(.+)$/)))translated=`Действовала до: ${match[1]}`;
    else if((match=trimmed.match(/^Next renewal:\s*(.+)$/)))translated=`Следующее продление: ${match[1]}`;
    else if((match=trimmed.match(/^Completed ·\s*(.+)$/)))translated=`Завершена · ${match[1]}`;
    else if((match=trimmed.match(/^overdue by (\d+) (day|days) · (.+)$/)))translated=`дата прошла на ${match[1]} ${plural(Number(match[1]),['день','дня','дней'])} · ${match[3]}`;
    else if((match=trimmed.match(/^every (\d+) days$/)))translated=`раз в ${match[1]} дн.`;
    else if((match=trimmed.match(/^Every (\d+) days$/)))translated=`Каждые ${match[1]} дней`;
    else if((match=trimmed.match(/^(\d+) days? before$/)))translated=`за ${match[1]} дн.`;
    else if((match=trimmed.match(/^“(.+)” will no longer appear in suggestions\. Existing subscriptions will stay\.$/)))translated=`«${match[1]}» исчезнет из подсказок. Уже созданные подписки останутся.`;
    else if((match=trimmed.match(/^(\d+) subscriptions will be imported\. Your current list will be replaced with the backup\.$/)))translated=`Будет импортировано подписок: ${match[1]}. Текущий список заменится данными из копии.`;
    else if((match=trimmed.match(/^Edit (.+)$/)))translated=`Изменить ${match[1]}`;
    else if((match=trimmed.match(/^Delete (.+)$/)))translated=`Удалить ${match[1]}`;
  }
  if(!translated)return text;
  const start=text.indexOf(trimmed),end=start+trimmed.length;
  return text.slice(0,start)+translated+text.slice(end);
}

function translateSubtree(root=document.body){
  const skip='.card-title,.card-comment,.detail-brand h2,.detail-link,.detail-comment,.catalog-service-copy b,.suggestion b,.archive-match b,.reminder-item-name,#rate-note,#settings-rate';
  const visitText=node=>{
    const parent=node.parentElement;
    if(parent?.closest(skip))return;
    if(!originalUiText.has(node))originalUiText.set(node,node.nodeValue);
    node.nodeValue=translateText(originalUiText.get(node));
  };
  if(root.nodeType===Node.TEXT_NODE)visitText(root);
  else if(root.nodeType===Node.ELEMENT_NODE||root===document){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode())visitText(walker.currentNode);
  }
  const elements=root===document
    ?[document.documentElement,...document.querySelectorAll('[placeholder],[title],[aria-label]')]
    :[...(root.nodeType===Node.ELEMENT_NODE?[root]:[]),...(root.querySelectorAll?.('[placeholder],[title],[aria-label]')||[])];
  elements.forEach(el=>{
    let originals=originalUiAttributes.get(el);
    if(!originals){originals={};originalUiAttributes.set(el,originals)}
    for(const attr of ['placeholder','title','aria-label']){
      if(el.hasAttribute(attr)){
        if(!(attr in originals))originals[attr]=el.getAttribute(attr);
        el.setAttribute(attr,translateText(originals[attr]));
      }
    }
  });
}

function applyAppLanguage(){
  const lang=appLanguage();
  document.documentElement.lang=lang;
  document.title=lang==='ru'?'Subio — личный учёт подписок':'Subio — subscription tracker';
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content','Subio');
  translateSubtree(document.body);
}

const uiLanguageObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
  if(node.nodeType===Node.TEXT_NODE||node.nodeType===Node.ELEMENT_NODE)translateSubtree(node);
})));
uiLanguageObserver.observe(document.body,{subtree:true,childList:true});

const systemThemeQuery=window.matchMedia?.('(prefers-color-scheme: dark)');
const applyTheme=()=>{
  const dark=state.theme==='dark'||(state.theme==='system'&&!!systemThemeQuery?.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  document.documentElement.style.colorScheme=dark?'dark':'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#0b1219':'#eef3f8');
};
applyTheme();
const onSystemThemeChange=()=>{if(state.theme==='system')applyTheme()};
systemThemeQuery?.addEventListener?.('change',onSystemThemeChange);
if(systemThemeQuery&&!systemThemeQuery.addEventListener)systemThemeQuery.addListener(onSystemThemeChange);

if(Array.isArray(state.subscriptions)){
  let migrated=false;
  for(const s of state.subscriptions){
    if(s&&typeof s==='object'&&!isValidBillingDay(s.billingDay)){
      const day=dateDay(s.next);
      if(day){s.billingDay=day;migrated=true}
    }
  }
  if(state.rate===92.4||state.rateDate==='9 ноября 2026'){state.rate=null;state.rateDate=null;migrated=true}
  if(migrated)save();
}

const detailsView=$('#detail-view'),formView=$('#form-view');
let formReturnId=null;
let formReturnTab='main';
let formDirty=false;

function canReturnToPreviousView(){return document.body.classList.contains('form-open')||document.body.classList.contains('detail-open')||document.body.classList.contains('catalog-open')}

function performReturnToPreviousView(){
  if(document.body.classList.contains('form-open')){
    const id=formReturnId,tab=formReturnTab;
    formReturnId=null;
    formReturnTab='main';
    formDirty=false;
    formView.classList.add('hidden');
    document.body.classList.remove('form-open');
    if(id&&find(id)){openDetail(id);return}
    activateTab(tab);
    return;
  }
  if(document.body.classList.contains('detail-open')){activateTab(state.tab);return}
  if(document.body.classList.contains('catalog-open'))activateTab('settings');
}

function returnToPreviousView(){
  if(document.body.classList.contains('form-open')&&formDirty){
    confirmDialog(
      'Отменить изменения?',
      'Введённые данные не сохранены и будут потеряны.',
      'Выйти',
      ()=>performReturnToPreviousView(),
      'Продолжить'
    );
    return;
  }
  performReturnToPreviousView();
}

function returnTargetView(){
  if(document.body.classList.contains('form-open'))return formReturnId&&find(formReturnId)?detailsView:$('#main-view');
  if(document.body.classList.contains('detail-open'))return $(`#${state.tab==='archive'?'archive':'main'}-view`);
  if(document.body.classList.contains('catalog-open'))return $('#settings-view');
  return null;
}

function clearSwipePreview(gesture){
  if(!gesture)return;
  gesture.current.classList.remove('swipe-current');
  gesture.current.style.removeProperty('transform');
  gesture.current.style.removeProperty('transition');
  gesture.current.style.removeProperty('will-change');
  gesture.previous.classList.remove('swipe-underlay');
  for(const property of ['transform','transition','opacity','filter','top','left','right','bottom'])gesture.previous.style.removeProperty(property);
  if(gesture.previousWasHidden)gesture.previous.classList.add('hidden');
}

function prepareSwipePreview(){
  const current=[formView,detailsView,$('#catalog-view')].find(view=>!view.classList.contains('hidden'));
  const previous=returnTargetView();
  if(!current||!previous||current===previous)return null;
  const previousWasHidden=previous.classList.contains('hidden'),shell=current.closest('.phone-shell'),shellRect=shell.getBoundingClientRect(),currentRect=current.getBoundingClientRect();
  previous.classList.remove('hidden');
  previous.classList.add('swipe-underlay');
  previous.style.top=`${currentRect.top-shellRect.top}px`;
  previous.style.left=`${currentRect.left-shellRect.left}px`;
  previous.style.right=`${shellRect.right-currentRect.right}px`;
  previous.style.bottom=`${shellRect.bottom-currentRect.bottom}px`;
  current.classList.add('swipe-current');
  current.style.transition='none';
  current.style.transform='translate3d(0,0,0)';
  current.style.willChange='transform';
  previous.style.transition='none';
  previous.style.transform='translate3d(-24px,0,0) scale(.97)';
  previous.style.opacity='.7';
  previous.style.filter='brightness(.88)';
  return{current,previous,previousWasHidden,startX:0,startY:0,dx:0,dy:0,active:false};
}

function settleSwipe(gesture,complete){
  if(!gesture)return;
  if(!gesture.active){clearSwipePreview(gesture);if(complete)returnToPreviousView();return}
  if(complete&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){clearSwipePreview(gesture);returnToPreviousView();return}
  const shouldLeave=complete&&!(document.body.classList.contains('form-open')&&formDirty);
  const duration=shouldLeave?250:210;
  gesture.current.style.transition=`transform ${duration}ms cubic-bezier(.22,.72,.2,1)`;
  gesture.previous.style.transition=`transform ${duration}ms cubic-bezier(.22,.72,.2,1), opacity ${duration}ms ease, filter ${duration}ms ease`;
  gesture.current.style.transform=shouldLeave?`translate3d(${window.innerWidth+32}px,0,0)`:'translate3d(0,0,0)';
  gesture.previous.style.transform=shouldLeave?'translate3d(0,0,0) scale(1)':'translate3d(-24px,0,0) scale(.97)';
  gesture.previous.style.opacity=shouldLeave?'1':'.7';
  gesture.previous.style.filter=shouldLeave?'brightness(1)':'brightness(.88)';
  let finished=false;
  let timer;
  const finish=()=>{
    if(finished)return;
    finished=true;
    clearTimeout(timer);
    gesture.current.removeEventListener('transitionend',onTransitionEnd);
    clearSwipePreview(gesture);
    if(complete)returnToPreviousView();
  };
  const onTransitionEnd=event=>{if(event.target===gesture.current&&event.propertyName==='transform')finish()};
  gesture.current.addEventListener('transitionend',onTransitionEnd);
  timer=setTimeout(finish,duration+70);
}

let edgeSwipeStart=null;
document.addEventListener('touchstart',event=>{
  if(!canReturnToPreviousView()||event.touches.length!==1){edgeSwipeStart=null;return}
  const target=event.target instanceof Element?event.target:null;
  if(target?.closest('input,textarea,select,[contenteditable=true],.dialog-backdrop')){edgeSwipeStart=null;return}
  const touch=event.touches[0];
  if(touch.clientX>26){edgeSwipeStart=null;return}
  edgeSwipeStart={x:touch.clientX,y:touch.clientY,gesture:null};
},{passive:true});

document.addEventListener('touchmove',event=>{
  if(!edgeSwipeStart||event.touches.length!==1)return;
  const touch=event.touches[0],dx=touch.clientX-edgeSwipeStart.x,dy=touch.clientY-edgeSwipeStart.y;
  if(dx<0||Math.abs(dy)>Math.max(18,Math.abs(dx)*.75)){
    if(edgeSwipeStart.gesture)settleSwipe(edgeSwipeStart.gesture,false);
    edgeSwipeStart=null;
    return;
  }
  if(dx<5)return;
  if(!edgeSwipeStart.gesture)edgeSwipeStart.gesture=prepareSwipePreview();
  const gesture=edgeSwipeStart.gesture;
  if(!gesture)return;
  gesture.active=true;
  gesture.dx=dx;
  gesture.dy=dy;
  event.preventDefault();
  const progress=Math.min(1,dx/Math.max(220,window.innerWidth*.62));
  gesture.current.style.transform=`translate3d(${dx}px,0,0)`;
  gesture.previous.style.transform=`translate3d(${-24+24*progress}px,0,0) scale(${.97+.03*progress})`;
  gesture.previous.style.opacity=String(.7+.3*progress);
  gesture.previous.style.filter=`brightness(${.88+.12*progress})`;
},{passive:false});

document.addEventListener('touchend',event=>{
  if(!edgeSwipeStart)return;
  const start=edgeSwipeStart;
  edgeSwipeStart=null;
  const touch=event.changedTouches[0],dx=touch?touch.clientX-start.x:0,dy=touch?touch.clientY-start.y:0;
  if(!start.gesture)return;
  settleSwipe(start.gesture,dx>=88&&dx>Math.abs(dy)*1.25);
},{passive:true});

document.addEventListener('touchcancel',()=>{
  if(edgeSwipeStart?.gesture)settleSwipe(edgeSwipeStart.gesture,false);
  edgeSwipeStart=null;
},{passive:true});

document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const dialogRoot=$('#dialog-root');
  if(dialogRoot&&dialogRoot.innerHTML.trim()){
    dialogRoot.innerHTML='';
    return;
  }
  const suggestions=$('#suggestions');
  if(suggestions&&!suggestions.classList.contains('hidden')){
    suggestions.classList.add('hidden');
  }
});

const catalogEntries=()=>[
  ...CATALOG.map(c=>({...c,id:c.id?`builtin-${c.id}`:`builtin-${c.name.toLowerCase()}`,builtin:true,localIcon:c.icon?localIconPath(c.icon):localIconFor(c.name)})),
  ...state.customCatalog.map(c=>({...c,builtin:false,localIcon:localIconFor(c.name)}))
];

function normalizeCatalogItems(items){
  return(Array.isArray(items)?items:[])
    .filter(c=>c&&typeof c.name==='string'&&c.name.trim())
    .map((c,i)=>({
      id:String(c.id||'custom-'+Date.now()+'-'+i),
      name:c.name.trim(),
      url:String(c.url||''),
      logo:String(c.logo||c.name.trim().slice(0,1).toUpperCase()),
      iconData:typeof c.iconData==='string'&&c.iconData.length<=140000&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(c.iconData)?c.iconData:''
    }));
}

function normalizeWebUrl(raw){
  let value=String(raw||'').trim();
  if(!value)return '';
  if(!/^https?:\/\//i.test(value))value=`https://${value}`;
  try{
    const parsed=new URL(value);
    if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname.includes('.'))return null;
    return parsed.href;
  }catch{
    return null;
  }
}

const displayServiceName=c=>appLanguage()==='en'?(c?.nameEn||c?.name):(c?.nameRu||c?.name);
const serviceNames=c=>[c?.name,c?.nameRu,c?.nameEn,...(Array.isArray(c?.searchAliases)?c.searchAliases:[])].filter(Boolean);

function serviceSearchRank(c,query){
  const q=normalizeSearchName(query);
  if(!q)return 0;
  const names=serviceNames(c),russianAliases=(c?.searchAliases||[]).filter(name=>/[а-яё]/i.test(name)),russianName=c?.nameRu||(/[а-яё]/i.test(c?.name||'')?c.name:'');
  const primaryNames=appLanguage()==='en'?[c?.nameEn||c?.name]:[russianName||russianAliases[0]||c?.name,...russianAliases],primary=new Set(primaryNames.map(normalizeSearchName));
  let best=Infinity;
  for(const raw of names){
    const name=normalizeSearchName(raw);
    if(!name)continue;
    const offset=primary.has(name)?0:10;
    if(name===q)best=Math.min(best,offset);
    else if(name.startsWith(q))best=Math.min(best,offset+2);
    else if(name.includes(q))best=Math.min(best,offset+4);
  }
  const url=normalizeSearchName(c?.url);
  if(url.includes(q))best=Math.min(best,30);
  return best;
}

const serviceMatches=(c,query)=>!normalizeSearchName(query)||Number.isFinite(serviceSearchRank(c,query));
const findCatalogService=name=>catalogEntries().find(c=>serviceNames(c).some(item=>normalizeSearchName(item)===normalizeSearchName(name)));
const findCatalogForSubscription=sub=>{const entries=catalogEntries();return sub.catalogId?entries.find(c=>c.id===sub.catalogId):entries.find(c=>serviceNames(c).some(item=>normalizeSearchName(item)===normalizeSearchName(sub.name)))};
const subscriptionName=sub=>{const c=findCatalogForSubscription(sub);return c&&(sub.catalogNameLocalized||serviceNames(c).some(name=>normalizeSearchName(name)===normalizeSearchName(sub.name)))?displayServiceName(c):sub.name};

function subscriptionSearchRank(sub,query){
  const q=normalizeSearchName(query);
  if(!q)return 0;
  const c=findCatalogForSubscription(sub);
  let best=Infinity;
  if(c)best=serviceSearchRank(c,query);
  else{
    const name=normalizeSearchName(sub.name);
    if(name){if(name===q)best=0;else if(name.startsWith(q))best=2;else if(name.includes(q))best=4}
  }
  for(const raw of [sub.url,sub.comment||'']){
    const name=normalizeSearchName(raw);
    if(!name)continue;
    if(name===q)best=Math.min(best,30);
    else if(name.startsWith(q))best=Math.min(best,32);
    else if(name.includes(q))best=Math.min(best,34);
  }
  return best;
}

function serviceIconMarkup(c,extra=''){
  const fallback=esc(c.logo||(c.name||'?').slice(0,1).toUpperCase());
  const localSource=c.iconData||c.localIcon;
  const favicon=navigator.onLine&&!localSource&&c.url?`https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(c.url)}&sz=128`:'';
  const local=localSource?`<img class="logo-local" src="${esc(localSource)}" alt="" loading="lazy" onerror="this.remove()">`:'';
  const remote=favicon?`<img class="logo-image" src="${favicon}" alt="" loading="lazy" onload="this.classList.add('logo-loaded')" onerror="this.remove()">`:'';
  return `<span class="service-logo ${extra}" style="--logo-a:${c.a||'#e5eff7'};--logo-b:${c.b||'#d1e8f7'};--logo-ink:${c.ink||'#4182a6'}"><span class="logo-fallback">${fallback}</span>${local}${remote}</span>`;
}

function logoMarkup(sub,extra=''){
  const found=findCatalogForSubscription(sub);
  const c=found
    ?{...found}
    :{name:sub.name,logo:sub.icon||(sub.name||'?').slice(0,1).toUpperCase(),iconData:sub.iconData||'',localIcon:localIconFor(sub.name),url:sub.url||'',a:'#e5eff7',b:'#d1e8f7',ink:'#4182a6'};
  if(!c.url&&sub.url)c.url=sub.url;
  if(!c.iconData&&sub.iconData)c.iconData=sub.iconData;
  return serviceIconMarkup(c,`${state.showIcons?'':'no-logo'} ${extra}`);
}

function catalogLogoMarkup(c){return serviceIconMarkup(c)}

function periodLabel(s){
  if(appLanguage()==='en')return({week:'per week',month:'per month',year:'per year',once:'one-time',other:`every ${s.interval||30} days`})[s.period]||'per month';
  return({week:'в неделю',month:'в месяц',year:'в год',once:'разово',other:`раз в ${s.interval||30} дн.`})[s.period]||'в месяц';
}

function rubPerUnit(currency){
  if(currency==='RUB')return 1;
  if(currency==='USD')return state.rate&&state.rate>0?state.rate:null;
  if(currency==='EUR')return state.eurRate&&state.eurRate>0?state.eurRate:null;
  return null;
}

function monthlyEquivalent(s){
  let n=Number(s.price)||0;
  if(n===0)return 0;
  if(s.period==='year')n/=12;
  else if(s.period==='week')n*=52/12;
  else if(s.period==='once')n/=12;
  else if(s.period==='other')n*=30/(Number(s.interval)||30);
  if(s.currency!==state.currency){
    const fromRate=rubPerUnit(s.currency);
    const toRate=rubPerUnit(state.currency);
    if(!fromRate||!toRate)return null;
    n=(n*fromRate)/toRate;
  }
  return n;
}

function renderTotal(){
  const activeForTotal=state.subscriptions.filter(s=>!s.archived&&s.status!=='done'&&s.status!=='cancelled');
  const values=activeForTotal.map(monthlyEquivalent);
  const incomplete=values.some(v=>v===null);
  const sum=values.reduce((a,v)=>a+(v||0),0);
  $('#monthly-total').textContent=incomplete?'—':money(sum,state.currency);

  const lang=appLanguage();
  const rateDate=state.rateManual
    ?(lang==='en'?'set manually':'вручную')
    :state.rateSourceAt
      ?new Intl.DateTimeFormat(appLocale(),{day:'numeric',month:'short',year:'numeric'}).format(new Date(state.rateSourceAt))
      :state.rateDate||(lang==='en'?'date unavailable':'дата не указана');

  const parts=[];
  if(state.rate)parts.push(`1 $ = ${state.rate.toFixed(2)} ₽`);
  if(state.eurRate)parts.push(`1 € = ${state.eurRate.toFixed(2)} ₽`);

  let rateLabel;
  if(parts.length){
    rateLabel=lang==='en'
      ?`Rate: ${parts.join(' · ')} · ${esc(rateDate)}`
      :`Курс: ${parts.join(' · ')} · ${esc(rateDate)}`;
  }else{
    rateLabel=lang==='en'?'Exchange rate has not been loaded yet':'Курс обмена ещё не загружен';
  }
  $('#rate-note').innerHTML=parts.length
    ?`<span>${rateLabel}</span>${state.rateManual?'':`<a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">${lang==='en'?'Rate source':'Источник курса'}</a>`}`
    :rateLabel;
  $('#settings-rate').textContent=parts.length?`${parts.join(' · ')} · ${rateDate}`:(lang==='en'?'No rate loaded yet':'Курс ещё не загружен');
}

async function refreshRate(force=false){
  if(!navigator.onLine){
    if(force)toast(state.rate?'Нет интернета — использую сохранённый курс':'Нет интернета, курс пока не загружен');
    return;
  }
  const age=state.rateFetchedAt?Date.now()-state.rateFetchedAt:Infinity;
  if(!force&&state.rateManual&&age<20*60*60*1000)return;
  if(state.rateFetchedAt&&(force?age<60*60*1000:age<20*60*60*1000)){
    if(force)toast('Курс обновлялся менее часа назад');
    return;
  }
  const button=$('#refresh-rate');
  if(button){button.disabled=true;button.textContent=translateText('Загрузка…')}
  try{
    const response=await fetch('https://open.er-api.com/v6/latest/USD',{cache:'no-store'});
    if(!response.ok)throw new Error('HTTP '+response.status);
    const data=await response.json();
    const rate=Number(data?.rates?.RUB);
    const eurPerUsd=Number(data?.rates?.EUR);
    if(data.result!=='success'||!Number.isFinite(rate)||rate<=0)throw new Error('Некорректный курс');
    state.rate=rate;
    if(Number.isFinite(eurPerUsd)&&eurPerUsd>0)state.eurRate=rate/eurPerUsd;
    state.rateManual=false;
    state.rateSourceAt=Number(data.time_last_update_unix)?Number(data.time_last_update_unix)*1000:Date.now();
    state.rateDate=new Intl.DateTimeFormat(appLocale(),{day:'numeric',month:'short',year:'numeric'}).format(new Date(state.rateSourceAt));
    state.rateFetchedAt=Date.now();
    save();
    renderTotal();
    if(force)toast('Курс обновлён');
  }catch{
    if(force)toast(state.rate?'Не удалось обновить — оставил последний курс':'Курс пока недоступен');
  }finally{
    if(button){button.disabled=false;button.textContent=translateText('Обновить')}
  }
}

function openManualRateDialog(){
  $('#dialog-root').innerHTML=`<div class="dialog-backdrop"><form class="dialog catalog-dialog" id="manual-rate-form">
    <h3>Курс валют вручную</h3>
    <p>Оставьте пустым валюту, которая вам не нужна.</p>
    <label>Курс USD (1 $ в ₽)<input id="manual-usd-rate" type="number" min="0.01" step="0.01" inputmode="decimal" value="${state.rate?state.rate.toFixed(2):''}" placeholder="Например, 95.50"></label>
    <label>Курс EUR (1 € в ₽)<input id="manual-eur-rate" type="number" min="0.01" step="0.01" inputmode="decimal" value="${state.eurRate?state.eurRate.toFixed(2):''}" placeholder="Например, 102.30"></label>
    <div class="dialog-actions"><button class="cancel" type="button">Отмена</button><button class="confirm" type="submit">Сохранить</button></div>
  </form></div>`;
  const root=$('#dialog-root');
  translateSubtree(root);
  root.querySelector('.cancel').onclick=()=>root.innerHTML='';
  root.querySelector('.dialog-backdrop').onclick=e=>{if(e.target.classList.contains('dialog-backdrop'))root.innerHTML=''};
  root.querySelector('#manual-rate-form').onsubmit=e=>{
    e.preventDefault();
    const usdRaw=$('#manual-usd-rate').value.trim();
    const eurRaw=$('#manual-eur-rate').value.trim();
    const usd=usdRaw===''?null:Number(usdRaw);
    const eur=eurRaw===''?null:Number(eurRaw);
    if((usd!==null&&(!Number.isFinite(usd)||usd<=0))||(eur!==null&&(!Number.isFinite(eur)||eur<=0))){
      toast('Укажите корректный курс больше 0');
      return;
    }
    state.rate=usd;
    state.eurRate=eur;
    state.rateManual=usd!==null||eur!==null;
    state.rateDate=state.rateManual?'вручную':null;
    state.rateSourceAt=state.rateManual?Date.now():null;
    state.rateFetchedAt=state.rateManual?Date.now():null;
    save();
    root.innerHTML='';
    renderTotal();
    toast('Курс сохранён');
  };
}

function statusLabel(s){
  if(appLanguage()==='en')return s.status==='trial'?'Trial':s.status==='cancelled'?'Cancelled':s.status==='done'?'Completed':'Active';
  return s.status==='trial'?'Пробная':s.status==='cancelled'?'Отменена':s.status==='done'?'Завершена':'Активная';
}
function statusClass(s){return s.status==='trial'?'trial':s.status==='cancelled'?'cancelled':s.status==='done'?'done':''}
function dayNumber(value){const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));if(!match)return NaN;return Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))/DAY}
function daysUntil(d){const target=dayNumber(d),today=dayNumber(iso(0));return Number.isFinite(target)&&Number.isFinite(today)?target-today:Infinity}
function isVisible(s){if(s.archived)return false;if((s.status==='trial'&&(s.trialEnd||s.next)&&(s.trialEnd||s.next)<iso(0))||(s.status==='cancelled'&&(s.endDate||s.next)&&(s.endDate||s.next)<iso(0)))return false;return true}
function subscriptionDate(s){return s.status==='trial'?(s.trialEnd||s.next):s.status==='cancelled'?(s.endDate||s.next):s.next}

function dueSummaryText(days,date){
  if(appLanguage()==='en'){
    if(days<0)return `overdue by ${Math.abs(days)} ${Math.abs(days)===1?'day':'days'} · ${dateText(date)}`;
    if(days===0)return 'today';
    if(days===1)return 'tomorrow';
    return dateText(date);
  }
  if(days<0)return `дата прошла на ${Math.abs(days)} ${plural(Math.abs(days),['день','дня','дней'])} · ${dateText(date)}`;
  if(days===0)return 'сегодня';
  if(days===1)return 'завтра';
  return dateText(date);
}

function getDueReminders(){
  if(state.notificationsEnabled===false)return[];
  return state.subscriptions
    .filter(s=>isVisible(s)&&s.status!=='done')
    .map(s=>{
      const date=subscriptionDate(s),days=daysUntil(date);
      const alerts=Array.isArray(s.alerts)?s.alerts:[];
      const overdue=s.status==='active'&&days<0;
      const matchesAlert=days>=0&&alerts.includes(days);
      return (overdue||matchesAlert)?{sub:s,date,days,overdue}:null;
    })
    .filter(Boolean)
    .sort((a,b)=>a.days-b.days);
}

function sendBrowserNotifications(items){
  if(!['ready','error'].includes(window.SubioOneSignalStatus))return;
  if(window.SubioOneSignal?.User?.PushSubscription?.optedIn)return;
  if(!items.length||state.notificationsEnabled===false||!('Notification' in window)||Notification.permission!=='granted')return;
  const today=iso(0);
  const storageKey=NOTIFIED_KEY_PREFIX+today;
  let sent=[];
  try{sent=JSON.parse(localStorage.getItem(storageKey)||'[]')}catch{sent=[]}
  const sentSet=new Set(Array.isArray(sent)?sent:[]);
  let updated=false;
  for(const item of items){
    const key=`${item.sub.id}:${item.date}:${item.days}`;
    if(sentSet.has(key))continue;
    sentSet.add(key);
    updated=true;
    const name=subscriptionName(item.sub);
    const when=dueSummaryText(item.days,item.date);
    const title=appLanguage()==='en'?`Subscription: ${name}`:`Подписка: ${name}`;
    const body=item.sub.status==='trial'
      ?(appLanguage()==='en'?`Trial ends ${when}`:`Пробный период: ${when}`)
      :(appLanguage()==='en'?`Renewal ${when} · ${money(item.sub.price,item.sub.currency)}`:`Продление ${when} · ${money(item.sub.price,item.sub.currency)}`);
    try{
      if(navigator.serviceWorker?.controller){
        navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body,icon:'./icons/subio-192.png',tag:key})).catch(()=>{});
      }else{
        new Notification(title,{body,icon:'./icons/subio-192.png',tag:key});
      }
    }catch{}
  }
  if(updated){
    try{localStorage.setItem(storageKey,JSON.stringify([...sentSet]))}catch{}
  }
}

function renderReminders(){
  const host=$('#reminders-banner');
  if(!host)return;
  const items=getDueReminders();
  sendBrowserNotifications(items);
  if(!items.length||state.dismissedRemindersDate===iso(0)){
    host.classList.add('hidden');
    host.innerHTML='';
    return;
  }
  const rows=items.slice(0,3).map(({sub,date,days,overdue})=>{
    const when=dueSummaryText(days,date);
    const amount=sub.status==='trial'?'':` · ${money(sub.price,sub.currency)}`;
    return `<button type="button" class="reminder-item${overdue?' is-overdue':''}" data-open="${esc(sub.id)}"><span class="reminder-item-name">${esc(subscriptionName(sub))}</span><span class="reminder-item-meta">${esc(when+amount)}</span></button>`;
  }).join('');
  host.innerHTML=`<div class="reminders-head"><span class="reminders-title">${svgIcon('bell')}<span>Напоминания о списаниях</span></span><button type="button" class="plain-button" id="dismiss-reminders">Скрыть</button></div><div class="reminders-list">${rows}</div>`;
  host.classList.remove('hidden');
  bindOpen(host);
  $('#dismiss-reminders').onclick=()=>{state.dismissedRemindersDate=iso(0);save();renderReminders()};
  translateSubtree(host);
}

function updateNotificationsNote(){
  const el=$('#notifications-note');
  if(!el)return;
  const enableButton=$('#enable-push-button');
  const isSubscribed=!!window.SubioOneSignal?.User?.PushSubscription?.optedIn;
  const permissionDenied='Notification' in window&&Notification.permission==='denied';
  if(enableButton){
    enableButton.classList.toggle('hidden',isSubscribed||permissionDenied);
    enableButton.disabled=!window.SubioOneSignal&&!window.SubioOneSignalError;
    enableButton.textContent=window.SubioOneSignal||window.SubioOneSignalError?'Подключить push-уведомления':'Подключаем push…';
  }
  if(window.SubioOneSignalError){
    const error=String(window.SubioOneSignalError).toLowerCase();
    if(error.includes('app not configured for web push'))el.textContent='В OneSignal не включена веб-платформа для этого сайта';
    else if(error.includes('serviceworker')||error.includes('service worker')||error.includes('scope'))el.textContent='OneSignal не нашёл service worker. Проверьте файл /push/onesignal/OneSignalSDKWorker.js';
    else if(error.includes('sdk-load-failed')||error.includes('sdk-timeout'))el.textContent='Служба уведомлений не загрузилась. Проверьте интернет и обновите страницу';
    else el.textContent='Служба уведомлений не запустилась. Обновите страницу и попробуйте ещё раз';
  }else if(!window.SubioOneSignal){
    el.textContent='Подключаем службу уведомлений…';
  }else if(state.notificationsEnabled===false){
    el.textContent='Напоминания выключены';
  }else if(pushReminderSyncError&&isSubscribed){
    el.textContent='Push разрешены, но расписание напоминаний пока не сохранилось. Повторим позже';
  }else if(isSubscribed&&pushReminderScheduledCount===null){
    el.textContent=appLanguage()==='en'?'Push enabled · checking schedule…':'Push разрешены · проверяем расписание…';
  }else if(isSubscribed&&pushReminderScheduledCount===0){
    el.textContent=appLanguage()==='en'?'Push enabled, but no upcoming reminders are queued':'Push включены, но будущих напоминаний нет';
  }else if(isSubscribed){
    el.textContent=appLanguage()==='en'?`Push reminders enabled · sends at 09:00 · queued: ${pushReminderScheduledCount}`:`Push-напоминания включены · отправка в 09:00 · в очереди: ${pushReminderScheduledCount}`;
  }else if(!('serviceWorker' in navigator)||!window.isSecureContext){
    el.textContent='Для push-напоминаний откройте приложение по защищённому адресу';
  }else if('Notification' in window&&Notification.permission==='denied'){
    el.textContent='Разрешите уведомления для сайта в настройках браузера';
  }else{
    el.textContent='Разрешите push-уведомления, чтобы получать их при закрытом приложении';
  }
  translateSubtree(el);
}

function pushStartupErrorMessage(error=window.SubioOneSignalError){
  const detail=String(error?.message||error||'').toLowerCase();
  if(detail.includes('app not configured for web push'))return 'В OneSignal не включена веб-платформа для этого сайта';
  if(detail.includes('serviceworker')||detail.includes('service worker')||detail.includes('scope'))return 'Не найден service worker OneSignal. Проверьте его путь в настройках';
  if(detail.includes('sdk-load-failed')||detail.includes('sdk-timeout')||detail.includes('script failed'))return 'Служба уведомлений не загрузилась. Проверьте интернет и обновите страницу';
  if(detail==='unsupported')return 'Этот браузер не поддерживает push-уведомления';
  if(detail==='ios-home-screen')return 'На iPhone сначала добавьте сайт на экран «Домой» и откройте его оттуда';
  if(detail==='not-subscribed')return 'Браузер не подтвердил подписку. Проверьте разрешение уведомлений и повторите';
  return 'Не удалось включить push. Проверьте разрешение браузера и повторите';
}

async function enablePushNotifications(){
  const checkbox=$('#notifications-enabled');
  const oneSignal=window.SubioOneSignal;
  if(!oneSignal){
    if(checkbox)checkbox.checked=state.notificationsEnabled!==false;
    toast(window.SubioOneSignalError?pushStartupErrorMessage(): 'Служба уведомлений ещё запускается. Подождите и нажмите ещё раз');
    return false;
  }
  state.notificationsEnabled=true;
  let subscriptionId;
  try{
    if(window.SubioPushSupported===false){
      const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent);
      const standalone=navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches;
      throw new Error(ios&&!standalone?'ios-home-screen':'unsupported');
    }
    const optInRequest=oneSignal.User.PushSubscription.optIn();
    await optInRequest;
    subscriptionId=await waitForPushSubscription(oneSignal);
    if(!subscriptionId)throw new Error('not-subscribed');
  }catch(error){
    state.notificationsEnabled=false;
    if(checkbox)checkbox.checked=false;
    save();
    updateNotificationsNote();
    toast(pushStartupErrorMessage(error));
    return false;
  }

  state.notificationsEnabled=true;
  if(checkbox)checkbox.checked=true;
  save();
  updateNotificationsNote();
  renderReminders();
  try{
    await syncPushReminders(oneSignal);
    toast('Push-напоминания включены');
  }catch(error){
    console.warn('Push включены, но расписание не удалось сохранить на сервере',error);
    toast('Push разрешены, но расписание не сохранилось. Проверьте интернет и откройте приложение позже');
  }
  return true;
}

$('#enable-push-button').onclick=()=>enablePushNotifications();
$('#notifications-enabled').onchange=async e=>{
  if(e.target.checked){await enablePushNotifications();return}
  state.notificationsEnabled=false;
  const oneSignal=window.SubioOneSignal;
  try{await oneSignal?.User?.PushSubscription?.optOut()}catch{}
  try{await syncPushReminders(oneSignal)}catch(error){console.warn('Не удалось отменить push-напоминания',error)}
  save();
  updateNotificationsNote();
  renderReminders();
  toast('Напоминания выключены');
};

window.addEventListener('subio-onesignal-ready',()=>{
  if(window.SubioOneSignal?.User?.PushSubscription?.optedIn&&state.notificationsEnabled===false){
    state.notificationsEnabled=true;
    const checkbox=$('#notifications-enabled');
    if(checkbox)checkbox.checked=true;
    save();
  }
  updateNotificationsNote();
  renderReminders();
  if(state.notificationsEnabled!==false)schedulePushSync();
});
window.addEventListener('subio-onesignal-change',()=>{
  if(window.SubioOneSignal?.User?.PushSubscription?.optedIn&&state.notificationsEnabled===false){
    state.notificationsEnabled=true;
    const checkbox=$('#notifications-enabled');
    if(checkbox)checkbox.checked=true;
    save();
  }
  updateNotificationsNote();
  schedulePushSync();
});
window.addEventListener('subio-onesignal-error',()=>{
  updateNotificationsNote();
  renderReminders();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedulePushSync()});
window.addEventListener('online',schedulePushSync);

function cardMarkup(s){
  const date=subscriptionDate(s),days=daysUntil(date);
  const dueLabel=dueSummaryText(days,date);
  const summary=s.status==='trial'?(appLanguage()==='en'?'Trial ends: ':'Пробный период до: ')+dateText(date):s.status==='cancelled'?(appLanguage()==='en'?'Active until: ':'Действует до: ')+dateText(date):s.status==='done'?(appLanguage()==='en'?'Completed · ':'Завершена · ')+dateText(date):(appLanguage()==='en'?'Next renewal: ':'Следующее продление: ')+dueLabel;
  const showPeriod=state.showPeriod&&(s.status==='active'||s.status==='done');
  const comment=state.showComment&&s.comment?'<div class="card-comment">'+esc(s.comment)+'</div>':'';
  const price=s.status==='trial'?'':'<div class="card-price"><strong>'+money(s.price,s.currency)+'</strong>'+(showPeriod?'<small>'+periodLabel(s)+'</small>':'')+'</div>';
  const overdue=s.status==='active'&&days<0?' is-overdue':'';
  return '<article class="subscription-card'+overdue+'" role="button" tabindex="0" data-open="'+esc(s.id)+'">'+logoMarkup(s)+'<div class="card-copy"><div class="card-title-line"><span class="card-title">'+esc(subscriptionName(s))+'</span><span class="status-chip '+statusClass(s)+'">'+statusLabel(s)+'</span></div><div class="card-subtitle">'+summary+'</div>'+comment+'</div>'+price+'<span class="card-chevron" aria-hidden="true">'+svgIcon('chevronRight')+'</span></article>';
}

function renderList(){
  const host=$('#subscriptions-list'),q=state.query.trim(),filteredEmpty=!q&&state.filter!=='all';
  let items=state.subscriptions.filter(isVisible).filter(s=>!q||Number.isFinite(subscriptionSearchRank(s,q)));
  if(state.filter==='active')items=items.filter(s=>s.status==='active');
  if(state.filter==='soon')items=items.filter(s=>s.status!=='done'&&daysUntil(subscriptionDate(s))<=7);
  items.sort((a,b)=>{
    const rank=q?subscriptionSearchRank(a,q)-subscriptionSearchRank(b,q):0;
    if(rank)return rank;
    const diff=dayNumber(subscriptionDate(a))-dayNumber(subscriptionDate(b));
    return state.sortAsc?diff:-diff;
  });
  host.innerHTML=items.map(cardMarkup).join('');
  $('#subscription-count').textContent=appLanguage()==='en'?`${items.length} ${items.length===1?'subscription':'subscriptions'}`:`${items.length} ${plural(items.length,['подписка','подписки','подписок'])}`;
  $('#empty-state').classList.toggle('hidden',items.length!==0);
  $('#empty-state h3').textContent=q?'Ничего не найдено':filteredEmpty?'Нет таких подписок':'Пока пусто';
  $('#empty-state p').textContent=q?'Измените запрос или очистите поиск.':filteredEmpty?'Выберите другой фильтр, чтобы увидеть остальные подписки.':'Добавьте первую подписку — так её продление не застанет врасплох.';
  $('#empty-add').classList.toggle('hidden',!!q||filteredEmpty);
  $('#filters').classList.toggle('hidden',!!q);
  const sortBtn=$('#sort-button');
  if(sortBtn){
    sortBtn.classList.toggle('is-desc',!state.sortAsc);
    sortBtn.setAttribute('title',translateText(state.sortAsc?'Сначала ближайшие':'Сначала поздние'));
  }
  bindOpen(host);
  translateSubtree(host);
}

function renderArchive(){
  const host=$('#archive-list'),q=state.query.trim();
  let items=state.subscriptions.filter(s=>s.archived);
  const hasArchived=items.length>0;
  if(q)items=items.filter(s=>Number.isFinite(subscriptionSearchRank(s,q)));
  items.sort((a,b)=>q?subscriptionSearchRank(a,q)-subscriptionSearchRank(b,q):(dayNumber(subscriptionDate(b))-dayNumber(subscriptionDate(a))));
  host.innerHTML=items.map(s=>{
    const date=s.status==='trial'?(s.trialEnd||s.next):s.status==='cancelled'?(s.endDate||s.next):s.next;
    const summary=s.status==='trial'?(appLanguage()==='en'?'Trial ends: ':'Пробный период до: ')+dateText(date):s.status==='cancelled'?(appLanguage()==='en'?'Was active until: ':'Действовала до: ')+dateText(date):s.status==='done'?(appLanguage()==='en'?'Completed · ':'Завершена · ')+dateText(date):(appLanguage()==='en'?'Archived':'В архиве');
    return '<article class="subscription-card" role="button" tabindex="0" data-open="'+esc(s.id)+'">'+logoMarkup(s)+'<div class="card-copy"><div class="card-title-line"><span class="card-title">'+esc(subscriptionName(s))+'</span><span class="status-chip '+statusClass(s)+'">'+statusLabel(s)+'</span></div><div class="card-subtitle">'+summary+'</div></div><button type="button" class="outline-button" data-restore="'+esc(s.id)+'">'+(appLanguage()==='en'?'Restore':'Восстановить')+'</button></article>';
  }).join('');
  $('#archive-empty').classList.toggle('hidden',items.length>0);
  $('#archive-empty h3').textContent=q&&hasArchived?'Ничего не найдено':'Архив пуст';
  $('#archive-empty p').textContent=q&&hasArchived?'Измените запрос или очистите поиск.':'Сюда попадут завершённые подписки, а также пробные и отменённые после даты окончания.';
  bindOpen(host);
  host.querySelectorAll('[data-restore]').forEach(b=>b.onclick=e=>{e.stopPropagation();restoreArchivedSubscription(b.dataset.restore)});
  translateSubtree(host);
}

function renderSearchResults(){renderList();renderArchive()}
function plural(n,forms){let n10=n%10,n100=n%100;return n100>=11&&n100<=14?forms[2]:n10===1?forms[0]:n10>=2&&n10<=4?forms[1]:forms[2]}
function esc(v=''){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function find(id){return state.subscriptions.find(s=>s.id===id)}

function bindOpen(host){
  host.querySelectorAll('[data-open]').forEach(el=>{
    el.onclick=()=>openDetail(el.dataset.open);
    el.onkeydown=e=>{
      if(e.target!==el)return;
      if(e.key==='Enter'||e.key===' '){e.preventDefault();openDetail(el.dataset.open)}
    };
  });
}

function activateTab(tab){
  document.body.classList.remove("form-open","detail-open","catalog-open");
  state.tab=tab;
  $$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  $('#main-view').classList.toggle('hidden',tab!=='main');
  $('#archive-view').classList.toggle('hidden',tab!=='archive');
  $('#settings-view').classList.toggle('hidden',tab!=='settings');
  $('#catalog-view').classList.add('hidden');
  detailsView.classList.add('hidden');
  formView.classList.add('hidden');
  $('#page-title').textContent=tab==='archive'?'Архив':tab==='settings'?'Настройки':'Подписки';
  $('.top-actions').classList.toggle('hidden',tab==='settings');
  $('#add-button').classList.toggle('hidden',tab!=='main');
  $('#search-row').classList.toggle('hidden',!['main','archive'].includes(tab)||!$('#search-input').value);
  save();
  translateSubtree(document.body);
}

function updateCatalogSummary(){
  const el=$('#catalog-summary');
  if(el)el.textContent=appLanguage()==='en'?`${CATALOG.length} built in · ${state.customCatalog.length} added by you`:`${CATALOG.length} встроенных · ${state.customCatalog.length} добавлено вами`;
}

function render(){
  applyTheme();
  processDateTransitions();
  renderTotal();
  renderReminders();
  $$('.pill').forEach(p=>p.classList.toggle('selected',p.dataset.filter===state.filter));
  renderList();
  renderArchive();
  $('#theme-mode').value=state.theme;
  $('#language-mode').value=state.language||'system';
  $$('.currency-switch button').forEach(b=>b.classList.toggle('selected',b.dataset.currency===state.currency));
  $('#add-position').value=state.addPosition;
  $('#show-period').checked=state.showPeriod;
  $('#show-comment').checked=state.showComment;
  $('#show-icons').checked=state.showIcons;
  $('#notifications-enabled').checked=state.notificationsEnabled!==false;
  updateNotificationsNote();
  $('#tab-transparency').value=state.navTransparency;
  $('#tab-transparency-value').textContent=state.navTransparency+'%';
  document.documentElement.style.setProperty('--dock-alpha',(1-state.navTransparency/100).toFixed(2));
  $('#add-button').classList.toggle('pos-left',state.addPosition==='left');
  $('#add-button').classList.toggle('pos-center',state.addPosition==='center');
  updateCatalogSummary();
  activateTab(state.tab);
  $('#today-label').textContent=new Intl.DateTimeFormat(appLocale(),{weekday:'long',day:'numeric',month:'long'}).format(new Date());
  applyAppLanguage();
}

function openServiceCatalog(){
  document.body.classList.add('catalog-open');
  $('#main-view').classList.add('hidden');
  $('#archive-view').classList.add('hidden');
  $('#settings-view').classList.add('hidden');
  detailsView.classList.add('hidden');
  formView.classList.add('hidden');
  $('#catalog-view').classList.remove('hidden');
  $('#add-button').classList.add('hidden');
  $('#search-row').classList.add('hidden');
  $('#page-title').textContent='Каталог сервисов';
  $('#catalog-view').innerHTML=`<div class="catalog-page-head"><button type="button" class="back-button" id="catalog-back">${svgIcon('chevronLeft')}<span>Настройки</span></button><h2>Каталог сервисов</h2></div><p class="muted small catalog-description">Выберите сервис при создании подписки или добавьте свой.</p><div class="search-row catalog-search-row"><input id="catalog-search" type="search" placeholder="Найти сервис"><button type="button" class="outline-button" id="catalog-add">+ Добавить</button></div><div id="catalog-list"></div>`;
  $('#catalog-back').onclick=returnToPreviousView;
  $('#catalog-add').onclick=()=>openCatalogEditor();
  $('#catalog-search').oninput=e=>renderCatalogList(e.target.value);
  renderCatalogList();
  translateSubtree($('#catalog-view'));
}

function renderCatalogList(query=''){
  const host=$('#catalog-list');
  if(!host)return;
  const q=query.trim();
  const items=catalogEntries().filter(c=>!q||serviceMatches(c,q)).sort((a,b)=>q?serviceSearchRank(a,q)-serviceSearchRank(b,q):displayServiceName(a).localeCompare(displayServiceName(b),appLocale()));
  const builtins=items.filter(c=>c.builtin),custom=items.filter(c=>!c.builtin);
  const rows=list=>list.map(c=>`<div class="catalog-service-row">${catalogLogoMarkup(c)}<div class="catalog-service-copy"><b>${esc(displayServiceName(c))}</b><small>${esc(c.url||'Сайт не указан')}</small></div>${c.builtin?'<span class="catalog-built-in">Встроен</span>':`<div class="catalog-service-actions"><button type="button" class="catalog-action" data-catalog-edit="${esc(c.id)}" aria-label="Изменить ${esc(displayServiceName(c))}">${svgIcon('edit')}</button><button type="button" class="catalog-action remove" data-catalog-remove="${esc(c.id)}" aria-label="Удалить ${esc(displayServiceName(c))}">${svgIcon('close')}</button></div>`}</div>`).join('');
  host.innerHTML=items.length
    ?`${builtins.length?`<div class="catalog-section-title">${appLanguage()==='en'?'Built-in services':'Встроенные сервисы'} · ${CATALOG.length}</div><div class="settings-group catalog-service-list">${rows(builtins)}</div>`:''}${custom.length?`<div class="catalog-section-title">${appLanguage()==='en'?'Added by you':'Добавленные вами'} · ${custom.length}</div><div class="settings-group catalog-service-list">${rows(custom)}</div>`:''}`
    :`<div class="empty-state"><h3>Ничего не найдено</h3><p>Попробуйте другое название или добавьте свой сервис.</p></div>`;
  host.querySelectorAll('[data-catalog-edit]').forEach(b=>b.onclick=()=>openCatalogEditor(b.dataset.catalogEdit));
  host.querySelectorAll('[data-catalog-remove]').forEach(b=>b.onclick=()=>{
    const item=state.customCatalog.find(c=>c.id===b.dataset.catalogRemove);
    if(!item)return;
    confirmDialog('Удалить сервис из каталога?',`«${esc(item.name)}» исчезнет из подсказок. Уже созданные подписки останутся.`,'Удалить',()=>{
      for(const s of state.subscriptions){if(s.catalogId===item.id&&item.iconData)s.iconData=item.iconData}
      state.customCatalog=state.customCatalog.filter(c=>c.id!==item.id);
      save();
      updateCatalogSummary();
      renderCatalogList($('#catalog-search')?.value||'');
      toast('Сервис удалён из каталога');
    });
  });
  translateSubtree(host);
}

function imageFileToDataUrl(file){
  return new Promise((resolve,reject)=>{
    if(!file||!/^image\/(png|jpeg|webp)$/i.test(file.type)){reject(new Error('Выберите PNG, JPG или WebP изображение'));return}
    if(file.size>5*1024*1024){reject(new Error('Исходное изображение должно быть меньше 5 МБ'));return}
    const source=URL.createObjectURL(file),image=new Image();
    image.onload=()=>{
      URL.revokeObjectURL(source);
      const canvas=document.createElement('canvas');
      canvas.width=128;canvas.height=128;
      const scale=Math.min(128/image.naturalWidth,128/image.naturalHeight);
      const width=Math.round(image.naturalWidth*scale),height=Math.round(image.naturalHeight*scale);
      canvas.getContext('2d').drawImage(image,Math.round((128-width)/2),Math.round((128-height)/2),width,height);
      canvas.toBlob(blob=>{
        if(!blob){reject(new Error('Не удалось обработать изображение'));return}
        if(blob.size>100*1024){reject(new Error('Значок получился слишком большим, выберите более простой файл'));return}
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(new Error('Не удалось прочитать изображение'));
        reader.readAsDataURL(blob);
      },'image/webp',0.82);
    };
    image.onerror=()=>{URL.revokeObjectURL(source);reject(new Error('Не удалось открыть изображение'))};
    image.src=source;
  });
}

function openCatalogEditor(id=''){
  const existing=state.customCatalog.find(c=>c.id===id);
  const currentIcon=existing?.iconData||'';
  $('#dialog-root').innerHTML=`<div class="dialog-backdrop"><form class="dialog catalog-dialog" id="catalog-editor"><h3>${existing?'Изменить сервис':'Новый сервис'}</h3><label>Название<input id="catalog-name" maxlength="50" required value="${esc(existing?.name||'')}" placeholder="Например, Кинопоиск"></label><label>Сайт сервиса<input id="catalog-url" type="text" value="${esc(existing?.url||'')}" placeholder="https://example.com"></label><div class="catalog-icon-picker"><div class="catalog-icon-preview" id="catalog-icon-preview">${currentIcon?`<img src="${esc(currentIcon)}" alt="">`:`<span id="catalog-icon-letter">${esc(existing?.logo||'✦')}</span>`}</div><div class="catalog-icon-controls"><b>Значок — по желанию</b><small>Ваше изображение используется как значок сервиса. Без него попробуем загрузить значок сайта.</small><label class="catalog-file-button" for="catalog-icon-file">Выбрать изображение</label><input id="catalog-icon-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><button class="plain-button catalog-clear-icon ${currentIcon?'':'hidden'}" id="catalog-clear-icon" type="button">Убрать свой значок</button></div></div><p>Изображение сохранится в данных приложения на этом устройстве и попадёт в резервную копию.</p><div class="dialog-actions"><button class="cancel" type="button">Отмена</button><button class="confirm" type="submit">Сохранить</button></div></form></div>`;
  const root=$('#dialog-root'),form=root.querySelector('#catalog-editor'),fileInput=root.querySelector('#catalog-icon-file'),preview=root.querySelector('#catalog-icon-preview'),clearButton=root.querySelector('#catalog-clear-icon');
  let removeIcon=false;
  translateSubtree(root);
  root.querySelector('.cancel').onclick=()=>root.innerHTML='';
  root.querySelector('.dialog-backdrop').onclick=e=>{if(e.target.classList.contains('dialog-backdrop'))root.innerHTML=''};
  $('#catalog-name').oninput=()=>{const letter=root.querySelector('#catalog-icon-letter');if(letter&&!fileInput.files?.length)letter.textContent=$('#catalog-name').value.trim().slice(0,1).toUpperCase()||'✦'};
  fileInput.onchange=()=>{
    const file=fileInput.files?.[0];
    if(!file)return;
    if(!/^image\/(png|jpeg|webp)$/i.test(file.type)){fileInput.value='';toast('Выберите PNG, JPG или WebP изображение');return}
    if(file.size>5*1024*1024){fileInput.value='';toast('Исходное изображение должно быть меньше 5 МБ');return}
    removeIcon=false;
    const source=URL.createObjectURL(file);
    preview.innerHTML=`<img src="${source}" alt="">`;
    preview.querySelector('img').onload=()=>URL.revokeObjectURL(source);
    clearButton.classList.remove('hidden');
  };
  clearButton.onclick=()=>{
    removeIcon=true;
    fileInput.value='';
    preview.innerHTML=`<span id="catalog-icon-letter">${esc($('#catalog-name').value.trim().slice(0,1).toUpperCase()||'✦')}</span>`;
    clearButton.classList.add('hidden');
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const name=$('#catalog-name').value.trim();
    const rawUrl=$('#catalog-url').value.trim();
    if(!name){toast('Введите название сервиса');return}
    const duplicate=catalogEntries().find(c=>c.name.toLowerCase()===name.toLowerCase()&&c.id!==id);
    if(duplicate){toast('Такой сервис уже есть в каталоге');return}
    let url='';
    if(rawUrl){
      url=normalizeWebUrl(rawUrl);
      if(!url){toast('Проверьте адрес сайта');return}
    }
    let iconData=removeIcon?'':currentIcon;
    const file=fileInput.files?.[0];
    if(file){
      try{iconData=await imageFileToDataUrl(file)}
      catch(error){toast(error.message||'Не удалось сохранить значок');return}
    }
    const service={id:id||`custom-${Date.now()}`,name,url,logo:name.slice(0,1).toUpperCase(),iconData};
    if(existing)Object.assign(existing,service);
    else state.customCatalog.push(service);
    if(!save())return;
    root.innerHTML='';
    updateCatalogSummary();
    renderCatalogList($('#catalog-search')?.value||'');
    toast(existing?'Сервис обновлён':'Сервис добавлен в каталог');
  };
}

function restoreArchivedSubscription(id){
  const original=find(id);
  if(!original||!original.archived)return;
  const draft=structuredClone(original);
  const archivedStatus=draft.status;
  draft.archived=false;
  draft.status='active';
  draft.price=Number(draft.price)>=0?Number(draft.price):'';
  draft.period=draft.period||'month';
  let next=archivedStatus==='trial'?(draft.trialEnd||draft.next||iso(0)):archivedStatus==='cancelled'?(draft.endDate||draft.next||iso(0)):(draft.next||iso(0));
  if(draft.period==='once'&&next<iso(0))next=iso(0);
  else{let guard=0;while(next<iso(0)&&guard++<120)next=advanceDate(next,draft)}
  draft.next=next;
  openForm(draft,{restoring:true,returnTab:state.tab});
}

function detailRowsMarkup(s){
  const row=(label,value)=>'<div class="detail-row"><span>'+esc(label)+'</span><strong>'+value+'</strong></div>';
  const rows=[];
  if(s.status==='trial'){
    rows.push(row('Пробный период до',dateText(s.trialEnd||s.next)));
  }else if(s.status==='cancelled'){
    rows.push(row('Цена',esc(money(s.price,s.currency))));
    rows.push(row('Действует до',dateText(s.endDate||s.next)));
  }else{
    rows.push(row('Цена',esc(money(s.price,s.currency))+' '+esc(periodLabel(s))));
    rows.push(row(s.status==='done'?'Дата продления':'Следующее продление',dateText(s.next)));
    rows.push(row('Периодичность',esc(periodFull(s))));
  }
  if(s.period!=='once'&&s.status!=='trial'&&s.status!=='cancelled'&&s.status!=='done'){
    rows.push(row('Перенос даты',s.auto?'Автоматически':'Подтверждать вручную'));
  }
  rows.push(row('Напоминания',(s.alerts||[]).length?(s.alerts||[]).slice().sort((a,b)=>b-a).map(n=>appLanguage()==='en'?(n===0?'On the day':`${n} ${n===1?'day':'days'} before`):(n===0?'в день':'за '+n+' дн.')).join(', '):'Выключены'));
  return rows.join('');
}

function openDetail(id){
  const s=find(id);if(!s)return;
  document.body.classList.remove('form-open');document.body.classList.add('detail-open');formView.classList.add('hidden');
  state.currentId=id;
  $('#main-view').classList.add('hidden');$('#archive-view').classList.add('hidden');$('#settings-view').classList.add('hidden');
  $('#search-row').classList.add('hidden');$('#add-button').classList.add('hidden');detailsView.classList.remove('hidden');
  $('#page-title').textContent=subscriptionName(s);
  const dateNote=s.status==='trial'?'<div class="trial-callout">Если статус не изменить к окончанию пробного периода, запись отправится в архив на следующие сутки.</div>':s.status==='cancelled'?'<div class="trial-callout">После даты окончания запись отправится в архив на следующие сутки.</div>':'';
  const safeUrl=s.url?normalizeWebUrl(s.url):null;
  const siteMarkup=safeUrl
    ?`<a class="detail-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(s.url)} ${svgIcon('external')}</a>`
    :`<span class="muted small">${esc(s.url||'Сервис не указан')}</span>`;
  const canConfirmRenew=s.status==='active'&&!s.auto&&s.period!=='once';
  detailsView.innerHTML='<div class="detail-head"><button type="button" class="back-button" id="detail-back">'+svgIcon('chevronLeft')+'<span>Назад</span></button><div class="detail-title">Подписка</div></div><div class="detail-summary"><div class="detail-brand">'+logoMarkup(s)+'<div class="detail-brand-copy"><h2>'+esc(subscriptionName(s))+'</h2>'+siteMarkup+'</div><span class="status-chip '+statusClass(s)+'">'+statusLabel(s)+'</span></div><div class="detail-rows">'+detailRowsMarkup(s)+'</div>'+(s.comment?'<div class="detail-comment">'+esc(s.comment)+'</div>':'')+dateNote+'</div><div class="action-stack"><button type="button" class="primary-button" id="edit-sub">Редактировать</button>'+(s.archived?'<button type="button" class="secondary-button" id="restore-sub">Восстановить из архива</button>':'<button type="button" class="secondary-button" id="archive-sub">В архив</button>')+(canConfirmRenew?'<button type="button" class="secondary-button" id="confirm-renew">Подтвердить продление</button>':'')+'<button type="button" class="danger-button" id="delete-sub">Удалить окончательно</button></div>';
  $('#detail-back').onclick=returnToPreviousView;
  $('#edit-sub').onclick=()=>openForm(s);
  $('#archive-sub')?.addEventListener('click',()=>{s.archived=true;save();render();toast('Подписка в архиве')});
  $('#restore-sub')?.addEventListener('click',()=>restoreArchivedSubscription(id));
  $('#delete-sub').onclick=()=>confirmDialog('Удалить подписку?','Запись будет удалена окончательно. Это действие нельзя отменить.','Удалить',()=>{state.subscriptions=state.subscriptions.filter(x=>x.id!==id);save();activateTab(state.tab);render();toast('Подписка удалена')});
  $('#confirm-renew')?.addEventListener('click',()=>{s.next=advanceDate(s.next,s);save();render();openDetail(id);toast('Дата перенесена. Оплата не подтверждена')});
  translateSubtree(detailsView);
}

function periodFull(s){
  if(appLanguage()==='en')return({week:'Every week',month:'Every month',year:'Every year',once:'One-time payment',other:`Every ${s.interval||30} days`})[s.period]||'Every month';
  return({week:'Каждую неделю',month:'Каждый месяц',year:'Каждый год',once:'Разовый платёж',other:`Каждые ${s.interval||30} дней`})[s.period]||'Каждый месяц';
}

function advanceDate(d,s){
  if(s.period==='once')return d;
  const x=new Date(d+'T12:00:00');
  if(s.period==='week')x.setDate(x.getDate()+7);
  else if(s.period==='other')x.setDate(x.getDate()+(+s.interval||30));
  else{
    const day=isValidBillingDay(s.billingDay)?s.billingDay:x.getDate(),months=s.period==='year'?12:1;
    const target=new Date(x.getFullYear(),x.getMonth()+months,1,12);
    const lastDay=new Date(target.getFullYear(),target.getMonth()+1,0).getDate();
    target.setDate(Math.min(day,lastDay));
    return dateKey(target);
  }
  return dateKey(x);
}

function processDateTransitions(){
  const today=iso(0);
  let changed=false;
  for(const s of state.subscriptions){
    if(s.status==='trial'&&Number(s.price)!==0){s.price=0;changed=true}
    const endDate=s.status==='trial'?(s.trialEnd||s.next):s.status==='cancelled'?(s.endDate||s.next):'';
    if(endDate&&endDate<today&&!s.archived&&(s.status==='trial'||s.status==='cancelled')){s.archived=true;changed=true;continue}
    if(s.auto&&s.status==='active'&&!s.archived&&s.period!=='once'&&s.next<today){
      let guard=0;
      while(s.next<today&&guard++<120)s.next=advanceDate(s.next,s);
      changed=true;
    }
  }
  if(changed)save();
}

function normalizeServiceName(value){return String(value||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/gi,'')}
function normalizeSearchName(value){return normalizeServiceName(value).replace(/[acxeyopkhm]/g,letter=>({a:'а',c:'с',x:'х',e:'е',y:'у',o:'о',p:'р',k:'к',h:'н',m:'м'}[letter]||letter))}
function serviceDomain(value){try{return new URL(/^https?:\/\//i.test(String(value||''))?value:'https://'+value).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}}

function findArchivedMatch(name,url,excludeId){
  const nameKey=normalizeSearchName(name),host=serviceDomain(url),requested=findCatalogService(name);
  if(!nameKey&&!host)return null;
  return state.subscriptions.find(s=>s.archived&&s.id!==excludeId&&((requested&&findCatalogForSubscription(s)?.id===requested.id)||(nameKey&&normalizeSearchName(s.name)===nameKey)||(host&&serviceDomain(s.url)===host)))||null;
}

function openForm(existing,options={}){
  const restoring=!!options.restoring;
  formReturnId=restoring?null:(existing&&existing.id||null);
  formReturnTab=options.returnTab||state.tab||'main';
  formDirty=false;
  document.body.classList.remove('detail-open');document.body.classList.add('form-open');detailsView.classList.add('hidden');
  const s=existing?structuredClone(existing):{name:'',url:'',price:'',currency:state.currency||'RUB',next:advanceDate(iso(0),{period:'month'}),period:'month',status:'active',auto:true,comment:'',alerts:[2,1,0],icon:'',archived:false};
  if(!isValidBillingDay(s.billingDay))s.billingDay=dateDay(s.next)||new Date().getDate();
  let selectedCatalogId=existing?.catalogId||'';
  let autoFilledUrl=false;
  if(!s.status)s.status='active';if(!s.period)s.period='month';if(!s.next)s.next=advanceDate(iso(0),s);if(!s.trialEnd)s.trialEnd=s.next;if(!s.endDate)s.endDate=s.next;if(!SUPPORTED_CURRENCIES.includes(s.currency))s.currency='RUB';
  $('#main-view').classList.add('hidden');$('#archive-view').classList.add('hidden');$('#settings-view').classList.add('hidden');detailsView.classList.add('hidden');formView.classList.remove('hidden');$('#add-button').classList.add('hidden');
  const title=restoring?'Восстановить подписку':existing?'Редактировать':'Новая подписка';
  const formName=subscriptionName(s);
  formView.innerHTML='<div class="form-head"><button type="button" class="form-cancel" id="cancel-form">Отмена</button><h2>'+title+'</h2><button type="button" class="form-cancel" id="save-sub">Сохранить</button></div>'+
    '<div class="form-group">'+
      '<div class="form-field"><label for="f-status">Статус</label><select id="f-status"><option value="active"'+(s.status==='active'?' selected':'')+'>Действующая</option><option value="trial"'+(s.status==='trial'?' selected':'')+'>Пробная</option><option value="cancelled"'+(s.status==='cancelled'?' selected':'')+'>Отменённая</option><option value="done"'+(s.status==='done'?' selected':'')+'>Завершённая</option></select></div>'+
      '<div class="form-field"><label for="f-name">Название *</label><input id="f-name" placeholder="Например, Spotify" value="'+esc(formName)+'" autocomplete="off"><div id="suggestions" class="suggestions hidden"></div></div>'+
      '<div class="form-field"><label for="f-url">Сервис или URL</label><input id="f-url" placeholder="https://..." value="'+esc(s.url||'')+'"></div>'+
      '<div class="form-field" id="price-row"><label for="f-price">Цена *</label><div class="price-control"><input id="f-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0" value="'+esc(s.status==='trial'?'':s.price)+'"><div class="segmented"><button type="button" data-form-currency="RUB" class="'+(s.currency==='RUB'?'selected':'')+'">₽</button><button type="button" data-form-currency="USD" class="'+(s.currency==='USD'?'selected':'')+'">$</button><button type="button" data-form-currency="EUR" class="'+(s.currency==='EUR'?'selected':'')+'">€</button></div></div></div>'+
      '<div class="form-field" id="next-row"><label for="f-next">Дата продления</label><input id="f-next" type="date" value="'+esc(s.next)+'"></div>'+
      '<div class="form-field" id="period-row"><label for="f-period">Периодичность</label><select id="f-period"><option value="month"'+(s.period==='month'?' selected':'')+'>Ежемесячно</option><option value="week"'+(s.period==='week'?' selected':'')+'>Еженедельно</option><option value="year"'+(s.period==='year'?' selected':'')+'>Ежегодно</option><option value="once"'+(s.period==='once'?' selected':'')+'>Разовый платёж</option><option value="other"'+(s.period==='other'?' selected':'')+'>Другая</option></select></div>'+
      '<div class="form-field" id="interval-row"><label for="f-interval">Интервал, дней</label><input id="f-interval" type="number" min="1" value="'+esc(s.interval||30)+'"></div>'+
      '<div class="form-field" id="end-row"><label for="f-end">Действует до</label><input id="f-end" type="date" value="'+esc(s.endDate||s.next)+'"></div>'+
      '<div class="form-field" id="trial-row"><label for="f-trial-end">Пробный период до</label><input id="f-trial-end" type="date" value="'+esc(s.trialEnd||s.next)+'"></div>'+
      '<div class="form-field"><label for="f-comment">Комментарий</label><input id="f-comment" placeholder="Необязательно" value="'+esc(s.comment||'')+'"></div>'+
    '</div><p class="form-hint" id="auto-hint">Автоперенос меняет только дату в приложении и не подтверждает фактическую оплату.</p><p class="form-hint hidden" id="one-time-hint">Разовый платёж входит в месячную сумму как 1/12 его стоимости.</p>'+
    '<div class="form-group" id="auto-group"><div class="settings-row"><span><b>Перенос даты</b><small>Как обновлять дату после продления</small></span></div><div class="form-options"><label class="check-option"><input type="radio" name="auto" value="true"'+(s.auto?' checked':'')+'> Автоматически</label><label class="check-option"><input type="radio" name="auto" value="false"'+(!s.auto?' checked':'')+'> Подтверждать вручную</label></div></div>'+
    '<div class="form-group"><div class="settings-row"><span><b>Напоминания</b><small>Можно выбрать несколько вариантов</small></span></div><div class="form-options"><label class="check-option"><input type="checkbox" name="alert" value="2"'+((s.alerts||[]).includes(2)?' checked':'')+'> За 2 дня</label><label class="check-option"><input type="checkbox" name="alert" value="1"'+((s.alerts||[]).includes(1)?' checked':'')+'> За 1 день</label><label class="check-option"><input type="checkbox" name="alert" value="0"'+((s.alerts||[]).includes(0)?' checked':'')+'> В день</label></div></div><button type="button" class="primary-button" style="width:100%" id="save-bottom">Сохранить подписку</button>';

  const updateStatusFields=()=>{
    const status=$('#f-status').value,trial=status==='trial',cancelled=status==='cancelled',done=status==='done',limited=trial||cancelled,once=$('#f-period').value==='once';
    $('#price-row').classList.toggle('hidden',trial);
    $('#next-row').classList.toggle('hidden',limited);
    $('#period-row').classList.toggle('hidden',limited);
    $('#interval-row').classList.toggle('hidden',limited||$('#f-period').value!=='other');
    $('#end-row').classList.toggle('hidden',!cancelled);
    $('#trial-row').classList.toggle('hidden',!trial);
    $('#one-time-hint').classList.toggle('hidden',limited||!once);
    const hideAuto=limited||done||once;
    $('#auto-group').classList.toggle('hidden',hideAuto);
    $('#auto-hint').classList.toggle('hidden',hideAuto);
    $('#f-price').required=!trial;
    if(trial&&!$('#f-trial-end').value)$('#f-trial-end').value=$('#f-next').value||advanceDate(iso(0),s);
    if(cancelled&&!$('#f-end').value)$('#f-end').value=$('#f-next').value||advanceDate(iso(0),s);
  };

  formView.addEventListener('input',()=>{formDirty=true});
  formView.addEventListener('change',()=>{formDirty=true});

  const nameInput=$('#f-name'),urlInput=$('#f-url'),suggestionHost=$('#suggestions');
  function showSuggestions(query,showCatalog=true){
    const q=String(query||'').trim(),url=urlInput.value;
    if(!q){suggestionHost.classList.add('hidden');return}
    const archived=findArchivedMatch(q,url,existing&&existing.id);
    const matches=showCatalog?catalogEntries().filter(c=>serviceMatches(c,q)).sort((a,b)=>serviceSearchRank(a,q)-serviceSearchRank(b,q)).slice(0,6):[];
    if(!archived&&!matches.length){suggestionHost.classList.add('hidden');return}
    const archiveMarkup=archived?'<div class="archive-match"><div><b>'+esc(subscriptionName(archived))+(appLanguage()==='en'?' is already in the archive':' уже есть в архиве')+'</b><small>'+(appLanguage()==='en'?'You can restore it and update its details.':'Можно восстановить запись и обновить её.')+'</small></div><button type="button" class="outline-button" data-restore-archived="'+esc(archived.id)+'">'+(appLanguage()==='en'?'Restore':'Восстановить')+'</button><button type="button" class="plain-button" data-create-separately>'+(appLanguage()==='en'?'Create separately':'Создать отдельно')+'</button></div>':'';
    suggestionHost.innerHTML=archiveMarkup+matches.map((c,i)=>'<button class="suggestion" type="button" data-suggest="'+i+'">'+catalogLogoMarkup(c)+'<span><b>'+esc(displayServiceName(c))+'</b><small>'+esc(c.url||'Сайт не указан')+'</small></span></button>').join('');
    suggestionHost.classList.remove('hidden');translateSubtree(suggestionHost);
    suggestionHost.querySelector('[data-restore-archived]')?.addEventListener('click',()=>restoreArchivedSubscription(archived.id));
    suggestionHost.querySelector('[data-create-separately]')?.addEventListener('click',()=>suggestionHost.classList.add('hidden'));
    suggestionHost.querySelectorAll('[data-suggest]').forEach((button,index)=>button.onclick=()=>{
      const c=matches[index];
      nameInput.value=displayServiceName(c);
      urlInput.value=c.url||'';
      autoFilledUrl=!!c.url;
      selectedCatalogId=c.id;
      formDirty=true;
      showSuggestions(c.name,false);
      translateSubtree(suggestionHost);
    });
  }

  const saveForm=()=>{
    const name=nameInput.value.trim(),status=$('#f-status').value,priceText=$('#f-price').value.trim(),price=status==='trial'?0:Number(priceText);
    if(!name){toast('Укажите название подписки');nameInput.focus();return}
    if(status!=='trial'){
      if(priceText===''){toast('Укажите цену');$('#f-price').focus();return}
      if(!Number.isFinite(price)||price<0){toast('Цена не может быть отрицательной');$('#f-price').focus();return}
    }
    const rawUrl=urlInput.value.trim();
    let normalizedUrl='';
    if(rawUrl){
      normalizedUrl=normalizeWebUrl(rawUrl);
      if(!normalizedUrl){toast('Проверьте адрес сайта');urlInput.focus();return}
    }
    const trialEnd=$('#f-trial-end').value,endDate=$('#f-end').value;
    if(status==='trial'&&!trialEnd){toast('Укажите дату окончания пробного периода');return}
    if(status==='cancelled'&&!endDate){toast('Укажите дату окончания подписки');return}
    const selectedPeriod=$('#f-period').value||s.period||'month';
    const next=status==='trial'?trialEnd:($('#f-next').value||s.next||iso(0));
    const billingDay=existing&&next===s.next&&isValidBillingDay(s.billingDay)?s.billingDay:(dateDay(next)||s.billingDay);
    const updated={
      ...s,
      id:existing&&existing.id||'sub-'+Date.now(),
      name,
      url:normalizedUrl,
      price,
      currency:s.currency,
      next,
      period:selectedPeriod,
      billingDay,
      interval:Number($('#f-interval').value)||30,
      status,
      auto:document.querySelector('input[name="auto"]:checked')?.value==='true',
      comment:$('#f-comment').value.trim(),
      alerts:$$('input[name="alert"]:checked').map(x=>Number(x.value)),
      endDate:endDate||s.endDate||'',
      trialEnd:trialEnd||s.trialEnd||'',
      archived:!!s.archived
    };
    const found=findCatalogService(name);
    updated.icon=found?.logo||name.slice(0,1).toUpperCase();
    updated.catalogId=found?.id||'';
    updated.catalogNameLocalized=!!found&&(selectedCatalogId===found.id);
    updated.iconData=found?.iconData?'':(s.iconData||'');
    if(existing){
      const original=find(existing.id);
      if(!original){toast('Запись в архиве больше не найдена');return}
      Object.assign(original,updated);
    }else{
      state.subscriptions.push(updated);
    }
    if(options.restoring)state.tab='main';
    if(!save())return;
    formDirty=false;
    render();
    toast(options.restoring?'Подписка восстановлена':existing?'Изменения сохранены':'Подписка добавлена');
    if(status==='done'&&!updated.archived){
      confirmDialog('Переместить подписку в архив?','Подписка будет завершена и исключена из месячной суммы. Её можно будет восстановить позже.','В архив',()=>{
        const saved=find(updated.id);
        if(saved){saved.archived=true;save();render();toast('Подписка перемещена в архив')}
      },'Оставить в списке');
    }
  };

  $('#cancel-form').onclick=returnToPreviousView;
  $('#f-period').onchange=()=>{
    const isNew=!existing;
    if(isNew){
      const rule={period:$('#f-period').value,interval:Number($('#f-interval').value)||30};
      const calculated=advanceDate(iso(0),rule);
      $('#f-next').value=calculated;
      if($('#f-status').value==='trial')$('#f-trial-end').value=calculated;
      if($('#f-status').value==='cancelled')$('#f-end').value=calculated;
    }
    updateStatusFields();
  };
  $('#f-status').onchange=updateStatusFields;
  $('#f-trial-end').onchange=()=>{$('#f-next').value=$('#f-trial-end').value};
  $$('[data-form-currency]').forEach(button=>button.onclick=()=>{
    formDirty=true;
    s.currency=button.dataset.formCurrency;
    $$('[data-form-currency]').forEach(x=>x.classList.toggle('selected',x===button));
  });
  nameInput.oninput=()=>{
    const match=findCatalogService(nameInput.value);
    selectedCatalogId=match?.id||'';
    if(match){if(!urlInput.value.trim()||autoFilledUrl){urlInput.value=match.url||'';autoFilledUrl=!!match.url}}
    else if(autoFilledUrl){urlInput.value='';autoFilledUrl=false}
    showSuggestions(nameInput.value);
  };
  nameInput.onfocus=()=>showSuggestions(nameInput.value);
  urlInput.oninput=()=>{autoFilledUrl=false;showSuggestions(nameInput.value)};
  $('#save-sub').onclick=saveForm;$('#save-bottom').onclick=saveForm;
  updateStatusFields();
  translateSubtree(formView);
}

function confirmDialog(title,message,action,callback,cancelLabel='Отмена'){
  $('#dialog-root').innerHTML='<div class="dialog-backdrop"><div class="dialog" role="dialog" aria-modal="true"><h3>'+esc(translateText(title))+'</h3><p>'+esc(translateText(message))+'</p><div class="dialog-actions"><button type="button" class="cancel">'+esc(translateText(cancelLabel))+'</button><button type="button" class="confirm">'+esc(translateText(action))+'</button></div></div></div>';
  $('#dialog-root .cancel').onclick=()=>$('#dialog-root').innerHTML='';
  $('#dialog-root .confirm').onclick=()=>{callback();$('#dialog-root').innerHTML=''};
  $('#dialog-root .dialog-backdrop').onclick=e=>{if(e.target.classList.contains('dialog-backdrop'))$('#dialog-root').innerHTML=''};
  $('#dialog-root .cancel').focus();
}

let toastTimer;
function toast(message){
  const el=$('#toast');
  el.textContent=translateText(message);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),2300);
}

$$('.tab').forEach(b=>b.onclick=()=>activateTab(b.dataset.tab));
$('#search-toggle').onclick=()=>{
  const row=$('#search-row');
  const show=row.classList.contains('hidden');
  row.classList.toggle('hidden',!show);
  if(show)$('#search-input').focus();
  else{$('#search-input').value='';state.query='';renderSearchResults()}
};
$('#search-input').oninput=e=>{state.query=e.target.value;renderSearchResults()};
$('#clear-search').onclick=()=>{$('#search-input').value='';state.query='';renderSearchResults()};
$('#settings-shortcut').onclick=()=>activateTab('settings');
$('#open-service-catalog').onclick=()=>openServiceCatalog();
$('#empty-add').onclick=()=>openForm();
$('#add-button').onclick=()=>openForm();
$('#filters').onclick=e=>{
  const b=e.target.closest('[data-filter]');
  if(!b)return;
  state.filter=b.dataset.filter;
  $$('.pill').forEach(p=>p.classList.toggle('selected',p===b));
  save();
  renderList();
};
$('#sort-button').onclick=()=>{
  state.sortAsc=!state.sortAsc;
  save();
  renderList();
  toast(state.sortAsc?'Сначала ближайшие':'Сначала поздние');
};
$$('.currency-switch button').forEach(b=>b.onclick=()=>{
  state.currency=b.dataset.currency;
  $$('.currency-switch button').forEach(x=>x.classList.toggle('selected',x===b));
  save();
  renderTotal();
});
$('#add-position').onchange=e=>{state.addPosition=e.target.value;save();render()};
$('#show-period').onchange=e=>{state.showPeriod=e.target.checked;save();renderList()};
$('#show-comment').onchange=e=>{state.showComment=e.target.checked;save();renderList()};
$('#show-icons').onchange=e=>{state.showIcons=e.target.checked;save();render()};
$('#language-mode').onchange=e=>{state.language=e.target.value;save();render();if(document.body.classList.contains('catalog-open'))openServiceCatalog()};
$('#tab-transparency').oninput=e=>{
  state.navTransparency=Math.min(70,Math.max(0,Number(e.target.value)));
  $('#tab-transparency-value').textContent=state.navTransparency+'%';
  document.documentElement.style.setProperty('--dock-alpha',(1-state.navTransparency/100).toFixed(2));
  save();
};

render();
loadLocalIconIndex();

function exportBackup(){
  const backup={
    formatVersion:1,
    formModelVersion:2,
    exportedAt:new Date().toISOString(),
    settings:{
      currency:state.currency,
      theme:state.theme,
      language:state.language||'system',
      addPosition:state.addPosition,
      showPeriod:state.showPeriod,
      showComment:state.showComment,
      showIcons:state.showIcons,
      notificationsEnabled:state.notificationsEnabled,
      navTransparency:state.navTransparency
    },
    exchangeRate:{
      rate:state.rate,
      eurRate:state.eurRate,
      rateDate:state.rateDate,
      rateSourceAt:state.rateSourceAt,
      rateFetchedAt:state.rateFetchedAt,
      rateManual:!!state.rateManual
    },
    subscriptions:state.subscriptions,
    customCatalog:state.customCatalog
  };
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=`subscriptions-backup-${iso(0)}.json`;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('Резервная копия сохранена');
}

function importBackup(file){
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const backup=JSON.parse(reader.result);
      const isObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
      const statuses=['active','trial','cancelled','done'];
      const periods=['month','week','year','once','other'];
      const currencies=SUPPORTED_CURRENCIES;
      if(!isObject(backup)||backup.formatVersion!==1||!Array.isArray(backup.subscriptions))throw new Error('Неверный формат копии');
      const ids=new Set();
      const imported=backup.subscriptions.map((item,index)=>{
        const row=index+1;
        if(!isObject(item))throw new Error(`Запись №${row}: неверный формат`);
        if(typeof item.name!=='string'||!item.name.trim())throw new Error(`Запись №${row}: укажите название`);
        const price=typeof item.price==='number'?item.price:typeof item.price==='string'&&item.price.trim()?Number(item.price):NaN;
        if(!Number.isFinite(price)||price<0)throw new Error(`Запись №${row}: проверьте цену`);
        if(!isValidDateKey(item.next))throw new Error(`Запись №${row}: дата продления должна быть существующей датой`);
        if(item.status!=null&&!statuses.includes(item.status))throw new Error(`Запись №${row}: неизвестный статус`);
        if(item.period!=null&&!periods.includes(item.period))throw new Error(`Запись №${row}: неизвестный период`);
        if(item.currency!=null&&!currencies.includes(item.currency))throw new Error(`Запись №${row}: неизвестная валюта`);
        for(const key of ['url','comment'])if(item[key]!=null&&typeof item[key]!=='string')throw new Error(`Запись №${row}: проверьте поле «${key}»`);
        for(const key of ['trialEnd','endDate'])if(item[key]!=null&&item[key]!==''&&!isValidDateKey(item[key]))throw new Error(`Запись №${row}: проверьте дополнительную дату`);
        if(item.auto!=null&&typeof item.auto!=='boolean')throw new Error(`Запись №${row}: некорректная настройка переноса даты`);
        if(item.archived!=null&&typeof item.archived!=='boolean')throw new Error(`Запись №${row}: некорректный признак архива`);
        if(item.billingDay!=null&&!isValidBillingDay(item.billingDay))throw new Error(`Запись №${row}: день продления должен быть от 1 до 31`);
        if(item.interval!=null&&(!Number.isInteger(Number(item.interval))||Number(item.interval)<1||Number(item.interval)>36600))throw new Error(`Запись №${row}: проверьте интервал`);
        if(item.alerts!=null&&(!Array.isArray(item.alerts)||item.alerts.some(alert=>![0,1,2].includes(alert))))throw new Error(`Запись №${row}: проверьте напоминания`);
        const id=item.id==null||item.id===''?`import-${Date.now()}-${index}`:typeof item.id==='string'||typeof item.id==='number'?String(item.id):'';
        if(!id||ids.has(id))throw new Error(`Запись №${row}: пустой или повторяющийся идентификатор`);
        ids.add(id);
        const status=item.status||'active';
        const next=item.next;
        return{...item,id,name:item.name.trim(),price:status==='trial'?0:price,status,period:item.period||'month',currency:item.currency||'RUB',next,billingDay:item.billingDay??dateDay(next),interval:item.interval==null?30:Number(item.interval),auto:item.auto??true,comment:item.comment||'',url:item.url||'',alerts:item.alerts?[...new Set(item.alerts)]:[2,1,0],endDate:item.endDate||'',trialEnd:item.trialEnd||'',archived:item.archived===true||(backup.formModelVersion!==2&&status==='done')};
      });
      const customCatalog=backup.customCatalog??[];
      if(!Array.isArray(customCatalog))throw new Error('Неверный список пользовательских сервисов');
      const catalogIds=new Set();
      for(const [index,item] of customCatalog.entries()){
        if(!isObject(item)||typeof item.name!=='string'||!item.name.trim())throw new Error(`Сервис №${index+1}: проверьте название`);
        const id=item.id==null||item.id===''?`import-catalog-${Date.now()}-${index}`:typeof item.id==='string'||typeof item.id==='number'?String(item.id):'';
        if(!id||catalogIds.has(id))throw new Error(`Сервис №${index+1}: пустой или повторяющийся идентификатор`);
        if(item.url!=null&&typeof item.url!=='string')throw new Error(`Сервис №${index+1}: проверьте адрес`);
        catalogIds.add(id);
      }
      confirmDialog('Заменить текущие данные?',`Будет импортировано подписок: ${imported.length}. Текущий список заменится данными из копии.`,'Импортировать',()=>{
        state.subscriptions=imported;
        state.customCatalog=normalizeCatalogItems(customCatalog);
        const prefs=backup.settings||{};
        if(SUPPORTED_CURRENCIES.includes(prefs.currency))state.currency=prefs.currency;
        if(['system','light','dark'].includes(prefs.theme))state.theme=prefs.theme;
        if(['system','ru','en'].includes(prefs.language))state.language=prefs.language;
        if(['right','left','center'].includes(prefs.addPosition))state.addPosition=prefs.addPosition;
        for(const key of ['showPeriod','showComment','showIcons','notificationsEnabled'])if(typeof prefs[key]==='boolean')state[key]=prefs[key];
        if(Number.isFinite(Number(prefs.navTransparency)))state.navTransparency=Math.min(70,Math.max(0,Number(prefs.navTransparency)));
        const exchange=backup.exchangeRate||{};
        if(Number.isFinite(Number(exchange.rate))&&Number(exchange.rate)>0){
          state.rate=Number(exchange.rate);
          state.rateDate=String(exchange.rateDate||'');
          state.rateSourceAt=Number(exchange.rateSourceAt)||null;
          state.rateFetchedAt=Number(exchange.rateFetchedAt)||null;
          state.rateManual=!!exchange.rateManual;
        }
        if(Number.isFinite(Number(exchange.eurRate))&&Number(exchange.eurRate)>0){
          state.eurRate=Number(exchange.eurRate);
        }
        if(save()){render();toast('Резервная копия восстановлена')}
      });
    }catch(error){toast(error.message||'Не удалось прочитать резервную копию')}
    finally{$('#import-data').value=''}
  };
  reader.readAsText(file);
}

$('#theme-mode').onchange=e=>{state.theme=e.target.value;applyTheme();save()};
$('#manual-rate').onclick=openManualRateDialog;
$('#refresh-rate').onclick=()=>refreshRate(true);
$('#export-data').onclick=exportBackup;
$('#import-data-button').onclick=()=>$('#import-data').click();
$('#import-data').onchange=event=>{const file=event.target.files?.[0];if(file)importBackup(file)};

if(!state.rateFetchedAt||Date.now()-state.rateFetchedAt>20*60*60*1000)refreshRate();
window.addEventListener('online',()=>refreshRate());

const refreshVisibleData=()=>{processDateTransitions();renderTotal();renderReminders();renderList();renderArchive()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshVisibleData()});
setInterval(refreshVisibleData,60*60*1000);
