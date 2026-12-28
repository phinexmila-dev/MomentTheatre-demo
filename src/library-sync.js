import {emptyState,normalizeState,clone,id} from './model.js?v=1.4.18';
import {canonical,sha256} from './sync-integrity.js?v=1.4.18';
import {limitDraftStories} from './draft-retention.js?v=1.4.18';

export const LOCAL_SETTINGS = ['launcher','launcherEnabled','character','persona','books','bookCharacter','stickerDraft','stickerBatchDraft','autoSync','autoTopUp','autoSummary','readBaiBaiMemory','memoryPluginSource','memoryEnableRecall','memorySummaryFloors','memoryInjectPosition','memoryInjectRole','memoryInjectDepth','memoryInjectAnchor','continuationGenType','thinkTags','readerFontSize','readerLineHeight','autoRetryEnabled','autoRetryMaxCount','autoRetryMinLength','autoRetryDelay','autoRetryTimeout','autoRetryTailEnabled','autoRetryTailPattern','autoRetryMainChat'];
export const equalSync = (a,b) => canonical(a) === canonical(b);
export function sharedState(state) {
  const clean = normalizeState(state);
  for (const key of LOCAL_SETTINGS) delete clean.settings[key];
  // Preserve the exact legacy shape for its checksum and lossless validation.
  return Object.fromEntries(['schemaVersion','themeCatalogVersion','settings','stories','categories','themes','draft', ...(Object.hasOwn(state,'scripts') ? ['scripts'] : [])].map(key => [key,clean[key]]));
}
export function applyShared(local,shared) {
  const settings = {...shared.settings};
  for (const key of LOCAL_SETTINGS) { if (Object.hasOwn(local.settings, key)) settings[key] = clone(local.settings[key]); else delete settings[key]; }
  return normalizeState({...shared,settings,errors:local.errors,editorDraft:local.editorDraft,scriptDrafts:local.scriptDrafts});
}
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
function mergeValue(base,local,remote) {
  if (equalSync(local,remote) || equalSync(remote,base)) return clone(local);
  if (equalSync(local,base)) return clone(remote);
  if (plain(local) && plain(remote)) {
    return Object.fromEntries([...new Set([...Object.keys(remote),...Object.keys(local)])].filter(k=>!['__proto__','constructor','prototype'].includes(k)).flatMap(k=>{
      const value=mergeValue(base?.[k],local[k],remote[k]);return value===undefined?[]:[[k,value]];
    }));
  }
  if (Array.isArray(local) && Array.isArray(remote) && [...local,...remote].every(v=>typeof v==='string')) return [...new Set([...local,...remote])];
  return clone(local === undefined ? remote : local);
}
// Reject incomplete/future/lossy payloads instead of normalizing them into an empty library.
export function validateShared(raw) {
  if(!plain(raw)||raw.schemaVersion!==1||raw.themeCatalogVersion!==1||!plain(raw.settings)||!plain(raw.draft)||!['stories','categories','themes'].every(k=>Array.isArray(raw[k])))throw new Error('同步资料不完整或版本不支持，已有资料未覆盖。');
  const clean=sharedState(raw);
  if(!equalSync(raw,clean))throw new Error('同步资料存在缺失、超限或无效内容，已停止合并，已有资料未覆盖。');
  return clean;
}
export function mergeShared(base,local,remote) {
  validateShared(local);remote ||= clone(local);validateShared(remote);
  base ||= sharedState(emptyState());
  base={...base,scripts:base.scripts||[]};local={...local,scripts:local.scripts||[]};remote={...remote,scripts:remote.scripts||[]};
  const conflicts=[];
  const entities = (field,sides={base,local,remote},remoteIds=null) => {
    const b=new Map((sides.base[field]||[]).map(x=>[x.id,x])),result=new Map(sides.local[field].map(x=>[x.id,clone(x)]));
    for(const right of sides.remote[field]){
      const left=result.get(right.id),old=b.get(right.id);
      // Absence never propagates deletion. Recovery is preferred to guessing intent.
      if(!left){result.set(right.id,clone(right));continue;}
      // Identical works can retain both devices' classifications without a content copy.
      if(field==='stories' && equalSync({...left,categoryIds:[],tags:[],updatedAt:0},{...right,categoryIds:[],tags:[],updatedAt:0})){
        result.set(right.id,{...left,categoryIds:[...new Set([...left.categoryIds,...right.categoryIds])],tags:[...new Set([...left.tags,...right.tags])],updatedAt:Math.max(left.updatedAt,right.updatedAt)});continue;
      }
      if(field==='scripts' && equalSync({...left,tags:[],updatedAt:0},{...right,tags:[],updatedAt:0})){
        result.set(right.id,{...left,tags:[...new Set([...left.tags,...right.tags])],updatedAt:Math.max(left.updatedAt,right.updatedAt)});continue;
      }
      if(equalSync(left,right)||equalSync(right,old))continue;
      if(equalSync(left,old)){result.set(right.id,clone(right));continue;}
      const copy=clone(right);copy.id=(field==='themes'?'custom-sync-':'sync-')+sha256(field+canonical(right)).slice(0,48);
      remoteIds?.set(right.id,copy.id);
      if(!result.has(copy.id)){
        if(field==='stories'||field==='scripts'){copy.title=(copy.title||(field==='scripts'?'剧本':'番外')).slice(0,100)+' · 同步副本';copy.syncConflict=true;}
        else copy.name=(copy.name||'未命名').slice(0,field==='themes'?50:90)+' · 同步副本';
        result.set(copy.id,copy);conflicts.push({field,id:copy.id});
      }
    }
    return [...result.values()];
  };
  // Category IDs are device-local identities. Coalesce exact names deterministically,
  // then translate references BEFORE comparing works or hashing conflict copies.
  const remoteIds=new Map(),rows=entities('categories',undefined,remoteIds),byName=new Map();
  for(const row of rows){const current=byName.get(row.name);if(!current||row.id<current.id)byName.set(row.name,row);}
  const aliases=new Map(rows.map(row=>[row.id,byName.get(row.name).id]));
  const remap=(side,isRemote=false)=>({...side,stories:side.stories.map(story=>({...story,categoryIds:[...new Set(story.categoryIds.map(key=>{
    const target=isRemote?(remoteIds.get(key)||key):key;
    return aliases.get(target)||byName.get(side.categories.find(c=>c.id===key)?.name)?.id||target;
  }))]}))});
  const sides={base:remap(base),local:remap(local),remote:remap(remote,true)};
  const state={schemaVersion:1,themeCatalogVersion:1,settings:mergeValue(base.settings,local.settings,remote.settings),stories:entities('stories',sides),scripts:entities('scripts'),themes:entities('themes'),categories:[...byName.values()],draft:mergeValue(base.draft,local.draft,remote.draft)};
  const stickerMap=rows=>{
    const map=new Map();
    for(const original of rows||[]){
      let item=clone(original);
      if(map.has(item.name)&&!equalSync(map.get(item.name),item))item.name=item.name.slice(0,55)+' · 副本 '+sha256(canonical(item)).slice(0,10);
      map.set(item.name,item);
    }
    return map;
  };
  const bs=stickerMap(base.settings.stickers),stickers=stickerMap(clone(local.settings.stickers));
  for(const right of stickerMap(remote.settings.stickers).values()){
    const left=stickers.get(right.name),old=bs.get(right.name);
    if(!left||equalSync(left,old)){stickers.set(right.name,clone(right));continue;}
    if(equalSync(left,right)||equalSync(right,old))continue;
    const copy={...right,name:right.name.slice(0,55)+' · 副本 '+sha256(canonical(right)).slice(0,10)};
    if(!stickers.has(copy.name)){stickers.set(copy.name,copy);conflicts.push({field:'stickers',id:copy.name});}
  }
  state.settings.stickers=[...stickers.values()];
  if(!equalSync(local.draft,remote.draft)&&!equalSync(local.draft,base.draft)&&!equalSync(remote.draft,base.draft)&&remote.draft.prompt){
    const key='sync-'+sha256('prompt'+canonical(remote.draft)).slice(0,48);
    if(!state.stories.some(s=>s.id===key)){
      // Fixed timestamps keep retries deterministic; this is a recovered prompt, not a generated work.
      state.stories.push(sharedState({...emptyState(),stories:[{id:key,title:'同步保留的番外设定',prompt:remote.draft.prompt,mode:remote.draft.mode,chapters:[],categoryIds:[],tags:[],saved:false,syncConflict:true,createdAt:1,updatedAt:1}]}).stories[0]);
      conflicts.push({field:'stories',id:key});
    }
  }
  const clean=validateShared(state);
  return {state:clean,conflicts};
}

export class LibrarySync {
  constructor({store,remote,getState,prepare=async()=>{},canApply=()=>true,canApplyShared=()=>true,apply,onStatus=()=>{},onError=()=>{}}) {
    Object.assign(this,{store,remote,getState,prepare,canApply,canApplyShared,apply,onStatus,onError});this.disposed=false;this.running=null;
    this.status={kind:'idle',text:'由你手动上传或下载，同步前会保留一份本机备份。'};
  }
  setStatus(kind,text){this.status={kind,text,automatic:this.automatic===true};this.onStatus(this.status);}
  run(direction,{automatic=false,allowed=()=>true}={}){
    if(this.disposed||this.running)return this.running;
    this.automatic=automatic;
    this.running=this.perform(direction,{automatic,allowed}).finally(()=>{this.running=null;this.onStatus(this.status);});return this.running;
  }
  async perform(direction,{automatic,allowed}){
    const permitted=()=>!this.disposed&&this.store.health?.writable!==false&&this.canApply()&&(!automatic||allowed());
    const abort=()=>{if(automatic)this.setStatus('idle','已暂停自动同步，将在空闲后继续。');else this.setStatus('error','正在生成、编辑或打开弹窗，已取消本次云端合并；当前内容未改动。');return null;};
    try{
      if(!permitted())return abort();
      await this.prepare();
      if(!permitted())return abort();
      const startSeq=this.store.sequence,localState=this.getState(),local=sharedState(localState);
      this.setStatus('syncing',direction==='upload'?'正在检查云端并合并上传…':'正在从云端下载并合并…');
      const remote=await this.remote.download();
      if(!remote.exists&&direction==='download'){
        this.setStatus('idle','云端还没有同步资料。可以先点击「上传到云端」。');return {status:'empty'};
      }
      const base=this.store.syncMeta?.base||null;
      if(remote.exists&&equalSync(local,remote.state)){
        if(!permitted()||this.store.sequence!==startSeq)return abort();
        await this.apply(local,{revision:remote.revision,syncedAt:Date.now(),base:local},{expectedSequence:startSeq});
        this.setStatus('done',automatic?'已自动同步':'本机与云端内容一致，已完成同步确认。');
        return {status:'unchanged',conflicts:[]};
      }
      if(!remote.exists){
        if(!permitted()||this.store.sequence!==startSeq)return abort();
        const uploaded=await this.remote.upload(local,null);
        await this.apply(local,{revision:uploaded.revision,syncedAt:uploaded.updatedAt,base:local},{expectedSequence:startSeq});
        this.setStatus('done',automatic?'已自动同步':'已上传到云端。');
        return {status:'uploaded',conflicts:[]};
      }
      const merged=mergeShared(base,local,remote.state);
      let revision=remote.revision,syncedAt=Date.now();
      const shouldUpload=direction==='upload'||!equalSync(merged.state,remote.state);
      if(!permitted()||this.store.sequence!==startSeq||!this.canApplyShared(merged.state))return abort();
      if(shouldUpload){
        const uploaded=await this.remote.upload(merged.state,remote.revision);
        revision=uploaded.revision;syncedAt=uploaded.updatedAt;
      }
      if(!permitted()||this.store.sequence!==startSeq||!this.canApplyShared(merged.state)){
        this.setStatus('error','云端已更新，但本机刚开始新的操作，未覆盖当前画面；空闲后再点一次同步即可完成本机合并。');
        return null;
      }
      const nextLocal=limitDraftStories(applyShared(localState,merged.state));
      const finalShared=sharedState(nextLocal);
      if(!equalSync(finalShared,merged.state)&&shouldUpload){
        const uploaded=await this.remote.upload(finalShared,revision);
        revision=uploaded.revision;syncedAt=uploaded.updatedAt;
      }
      await this.apply(finalShared,{revision,syncedAt,base:finalShared},{expectedSequence:startSeq});
      const note=merged.conflicts.length?`已合并完成，保留了 ${merged.conflicts.length} 份冲突副本。`:(automatic?'已自动同步':'同步已完成。');
      this.setStatus('done',note);
      return {status:'merged',conflicts:merged.conflicts};
    }catch(error){
      if(error?.code==='SYNC_CONFLICT'){
        this.setStatus('error','另一台设备刚刚更新了云端资料，请再试一次以合并最新内容。');
      }else{
        this.setStatus('error',error?.message||'云端同步失败，已有资料未覆盖。');
      }
      this.onError(error);
      return null;
    }
  }
  dispose(){this.disposed=true;}
}
