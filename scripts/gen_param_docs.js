// 生成 data/param_docs.json：合并 lib/param_docs.js(说明) + lib/templates.js(默认值/类型/标题/匿名) + apis.json(页面/通道)
// 用法: node scripts/gen_param_docs.js  （修改 lib/param_docs.js 或 lib/templates.js 后运行）
const fs=require('fs'), path=require('path');
const BASE=path.join(__dirname,'..');
const D=require('../lib/param_docs');
const T=require('../lib/templates');
const catalog=JSON.parse(fs.readFileSync(path.join(BASE,'data/apis.json'),'utf8'));
const by=new Map(catalog.apis.map(a=>[a.api,a]));

const out=[];
for(const [id,t] of Object.entries(T)){
  const a=by.get(id)||{};
  const doc=D[id]||{desc:'',params:{}};
  const params=[];
  for(const [k,v] of Object.entries(t.param||{})){
    const dd=(doc.params||{})[k]||{};
    let type=dd.t;
    if(!type){ if(Array.isArray(v)) type='array'; else if(typeof v==='number') type='int'; else if(typeof v==='boolean') type='bool'; else if(v&&typeof v==='object') type='object'; else type='string'; }
    params.push({name:k, def:v, type, req:!!dd.req, en:dd.en||'', desc:dd.d||''});
  }
  // 文档里声明但模板未给默认值的可选参数
  for(const [k,dd] of Object.entries(doc.params||{})){
    if(Object.prototype.hasOwnProperty.call(t.param||{},k)) continue;
    let type=dd.t||'string';
    params.push({name:k, def:null, type, req:!!dd.req, en:dd.en||'', desc:dd.d||'', optional:true});
  }
  out.push({ id, channel:a.channel||'', page:a.page||'', title:t.title||'', anon:!!t.anon,
    desc:doc.desc||'', note:doc.note||t.note||'', params });
}
fs.writeFileSync(path.join(BASE,'data','param_docs.json'), JSON.stringify({generatedAt:new Date().toISOString(), total:out.length, apis:out}, null, 1));
console.log('apis',out.length,'params',out.reduce((n,x)=>n+x.params.length,0));
const miss=out.filter(x=>!x.desc).map(x=>x.id); console.log('no desc:',miss);
const nodesc=[]; out.forEach(x=>x.params.forEach(p=>{ if(!p.desc) nodesc.push(x.id+'::'+p.name); })); console.log('params no desc:',nodesc.length, nodesc.slice(0,10));
