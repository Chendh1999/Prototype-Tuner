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
 const textNodes=e=>[...e.childNodes].filter(t=>t.nodeType===3&&norm(t.data));
 function scope(e){
   const modal=e.closest('#modal-mask,#confirm-mask,#drawer-mask,[role=dialog],dialog,.modal,.el-dialog');
   const title=modal?.querySelector('#modal-title,#confirm-msg,#drawer-title,.modal-title,.el-dialog__title,h1,h2,h3');
   let s=modal?(modal.id||modal.tagName)+'|'+norm(title?original(title):'').slice(0,110)+'|'+(document.querySelector('.page.active')?.id||''):'';
   if(e.closest('#innovation-portal'))s+='|portal:'+location.hash.split('?')[0]+'|'+(window.IP?.role||'');
   return s;
 }
 function original(e){
  for(const r of cache.values())if(r.node===e&&r.parts.length)return r.label;
  return e.textContent;
 }
 function addr(e){
   for(const r of cache.values())if(r.node===e&&r.loc.scope===scope(e)&&r.parts.every(p=>p.node.isConnected&&p.node.data===p.to))return r.loc;
   let a=e,path=[],sel='';
   while(a&&a!==document.body){
     const id=a.id,uid=a.getAttribute('data-page-node-id'),act=a.getAttribute('onclick');
     const candidates=[id?'#'+CSS.escape(id):'',act?a.localName+'[onclick="'+CSS.escape(act)+'"]':'',uid?'[data-page-node-id="'+CSS.escape(uid)+'"]':''];
     sel=candidates.find(v=>v&&document.querySelectorAll(v).length===1);
     if(sel)break;
     path.push(a.localName+':nth-child('+([...a.parentElement.children].indexOf(a)+1)+')');a=a.parentElement;
   }
   return {css:[sel||'body',...path.reverse()].join(' > '),scope:scope(e),tag:e.localName,act:e.getAttribute('onclick')||'',label:norm(original(e)).slice(0,150)};
 }
 function release(r){
   for(const t of r.parts)if(t.node.data===t.to)t.node.data=t.from;
   if(r.ph&&r.node.getAttribute('placeholder')===r.ph.to)r.node.setAttribute('placeholder',r.ph.from);
   for(const [k,v,priority,applied] of r.styles)if(r.node.style.getPropertyValue(k)===applied){
     if(v)r.node.style.setProperty(k,v,priority);else r.node.style.removeProperty(k);
   }
 }
 function update(){
   for(const [id,r] of cache){
     if(!r.node.isConnected){cache.delete(id);continue}
     if(r.version!==JSON.stringify(patches[id])||r.loc.scope!==scope(r.node)||(r.node.getAttribute('onclick')||'')!==r.loc.act||r.parts.some(t=>!t.node.isConnected||t.node.data!==t.to)||r.styles.some(([k,,,v])=>r.node.style.getPropertyValue(k)!==v)||r.ph&&r.node.getAttribute('placeholder')!==r.ph.to){
       release(r);cache.delete(id)
     }
   }
   for(const [id,p] of Object.entries(patches)){
     if(cache.has(id))continue;
     const l=p.loc;
     let e;try{const candidates=document.querySelectorAll(l.css);if(candidates.length!==1)continue;e=candidates[0]}catch{continue}
     if(e.localName!==l.tag||scope(e)!==l.scope||(e.getAttribute('onclick')||'')!==l.act)continue;
     if(!e.id&&!l.act&&l.label!==norm(original(e)).slice(0,150)&&!l.css.includes('data-page-node-id')&&!l.css.includes('[onclick='))continue;
     const r={node:e,loc:l,version:JSON.stringify(p),parts:[],styles:[],label:original(e)};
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
 return {addr,key,cache,textNodes,update,get data(){return patches},set(o){patches=o;update()}};
}
function studio(api,data,source){
 const host=document.createElement('div');host.id='tune-studio-panel';host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important;';
 document.body.append(host);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML="<style>\n:host{color-scheme:light}*{box-sizing:border-box;font:14px/1.5 system-ui,\"Microsoft YaHei\",sans-serif} [hidden]{display:none!important}\n#panel,#bar{pointer-events:auto;position:fixed;right:18px;background:white;color:#1b3343;border:1px solid #d5e0e7;box-shadow:0 10px 38px #05334a26,0 2px 6px #173a4b11;border-radius:16px;letter-spacing:0;text-align:left;user-select:none;line-height:1.55}\n#panel{width:min(298px,94vw);top:18px;padding:17px;max-height:calc(100vh - 36px);overflow:auto;overscroll-behavior:contain}\n#bar{bottom:18px;display:flex;align-items:center;padding:4px;gap:2px;border-radius:12px}\n#panel.left,#bar.left{left:18px;right:auto}\n#box,#mark{position:fixed;pointer-events:none;border-radius:3px;outline:2px solid #008b82;outline-offset:2px;background:#1ab3940a}#mark{outline:1px dashed #1490de;outline-offset:1px}\nbutton,input,textarea{appearance:auto;color:inherit;background:white;border-radius:8px;border:1px solid #cedae1;padding:7px 10px;min-width:0;margin:0}\nbutton{color:#254253;font-weight:550;cursor:pointer;white-space:nowrap}button:hover{background:#edf5f5}button:disabled{opacity:.42;cursor:default}\n.primary{background:#086960;color:white;border:1px solid #086960}.primary:hover{background:#005750}#start{padding:9px 14px}\n.link{border:none;background:none;padding:5px;color:#376275;font-size:13px}\n.row{display:flex;align-items:center;justify-content:space-between;gap:8px}h2{font-size:17px;margin:0;font-weight:700}\nsmall,#tag,#tip,#state{font-size:12px;color:#617684}#tag{display:block;max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#props,#welcome{margin:12px 0;padding:13px 0;border-top:1px solid #e6edef;border-bottom:1px solid #e6edef}\n#props label{flex:1;color:#516674;font-size:12px;display:block;margin:4px 0;min-width:0}\ninput,textarea{display:block;color:#162d38;margin-top:3px;width:100%;user-select:text}textarea{resize:vertical;min-height:40px}input[type=color]{height:37px;padding:3px}\ninput:focus,textarea:focus{outline:2px solid #00877e}#tip{margin:9px 0 0}#save,#demo{flex:1}#welcome{line-height:1.9}#reset{color:#a44920}\n</style>\n<div id=\"mark\" hidden></div><div id=\"box\" hidden></div>\n<div id=\"bar\"><button id=\"dock\" class=\"link\" title=\"换到另一边\">⇄</button><button id=\"start\" class=\"primary\">微调原型<span id=\"num\"></span></button></div>\n<div id=\"panel\" hidden>\n<div class=\"row\"><h2>微调原型</h2><button class=\"link\" id=\"swap\">左右换边</button><button id=\"done\" class=\"primary\">返回演示</button></div>\n<div id=\"welcome\">点选文字或按钮，拖动可调整位置。<br>需要打开弹窗？先返回演示，打开后再点「微调原型」。</div>\n<div id=\"props\" hidden><div class=\"row\"><span id=\"tag\"></span><button class=\"link\" id=\"up\">选父级</button></div>\n<div id=\"texts\"></div><div class=\"row\"><label>水平偏移 px<input type=\"number\" id=\"x\"></label><label>垂直偏移 px<input type=\"number\" id=\"y\"></label></div>\n<div class=\"row\"><label>字号 px<input type=\"number\" min=\"6\" max=\"160\" id=\"font\"></label><label>文字颜色<input type=\"color\" id=\"color\"></label><label>背景颜色<input type=\"color\" id=\"bg\"></label></div></div>\n<div class=\"row\"><button id=\"undo\">撤销</button><button id=\"redo\">重做</button><button class=\"link\" id=\"reset\">恢复选中项</button></div>\n<div class=\"row\" style=\"margin:12px 0 6px\"><small id=\"state\"></small><small>下载 HTML</small></div>\n<div class=\"row\"><button id=\"save\" class=\"primary\">保存副本</button><button id=\"demo\">导出演示版</button></div>\n<div id=\"tip\"></div></div>";
 const $=s=>root.querySelector(s),box=$('#box'),panel=$('#panel'),bar=$('#bar'),mark=$('#mark');
 let chosen=null,loc=null,active=false,drag=null,hover=null,undone=[],redo=[],last='',when=0,saved=JSON.stringify(api.data);
 const say=m=>{$('#tip').textContent=m};
 const count=()=>Object.keys(api.data).length;
 const copy=v=>JSON.parse(JSON.stringify(v));
 const cur=()=>loc&&api.data[api.key(loc)];
 function status(){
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
  if(!p.x&&!p.y&&!p.font&&!p.bg&&!p.color&&!p.ph&&!Object.keys(p.text||{}).length)delete next[id];else next[id]=p;
  record(next,tag?tag+id:'');
 }
 function show(el,node){
   if(!node||!node.isConnected||!active){el.hidden=true;return}
   const r=node.getBoundingClientRect();el.hidden=false;Object.assign(el.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
 }
 function draw(){show(box,chosen);show(mark,hover!==chosen?hover:null)}
 function xy(p){$('#x').value=p.x||0;$('#y').value=p.y||0}
 function select(node){
   chosen=node;hover=null;last='';loc=node?api.addr(node):null;
   $('#props').hidden=!node;$('#welcome').hidden=!!node;
   draw();
   if(!node)return;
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
    const a=api.addr(e),id=api.key(a);
    const change=(v,field)=>{let obj={...api.data,[id]:{...api.data[id],loc:a,...v}};let p=obj[id];if(!Object.keys(p.text||{}).length&&!p.font&&!p.x&&!p.y&&!p.color&&!p.bg&&!p.ph)delete obj[id];record(obj,id+field)};
    if(e.hasAttribute('placeholder')){
     let original=api.data[id]?.ph?.from??e.getAttribute('placeholder');
     add('输入提示',e.getAttribute('placeholder'),v=>change({ph:v===original?null:{from:original,to:v}},'ph'))
    }
    api.textNodes(e).forEach((t,i)=>{
     if(num>=6)return;
     const from=api.data[id]?.text?.[i]?.from??t.data;
     add(num?'文字 '+(num+1):'文字',t.data.trim(),v=>{
      const text={...api.data[id]?.text};
      if(v===from.trim()||!v.trim())delete text[i];else text[i]={from,to:from.replace(from.trim(),()=>v)};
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
  to.push(api.data);api.set(from.pop());select(chosen?.isConnected?chosen:null);status();last=''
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
  const obj={...api.data};delete obj[api.key(loc)];
  if(chosen.querySelectorAll('*').length<15)for(const [id,r] of api.cache)if(chosen.contains(r.node))delete obj[id];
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
   if(ctrl&&(k==='z'||k==='y')){stop(e);historyDo(k==='z'&&!e.shiftKey);return}
   const a={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}[k];
   if(chosen&&a){stop(e);let v=e.shiftKey?10:1,p=cur()||{};move((p.x||0)+a[0]*v,(p.y||0)+a[1]*v,'move')}
 },true);
 root.addEventListener('keydown',e=>e.stopPropagation());
 window.addEventListener('scroll',draw,true);window.addEventListener('resize',draw);
 window.addEventListener('beforeunload',e=>{if(JSON.stringify(api.data)!==saved){e.preventDefault();e.returnValue=''}});
 mode(false);
}
