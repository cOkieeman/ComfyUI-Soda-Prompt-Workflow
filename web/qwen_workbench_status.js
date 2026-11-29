import { app } from '../../scripts/app.js';
import { deriveState, describe, statusRows, presetRequests } from './qwen_route_state.mjs';
import { dashboardRows, dashboardCommand } from './qwen_dashboard.mjs';

// Opt-in status rendering; v4 additionally offers explicit user-click controls.
// Only clicks edit existing widgets. Never changes modes/links or queues a prompt.
let current = null;
function nodesIn(root) {
    return [root, ...(root?.subgraphs?.values?.() || [])].flatMap(g => g?._nodes || []);
}
function readState(root, nodes) {
    if (root?.extra?.qwenVisual?.version !== 1) return null;
    const byId = new Map(nodes.map(n => [String(n.id), n]));
    const controls = {img:4,fixRequested:11,spectrumRequested:110,peRequested:10,refine:12,texture:1005,manual:2003,cropRequested:3003,contourRequested:4002,color:5009};
    const v = {};
    const presetId = root.extra.qwenVisual.presetNode;
    if (presetId != null) {
        delete controls.fixRequested;
        delete controls.spectrumRequested;
        const n = byId.get(String(presetId));
        const w = n?.widgets?.find(w => w.name === 'preset');
        const requests = presetRequests(w?.value);
        if (n?.type !== 'SodaQwenSamplingPreset' || n.mode !== 0 || n.inputs?.some(i=>i.link!=null) || !requests) {
            document.documentElement.dataset.qwenRouteDiagnostic='preset unavailable: restart ComfyUI and refresh browser';
            return null;
        }
        Object.assign(v, requests);
    }
    for (const [key,id] of Object.entries(controls)) {
        const n = byId.get(String(id));
        const w = n?.widgets?.find(w => w.name === 'value') || n?.widgets?.[0];
        if (n?.type !== 'PrimitiveBoolean' || typeof w?.value !== 'boolean' || n.mode !== 0 || n.inputs?.some(i => i.link != null)) {
            const reason=JSON.stringify({id,type:n?.type,mode:n?.mode,value:w?.value,nodeCount:nodes.length});
            document.documentElement.dataset.qwenRouteDiagnostic=reason;
            if(readState.warning!==reason){console.warn('[QwenRouteStatus] control unavailable',reason);readState.warning=reason;}
            return null;
        }
        v[key] = w.value;
    }
    document.documentElement.dataset.qwenRouteDiagnostic='ready';
    return deriveState(v);
}
function refresh() {
    const nodes = nodesIn(app.graph);
    if (app.graph?.extra?.qwenVisual?.version !== 1) {current=null; return;}
    current = readState(app.graph, nodes);
    let changed = false;
    for (const n of nodes) {
        const meta = n.properties?.qwenVisual;
        if (!meta?.role) continue;
        let d = describe(meta.role, current);
        if (n.mode !== 0) d = {active:null,label:'手动禁用：请恢复 Always 后查看路由'};
        const title = `【${d.label}】${meta.title}`;
        const color = d.active === false ? '#33363d' : d.active === null ? '#765724' : meta.color;
        const bgcolor = d.active === false ? '#202228' : d.active === null ? '#473a24' : meta.bgcolor;
        if (n.title !== title || n.color !== color || n.bgcolor !== bgcolor) {
            n.title=title; n.color=color; n.bgcolor=bgcolor; changed=true;
        }
        n.__qwenRoute = d;
    }
    const signature = JSON.stringify(current);
    if (refresh.last !== signature) {refresh.last=signature;changed=true;}
    if (changed) app.canvas?.setDirty(true,true);
}

function applyDashboardAction(action) {
    const root=app.graph;
    if(root?.extra?.qwenVisual?.dashboard!==true || root.extra.qwenVisual.presetNode==null)return false;
    const nodes=nodesIn(root), state=readState(root,nodes);
    const commands=dashboardCommand(action,state,root.extra.qwenVisual.presetNode);
    if(!commands.length)return false;
    const targets=commands.map(c=>{
        const node=nodes.find(n=>String(n.id)===String(c.id));
        const widget=node?.widgets?.find(w=>w.name===c.name);
        if(!widget || node.mode!==0 || node.inputs?.some(i=>i.link!=null) || typeof widget.value!==typeof c.value)throw new Error('控制节点不可写：'+c.id);
        return {...c,node,widget,previous:widget.value};
    });
    if(targets.every(t=>t.previous===t.value))return true;
    root.beforeChange?.();
    try {
        // Assign all source values before callbacks, so prompt choices are atomic.
        for(const t of targets)t.widget.value=t.value;
        for(const t of targets) {
            t.widget.callback?.call(t.widget,t.value,app.canvas,t.node);
            t.node.onWidgetChanged?.(t.name,t.value,t.previous,t.widget);
        }
    } catch(error) {
        for(const t of targets)t.widget.value=t.previous;
        throw error;
    } finally {root.afterChange?.();}
    refresh();app.canvas?.setDirty(true,true);
    return true;
}

function drawDashboard(node,ctx) {
    const width=node.size[0];
    node.__dashboardButtons=[];
    ctx.save();ctx.font='bold 24px sans-serif';ctx.fillStyle='#f1e7cd';
    ctx.fillText('总控制面板 · 直接点击右侧按钮',22,36);
    ctx.font='16px sans-serif';ctx.fillStyle='#aeb9c6';
    ctx.fillText('亮色 = 当前选择　灰色 = 关闭 / 不适用　更改会写回原节点并随工作流保存',22,62);
    if(!current){ctx.fillStyle='#e6bd70';ctx.fillText('控件未就绪：请确认配套节点已加载，再刷新页面。',22,112);ctx.restore();return;}
    let y=82;
    for(const row of dashboardRows(current)) {
        ctx.fillStyle='#26323e';ctx.fillRect(12,y,width-24,62);
        ctx.font='bold 20px sans-serif';ctx.fillStyle='#e5edf3';ctx.fillText(row.label,24,y+24);
        ctx.font='16px sans-serif';ctx.fillStyle='#a2afbf';
        let detail=row.detail;
        while(ctx.measureText(detail).width>365&&detail.length>1)detail=detail.slice(0,-2)+'…';
        ctx.fillText(detail,24,y+49);
        const start=408,gap=10,bw=(width-start-24-gap*(row.buttons.length-1))/row.buttons.length;
        row.buttons.forEach((b,i)=>{
            const x=start+i*(bw+gap),by=y+9,h=43;
            const off=b.action.endsWith(':off');
            ctx.fillStyle=b.disabled?'#303741':b.selected?(off?'#46525f':'#347a60'):'#3c4b5a';
            ctx.beginPath();ctx.roundRect(x,by,bw,h,7);ctx.fill();
            if(b.selected){ctx.strokeStyle=b.disabled||off?'#8f9dab':'#8be0b5';ctx.lineWidth=2;ctx.stroke();}
            ctx.font='bold 20px sans-serif';ctx.fillStyle=b.disabled?'#8591a0':b.selected?'#effff5':'#c0ccda';
            const label=(b.selected?(off?'○ ':'● '):'')+b.label;
            ctx.fillText(label,x+(bw-ctx.measureText(label).width)/2,by+29);
            node.__dashboardButtons.push({...b,x,y:by,width:bw,height:h});
        });
        y+=68;
    }
    ctx.font='16px sans-serif';ctx.fillStyle=node.__dashboardError?'#f3b46f':'#acb9c8';
    ctx.fillText(node.__dashboardError || '共享模型 / LoRA / 提示词保留；本面板不会启动生成。保存工作流可保留选择。',22,652);
    ctx.restore();
}

app.registerExtension({
    name:'Soda.QwenWorkbench.RouteStatus',
    registerCustomNodes() {
        class RouteStatus extends LiteGraph.LGraphNode {
            constructor() {
                super();
                this.title='实时路由状态｜随原开关变化';
                this.size=[1035,400];
                this.isVirtualNode=true;
                this.serialize_widgets=false;
            }
            onDrawForeground(ctx) {
                if (this.flags.collapsed) return;
                if(app.graph?.extra?.qwenVisual?.dashboard===true){drawDashboard(this,ctx);return;}
                ctx.save();
                ctx.font='bold 22px sans-serif';
                ctx.fillStyle='#f1e7cd';
                ctx.fillText('当前选择（不是执行进度）',20,35);
                let y=74;
                for (const [name,detail,on] of statusRows(current)) {
                    ctx.fillStyle=on?'#7fdbac':'#8992a3';
                    ctx.fillText(on?'● ON':'○ OFF',20,y);
                    ctx.font='20px sans-serif';
                    ctx.fillText(name,125,y);
                    ctx.fillStyle=on?'#e5f5eb':'#a4aab5';
                    ctx.fillText(detail,335,y);
                    y+=35;
                }
                ctx.font='17px sans-serif';ctx.fillStyle='#b8bfcb';
                ctx.fillText('灰暗 + 未选中 = 当前路径不使用；共用模型 / LoRA / 描述始终保留。',20,370);
                ctx.restore();
            }
            onMouseDown(event,pos) {
                if(app.graph?.extra?.qwenVisual?.dashboard!==true || this.flags.collapsed || event.button!==0)return false;
                const hit=this.__dashboardButtons?.find(b=>pos[0]>=b.x&&pos[0]<=b.x+b.width&&pos[1]>=b.y&&pos[1]<=b.y+b.height);
                if(!hit)return false;
                if(!hit.disabled){
                    try {this.__dashboardError='';applyDashboardAction(hit.action);}
                    catch(error){this.__dashboardError=String(error.message);console.warn('[QwenDashboard]',error);}
                    this.setDirtyCanvas?.(true,true);
                }
                return true;
            }
        }
        LiteGraph.registerNodeType('SodaQwenRouteStatus',RouteStatus);
        RouteStatus.category='Soda/显示';
    },
    nodeCreated(node) {
        const old=node.onDrawForeground;
        node.onDrawForeground=function(ctx,...args) {
            const result=old?.call(this,ctx,...args);
            if (app.graph?.extra?.qwenVisual?.version !== 1 || !this.properties?.qwenVisual?.role || this.flags.collapsed) return result;
            const d=this.__qwenRoute;
            if (!d) return result;
            ctx.save();
            if (d.active === false) {
                ctx.fillStyle='rgba(10,12,18,0.38)';
                ctx.fillRect(0,0,this.size[0],this.size[1]);
            }
            ctx.fillStyle=d.active===false?'#30343e':d.active===null?'#765724':'#245640';
            ctx.fillRect(0,this.size[1]-25,this.size[0],25);
            ctx.font='bold 15px sans-serif';ctx.fillStyle='#f0f3f8';
            ctx.fillText(d.label,10,this.size[1]-7);
            ctx.restore();return result;
        };
    },
    setup() { setInterval(refresh,200); },
    afterConfigureGraph() {refresh();},
});
