import { app } from '../../scripts/app.js';

// Explicitly opted-in Soda standalone workflows only. Display feedback is not
// execution progress. Never change a control source, node mode, link or queue.
let speReady=false;
function speNodes(root) {
    const result=[],visited=new Set();
    function visit(graph) {
        if (!graph || visited.has(graph)) return;
        visited.add(graph);result.push(...(graph._nodes || []));
        for (const child of graph.subgraphs?.values?.() || []) visit(child);
    }
    visit(root);return result;
}
function speState(root,nodes) {
    const config=root?.extra?.sodaSpeFeedback;
    if (config?.version!==1 || !['txt','img'].includes(config.mode)) return null;
    const find=id=>{const matches=nodes.filter(n=>String(n.id)===String(id));return matches.length===1?matches[0]:null;};
    const read=id=>{
        const n=find(id),w=n?.widgets?.find(w=>w.name==='value') || n?.widgets?.[0];
        return n?.type==='PrimitiveBoolean' && n.mode===0 && !n.inputs?.some(i=>i.link!=null) && typeof w?.value==='boolean'?w.value:null;
    };
    const requested=read(config.requestId),contour=config.mode==='img'?read(config.contourId):false;
    const patch=find(config.patchId);
    const known=requested!==null && contour!==null && patch?.type==='SpectrumQwenImage21' && patch.mode===0;
    const effective=known && requested && !contour,blocked=known && requested && contour;
    return {known,requested,contour,effective,blocked};
}
function speVisual(role,state) {
    if (!state.known) return {active:null,title:'SPE · 状态未就绪',label:'状态未就绪：请检查控制节点',hint:'这里只显示当前选择，不代表执行进度。',color:'#795522',bgcolor:'#493b27',accent:'#e8ba67'};
    if (role==='contour') return {active:state.contour,title:state.contour?'轮廓约束 · 已开启':'轮廓约束 · 已关闭',label:state.contour?'● 使用轮廓约束 · SPE 自动旁路':'○ 轮廓关闭 · 可以启用 SPE',hint:'不会自动改变 SPE 开关的请求值。',color:state.contour?'#285577':'#414952',bgcolor:state.contour?'#1c3f59':'#272e35',accent:state.contour?'#8acdf3':'#b9c2cc'};
    const label=state.effective?'● SPE 生效 · 下一次运行使用加速':state.blocked?'! SPE 被轮廓约束旁路':state.contour?'○ SPE 已关闭 · 当前使用轮廓约束':'○ SPE 已关闭 · 当前使用普通采样';
    const title=state.effective?'SPE / Spectrum · 生效':state.blocked?'SPE / Spectrum · 被轮廓旁路':'SPE / Spectrum · 关闭';
    return {active:state.effective,title,label,hint:state.blocked?'要使用 SPE，请先关闭轮廓约束。':'显示当前选择；点击不会启动生图。',color:state.effective?'#28624b':state.blocked?'#795522':'#414952',bgcolor:state.effective?'#1e4435':state.blocked?'#493b27':'#272e35',accent:state.effective?'#8be0b5':state.blocked?'#e8ba67':'#b9c2cc'};
}
function refreshSpeFeedback() {
    if(!speReady)return;
    const root=app.graph,config=root?.extra?.sodaSpeFeedback;
    if (config?.version!==1) return;
    const nodes=speNodes(root),state=speState(root,nodes);
    if (!state) return;
    let changed=false;
    for (const n of nodes) {
        const role=n.properties?.sodaSpeFeedback?.role;
        if (!role) continue;
        if (role==='host') {
            // This is a disabled, externally linked display widget, not the
            // Boolean source. Fix its misleading serialized placeholder only.
            const name='BOOLEAN [600:0]',input=n.inputs?.find(i=>i.name===name),w=n.widgets?.find(w=>w.name===name);
            if (state.known && input?.link!=null && w && w.value!==state.effective) {w.value=state.effective;changed=true;}
            if(w){w.options??={};w.options.label_on='生效';w.options.label_off='不生效';}
            continue;
        }
        const visual=speVisual(role,state);
        if(role==='patch' && state.known && !state.effective){visual.color='#414952';visual.bgcolor='#272e35';visual.accent='#b9c2cc';}
        const title=role==='patch'?`【${state.known?(state.effective?'SPE 生效':state.blocked?'轮廓旁路':'未选中'):'状态未就绪'}】Spectrum 加速`:role==='router'?`SPE 路由 · ${state.known?(state.effective?'加速':state.contour?'轮廓约束':'普通计算'):'待检查'}`:visual.title;
        if (n.title!==title || n.color!==visual.color || n.bgcolor!==visual.bgcolor || n.__sodaSpeState?.label!==visual.label) changed=true;
        n.title=title;n.color=visual.color;n.bgcolor=visual.bgcolor;
        n.__sodaSpeState={...state,...visual};
        if (role==='request' || role==='contour') {
            const w=n.widgets?.find(w=>w.name==='value') || n.widgets?.[0];
            if(w){w.options??={};w.options.label_on=role==='request'?'开启（请求）':'开启';w.options.label_off='关闭';}
        }
    }
    if(changed)app.canvas?.setDirty(true,true);
}

app.registerExtension({
    name:'Soda.QwenStandalone.SpeFeedback',
    nodeCreated(node) {
        const old=node.onDrawForeground;
        node.onDrawForeground=function(ctx,...args) {
            const result=old?.call(this,ctx,...args);
            if(!speReady || !this.properties?.sodaSpeFeedback?.role)return result;
            if(app.graph?.extra?.sodaSpeFeedback?.version!==1 || this.flags?.collapsed)return result;
            const role=this.properties?.sodaSpeFeedback?.role,d=this.__sodaSpeState;
            if(!d || role==='host')return result;
            ctx.save();
            if(role==='patch' && d.active===false){ctx.fillStyle='rgba(15,17,22,0.36)';ctx.fillRect(0,0,this.size[0],this.size[1]);}
            const controls=role==='request'||role==='contour',y=controls?65:this.size[1]-30;
            ctx.fillStyle=d.color;ctx.fillRect(8,y,this.size[0]-16,29);
            ctx.font='bold 16px sans-serif';ctx.fillStyle=d.accent;ctx.fillText(d.label,16,y+21);
            if(controls){ctx.font='14px sans-serif';ctx.fillStyle='#c1cbd4';ctx.fillText(d.hint,16,y+51);}
            ctx.restore();return result;
        };
    },
    setup(){setInterval(refreshSpeFeedback,150);},
    afterConfigureGraph(){speReady=true;refreshSpeFeedback();},
});
