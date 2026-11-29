import { app } from "../../scripts/app.js";

// A local, frontend-only guide: navigation never changes node modes or queues work.
app.registerExtension({
    name: "Soda.WorkflowGuide",
    registerCustomNodes() {
        class WorkflowGuide extends LiteGraph.LGraphNode {
            constructor() {
                super();
                this.title = "使用导航";
                this.isVirtualNode = true;
                this.serialize_widgets = false;
                this.properties = { sections: [] };
                this.color = "#344e55";
                this.bgcolor = "#1c2b30";
                this.panel = document.createElement("div");
                this.panel.dataset.sodaWorkflowGuide = "true";
                this.panel.style.cssText = "height:100%;box-sizing:border-box;overflow:auto;padding:18px 20px;background:#18262c;color:#dce6e9;font:16px/1.65 system-ui,sans-serif;border-radius:8px;";
                this.addDOMWidget("guide", "div", this.panel, {
                    serialize: false,
                    getMinHeight: () => 430,
                });
                this.size = [560, 480];
            }

            onConfigure() {
                this.renderGuide();
            }

            onAdded() {
                this.renderGuide();
            }

            onRemoved() {
                this.returnButton?.remove();
            }

            jumpTo(id, zoom = 0.9) {
                const canvas = app.canvas;
                const root = this.graph;
                if (!root || !canvas?.graph || (canvas.graph.rootGraph || canvas.graph) !== root) return;
                const path = Array.isArray(id) ? id : [id];
                const route = [];
                let graph = root;
                for (const wrapperId of path.slice(0, -1)) {
                    const wrapper = graph.getNodeById(wrapperId);
                    if (!wrapper?.subgraph) return;
                    route.push(wrapper);
                    graph = wrapper.subgraph;
                }
                const target = graph.getNodeById(path.at(-1));
                if (!target) return;
                if (canvas.graph !== root) canvas.setGraph(root);
                for (const wrapper of route) canvas.openSubgraph(wrapper.subgraph, wrapper);
                if (canvas.graph !== graph) return;
                if (target.flags?.collapsed) target.flags.collapsed = false;
                // The canvas extends behind ComfyUI's sidebars. Frame inside the
                // visible panel, expressed in canvas-local CSS pixels (not DPR pixels).
                const surface = canvas.canvas.getBoundingClientRect();
                const panel = document.querySelector("#graph-canvas-panel")?.getBoundingClientRect() || surface;
                const left = Math.max(surface.left, panel.left) - surface.left + 32;
                const top = Math.max(surface.top, panel.top) - surface.top + 32;
                const right = Math.min(surface.right, panel.right) - surface.left - 32;
                const bottom = Math.min(surface.bottom, panel.bottom) - surface.top - 64;
                const viewport = [left, top, right - left, bottom - top];
                if (viewport[2] <= 0 || viewport[3] <= 0) return;
                const titleHeight = LiteGraph.NODE_TITLE_HEIGHT || 30;
                const bounds = [target.pos[0], target.pos[1] - titleHeight,
                    target.size[0], target.size[1] + titleHeight];
                // Very tall gallery/region nodes lose their DOM controls at tiny
                // zoom levels. Keep their top editable area readable instead.
                canvas.ds.scale = Math.min(zoom, viewport[2] / bounds[2],
                    Math.max(0.65, viewport[3] / bounds[3]));
                bounds[3] = Math.min(bounds[3], viewport[3] / canvas.ds.scale);
                canvas.ds.fitToBounds(bounds, { zoom: 0, viewport });
                canvas.selectNode(target);
                canvas.setDirty(true, true);
                if (target === this) {
                    this.returnButton?.remove();
                    this.returnButton = null;
                } else if (!this.returnButton) {
                    const back = document.createElement("button");
                    back.type = "button";
                    back.textContent = "← 返回使用导航";
                    back.style.cssText = "position:fixed;right:24px;bottom:90px;z-index:9999;padding:10px 18px;border:1px solid #6f9998;border-radius:8px;background:#203b40;color:#e1f5ef;font:15px system-ui;cursor:pointer;box-shadow:0 3px 16px #0006;";
                    back.onclick = () => this.jumpTo(this.id, 0.85);
                    document.body.append(back);
                    this.returnButton = back;
                }
            }

            renderGuide() {
                this.panel.replaceChildren();
                const heading = document.createElement("div");
                heading.textContent = this.properties.heading || "SODA / ANIMA";
                heading.style.cssText = "font-size:12px;letter-spacing:3px;color:#88b3ad;margin-bottom:6px;";
                const title = document.createElement("strong");
                title.textContent = "三模式 · 使用导航";
                title.style.cssText = "display:block;font-size:25px;letter-spacing:1px;color:#f0f5f3;";
                const intro = document.createElement("p");
                intro.textContent = "点箭头定位，可直接进入子图；不会切换生成模式。右下角可返回主导航。";
                intro.style.cssText = "margin:8px 0 18px;color:#9cb1ba;font-size:14px;";
                this.panel.append(heading, title, intro);
                for (const [index, section] of (this.properties.sections || []).entries()) {
                    const card = document.createElement("section");
                    card.style.cssText = "margin:0 0 10px;padding:13px 14px;background:#22333b;border:1px solid #354952;border-radius:8px;";
                    const row = document.createElement("div");
                    row.style.cssText = "display:flex;align-items:center;gap:10px;";
                    const label = document.createElement("strong");
                    label.textContent = `${String(index + 1).padStart(2, "0")}  ${section.title}`;
                    label.style.cssText = "flex:1;color:#ecf3f2;font-size:17px;";
                    const jump = document.createElement("button");
                    jump.type = "button";
                    jump.textContent = "定位 ↗";
                    jump.setAttribute("aria-label", `定位：${section.title}`);
                    jump.style.cssText = "padding:5px 10px;background:#36595e;color:#d9f2ee;border:1px solid #5d8387;border-radius:6px;font:14px system-ui;cursor:pointer;white-space:nowrap;";
                    jump.onclick = () => this.jumpTo(section.target, section.zoom || 0.9);
                    row.append(label, jump);
                    const body = document.createElement("p");
                    body.textContent = section.body;
                    body.style.cssText = "margin:7px 0 0;font-size:15px;line-height:1.65;color:#bdcdd3;white-space:pre-line;";
                    card.append(row, body);
                    if (section.shortcuts?.length) {
                        const shortcuts = document.createElement("div");
                        shortcuts.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;";
                        for (const item of section.shortcuts) {
                            const link = document.createElement("button");
                            link.type = "button";
                            link.textContent = item.label;
                            link.setAttribute("aria-label", `定位：${section.title} / ${item.label}`);
                            link.style.cssText = "padding:3px 8px;border:1px solid #526873;border-radius:5px;background:#293f49;color:#cfdee2;font:13px system-ui;cursor:pointer;";
                            link.onclick = () => this.jumpTo(item.target, item.zoom || 0.9);
                            shortcuts.append(link);
                        }
                        card.append(shortcuts);
                    }
                    if (section.detail) {
                        const details = document.createElement("details");
                        details.style.cssText = "margin-top:8px;color:#a9bdc5;font-size:14px;";
                        const summary = document.createElement("summary");
                        summary.textContent = "展开设置说明";
                        summary.style.cursor = "pointer";
                        const text = document.createElement("p");
                        text.textContent = section.detail;
                        text.style.cssText = "white-space:pre-line;margin:6px 0;";
                        details.append(summary, text);
                        card.append(details);
                    }
                    this.panel.append(card);
                }
            }
        }
        LiteGraph.registerNodeType("SodaWorkflowGuide", WorkflowGuide);
        WorkflowGuide.category = "Soda/显示";
    },
});
