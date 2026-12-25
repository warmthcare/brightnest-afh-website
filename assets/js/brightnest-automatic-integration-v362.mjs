// Automatic page counting runtime configuration.
// This runtime flag controls client behavior, not legal or vendor clearance.
import {createDocumentCounter,eligibleBody,PAGE_CODES} from './brightnest-aggregate-counter-v362.mjs';

const ORIGIN='https://www.brightnestafh.com';
const ENDPOINT='https://brightnest-analytics-prod.brightnestafh.workers.dev/v1/count';
const REVISION='362-auto-v1';
export const PUBLIC_RELEASE=Object.freeze({enabled:true,mode:'automatic',endpoint:ENDPOINT,policyRevision:REVISION});
const LOCAL=new Set(['http://127.0.0.1:8000','http://localhost:8000','http://[::1]:8000']);
const PATHS=new Set(Object.keys(PAGE_CODES));
const PREVIOUS_KEYS=['bn-aggregate-consent-v2-361-pages-v2','bn-aggregate-consent-v2-2026-12-25-v1'];
const STOP_KEY='bn-aggregate-stop-v362';
const LOCAL_STOP_KEY='bn-aggregate-local-stop-v362';
const PROBE_KEY='bn-aggregate-storage-check-v362';
const ACTIVE=Object.freeze({enabled:true,endpoint:ENDPOINT});

export function releaseOK(c) {
  return c?.enabled===true&&c.mode==='automatic'&&c.endpoint===ENDPOINT&&c.policyRevision===REVISION;
}
export function privacySignal(win) {
  try {
    const n=win.navigator;
    return !n||n.globalPrivacyControl===true||['1','yes',true].includes(n.doNotTrack)||['1','yes',true].includes(win.doNotTrack);
  } catch {return true;}
}
function previousAllows(raw){
  if(raw===null)return true;
  try {
    const v=JSON.parse(raw);
    return !!v&&Object.keys(v).length===4&&v.version===2&&v.collection===true&&v.sharing===true&&v.withdrawn===false;
  }catch{return false;}
}
export function tabPreferences(win,local=false){
  let s=null;
  const key=local?LOCAL_STOP_KEY:STOP_KEY;
  try{
    s=win.sessionStorage;
    // Verify storage can keep a non-identifying tab-only stop choice.
    // No persistent ID; this constant capability probe is immediately removed.
    const old=s.getItem(PROBE_KEY);
    if(old!==null)throw Error('unexpected probe');
    s.setItem(PROBE_KEY,'1');
    if(s.getItem(PROBE_KEY)!=='1')throw Error('probe');
    s.removeItem(PROBE_KEY);
    if(s.getItem(PROBE_KEY)!==null)throw Error('remove');
  }catch{s=null;}
  const read=()=>{
    try{
      if(!s)return {available:false,allowed:false};
      const stopped=s.getItem(key)!==null;
      const previous=local?true:PREVIOUS_KEYS.every(k=>previousAllows(s.getItem(k)));
      return {available:true,allowed:!stopped&&previous};
    }catch{s=null;return {available:false,allowed:false};}
  };
  return Object.freeze({
    read,
    stop(){
      try{
        if(!s)return false;
        s.setItem(key,'1');
        if(s.getItem(key)!=='1')throw Error('stop write');
        return true;
      }catch{s=null;return false;}
    }
  });
}
function navigation(win){
  try{const n=win.performance.getEntriesByType('navigation');return n.length===1?n[0].name:'';}
  catch{return '';}
}
function localRef(origin,ref){
  if(ref==='')return '';
  for(const p of PATHS)if(ref===origin+p)return ORIGIN+p;
  return null;
}
export function browserContext(win,doc,prefs,local){
  const p=prefs.read(),loc=win.location;
  let href=loc.href,nav=navigation(win),ref=doc.referrer;
  if(local){
    if(!LOCAL.has(loc.origin)||!PATHS.has(loc.pathname)||href!==loc.origin+loc.pathname||nav!==href)
      {href='';nav='';}
    else{href=ORIGIN+loc.pathname;nav=href;}
    ref=localRef(loc.origin,ref);
  }
  return {topLevel:win.top===win.self,href,navigationUrl:nav,referrer:ref,
    visible:doc.visibilityState==='visible',privacySignal:privacySignal(win),
    storageAvailable:p.available,automaticAllowed:p.allowed};
}
export function startIntegration(win,doc,c=PUBLIC_RELEASE){
  if(!win||!doc)return null;
  let local,live;
  try{
    if(win.top!==win.self)return null;
    local=LOCAL.has(win.location.origin);
    live=win.location.origin===ORIGIN&&releaseOK(c);
  }catch{return null;}
  if(!local&&!live)return null;
  if(doc.querySelector('[data-bn-privacy-release-ready]')?.getAttribute('data-bn-privacy-release-ready')!==REVISION||
     doc.querySelector('[data-bn-privacy-unpublished]'))return null;
  const button=doc.querySelector('[data-bn-analytics-stop]');
  const status=doc.querySelector('[data-bn-privacy-status]');
  if(!button||!status)return null;
  const prefs=tabPreferences(win,local);
  let terminal=false,result='',generation=0,stopped=false,saveFailed=false;
  const context=()=>terminal?null:browserContext(win,doc,prefs,local);
  // Loopback cannot send a network request, even if source config is changed.
  const transport=local?async()=>({status:204}):(url,opts)=>win.fetch(url,opts);
  const counter=createDocumentCounter({getContext:context,fetchImpl:transport,config:ACTIVE});
  function stop(){terminal=true;generation++;counter.withdraw();}
  function render(){
    const p=prefs.read(),signal=privacySignal(win);
    button.disabled=stopped||!p.available||!p.allowed;
    if(saveFailed)status.textContent='Counting stopped for this page, but your tab preference could not be saved. Close this tab or use your browser privacy setting to prevent later attempts.';
    else if(stopped||(!p.allowed&&p.available))status.textContent='Analytics stopped for this tab.';
    else if(!p.available)status.textContent='Tab preference storage unavailable. Analytics is off.';
    else if(signal)status.textContent='Browser privacy preference respected. Analytics is off.';
    else if(!PATHS.has(win.location.pathname))status.textContent='This page is excluded from analytics.';
    else if(result==='accepted')status.textContent=local?'Local preview: count simulated without network requests.':'An eligible page count was accepted.';
    else if(result==='not-accepted')status.textContent='Count not confirmed. No retry.';
    else if(terminal)status.textContent='No further count will be attempted for this page.';
    else status.textContent=local?'Local preview only.':'Automatic counts apply only to eligible page views.';
  }
  function consider(){
    const p=prefs.read();
    if(!p.available||!p.allowed||privacySignal(win))stop();
    render();
    if(terminal)return;
    try{if(!eligibleBody(context(),ACTIVE))return;}catch{stop();render();return;}
    const token=generation;
    counter.consider().then(value=>{
      if(token!==generation||terminal)return;
      if(value!=='blocked')result=value;
      if(privacySignal(win)||!prefs.read().allowed)stop();
      render();
    }).catch(()=>{if(token===generation){result='not-accepted';render();}});
  }
  button.addEventListener('click',()=>{
    stop();stopped=true;saveFailed=!prefs.stop();render();
  });
  for(const e of ['pageshow','focus','storage'])win.addEventListener(e,consider);
  for(const e of ['hashchange','popstate','pagehide'])win.addEventListener(e,()=>{stop();render();});
  doc.addEventListener('visibilitychange',()=>{
    if(doc.visibilityState!=='visible'){stop();render();}
    else consider();
  });
  for(const el of doc.querySelectorAll('[data-bn-privacy-preview]'))el.hidden=false;
  consider();
  return Object.freeze({recheck:consider});
}
if(typeof window!=='undefined'&&typeof document!=='undefined')startIntegration(window,document);
