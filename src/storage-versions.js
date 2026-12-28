import {emptyState,normalizeState,id} from './model.js?v=1.4.18';
import {unpackAvatars,avatarReferences} from './avatar-assets.js?v=1.4.18';
import {decodeRecords,seal,unseal,digest} from './storage-records.js?v=1.4.18';
import {writeTransaction,readValue,readValues,deleteValue,storeKeys,completeTransaction} from './storage-idb.js?v=1.4.18';

export const VERSION_STORES=['accounts','avatars','libraryRecords','libraryCommits','libraryVersions'];
const conflict=()=>Error('另一页面已修改资料或同步期间出现新输入，本次保存失败；原有效版本仍保留。');
export class LibraryVersions {
  constructor(owner){this.owner=owner;this.current=null;this.previous=null;this.legacyRefs=new Set();this.legacyUnreadable=false;}
  get db(){return this.owner.db;}
  get scope(){return this.owner.scope;}
  get headKey(){return [this.scope,'v3-head'];}
  health(kind,issues=[]){this.owner.health={kind,writable:kind==='healthy',issues:issues.map(x=>({stage:x.stage||'integrity'}))};try{this.owner.onHealth?.(this.owner.health);}catch{/* UI notification cannot change storage integrity. */}}
  async keys(store){try{return (await storeKeys(this.db,store)).filter(key=>Array.isArray(key)&&key[0]===this.scope);}catch{return [];}}
  async recordDigest(node){
    return digest(node);
  }
  async readLegacyRow(key){
    try{
      const raw=await readValue(this.db,'accounts',key);
      if(!raw)return {raw:null,decoded:null,failed:false};
      const decoded=await this.owner.decodeRow(raw);
      return {raw,decoded,failed:false};
    }catch{
      this.legacyUnreadable=true;
      await deleteValue(this.db,'accounts',key);
      return {raw:null,decoded:null,failed:true};
    }
  }
  async repairHead(chosen){
    try{
      const tx=writeTransaction(this.db,['accounts','libraryCommits'],this.owner),done=completeTransaction(tx);
      const next={version:1,revision:chosen.manifest.revision,current:chosen.token,previous:this.previous?.token||null,pending:null};
      tx.objectStore('accounts').put(seal(next),this.headKey);
      tx.objectStore('libraryCommits').put(seal(chosen.manifest),[this.scope,chosen.manifest.token]);
      await done;
      return true;
    }catch{return false;}
  }
  async version(token,recordKeys=null){
    const manifest=unseal(await readValue(this.db,'libraryVersions',[this.scope,token]));
    if(manifest.version!==1||manifest.token!==token||!Number.isSafeInteger(manifest.revision)||manifest.revision<1)throw Error('资料版本结构无效。');
    // The candidate's expected keys are known. Read every actual row back in a
    // new readonly transaction; never substitute prepared or cached node bytes.
    const rows=recordKeys?await readValues(this.db,'libraryRecords',[...recordKeys].map(hash=>[hash,[this.scope,hash]])):null;
    let pendingBatch=null;
    const readNode=hash=>{
      if(rows)return rows.get(hash);
      if(!pendingBatch){
        const batch=new Map();
        pendingBatch=batch;
        queueMicrotask(async()=>{
          pendingBatch=null;
          const hashes=[...batch.keys()];
          try{
            const loaded=await readValues(this.db,'libraryRecords',hashes.map(h=>[h,[this.scope,h]]));
            for(const [h,waiters] of batch){
              const val=loaded.get(h);
              for(const w of waiters)w.resolve(val);
            }
          }catch(err){
            for(const waiters of batch.values())for(const w of waiters)w.reject(err);
          }
        });
      }
      return new Promise((resolve,reject)=>{
        const list=pendingBatch.get(hash)||[];
        list.push({resolve,reject});
        pendingBatch.set(hash,list);
      });
    };
    const decoded=await decodeRecords(manifest.root,readNode,node=>this.recordDigest(node));
    if(!decoded.value?.state)throw Error('资料主信息不可用。');
    const refs=avatarReferences(decoded.value),assets=new Map(),issues=[...decoded.issues];
    if(refs.size){
      try{
        const loadedAssets=await readValues(this.db,'avatars',[...refs].map(hash=>[hash,[this.scope,hash]]));
        for(const hash of refs){
          const asset=loadedAssets.get(hash);
          if(asset!==undefined)assets.set(hash,asset);else issues.push({stage:'resource'});
        }
      }catch{
        for(const hash of refs){
          try{
            const asset=await readValue(this.db,'avatars',[this.scope,hash]);
            if(asset!==undefined)assets.set(hash,asset);else issues.push({stage:'resource'});
          }catch{issues.push({stage:'resource'});}
        }
      }
    }
    const preVerified=[],unverifiedAssets=new Map();
    for(const [hash,url] of assets){
      if(typeof url==='string'&&this.current?.assets?.get(hash)===url)preVerified.push(hash);
      else unverifiedAssets.set(hash,url);
    }
    const newlyVerified=unverifiedAssets.size?await this.owner.compute.run('assets',unverifiedAssets):[];
    const verifiedHashes=[...preVerified,...newlyVerified],verified=new Set(verifiedHashes);
    for(const hash of refs)if(!verified.has(hash)){assets.delete(hash);issues.push({stage:'resource'});}
    const complete=decoded.complete&&issues.length===0;
    const value=unpackAvatars(decoded.value,assets,{allowMissing:true,verifiedHashes});
    const state=normalizeState(value.state);
    return {token,manifest,value,state,nodes:decoded.nodes,refs,assets,complete,issues};
  }
  async load(){
    this.owner.health={kind:'loading',writable:false,issues:[]};this.current=null;this.previous=null;this.legacyUnreadable=false;
    await readValue(this.db,'accounts',[this.scope,'__probe__']);
    let head,headBad=false;
    try{const raw=await readValue(this.db,'accounts',this.headKey);if(raw)head=unseal(raw);}catch{headBad=true;}
    const receipts=[];let receiptsBad=false;
    for(const key of await this.keys('libraryCommits')){
      try{const row=unseal(await readValue(this.db,'libraryCommits',key));if(row.token!==key[1]||!Number.isSafeInteger(row.revision))throw Error();receipts.push(row);}
      catch{receiptsBad=true;}
    }
    receipts.sort((a,b)=>b.revision-a.revision);
    const versionKeys=await this.keys('libraryVersions');
    if(!head&&!headBad&&!receipts.length&&!receiptsBad&&!versionKeys.length){
      const primary=await this.readLegacyRow(this.scope);
      const backup=await this.readLegacyRow(this.scope+':sync-recovery');
      if(!primary.decoded?.state){
        if(backup.decoded?.state){
          const state=normalizeState(backup.decoded.state);
          this.owner.revision=backup.decoded.revision||0;this.owner.syncMeta=null;
          this.health('healthy');
          try{await this.commit(state,{syncMeta:null,recoveryValue:state,sequence:this.owner.sequence,epoch:this.owner.syncEpoch,migration:true});}catch{/* Keep recovered state accessible even if initial commit fails. */}
          return state;
        }
        this.owner.revision=0;this.health('healthy');return emptyState();
      }
      const legacy=primary.raw,row=primary.decoded,recoveryRaw=backup.raw,recovery=backup.decoded;
      try{this.legacyRefs=new Set([...(legacy?avatarReferences(legacy):[]),...(recoveryRaw?avatarReferences(recoveryRaw):[])]);}catch{this.legacyRefs=new Set();}
      const state=normalizeState(row.state);this.owner.revision=legacy.revision||0;this.owner.syncMeta=row.syncMeta||null;
      this.owner.migratedFrom={revision:legacy.revision||0,writer:legacy.writer,sequence:legacy.sequence||0};
      this.health('healthy');
      try{await this.commit(state,{syncMeta:row.syncMeta||null,recoveryValue:recovery?.state||null,sequence:this.owner.sequence,epoch:this.owner.syncEpoch,migration:true});}catch{/* Keep state loaded if migration commit fails. */}
      return state;
    }
    // Retained legacy rows may still own separate assets. Never collect those,
    // and never let an unreadable legacy record degrade v3 health.
    for(const key of [this.scope,this.scope+':sync-recovery']){
      try{
        const raw=await readValue(this.db,'accounts',key);
        if(raw)for(const hash of avatarReferences(raw))this.legacyRefs.add(hash);
      }catch{
        this.legacyUnreadable=true;
        await deleteValue(this.db,'accounts',key);
      }
    }
    const ordered=[...new Set([head?.current,head?.previous,head?.pending,...receipts.map(r=>r.token),...versionKeys.map(k=>k[1])].filter(Boolean))];
    let partial=null,chosen=null;
    for(const token of ordered){
      const receipt=receipts.find(r=>r.token===token);
      try{
        const version=await this.version(token);
        const witnessed=receipt&&receipt.root===version.manifest.root&&receipt.revision===version.manifest.revision;
        if(!witnessed&&token!==head?.current&&token!==head?.previous&&token!==head?.pending&&!versionKeys.some(k=>k[1]===token))throw Error();
        if(version.complete){chosen=version;break;}
        partial ||= version;
      }catch{/* Each version is checked separately; the bad version remains untouched. */}
    }
    chosen ||= partial;
    if(!chosen){
      const primary=await this.readLegacyRow(this.scope);
      if(primary.decoded?.state){
        const state=normalizeState(primary.decoded.state);
        this.owner.revision=primary.raw?.revision||0;this.owner.syncMeta=primary.decoded.syncMeta||null;
        this.health('healthy');
        try{await this.commit(state,{syncMeta:this.owner.syncMeta,recoveryValue:null,sequence:this.owner.sequence,epoch:this.owner.syncEpoch,migration:true});}catch{}
        return state;
      }
      const backup=await this.readLegacyRow(this.scope+':sync-recovery');
      if(backup.decoded?.state){
        const state=normalizeState(backup.decoded.state);
        this.owner.revision=backup.decoded.revision||0;this.owner.syncMeta=null;
        this.health('healthy');
        try{await this.commit(state,{syncMeta:null,recoveryValue:state,sequence:this.owner.sequence,epoch:this.owner.syncEpoch,migration:true});}catch{}
        return state;
      }
      await deleteValue(this.db,'accounts',this.headKey);
      this.owner.revision=0;this.owner.syncMeta=null;this.health('healthy');
      return emptyState();
    }
    // Only the token of head.previous is needed to preserve the rollback pointer;
    // avoid decoding and SHA-256 hashing the entire previous version tree on startup.
    if(head?.previous&&head.previous!==chosen.token){this.previous={token:head.previous};}
    const receipt=receipts.find(r=>r.token===chosen.token);
    let currentIsGood=chosen.complete&&head?.current===chosen.token&&head.revision===chosen.manifest.revision&&receipt?.root===chosen.manifest.root&&!head.pending&&!headBad&&!receiptsBad;
    if(!currentIsGood&&chosen.complete){
      if(await this.repairHead(chosen))currentIsGood=true;
    }
    this.health(currentIsGood?'healthy':chosen.complete?'rollback':'partial',chosen.issues.length?chosen.issues:[{stage:'version'}]);
    this.current=chosen;this.owner.revision=chosen.manifest.revision;this.owner.syncMeta=chosen.value.syncMeta||null;
    this.owner.knownAssets=new Set(chosen.refs);this.owner.knownImages=new Map([...chosen.assets].map(([hash,url])=>[url,hash]));
    return chosen.state;
  }
  guard(options){
    const o=this.owner;
    if(!o.health.writable)throw Error('资料正在保护性只读，不能保存或同步。');
    if(options.epoch!==o.syncEpoch)throw Error('同步后资料已更新，已阻止旧的待保存内容覆盖合并结果。');
    if(options.expectedRevision!=null&&options.expectedRevision!==o.revision||options.expectedSequence!=null&&options.expectedSequence!==o.sequence)throw conflict();
  }
  async stage(manifest,encoded,assets,options){
    this.guard(options);const o=this.owner,tx=writeTransaction(this.db,VERSION_STORES,o),done=completeTransaction(tx);
    if(options.expectedRevision!=null)o.activeSync=tx;
    const accounts=tx.objectStore('accounts'),request=accounts.get(this.headKey);
    const start=legacy=>{
      try{
        this.guard(options);let head=null;
        try{head=request.result?unseal(request.result):null;}catch{head=null;}
        const baseRevision=head?.revision??legacy?.revision??o.revision;
        if(baseRevision!==o.revision)throw conflict();
        accounts.put(seal({version:1,revision:o.revision,current:head?.current||this.current?.token||null,previous:head?.previous||this.previous?.token||null,pending:manifest.token}),this.headKey);
        tx.objectStore('libraryVersions').put(seal(manifest),[this.scope,manifest.token]);
        const recordsStore=tx.objectStore('libraryRecords');
        for(const [hash,node] of encoded.nodes){
          if(!this.current?.nodes.has(hash))recordsStore.put(node,[this.scope,hash]);
        }
        const avatarsStore=tx.objectStore('avatars');
        for(const [hash,url] of assets){
          if(!this.current?.refs.has(hash)&&!this.legacyRefs.has(hash))avatarsStore.put(url,[this.scope,hash]);
        }
      }catch(error){options.error=error;tx.abort();}
    };
    request.onerror=e=>{e?.preventDefault?.();e?.stopPropagation?.();start(null);};
    request.onsuccess=()=>{
      if(request.result||this.legacyUnreadable||this.current){start(null);return;}
      const legacy=accounts.get(this.scope);
      legacy.onerror=e=>{e?.preventDefault?.();e?.stopPropagation?.();this.legacyUnreadable=true;start(null);};
      legacy.onsuccess=()=>start(legacy.result);
    };
    try{await done;}catch(error){throw options.error||error;}finally{if(o.activeSync===tx)o.activeSync=null;}
  }
  async confirm(candidate,options){
    this.guard(options);const o=this.owner,tx=writeTransaction(this.db,VERSION_STORES,o),done=completeTransaction(tx);
    if(options.expectedRevision!=null)o.activeSync=tx;
    const rows=tx.objectStore('accounts'),request=rows.get(this.headKey);
    const applyConfirm=head=>{
      try{
        this.guard(options);
        if(head&&(head.revision!==o.revision||head.pending&&head.pending!==candidate.token||head.current!==(this.current?.token||null)))throw conflict();
        const next={version:1,revision:candidate.manifest.revision,current:candidate.token,previous:head?.current||this.current?.token||null,pending:null};
        rows.put(seal(next),this.headKey);
        tx.objectStore('libraryCommits').put(seal(candidate.manifest),[this.scope,candidate.token]);
        const versions=new Set([candidate.token,next.previous].filter(Boolean));
        const nodes=new Set([...candidate.nodes,...(this.current?.nodes||[])]),refs=new Set([...candidate.refs,...(this.current?.refs||[]),...this.legacyRefs]);
        for(const [name,keep] of [['libraryRecords',nodes],['avatars',refs],['libraryVersions',versions],['libraryCommits',versions]]){
          const store=tx.objectStore(name),cursor=store.openKeyCursor();
          cursor.onerror=e=>{e?.preventDefault?.();e?.stopPropagation?.();};
          cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;if(Array.isArray(row.key)&&row.key[0]===this.scope&&!keep.has(row.key[1]))store.delete(row.key);row.continue();};
        }
      }catch(error){options.error=error;tx.abort();}
    };
    request.onerror=e=>{e?.preventDefault?.();e?.stopPropagation?.();applyConfirm(null);};
    request.onsuccess=()=>{
      let head=null;try{if(request.result)head=unseal(request.result);}catch{head=null;}
      applyConfirm(head);
    };
    try{await done;}catch(error){throw options.error||error;}finally{if(o.activeSync===tx)o.activeSync=null;}
  }
  async verifyRetained(candidate){
    // Shared nodes were just read back as part of the candidate. Check the old
    // version's remaining nodes too; prune any unreadable legacy/old node reference
    // rather than blocking confirmation of a valid new candidate.
    const unsharedNodes=[...(this.current?.nodes||[])].filter(hash=>!candidate.nodes.has(hash));
    if(unsharedNodes.length){
      try{
        const loaded=await readValues(this.db,'libraryRecords',unsharedNodes.map(hash=>[hash,[this.scope,hash]]));
        for(const hash of unsharedNodes){
          try{
            const node=loaded.get(hash);
            if(!node||await this.recordDigest(node)!==hash)this.current.nodes.delete(hash);
          }catch{this.current.nodes.delete(hash);}
        }
      }catch{
        for(const hash of unsharedNodes){
          try{
            if(await this.recordDigest(await readValue(this.db,'libraryRecords',[this.scope,hash]))!==hash)this.current.nodes.delete(hash);
          }catch{this.current.nodes.delete(hash);}
        }
      }
    }
    const assets=new Map();
    const unsharedRefs=[...(this.current?.refs||[])].filter(hash=>!candidate.refs.has(hash));
    if(unsharedRefs.length){
      try{
        const loadedAssets=await readValues(this.db,'avatars',unsharedRefs.map(hash=>[hash,[this.scope,hash]]));
        for(const hash of unsharedRefs){
          const val=loadedAssets.get(hash);
          if(val!==undefined){
            if(typeof val!=='string'||this.current?.assets?.get(hash)!==val)assets.set(hash,val);
          }else this.current.refs.delete(hash);
        }
      }catch{
        for(const hash of unsharedRefs){
          try{
            const val=await readValue(this.db,'avatars',[this.scope,hash]);
            if(val!==undefined){
              if(typeof val!=='string'||this.current?.assets?.get(hash)!==val)assets.set(hash,val);
            }else this.current.refs.delete(hash);
          }catch{this.current.refs.delete(hash);}
        }
      }
    }
    if(assets.size){
      const valid=new Set(await this.owner.compute.run('assets',assets));
      for(const hash of assets.keys())if(!valid.has(hash))this.current?.refs.delete(hash);
    }
  }
  async commit(state,options){
    this.guard(options);const o=this.owner;
    const recovery=options.recoveryValue!==undefined?options.recoveryValue:options.recovery?this.current?.value.state||null:this.current?.value.recovery||null;
    const token=id(),input={state,syncMeta:options.syncMeta||null,recovery};
    const {encoded,assets,size}=await o.compute.run('prepare',{input,token,knownImages:o.knownImages});
    o.lastCommitStats={candidateBytes:size,retainedVersions:this.current?2:1};
    const manifest={version:1,token,revision:o.revision+1,writer:o.writer,sequence:options.sequence,root:encoded.root};
    let staged=false;
    try{
      await this.stage(manifest,encoded,assets,options);staged=true;
      const candidate=await this.version(manifest.token,encoded.nodes.keys());
      if(!candidate.complete||!await o.compute.run('equal',{a:candidate.value,b:input}))throw Error('保存回读校验失败，原有效版本仍保留。');
      await this.verifyRetained(candidate);
      await this.confirm(candidate,options);
      this.previous=this.current;this.current=candidate;o.revision=manifest.revision;o.syncMeta=options.syncMeta||null;o.persistedSequence=options.sequence;
      o.knownAssets=new Set(candidate.refs);o.knownImages=new Map([...candidate.assets].map(([hash,url])=>[url,hash]));
      if(options.expectedRevision!=null)o.syncEpoch++;
      const pending=o.readCheckpoint();if(pending?.writer===o.writer&&pending.sequence<=options.sequence){try{o.journal?.removeItem(o.journalKey);}catch{/* Committed data is already durable to the host's supported level. */}}
      try{o.onSaved?.();}catch{/* Observers cannot invalidate a confirmed transaction. */}
    }catch(error){
      const isSyncAbort = options.expectedRevision != null && this.current?.complete && !options.readFailed && error?.message !== '保存回读校验失败，原有效版本仍保留。';
      if (staged && isSyncAbort && await this.repairHead(this.current)) {
        throw error;
      }
      if(staged||options.readFailed)this.health('pending',[{stage:options.readFailed?'read':'commit'}]);
      throw error;
    }
  }
}
