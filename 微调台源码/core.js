function makeFile(src,name,patches,editable){
 const encode=v=>JSON.stringify(v).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const config=encode({name,patches});
 const end='</scr'+'ipt>';
 let injection='<'+'!--TUNE-HTML-START-v1--><scr'+'ipt type="application/json" id="tune-config-v1">'+config+end;
 const fns=[overlay];
 if(editable)fns.push(makeFile,studio);
 const content=fns.map(f=>f.toString()).join('\n');
 injection+='<scr'+'ipt>(function(){\n'+content+'\nconst data=JSON.parse(document.getElementById("tune-config-v1").textContent);const api=overlay(data.patches);'+(editable?'studio(api,data,'+encode(src)+')':'')+'\n})();'+end+'<'+'!--TUNE-HTML-END-v1-->';
 const at=src.toLowerCase().lastIndexOf('</body>');
 return at<0?src+injection:src.slice(0,at)+injection+src.slice(at);
}
function overlay(initial){
 const norm=s=>(s||'').trim().replace(/\s+/g,' ');
 const cache=new Map();
 let patches=initial;
 const key=o=>JSON.stringify(o);
 const textNodes=e=>[...e.childNodes].filter(t=>t.nodeType===3&&(norm(t.data)||[...cache.values()].some(r=>r.node===e&&r.parts.some(p=>p.node===t))));
 function scope(e){
   const modal=e.closest('#modal-mask,#confirm-mask,#drawer-mask,[role=dialog],dialog,.modal,.el-dialog');
   const title=modal?.querySelector('#modal-title,#confirm-msg,#drawer-title,.modal-title,.el-dialog__title,h1,h2,h3');
   let s=modal?(modal.id||modal.tagName)+'|'+norm(title?original(title):'').slice(0,110)+'|'+(document.querySelector('.page.active')?.id||''):'';
   if(e.closest('#innovation-portal'))s+='|portal:'+location.hash.split('?')[0]+'|'+(window.IP?.role||'');
   return s;
 }
 function originalText(n){
   for(const r of cache.values())for(const t of r.parts)if(t.node===n&&n.data===t.to)return t.from;
   return n.data;
 }
 // A label inside a list item can repeat across records. Keep the item's own
 // text (without nested controls or editor changes) to distinguish such labels.
 function itemText(e){
   return norm([...e.parentElement.childNodes].filter(n=>n.nodeType===3).map(originalText).join(' '));
 }
 function original(e){
  for(const r of cache.values())if(r.node===e&&r.parts.length)return r.label;
  if(!e.querySelector('[data-tune-added]')&&![...cache.values()].some(r=>r.parts.length&&e.contains(r.node)))return e.textContent;
  const walk=n=>{
    if(n.nodeType===3)return originalText(n);
    if(n.nodeType!==1||n.hasAttribute('data-tune-added')&&n!==e)return '';
    return [...n.childNodes].map(walk).join('')
  };
  return walk(e);
 }
 function addr(e){
   if(e.hasAttribute('data-tune-added'))return {added:e.getAttribute('data-tune-added')};
   for(const r of cache.values())if(r.node===e&&r.loc.scope===scope(e)&&r.parts.every(p=>p.node.isConnected&&p.node.data===p.to))return r.loc;
   let a=e,path=[],sel='';
   while(a&&a!==document.body){
     const id=a.id,uid=a.getAttribute('data-page-node-id'),act=a.getAttribute('onclick');
     const candidates=[id?'#'+CSS.escape(id):'',act?a.localName+'[onclick="'+CSS.escape(act)+'"]':'',uid?'[data-page-node-id="'+CSS.escape(uid)+'"]':''];
     sel=candidates.find(v=>v&&document.querySelectorAll(v).length===1);
     if(sel)break;
     path.push(a.localName+':nth-child('+([...a.parentElement.children].filter(x=>!x.hasAttribute('data-tune-added')).indexOf(a)+1)+')');a=a.parentElement;
   }
   const loc={css:[sel||'body',...path.reverse()].join(' > '),scope:scope(e),tag:e.localName,act:e.getAttribute('onclick')||'',label:norm(original(e)).slice(0,150)};
   if(sel&&path.length>=2&&!e.childElementCount&&!loc.act&&loc.label){
     const text=itemText(e);
     if(text&&text.length<=150)loc.itemText=text;
   }
   return loc;
 }
 const additions=new Map();
 function locate(l,allowShift=false){
   if(!l)return null;
   if(l.added)return additions.get(l.added)?.el||null;
   try{
     let sel=l.css,steps=[],m;
     while((m=sel.match(/ > ([\w:-]+):nth-child\((\d+)\)$/))){
       steps.unshift([m[1],+m[2]-1]);sel=sel.slice(0,m.index);
     }
     const all=document.querySelectorAll(sel);if(all.length!==1)return null;
     const matches=e=>e.localName===l.tag&&scope(e)===l.scope&&
       (e.getAttribute('onclick')||'')===l.act&&(!l.itemText||l.itemText===itemText(e));
     let e=all[0];
     for(const [tag,index] of steps){
       e=[...e.children].filter(x=>!x.hasAttribute('data-tune-added'))[index];
       if(!e||e.localName!==tag){e=null;break}
     }
     if(e&&matches(e)&&(e.id||l.act||l.css.includes('data-page-node-id')||
        l.css.includes('[onclick=')||l.label===norm(original(e)).slice(0,150)))return e;

     // A redraw can insert siblings before the target. Only recover text edits
     // and deletions under the same anchor, never broaden an action binding.
     if(!allowShift||!steps.length||sel==='body'||l.act||!l.label||l.label.length>=150)return null;
     const path=steps.map(([tag])=>CSS.escape(tag)).join(' > ');
     let found=null;
     for(const node of all[0].querySelectorAll(':scope > '+path)){
       if(node.closest('[data-tune-added]')||norm(original(node))!==l.label||!matches(node))continue;
       if(found)return null;
       found=node;
     }
     return found;
   }catch{return null}
 }
 function mount(){
   for(const [uid,r] of additions){
     const p=patches[key({added:uid})];
     if(!r.el.isConnected||!p?.add||locate(p.add.anchor)!==r.anchor||JSON.stringify(p.add)!==r.version){
       r.el.remove();additions.delete(uid);
     }
   }
   for(const [id,p] of Object.entries(patches)){
     if(!p.add||additions.has(p.loc.added))continue;
     const a=p.add,ref=locate(a.anchor);if(!ref||!ref.isConnected)continue;
     const el=document.createElement(a.kind==='button'?'button':a.kind==='input'?'input':'span');
     el.setAttribute('data-tune-added',p.loc.added);
     el.style.cssText='position:relative;box-sizing:border-box;vertical-align:middle;flex-shrink:0;max-width:100%;margin:4px;line-height:1.45;font:inherit;white-space:pre-wrap;';
     if(a.kind==='button'){
       el.type='button';el.style.cssText+='display:inline-flex;align-items:center;justify-content:center;min-height:34px;padding:6px 16px;border:0;border-radius:6px;background:#0876d8;color:white;cursor:pointer;';
       el.addEventListener('click',ev=>{
         ev.stopPropagation();const link=patches[id]?.action;
         if(link){const target=locate(link);if(target&&target!==el&&target.isConnected&&!target.closest('[data-tune-gone]'))target.click()}
       });
     }else if(a.kind==='input'){
       el.type='text';el.placeholder=a.label;el.style.cssText+='display:inline-block;width:185px;min-height:34px;padding:6px 10px;background:white;color:#24374a;border:1px solid #cbd6df;border-radius:5px;';
     }else el.style.cssText+='display:inline-block;min-width:6px;min-height:1em;color:inherit;';
     if(a.kind!=='input')el.append(document.createTextNode(a.label));
     if(a.look)for(const [k,v] of Object.entries(a.look))if(['font-size','color','font-weight','border-radius','padding','border','background-color','letter-spacing','height','width'].includes(k))el.style.setProperty(k,v);
     if(a.where==='inside')ref.append(el);
     else if(a.where==='before')ref.before(el);
     else ref.after(el);
     additions.set(p.loc.added,{el,anchor:ref,version:JSON.stringify(a)});
   }
 }
 const hiddenRule=document.createElement('style');hiddenRule.textContent='[data-tune-gone]{display:none!important}';document.head.append(hiddenRule);
 function release(r){
   if(r.deleted)r.node.removeAttribute('data-tune-gone');
   for(const t of r.parts)if(t.node.data===t.to)t.node.data=t.from;
   if(r.ph&&r.node.getAttribute('placeholder')===r.ph.to)r.node.setAttribute('placeholder',r.ph.from);
   for(const [k,v,priority,applied] of r.styles)if(r.node.style.getPropertyValue(k)===applied){
     if(v)r.node.style.setProperty(k,v,priority);else r.node.style.removeProperty(k);
   }
 }
 function update(){
   mount();
   for(const [id,r] of cache){
     if(!r.node.isConnected){cache.delete(id);continue}
     const reused=r.loc.itemText&&(itemText(r.node)!==r.loc.itemText||
       (r.deleted&&norm(original(r.node)).slice(0,150)!==r.loc.label));
     if(reused||r.version!==JSON.stringify(patches[id])||
        (!r.loc.added&&(r.loc.scope!==scope(r.node)||(r.node.getAttribute('onclick')||'')!==r.loc.act))||
        r.parts.some(t=>!t.node.isConnected||t.node.data!==t.to)||
        r.styles.some(([k,,,v])=>r.node.style.getPropertyValue(k)!==v)||
        r.ph&&r.node.getAttribute('placeholder')!==r.ph.to){
       release(r);cache.delete(id)
     }
   }
   for(const [id,p] of Object.entries(patches)){
     if(cache.has(id))continue;
     const l=p.loc;
     const e=locate(l,p.deleted||!!p.text);if(!e)continue;
     const r={node:e,loc:l,version:JSON.stringify(p),parts:[],styles:[],label:original(e)};
     if(p.deleted){r.deleted=true;e.setAttribute("data-tune-gone","");cache.set(id,r);continue}
     const ts=textNodes(e);
     if(Object.entries(p.text||{}).some(([i,t])=>ts[i]?.data!==t.from))continue;
     if(p.ph&&e.getAttribute('placeholder')!==p.ph.from)continue;
     for(const [i,t] of Object.entries(p.text||{})){
       const node=ts[i];if(!node||node.data!==t.from)continue;
       r.parts.push({node,from:node.data,to:t.to});node.data=t.to;
     }
     if(p.ph&&e.getAttribute('placeholder')===p.ph.from){r.ph=p.ph;e.setAttribute('placeholder',p.ph.to)}
     const apply=(k,v)=>{
       const old=e.style.getPropertyValue(k),priority=e.style.getPropertyPriority(k);
       e.style.setProperty(k,v,'important');r.styles.push([k,old,priority,e.style.getPropertyValue(k)]);
     };
     if(p.x||p.y){
       if(getComputedStyle(e).display==='inline')apply('display','inline-block');
       if(CSS.supports('translate','1px 1px'))apply('translate',(p.x||0)+'px '+(p.y||0)+'px');
       else apply('transform','translate('+(p.x||0)+'px,'+(p.y||0)+'px) '+(getComputedStyle(e).transform==='none'?'':getComputedStyle(e).transform));
     }
     if(p.font)apply('font-size',p.font+'px');
     if(p.color)apply('color',p.color);
     if(p.bg)apply('background',p.bg);
     cache.set(id,r);
   }
 }
 if(document.getElementById('ve-toggle')&&document.getElementById('ve-snap')){
   const hide=document.createElement('style');hide.textContent='#ve-bar{display:none!important}';document.head.append(hide);
 }
 let pending=false;
 function schedule(){if(!pending&&Object.keys(patches).length){pending=true;requestAnimationFrame(()=>{pending=false;update()})}}
 const obs=new MutationObserver(schedule);
 obs.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['placeholder','onclick','class']});
 window.addEventListener('hashchange',schedule);window.addEventListener('pageshow',schedule);
 update();
 return {addr,key,cache,locate,textNodes,update,get data(){return patches},set(o){patches=o;update()}};
}
function studio(api,data,source){
 const host=document.createElement('div');host.id='tune-studio-panel';host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important;';
 // A modal dialog makes everything outside it inert, even a top-layer popover.
 // Track opening order because the last dialog in the DOM need not be on top.
 const modalSelector=CSS.supports('selector(:modal)')?'dialog:modal':'dialog[open]';
 let dialogs=[...document.querySelectorAll(modalSelector)];
 const topLayer=typeof host.showPopover==='function';
 if(topLayer)host.setAttribute('popover','manual');
 function placeStudio(records){
   for(const {type,target} of records){
     if(type!=='attributes'||target.localName!=='dialog')continue;
     dialogs=dialogs.filter(d=>d!==target);
     if(target.matches(modalSelector))dialogs.push(target);
   }
   dialogs=dialogs.filter(d=>d.isConnected&&d.matches(modalSelector));
   const parent=dialogs[dialogs.length-1]||document.body;
   if(!parent)return;
   if(host.parentNode!==parent||(!topLayer&&parent.lastElementChild!==host))parent.append(host);
   // A manual popover clears stacking contexts and clipping without blocking the prototype.
   if(topLayer&&!host.matches(':popover-open'))host.showPopover();
 }
 placeStudio([]);
 new MutationObserver(placeStudio).observe(document.documentElement,{
   childList:true,subtree:true,attributes:true,attributeFilter:['open']
 });
 const root=host.attachShadow({mode:'open'});
 root.innerHTML="<style>\n:host{color-scheme:light}*{box-sizing:border-box;font:14px/1.5 system-ui,\"Microsoft YaHei\",sans-serif} [hidden]{display:none!important}\n#panel,#bar{pointer-events:auto;position:fixed;right:18px;background:white;color:#1b3343;border:1px solid #d5e0e7;box-shadow:0 10px 38px #05334a26,0 2px 6px #173a4b11;border-radius:16px;letter-spacing:0;text-align:left;user-select:none;line-height:1.55}\n#panel{width:min(298px,94vw);top:18px;padding:17px;max-height:calc(100vh - 36px);overflow:auto;overscroll-behavior:contain}\n#bar{bottom:18px;display:flex;align-items:center;padding:4px;gap:2px;border-radius:12px}\n#panel.left,#bar.left{left:18px;right:auto}\n#box,#mark{position:fixed;pointer-events:none;border-radius:3px;outline:2px solid #008b82;outline-offset:2px;background:#1ab3940a}#mark{outline:1px dashed #1490de;outline-offset:1px}\nbutton,input,textarea{appearance:auto;color:inherit;background:white;border-radius:8px;border:1px solid #cedae1;padding:7px 10px;min-width:0;margin:0}\nbutton{color:#254253;font-weight:550;cursor:pointer;white-space:nowrap}button:hover{background:#edf5f5}button:disabled{opacity:.42;cursor:default}\n.primary{background:#086960;color:white;border:1px solid #086960}.primary:hover{background:#005750}#start{padding:9px 14px}\n.link{border:none;background:none;padding:5px;color:#376275;font-size:13px}\n.row{display:flex;align-items:center;justify-content:space-between;gap:8px}h2{font-size:17px;margin:0;font-weight:700}\nsmall,#tag,#tip,#state{font-size:12px;color:#617684}#tag{display:block;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#props,#welcome{margin:12px 0;padding:13px 0;border-top:1px solid #e6edef;border-bottom:1px solid #e6edef}\n#props label{flex:1;color:#516674;font-size:12px;display:block;margin:4px 0;min-width:0}\ninput,textarea{display:block;color:#162d38;margin-top:3px;width:100%;user-select:text}textarea{resize:vertical;min-height:40px}input[type=color]{height:37px;padding:3px}\ninput:focus,textarea:focus{outline:2px solid #00877e}#tip{margin:9px 0 0}#save,#demo{flex:1}#welcome{line-height:1.9}#remove{color:#aa342b;border-color:#ffc9c1;background:#fff6f5}#reset{color:#516674}\n#tools{margin-top:11px;padding-top:10px;border-top:1px solid #e6edef}#tools button{flex:1;padding:6px 5px}\n#tools select{border:1px solid #cad7df;border-radius:6px;padding:4px;color:#294559;background:white;font-size:12px}\n#tools .row{margin-bottom:7px;gap:6px}\n#trash{max-height:135px;overflow:auto;margin-top:8px}#trash summary{cursor:pointer;color:#16675d;font-size:13px}\n#trash button{white-space:normal;word-break:break-all;text-align:left;width:100%;margin-top:5px;font-size:12px}\n#bind{background:#edf6f6;margin-top:8px;border-radius:8px;padding:6px}#binding{overflow-wrap:anywhere;display:block}\n#props{padding-top:7px;margin-top:6px}#props textarea{max-height:120px}#texts{max-height:185px;overflow:auto}\n</style>\n<div id=\"mark\" hidden></div><div id=\"box\" hidden></div>\n<div id=\"bar\"><button id=\"dock\" class=\"link\" title=\"换到另一边\">⇄</button><button id=\"start\" class=\"primary\">微调原型<span id=\"num\"></span></button></div>\n<div id=\"panel\" hidden>\n<div class=\"row\"><h2>微调原型</h2><button class=\"link\" id=\"swap\">左右换边</button><button id=\"done\" class=\"primary\">返回演示</button></div>\n<div id=\"welcome\">点选一个参照元素，即可改字、拖动、删除或在它旁边新增控件。<br>需要打开弹窗？先返回演示，打开后再点「微调原型」。</div>\n<div id=\"props\" hidden><div class=\"row\"><span id=\"tag\"></span><button class=\"link\" id=\"up\">选父级</button></div>\n<div id=\"tools\">\n<div class=\"row\"><small>新增到</small><select id=\"where\" aria-label=\"新增位置\"><option value=\"after\">选中项之后</option><option value=\"before\">选中项之前</option><option value=\"inside\">容器内部末尾</option></select></div>\n<div class=\"row\"><button id=\"addText\">＋ 文字</button><button id=\"addButton\">＋ 按钮</button><button id=\"addInput\">＋ 输入框</button></div>\n<div class=\"row\"><button id=\"duplicate\" title=\"复制文字、按钮或输入框的外观\">复制控件</button><button id=\"remove\">删除元素</button></div></div>\n<div id=\"bind\" hidden><small id=\"binding\"></small><div class=\"row\"><button class=\"link\" id=\"link\">关联已有按钮</button><button class=\"link\" id=\"unlink\">解除关联</button></div></div>\n<div id=\"texts\"></div><div class=\"row\"><label>水平偏移 px<input type=\"number\" id=\"x\"></label><label>垂直偏移 px<input type=\"number\" id=\"y\"></label></div>\n<div class=\"row\"><label>字号 px<input type=\"number\" min=\"6\" max=\"160\" id=\"font\"></label><label>文字颜色<input type=\"color\" id=\"color\"></label><label>背景颜色<input type=\"color\" id=\"bg\"></label></div></div>\n<div class=\"row\"><button id=\"undo\">撤销</button><button id=\"redo\">重做</button><button class=\"link\" id=\"reset\">恢复选中项</button></div>\n<div class=\"row\" style=\"margin:12px 0 6px\"><small id=\"state\"></small><small>下载 HTML</small></div>\n<div class=\"row\"><button id=\"save\" class=\"primary\">保存副本</button><button id=\"demo\">导出演示版</button></div>\n<details id=\"trash\" hidden><summary></summary><div id=\"deleted\"></div></details><div id=\"tip\"></div></div>";
 const $=s=>root.querySelector(s),box=$('#box'),panel=$('#panel'),bar=$('#bar'),mark=$('#mark');
 let chosen=null,loc=null,active=false,drag=null,hover=null,undone=[],redo=[],last='',when=0,saved=JSON.stringify(api.data);
 const say=m=>{$('#tip').textContent=m};
 const count=()=>Object.keys(api.data).length;
 const copy=v=>JSON.parse(JSON.stringify(v));
 const cur=()=>loc&&api.data[api.key(loc)];
 let picking=false;
 function permanent(p){return p.add||p.deleted||p.x||p.y||p.font||p.bg||p.color||p.ph||Object.keys(p.text||{}).length}
 function restore(id){
    const obj={...api.data},p={...obj[id]};
    if(p.deleted)delete p.deleted;
    else if(p.text)p.text=Object.fromEntries(Object.entries(p.text).filter(([,t])=>t.to.trim()));
    if(permanent(p))obj[id]=p;else delete obj[id];
    record(obj);select(null);say('已恢复。动态内容需在原页面或弹窗查看。')
 }
 function bin(){
   const list=Object.entries(api.data).filter(([,p])=>p.deleted||Object.values(p.text||{}).some(t=>!t.to.trim()));
   $('#trash').hidden=!list.length;$('#trash summary').textContent='已删除或清空 '+list.length+' 项 · 点击恢复';
   $('#deleted').replaceChildren();
   for(const [id,p] of list){const b=document.createElement('button');b.textContent=(p.deleted?'恢复元素　':'恢复文字　')+(p.loc.label||p.add?.label||p.loc.css).slice(0,40);b.onclick=()=>restore(id);$('#deleted').append(b)}
 }
 function removeSelected(){
   if(!chosen?.isConnected||!loc)return;
   if(chosen===document.body||chosen===document.documentElement||chosen===host||chosen.contains(host))return;
   if(chosen.childElementCount>7||chosen.querySelectorAll('button,input,[onclick]').length>1||chosen.getBoundingClientRect().height>180){
     if(!confirm('将同时移除这个容器里的全部内容。确定删除？'))return
   }
   const id=api.key(loc),next={...api.data};
   if(loc.added)delete next[id];else next[id]={...cur(),loc,deleted:true};
   record(next);select(null);say('已从页面移除，可撤销。原有元素也可从“已删除”恢复。')
 }
 function addControl(kind,duplicate=false){
   if(!chosen?.isConnected)return;
   let where=$('#where').value;
   if(duplicate)kind=chosen.matches('input,textarea')?'input':chosen.matches('button,a,[role=button],.btn,[onclick]')?'button':'text';
   const anchor=loc.added?cur().add.anchor:loc;
   const el=api.locate(anchor);if(!el){say('参照元素已发生变化，请重新选择。');return}
   if(loc.added)where=cur().add.where;
   const parent=where==='inside'?el:el.parentElement;
   if(!parent||!(parent instanceof HTMLElement)||parent.matches('html,head,script,style,svg,button,input,textarea,img,select,option,a,table,thead,tfoot,tbody,tr,br,hr,video,iframe,canvas')||parent.closest('button,a,input,select,textarea')){
     say('这里不能直接放控件，请点“选父级”选择普通容器或选择其他位置。');return
   }
   if(duplicate&&(chosen.querySelectorAll('button,input,textarea').length>0||chosen.querySelectorAll('*').length>15)){
     say('请选取单个文字、按钮或输入框，复杂容器不能整体复制。');return
   }
   const uid='u'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
   const id=api.key({added:uid}),sample=duplicate?(kind==='input'?chosen.placeholder:chosen.innerText||chosen.textContent):'';
   const add={kind,where,anchor,label:sample?.trim().slice(0,200)||({text:'新增文字',button:'新按钮',input:'请输入内容'})[kind]};
   if(duplicate){
     const c=getComputedStyle(chosen);add.look={};
     for(const k of ['font-size','color','font-weight','border-radius','padding','border','background-color','letter-spacing']){
       const v=c.getPropertyValue(k);if(v)add.look[k]=v
     }
     if(c.backgroundImage!=='none'&&c.backgroundColor==='rgba(0, 0, 0, 0)')add.look['background-color']='#0876d8';
     if(kind==='input')add.look.width=c.width;
   }
   record({...api.data,[id]:{loc:{added:uid},add}});
   const n=api.locate({added:uid});
   if(!n){historyDo(true);say('无法定位新增项，请换一个参照元素。');return}
   select(n);n.scrollIntoView({block:'nearest',inline:'nearest'});
   const field=$('#texts textarea');if(field){field.focus({preventScroll:true});field.select()}
   say(kind==='button'?'已新增按钮。可关联当前页面的已有按钮，复用点击动作。':kind==='input'?'输入框仅供原型演示，不自动参与原表单的提交。':'已新增文字，可拖动调整位置。')
 }
 function binding(){
   const p=cur();$('#bind').hidden=p?.add?.kind!=='button';
   $('#binding').textContent=p?.action?'点击动作：'+(p.action.label||p.action.css).slice(0,28):'尚未关联点击动作';
   $('#unlink').disabled=!p?.action;$('#link').textContent=picking?'取消选择':'关联已有按钮';
 }
 function pickTarget(node){
   const el=node?.closest('button,a,[onclick],[role=button],input[type=button]');
   if(!el||el===chosen||el.closest('[data-tune-added]')){say('请选择原型已有的按钮或链接。');return}
   picking=false;patch({action:api.addr(el)});binding();say('已关联。返回演示后，点击新按钮将触发原按钮的操作。')
 }
 $('#addText').onclick=()=>addControl('text');
 $('#addButton').onclick=()=>addControl('button');
 $('#addInput').onclick=()=>addControl('input');
 $('#duplicate').onclick=()=>addControl('',true);
 $('#remove').onclick=removeSelected;
 $('#link').onclick=()=>{picking=!picking;binding();say(picking?'点选页面上要复用的原按钮，此次选择不会执行它。':'已退出关联模式。')};
 $('#unlink').onclick=()=>{picking=false;patch({action:null});binding()};
 function status(){
   bin();
   $('#num').textContent=count()?' · '+count():'';
   $('#undo').disabled=!undone.length;$('#redo').disabled=!redo.length;
   $('#state').textContent=JSON.stringify(api.data)===saved?'本地文件':'有未保存的修改';
   $('#save').textContent=JSON.stringify(api.data)===saved?'保存副本':'保存副本 •';
 }
 function record(next,tag=''){
   const now=Date.now();if(JSON.stringify(next)===JSON.stringify(api.data))return;
   if(!tag||last!==tag||now-when>850){undone.push(api.data);if(undone.length>100)undone.shift()}
   redo=[];when=now;last=tag;api.set(next);status();draw();
 }
 function patch(values,tag=''){
  if(!chosen||!chosen.isConnected)return;
  const id=api.key(loc),next={...api.data},p={...next[id],loc,...values};
  if(!permanent(p))delete next[id];else next[id]=p;
  record(next,tag?tag+id:'');
 }
 function show(el,node){
   if(!node||!node.isConnected||!active){el.hidden=true;return}
   const r=node.getBoundingClientRect();el.hidden=false;Object.assign(el.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
 }
 function draw(){show(box,chosen);show(mark,hover!==chosen?hover:null)}
 function xy(p){$('#x').value=p.x||0;$('#y').value=p.y||0}
 function select(node){
   picking=false;chosen=node;hover=null;last='';loc=node?api.addr(node):null;
   $('#props').hidden=!node;$('#welcome').hidden=!!node;
   draw();
   $('#reset').disabled=!node;
   if(!node)return;
   binding();$('#where').disabled=!!loc.added;
   if(!loc.added&&$('#where').value==='inside'&&node.matches('button,input,textarea,img,a,select'))$('#where').value='after';
   if(loc.added)$('#where').value=cur().add.where;
   const p=cur()||{},c=getComputedStyle(node);
   $('#tag').textContent=node.localName+(node.id?' #'+node.id:'')+' · '+Math.round(node.getBoundingClientRect().width)+' × '+Math.round(node.getBoundingClientRect().height);
   $('#up').disabled=!node.parentElement||node.parentElement===document.body;
   xy(p);$('#font').value=parseFloat(c.fontSize)||14;
   const rgb=s=>'#'+((s.match(/\d+/g)||[40,50,65]).slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join(''));
   $('#color').value=rgb(c.color);$('#bg').value=p.bg||rgb(c.backgroundColor);
   const area=$('#texts');area.replaceChildren();
   let els=[node,...node.querySelectorAll('*')].filter(n=>n instanceof HTMLElement&&!['STYLE','SCRIPT','TEXTAREA','SELECT','OPTION'].includes(n.tagName)&&n.getClientRects().length);
   let num=0;
   function add(label,value,cb){
    const l=document.createElement('label'),t=document.createElement('textarea');l.textContent=label;t.rows=value.length>25?3:1;t.value=value;t.spellcheck=false;t.addEventListener('input',()=>cb(t.value));l.append(t);area.append(l);num++
   }
   for(const e of els){
    if(num>=6)break;
    if(e!==node&&e.closest('[data-tune-added]'))continue;
    const a=api.addr(e),id=api.key(a);
    const change=(v,field)=>{let obj={...api.data,[id]:{...api.data[id],loc:a,...v}};let p=obj[id];if(!permanent(p))delete obj[id];record(obj,id+field)};
    if(e.hasAttribute('placeholder')){
     let original=api.data[id]?.ph?.from??e.getAttribute('placeholder');
     add('输入提示',e.getAttribute('placeholder'),v=>change({ph:v===original?null:{from:original,to:v}},'ph'))
    }
    api.textNodes(e).forEach((t,i)=>{
     if(num>=6)return;
     const from=api.data[id]?.text?.[i]?.from??t.data;
     add(num?'文字 '+(num+1):'文字',t.data.trim(),v=>{
      const text={...api.data[id]?.text};
      if(v===from.trim())delete text[i];else text[i]={from,to:from.replace(from.trim(),()=>v)};
      change({text},'text'+i);
     })
    });
   }
   if(!num)area.textContent='可调位置与样式。要改字，请直接点文字。';
   say('拖动选中项，或按方向键微调。Shift 加速。');
 }
 function mode(v){
  active=v;drag=null;hover=null;box.style.transform='';panel.hidden=!v;bar.hidden=v;select(null);status();
  if(v)say('按 Esc 返回演示，Ctrl + S 下载可编辑副本。')
 }
 function historyDo(undo){
  const from=undo?undone:redo,to=undo?redo:undone;if(!from.length)return;
  to.push(api.data);api.set(from.pop());select(chosen?.isConnected&&!chosen.closest('[data-tune-gone]')?chosen:null);status();last=''
 }
 function download(editable){
   const file=makeFile(source,data.name,api.data,editable);
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([file],{type:'text/html;charset=utf-8'}));
   a.download=data.name+(editable?'_可编辑':'_演示')+'.html';root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   if(editable)saved=JSON.stringify(api.data);status();say(editable?'已请求下载。下次请打开下载的新副本。':'已请求下载无工具栏的演示版。')
 }
 $('#start').onclick=()=>mode(true);$('#done').onclick=()=>mode(false);
 $('#undo').onclick=()=>historyDo(true);$('#redo').onclick=()=>historyDo(false);
 $('#swap').onclick=()=>panel.classList.toggle('left');
 $('#dock').onclick=()=>bar.classList.toggle('left');
 $('#save').onclick=()=>download(true);$('#demo').onclick=()=>download(false);
 $('#up').onclick=()=>select(chosen.parentElement);
 $('#reset').onclick=()=>{
  if(!chosen)return;
  const obj={...api.data};delete obj[api.key(loc)];
  if(chosen.querySelectorAll('*').length<15)for(const [id,r] of api.cache)if(chosen.contains(r.node))delete obj[id];
  if(loc.added)obj[api.key(loc)]={loc,add:cur().add};
  record(obj);select(chosen);
 };
 for(const k of ['x','y','font','color','bg']){
  $('#'+k).oninput=ev=>{
   const v=ev.target.value;if(k==='font'&&(+v<6||+v>160))return;
   patch({[k]:['x','y','font'].includes(k)?Math.max(-5000,Math.min(5000,Number(v)||0)):v},k)
  }
 }
 function hit(e){
  let n=e.target;if(!(n instanceof Element)||n===document.body||n===document.documentElement)return null;
  if(n.closest('svg'))n=n.closest('svg');
  if(n.closest('[data-tune-added]'))return n.closest('[data-tune-added]');
  const btn=n.closest('button,a,[role=button],.btn,[onclick],label');
  if(btn&&btn.getBoundingClientRect().height<=95&&btn.getBoundingClientRect().width<=600&&btn.querySelectorAll('*').length<18)return btn;
  return n
 }
 function move(x,y,tag){patch({x,y},tag);xy({x,y})}
 function stop(e){e.stopImmediatePropagation();if(e.cancelable)e.preventDefault()}
 function mine(e){return e.composedPath().includes(host)}
 function handle(e){
   if(!active)return;
   if(drag&&e.type==='pointerup'){
     stop(e);let {x,y,dx,dy}=drag;drag=null;box.style.transform='';
     if(dx||dy)move(x+dx,y+dy,'');return;
   }
   if(mine(e))return;
   if(e.type==='pointermove'){
     if(drag){
       stop(e);const dx=Math.round(e.clientX-drag.left),dy=Math.round(e.clientY-drag.top);
       if(Math.abs(dx)+Math.abs(dy)>3||drag.dx||drag.dy){
         drag.dx=dx;drag.dy=dy;box.style.transform='translate('+dx+'px,'+dy+'px)';xy({x:drag.x+dx,y:drag.y+dy})
       }
     }else{hover=hit(e);draw();e.stopImmediatePropagation()}
     return
   }
   if(e.type==='pointercancel'){drag=null;box.style.transform='';return}
   stop(e);
   if(e.type==='pointerdown'&&e.button===0){
    const n=hit(e);if(!n)return;
    if(root.activeElement)root.activeElement.blur();
    if(picking){pickTarget(n);return}
    select(n);
    const pr=panel.getBoundingClientRect(),nr=n.getBoundingClientRect();
    if(nr.width<innerWidth*.5&&nr.left<pr.right&&nr.right>pr.left&&nr.top<pr.bottom&&nr.bottom>pr.top)panel.classList.toggle('left');
    const p=cur()||{};
    drag={left:e.clientX,top:e.clientY,dx:0,dy:0,x:p.x||0,y:p.y||0};
   }
   if(e.type==='dblclick'){const t=$('#texts textarea');if(t){t.focus();t.select()}}
 }
 for(const evt of ['pointermove','pointerdown','pointerup','pointercancel','mousedown','mouseup','click','dblclick','auxclick','contextmenu','dragstart','submit'])window.addEventListener(evt,handle,true);
 window.addEventListener('keydown',e=>{
   const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
   if(e.altKey&&k==='e'){stop(e);mode(!active);return}
   if(ctrl&&k==='s'&&(active||count())){stop(e);download(true);return}
   if(!active)return;
   if(k==='escape'){stop(e);mode(false);return}
   if(mine(e))return;
   if(k==='delete'&&chosen){stop(e);removeSelected();return}
   if(ctrl&&(k==='z'||k==='y')){stop(e);historyDo(k==='z'&&!e.shiftKey);return}
   const a={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}[k];
   if(chosen&&a){stop(e);let v=e.shiftKey?10:1,p=cur()||{};move((p.x||0)+a[0]*v,(p.y||0)+a[1]*v,'move')}
 },true);
 // Do not let a dialog's click-to-dismiss handler treat studio actions as backdrop clicks.
 for(const type of ['keydown','pointerdown','pointerup','mousedown','mouseup','click','dblclick'])
   root.addEventListener(type,e=>e.stopPropagation());
 window.addEventListener('scroll',draw,true);window.addEventListener('resize',draw);
 window.addEventListener('beforeunload',e=>{if(JSON.stringify(api.data)!==saved){e.preventDefault();e.returnValue=''}});
 mode(false);
}
