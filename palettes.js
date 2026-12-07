/* Presentation only. Saved palette is independent of filters, scores and language. */
(()=>{
  const storageKey='shorttrack_palette_v1';
  const palettes=[
    {id:'ice-trace',name:'Ice Trace',colors:['#DDEAE6','#20253D','#3451FF','#AAA8FF','#7DE2C3']},
    {id:'fresh-ice',name:'Fresh Ice',colors:['#F5F9FC','#25313C','#087EA4','#B8E4DA','#C5C3EC']},
    {id:'night-session',name:'Night Session',colors:['#171C22','#EDF2F5','#73E2C1','#B5ADFF','#80B4D4']},
    {id:'photo-finish',name:'Photo Finish',colors:['#FAFAF8','#191919','#C53046','#53758C','#DDE2E6']},
    {id:'christmas',name:'Christmas',ko:'\uD06C\uB9AC\uC2A4\uB9C8\uC2A4',colors:['#EEF6EB','#102F21','#BD002E','#146544','#FFCE62']}
  ];
  const valid=id=>palettes.some(p=>p.id===id);
  const en=()=>document.documentElement.lang==='en';
  const label=(ko,english)=>en()?english:ko;
  let saved=valid(document.documentElement.dataset.palette)?document.documentElement.dataset.palette:'ice-trace';
  let bridge;

  // Legacy modules use literal colors. Read the browser's parsed CSS rather than
  // rewriting sources or changing semantic medal/status or user-created card colors.
  function buildColorBridge(){
    const protectedSelectors=/gold|silver|bronze|danger|error|warn|invalid|correct|wrong|tier-row|tier-label|fan-card|card-preview|card-stat|rating|approved-stack/i;
    const activeSelector=/active|selected|primary|:checked|\[aria-pressed/i;
    function token(raw,property,selector){
      let r,g,b,alpha=1;
      if(raw.startsWith('#')){
        let hex=raw.slice(1);if(hex.length===3||hex.length===4)hex=[...hex].map(c=>c+c).join('');
        r=parseInt(hex.slice(0,2),16);g=parseInt(hex.slice(2,4),16);b=parseInt(hex.slice(4,6),16);if(hex.length===8)alpha=parseInt(hex.slice(6,8),16)/255;
      }else if(/^rgba?\(/i.test(raw)){
        const parts=raw.match(/[\d.]+/g)?.map(Number);if(!parts||parts.length<3)return raw;[r,g,b]=parts;if(parts.length>3)alpha=parts[3];
      }else if(raw.toLowerCase()==='white'){r=g=b=255;}else if(raw.toLowerCase()==='black'){r=g=b=0;}else return raw;
      if(alpha<0.5)return raw;
      const light=(r*.2126+g*.7152+b*.0722)/255;
      const chroma=Math.max(r,g,b)-Math.min(r,g,b);
      const blue=b>r*1.12&&b>g*.95&&chroma>45;
      const accent=blue||(g>r*1.2&&chroma>55);
      if(property==='color'){
        if(light>.85)return `var(--palette-${activeSelector.test(selector)?'on-accent':'on-strong'})`;
        if(accent&&light<.7)return 'var(--palette-link)';
        return `var(--palette-${light>.34?'muted':'ink'})`;
      }
      if(property.includes('border')||property==='outline-color')return `var(--palette-${accent&&light<.65?'accent':'border'})`;
      if(property.startsWith('background')){
        if(accent&&light<.72)return 'var(--palette-accent)';
        if(light<.28)return 'var(--palette-strong)';
        return `var(--palette-${light>.975?'surface':'soft'})`;
      }
      return raw;
    }
    function rulesText(rules){
      let result='';
      for(const rule of rules){
        if(rule.type===CSSRule.STYLE_RULE){
          if(protectedSelectors.test(rule.selectorText))continue;
          const declarations=[];
          for(const property of rule.style){
            if(!['color','background','background-color','border','border-color','border-top','border-bottom','border-left','border-right','border-top-color','border-bottom-color','border-left-color','border-right-color','outline-color'].includes(property))continue;
            const value=rule.style.getPropertyValue(property);
            if(/url\(|gradient\(|var\(/i.test(value))continue;
            const converted=value.replace(/#[\da-f]{3,8}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/gi,color=>token(color,property,rule.selectorText));
            if(converted!==value)declarations.push(`${property}:${converted}${rule.style.getPropertyPriority(property)?'!important':''}`);
          }
          if(declarations.length)result+=`${rule.selectorText}{${declarations.join(';')}}\n`;
        }else if(rule.cssRules&&rule.conditionText){
          const inner=rulesText(rule.cssRules);if(inner)result+=`@${rule.type===CSSRule.MEDIA_RULE?'media':'supports'} ${rule.conditionText}{${inner}}\n`;
        }
      }
      return result;
    }
    let css='';
    for(const sheet of document.styleSheets){
      if(!sheet.href||new URL(sheet.href).origin!==location.origin||sheet.href.includes('palettes.css'))continue;
      try{css+=rulesText(sheet.cssRules);}catch(_unavailableStylesheet){}
    }
    bridge=document.createElement('style');bridge.id='paletteColorBridge';bridge.textContent=css;document.body.append(bridge);
  }
  function apply(id){
    document.documentElement.dataset.palette=valid(id)?id:'ice-trace';
    if(bridge)bridge.disabled=id==='ice-trace';
  }
  document.addEventListener('DOMContentLoaded',()=>{
    buildColorBridge();apply(saved);
    const picker=document.createElement('div');
    picker.className='palette-picker';picker.setAttribute('role','group');
    const snowToggle=document.createElement('button');
    snowToggle.type='button';snowToggle.className='palette-snow-toggle';
    snowToggle.textContent='\u2744';
    let snow, snowEnabled=true;
    function updateSnow(){
      const active=saved==='christmas';
      snowToggle.hidden=!active;
      snowToggle.title=label('\uB208 \uD6A8\uACFC','Snowfall');
      snowToggle.setAttribute('aria-label',snowToggle.title);
      snowToggle.setAttribute('aria-pressed',String(snowEnabled));
      if(!active||!snowEnabled){snow?.remove();snow=null;return;}
      if(snow)return;
      snow=document.createElement('div');snow.className='palette-snow';snow.setAttribute('aria-hidden','true');
      for(let i=0;i<20;i++){
        const flake=document.createElement('i');
        flake.style.cssText=`--x:${(i*37+5)%100}%;--size:${3+i%4}px;--duration:${10+i%7}s;--delay:-${(i*13)%17}s`;
        snow.append(flake);
      }
      document.body.append(snow);
    }
    snowToggle.onclick=()=>{snowEnabled=!snowEnabled;updateSnow();};
    function update(){
      picker.setAttribute('aria-label',label('색상 테마','Color theme'));
      for(const button of picker.querySelectorAll('[data-palette-choice]')){
        const palette=palettes.find(p=>p.id===button.dataset.paletteChoice);
        button.title=label(palette.ko||palette.name,palette.name);
        button.setAttribute('aria-label',button.title);
        button.setAttribute('aria-pressed',String(palette.id===saved));
      }
      updateSnow();
    }
    for(const palette of palettes){
      const button=document.createElement('button');
      button.type='button';button.dataset.paletteChoice=palette.id;
      const swatch=document.createElement('span');
      swatch.style.backgroundColor=palette.colors[2];swatch.setAttribute('aria-hidden','true');
      button.append(swatch);picker.append(button);
      button.onclick=()=>{
        saved=palette.id;apply(saved);update();
        try{localStorage.setItem(storageKey,saved);}catch(_storageError){}
      };
    }
    picker.append(snowToggle);
    document.querySelector('.language-toggle').after(picker);update();
    new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    window.addEventListener('storage',event=>{
      if(event.key===storageKey||event.key===null){saved=valid(event.newValue)?event.newValue:'ice-trace';apply(saved);update();}
    });
  });
})();
