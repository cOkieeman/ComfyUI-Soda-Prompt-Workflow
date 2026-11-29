// Stateless dashboard: commands target the existing serialized widgets.
export function dashboardRows(s) {
    if (!s) return [];
    const button=(label,action,selected,disabled=false)=>({label,action,selected,disabled});
    const toggle=(label,key,value,disabled=false,reason='')=>({label,detail:reason|| (value?'已开启':'已关闭'),buttons:[button('关闭',`${key}:off`,!value,disabled),button('开启',`${key}:on`,value,disabled)]});
    return [
        {label:'生成模式',detail:'文生图与图生图互斥',buttons:[button('文生图','mode:txt',!s.img),button('图生图','mode:img',s.img)]},
        {label:'采样预设',detail:s.img?'图生图：本行不参与，保留文生图选择':s.fix?'Fix：作者修正配置':s.spectrum?'Spectrum：近似加速，有画质取舍':'原始：不修正、不加速',buttons:[button('原始','preset:original',!s.fixRequested&&!s.spectrumRequested,s.img),button('Fix','preset:fix',s.fixRequested,s.img),button('Spectrum','preset:spectrum',s.spectrumRequested,s.img)]},
        {label:'提示词来源',detail:s.manual?'人工定稿优先；正文仍在原编辑框':s.pe?'PE 自动扩写':'使用原始描述，不代表关闭提示词',buttons:[button('原文','prompt:original',!s.manual&&!s.peRequested),button('PE 扩写','prompt:pe',!s.manual&&s.peRequested),button('人工定稿','prompt:manual',s.manual)]},
        toggle('二次放大细化','refine',s.refine,false,s.refine?'开启：额外一轮采样':'关闭：不跑第二轮采样'),
        toggle('图生图轮廓','contour',s.contourRequested,!s.img,s.img?(s.contour?'已开启：首轮轮廓约束':'已关闭'):`仅图生图可用；已记住：${s.contourRequested?'开':'关'}`),
        {label:'图生图尺寸',detail:s.img?(s.crop?'中心裁切：可能裁掉边缘':'保留原图比例，适配目标范围'):'仅图生图可用；文生图使用所选画布',buttons:[button('保留比例','crop:off',!s.cropRequested,!s.img),button('中心裁切','crop:on',s.cropRequested,!s.img)]},
        toggle('Texture Fix VAE','texture',s.texture,false,'独立功能，只用于最终解码'),
        toggle('亮度 / 对比度','color',s.color,false,s.color?'开启：使用原亮度与对比度参数':'关闭：不做轻调色'),
    ];
}

export function dashboardCommand(action,s,presetId=112) {
    if (!s) return [];
    const write=(id,value,name='value')=>({id,name,value});
    const [key,value]=action.split(':');
    if(key==='mode')return value==='txt'||value==='img'?[write(4,value==='img')]:[];
    if(key==='preset') {
        if(s.img)return [];
        const choices={original:'原始采样',fix:'Fix 修正',spectrum:'Spectrum 加速'};
        return choices[value]?[write(presetId,choices[value],'preset')]:[];
    }
    if(key==='prompt') {
        if(!['original','pe','manual'].includes(value))return [];
        return [write(2003,value==='manual'),write(10,value==='pe')];
    }
    const ids={refine:12,contour:4002,crop:3003,texture:1005,color:5009};
    if(!ids[key]||!['off','on'].includes(value)||(['contour','crop'].includes(key)&&!s.img))return [];
    return [write(ids[key],value==='on')];
}
