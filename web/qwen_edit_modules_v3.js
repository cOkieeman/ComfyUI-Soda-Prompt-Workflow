import { app } from '../../scripts/app.js';

// Frontend controls on the existing PrimitiveInt. No new backend node or state.
let ready=false;
const labels=['单图编辑','参考图编辑','单图局部','参考图局部','BFS 换头','PoseStudio 姿态'];
const installed=new WeakSet();
const backInstalled=new WeakSet();
const destinations=[3,4,2001,2001,4,4001];
const instructions=[
 {text:'① 加载原图 A → ② 在单图指令框里填写修改要求。下面的步骤按钮可直接定位。',steps:[['① 原图 A',1],['② 单图指令',3]]},
 {text:'① 原图 A 是要修改的图，B 是参考 → ② 在参考指令里说明怎么借用 B。',steps:[['① 原图 A',1],['② 参考图 B',2],['③ 参考指令',4]]},
 {text:'① 加载 A、填写单图指令 → ② 在 A 的遮罩编辑器画选区，或打开自动选区并填写目标。白色区域重绘。',steps:[['① 原图 A / 手动画选区',1],['② 单图指令',3],['③ 局部选区开关',2001]]},
 {text:'① 加载 A 和 B、填写参考指令 → ② 给 A 画选区，或打开自动选区并填写目标。只在选区内借用 B。',steps:[['① 原图 A / 手动画选区',1],['② 参考图 B',2],['③ 参考指令',4],['④ 局部选区开关',2001]]},
 {text:'① A 是保留身体/场景的原图，B 提供人物头部 → ② 在参考指令里说明替换要求。BFS LoRA 自动随模式启用。',steps:[['① 原图 A',1],['② 头部参考 B',2],['③ 换头指令',4]]},
 {text:'① B 提供人物参考 → ② 点击此节点底部「打开自由姿势编辑器」→ 编辑后「应用到节点」。A 只作尺寸恢复/对比。',steps:[['① 人物参考 B',2],['② 姿态编辑节点',4001],['③ 尺寸恢复开关',6005]]},
];
let guide,lastGuideKey='',lastGuideGraph,guideFolded=false;
function renderGuide(g,c,m){
 if(typeof document==='undefined')return;
 const container=document.querySelector('#graph-canvas-container')||document.querySelector('.graph-canvas-container');
 if(!container)return;
 if(!guide||guide.parentElement!==container){
  guide?.remove();guide=document.createElement('section');guide.setAttribute('aria-label','编辑操作指引');guide.setAttribute('role','region');
  guide.style.cssText='position:absolute;top:152px;right:18px;width:min(380px,calc(100% - 90px));z-index:40;background:#172934;color:#edf7fb;border:1px solid #528dab;border-left:4px solid #78c7ec;border-radius:8px;padding:12px;box-shadow:0 6px 22px #0008;font:13px/1.6 sans-serif;pointer-events:auto;';
  for(const event of ['pointerdown','mousedown','wheel','dblclick'])guide.addEventListener(event,e=>e.stopPropagation());
  container.append(guide);lastGuideKey='';
 }
 guide.hidden=false;const key=g.id+':'+m+':'+guideFolded;if(key===lastGuideKey&&lastGuideGraph===g)return;lastGuideKey=key;lastGuideGraph=g;
 guide.replaceChildren();
 const header=document.createElement('div');header.style.cssText='display:flex;gap:10px;align-items:center;';guide.append(header);
 const title=document.createElement('strong');title.textContent='当前：'+labels[m];title.style.cssText='font-size:16px;flex:1;color:#9bdcff';header.append(title);
 function button(parent,label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='border:1px solid #56819a;background:#244454;color:#f1f8fb;border-radius:5px;padding:5px 9px;font:inherit;cursor:pointer;';b.onclick=action;parent.append(b);return b;}
 button(header,guideFolded?'展开':'收起',()=>{guideFolded=!guideFolded;renderGuide(g,c,m);});
 if(!guideFolded){const text=document.createElement('p');text.textContent=instructions[m].text;text.style.margin='8px 0';guide.append(text);const links=document.createElement('div');links.style.cssText='display:flex;flex-wrap:wrap;gap:6px';guide.append(links);for(const [label,id]of instructions[m].steps)button(links,label,()=>jump(g,id));button(links,'← 返回模式选择',()=>jump(g,c.modeId));}
}
const valueWidget=n=>n?.widgets?.find(w=>w.name==='value')||n?.widgets?.[0];
function root(){return app.rootGraph||app.graph?.rootGraph||app.graph;}
function find(g,id){return (g?._nodes||[]).find(n=>String(n.id)===String(id));}
async function jump(g,id){
 const canvas=app.canvas;if(!canvas)return;
 let n=find(g,id),owner=g,host;
 if(!n)for(const h of g._nodes||[]){if(!h.subgraph)continue;const candidate=find(h.subgraph,id);if(candidate){n=candidate;owner=h.subgraph;host=h;break;}}
 if(!n)return;
 if(canvas.getCurrentGraph()!==owner){if(host)canvas.openSubgraph(owner,host);else canvas.setGraph(owner);await new Promise(resolve=>setTimeout(resolve,100));}
 if(canvas.getCurrentGraph()!==owner)return;
 if(canvas.ds)canvas.ds.scale=.8;
 canvas.centerOnNode(n);canvas.setDirty(true,true);
}
function update(){
 if(!ready)return;
 const g=root(),c=g?.extra?.sodaEditModules;if(c?.version!==1){if(guide)guide.hidden=true;return;}
 const n=find(g,c.modeId),w=valueWidget(n);
 if(n?.type!=='PrimitiveInt'||n.mode!==0||n.inputs?.some(i=>i.link!=null)||!Number.isInteger(w?.value)||w.value<0||w.value>5){if(guide)guide.hidden=true;return;}
 if(!installed.has(n)){
  installed.add(n);
  for(let m=0;m<6;m++){
   const button=n.addWidget('button',labels[m],'',()=>{
    if(root()!==g||g.extra?.sodaEditModules?.version!==1)return;
    g.beforeChange?.();w.value=m;w.callback?.(m,app.canvas,n);g.afterChange?.();guideFolded=false;update();void jump(g,destinations[m]);
   },{serialize:false});button.sodaMode=m;
  }
  n.addWidget('button','打开本模式操作 →','',()=>jump(g,destinations[w.value]),{serialize:false});
  n.setSize?.([Math.max(n.size[0],540),Math.max(n.size[1],350)]);
 }
 // A visible return action avoids searching for the module dock after a jump.
 const graphs=[g,...(g.subgraphs?.values?.()||[])];
 for(const h of g._nodes||[])if(h.subgraph&&!graphs.includes(h.subgraph))graphs.push(h.subgraph);
 for(const graph of graphs)for(const target of graph._nodes||[])if([3,4,2001,4001].includes(Number(target.id))&&!backInstalled.has(target)&&target.addWidget){
  backInstalled.add(target);target.addWidget('button','← 返回编辑模块开关','',()=>jump(g,c.modeId),{serialize:false});
 }
 n.title='编辑模块 · '+labels[w.value];n.color='#365b70';n.bgcolor='#203e4c';
 for(const b of n.widgets.filter(b=>Number.isInteger(b.sodaMode)))b.name=(b.sodaMode===w.value?'✓ 已选中  ':'选择  ')+labels[b.sodaMode];
 renderGuide(g,c,w.value);
 for(const spec of c.groups||[]){const group=(g._groups||[]).find(gr=>String(gr.id)===String(spec.id));if(!group)continue;const on=spec.modes.includes(w.value);group.title=spec.label+' · '+(on?'已选中':'未选中');group.color=on?'#336780':'#444b54';}
 // True toggle state remains on the original serialized Boolean, clearly labelled.
 for(const b of g._nodes||[])if(b.type==='PrimitiveBoolean'){
  const bw=valueWidget(b);if(!bw)continue;bw.options??={};bw.options.label_on='开启';bw.options.label_off='关闭';
  b.properties.sodaSwitchLabel??=b.title;b.title=b.properties.sodaSwitchLabel+' · '+(bw.value?'开启':'关闭');
  b.color=bw.value?'#3f6b56':'#444b54';b.bgcolor=bw.value?'#274b3a':'#292e35';
 }
 // Native linked widget placeholders mirror upstream values only, never change wires.
 for(const h of (g._nodes||[]).filter(n=>c.hostIds.some(id=>String(n.id)===String(id))))for(const i of h.inputs||[]){
  if(i.link==null)continue;const match=i.name.match(/\[(\d+):(\d+)\]/),hw=h.widgets?.find(w=>w.name===i.name);if(!match||!hw)continue;
  const id=Number(match[1]),up=find(g,id);let v;
  if(up?.type?.startsWith('Primitive'))v=valueWidget(up)?.value;
  else if(id===9001)v=[1,3,4].includes(w.value);else if(id===9002)v=[2,3].includes(w.value);else if(id===9003)v=w.value===4;else if(id===9004)v=w.value===5;
  if(['number','boolean','string'].includes(typeof v))hw.value=v;
 }
 app.canvas?.setDirty(true,true);
}
app.registerExtension({name:'Soda.QwenEdit.ModuleControlsV3',setup(){setInterval(update,200);},afterConfigureGraph(){ready=true;update();}});
