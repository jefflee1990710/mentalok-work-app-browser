/** @module apps/browser/static-html — build a display-only tree without mounting source nodes. */
import {files, type FileHandle} from '@mentalok.io/app-sdk/files';

const allowed = new Set(('article section main aside header footer nav div span p h1 h2 h3 h4 h5 h6 hr br wbr blockquote pre code kbd samp strong b i em small mark sub sup u s del ins abbr cite q time address figure figcaption ul ol li dl dt dd table thead tbody tfoot tr th td caption').split(' '));
const omit = new Set('script noscript style title template iframe frame object embed video audio canvas textarea select button input portal'.split(' '));
// Only longhands whose grammar cannot load resources. Never copy CSS text, classes or identifiers.
const properties = ('color background-color font-size font-weight font-style text-align text-decoration-line line-height white-space display flex-direction flex-wrap justify-content align-items gap width max-width padding margin border-width border-style border-color border-radius').split(' ');

function rebuild(source:DocumentFragment) {
  const result=document.createDocumentFragment();
  let count=0;
  function visit(node:Node, parent:Node, depth:number) {
    if (++count>25000 || depth>100) throw Error('Preview too complex');
    if (node.nodeType===Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent ?? ''));
      return;
    }
    if (!(node instanceof HTMLElement) || omit.has(node.localName)) return;
    if (node.localName==='img') {
      if (node.getAttribute('alt')) parent.appendChild(document.createTextNode(node.getAttribute('alt')!));
      return;
    }
    // Keep only a locally generated marker for inert link labels, never a destination.
    const target=node.localName==='a' ? document.createElement('span') : allowed.has(node.localName) ? document.createElement(node.localName) : parent;
    if (node.localName==='a' && node.hasAttribute('href') && target instanceof HTMLElement) target.dataset.previewLink='';
    if (target instanceof HTMLElement && target!==parent) {
      for (const key of properties) {
        const value=node.style.getPropertyValue(key);
        if (value && !/var\(|env\(|attr\(/i.test(value)) target.style.setProperty(key,value);
      }
      parent.appendChild(target);
    }
    for (const child of node.childNodes) visit(child,target,depth+1);
  }
  for (const child of source.childNodes) visit(child,result,0);
  return result;
}

export async function readPreview(file:FileHandle) {
  if (!/\.(?:html?|xhtml)$/i.test(file.name)) throw Error('Unsupported file');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0, text='';
  for await (const chunk of files.readStream(file)) {
    size+=chunk.length;
    if (size>2*1024*1024) throw Error('Preview too large');
    text+=decoder.decode(chunk,{stream:true});
  }
  // Template contents are inert even during parsing, unlike a detached HTML document.
  const template=document.createElement('template');
  template.innerHTML=text+decoder.decode();
  return {name:file.name, content:rebuild(template.content)};
}
