/** @module apps/browser/browser-theme — share the published SDK's parent-only frame handshake. */
const tokens=['background','surface','surface-raised','text','text-muted','border','hover','selection',
  'accent','accent-foreground','accent-soft','focus-ring','success','warning','danger','info','font-family'];

export function listenForChromeTheme() {
  if(window.parent===window) return;
  function connect(event:MessageEvent) {
    const port=event.ports[0];
    if(event.source!==window.parent || event.data!=='browser:init' || !port) return;
    window.removeEventListener('message',connect);
    // The SDK starts the port and retains its own state/command handler.
    port.addEventListener('message',({data})=>{
      if(data?.method!=='browser:theme' || (data.theme!=='light' && data.theme!=='dark')) return;
      const root=document.documentElement;
      root.style.removeProperty('color-scheme'); // Retire the legacy SDK override.
      root.dataset.mentalokTheme=data.theme;
      root.dataset.mentalokAppearance=['light','dark','system'].includes(data.appearance)?data.appearance:data.theme;
      for(const name of tokens) {
        const value=data.tokens?.[name];
        const property=name==='font-family'?'font-family':'color';
        if(typeof value==='string' && CSS.supports(property,value)) root.style.setProperty(`--mentalok-${name}`,value);
        else root.style.removeProperty(`--mentalok-${name}`);
      }
    });
  }
  window.addEventListener('message',connect);
}
