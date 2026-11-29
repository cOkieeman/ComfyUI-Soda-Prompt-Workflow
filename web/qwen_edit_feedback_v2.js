import { app } from '../../scripts/app.js';

// Opt-in display only. Never change node modes, values, links or queue state.
let ready=false;
const labels=['单图编辑','参考图编辑','单图局部','参考图局部','BFS 换头','PoseStudio 姿态'];
function refreshEditFeedback(){
    if(!ready)return;
    const g=app.graph,c=g?.extra?.sodaEditFeedback;
    if(c?.version!==1)return;
    const nodes=g._nodes||[],find=id=>{const a=nodes.filter(n=>String(n.id)===String(id));return a.length===1?a[0]:null;};
    const modeNode=find(c.modeId),w=modeNode?.widgets?.find(w=>w.name==='value')||modeNode?.widgets?.[0],m=w?.value;
    if(modeNode?.type!=='PrimitiveInt'||modeNode.mode!==0||modeNode.inputs?.some(i=>i.link!=null)||!Number.isInteger(m)||m<0||m>5)return;
    let dirty=false;
    for(const n of nodes){
        const p=n.properties?.sodaEditFeedback;if(!p)continue;
        let active=p.modes.includes(m);
        if(p.requiresBoolean){const dependency=find(p.requiresBoolean),dw=dependency?.widgets?.find(w=>w.name==='value')||dependency?.widgets?.[0];active=active&&dw?.value===true;}
        let suffix=active?'使用中':'本模式不用';
        if(String(n.id)===String(c.modeId))suffix=`${m} · ${labels[m]}`;
        let enabled=active;
        if(n.type==='PrimitiveBoolean'&&active){const v=n.widgets?.find(w=>w.name==='value')||n.widgets?.[0];if(typeof v?.value==='boolean'){suffix=v.value?'开启':'关闭';enabled=v.value;v.options??={};v.options.label_on='开启';v.options.label_off='关闭';}}
        if(active&&p.modeLabels?.[m])suffix=p.modeLabels[m];
        const title=`${p.label} · ${suffix}`,color=!enabled?'#444b54':'#365b70',bgcolor=!enabled?'#292e35':'#203e4c';
        if(n.title!==title||n.color!==color||n.bgcolor!==bgcolor)dirty=true;
        n.title=title;n.color=color;n.bgcolor=bgcolor;
    }
    // Native subgraph widgets with an external wire are disabled placeholders.
    // Show their real upstream value, not the serializer's default false/0.
    for(const host of nodes.filter(n=>(c.hostIds||[]).some(id=>String(n.id)===String(id))))for(const i of host.inputs||[]){
        if(i.link==null)continue;const match=i.name.match(/\[(\d+):(\d+)\]/),hw=host.widgets?.find(w=>w.name===i.name);if(!match||!hw)continue;
        const id=Number(match[1]),up=find(id);let value;
        if(up?.type?.startsWith('Primitive')&&!up.inputs?.some(i=>i.link!=null))value=(up.widgets?.find(w=>w.name==='value')||up.widgets?.[0])?.value;
        else if(id===9001)value=[1,3,4].includes(m);else if(id===9002)value=[2,3].includes(m);else if(id===9003)value=m===4;else if(id===9004)value=m===5;
        if(['number','boolean','string'].includes(typeof value)&&hw.value!==value){hw.value=value;dirty=true;}
    }
    if(dirty)app.canvas?.setDirty(true,true);
}
app.registerExtension({name:'Soda.QwenEdit.ModeFeedback',setup(){setInterval(refreshEditFeedback,150);},afterConfigureGraph(){ready=true;refreshEditFeedback();}});
