import {packAvatars,avatarHash} from './avatar-assets.js?v=1.4.17';
import {encodeRecords,canonicalEqual,digest} from './storage-records.js?v=1.4.17';

// Pure calculations only: run asynchronously on the main thread to avoid WebView Worker hangs.
export function storageCalculation(kind,value){
  if(kind==='ping')return true;
  if(kind==='equal')return canonicalEqual(value.a,value.b);
  if(kind==='digest')return digest(value);
  if(kind==='assets')return [...value].filter(([hash,url])=>typeof url==='string'&&avatarHash(url)===hash).map(([hash])=>hash);
  if(kind!=='prepare')throw Error('未知资料计算。');
  const packed=packAvatars(value.input,{knownUrls:value.knownImages}),encoded=encodeRecords(packed.data,{indexNonce:value.token});
  let size=0;const bytes=text=>new TextEncoder().encode(text).length;
  for(const node of encoded.nodes.values())size+=bytes(JSON.stringify(node));
  for(const url of packed.assets.values())size+=bytes(url);
  if(size>512*1024*1024)throw Error('本机候选资料超过 512 MB，已停止保存，原有效版本仍保留。');
  return {encoded,assets:packed.assets,size};
}

export class StorageCompute {
  constructor(){
    this.mode='fallback';this.closed=false;
  }
  run(kind,value){
    if(this.closed)return Promise.reject(Error('资料计算已关闭。'));
    return Promise.resolve().then(()=>storageCalculation(kind,value));
  }
  close(){
    this.closed=true;
  }
}
