// Pure state calculation. No mode, link, widget or model mutations.
export function presetRequests(preset) {
    if (!['原始采样', 'Fix 修正', 'Spectrum 加速'].includes(preset)) return null;
    return {preset, fixRequested:preset==='Fix 修正', spectrumRequested:preset==='Spectrum 加速'};
}

export function deriveState(v) {
    const fix = v.fixRequested && !v.img;
    return {
        ...v, fix, txt: !v.img, normal: !fix,
        spectrum: v.spectrumRequested && !v.img && !fix,
        contour: v.img && v.contourRequested,
        crop: v.img && v.cropRequested,
        fit: v.img && !v.cropRequested,
        pe: v.peRequested && !v.manual,
        common: true,
    };
}

export function describe(role, s) {
    if (!s) return {active: null, label: '状态未就绪'};
    if (role === 'mode') return {active: true, label: s.img ? '当前：图生图' : '当前：文生图'};
    if (role === 'preset') return {active: !s.img, label: s.img ? '图生图：预设不参与，保持原始路径' : `当前预设：${s.preset || '原始采样'}`};
    if (role === 'fix') return {active: s.fix, label: s.img ? '未选中：图生图排除 Fix' : s.fix ? '已选中：Fix' : '未选中：Fix 关闭'};
    if (role === 'spectrum') return {active: s.spectrum, label: s.img ? '未选中：仅普通文生图' : s.fix ? '未选中：Fix 排除加速' : s.spectrum ? '已选中：近似加速' : '未选中：加速关闭'};
    if (role === 'pe') return {active: s.pe, label: s.manual ? '未选中：人工定稿优先' : s.pe ? '已选中：自动扩写' : '未选中：扩写关闭'};
    const labels = {img:'图生图',txt:'文生图',normal:'常规采样',refine:'二次细化',texture:'Texture VAE',contour:'轮廓约束',crop:'中心裁切',fit:'保留比例',manual:'人工定稿',color:'轻调色'};
    if (role === 'common') return {active:true,label:'共用：保持可用'};
    return {active: !!s[role], label: `${s[role] ? '已选中' : '未选中'}：${labels[role] || role}`};
}

export function statusRows(s) {
    if (!s) return [['状态未就绪', '请加载配套工作流并保留控制节点', false]];
    return [
        ['文生图', s.txt ? '当前模式' : '未选中', s.txt],
        ['图生图', s.img ? '当前模式：底图 + 重绘' : '未选中：底图不参与生成', s.img],
        ['Fix 修正', describe('fix', s).label, s.fix],
        ['Spectrum', describe('spectrum', s).label, s.spectrum],
        ['提示词', s.manual ? '人工定稿' : s.pe ? 'PE 自动扩写' : '原始描述', true],
        ['二次细化', s.refine ? '开启：额外一轮采样' : '关闭：不跑第二轮采样', s.refine],
        ['轮廓约束', s.contour ? '开启：首轮图生图' : '关闭 / 当前模式不适用', s.contour],
        ['Texture VAE / 调色', `${s.texture ? '开' : '关'} / ${s.color ? '开' : '关'}`, s.texture || s.color],
    ];
}
