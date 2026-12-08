import fs from 'node:fs';
import ts from 'typescript';
for(const file of ['src/app/[locale]/(site)/page.tsx','src/app/[locale]/(site)/contact/page.tsx','src/components/site/ServicePage.tsx']) {
  let source=fs.readFileSync(file,'utf8');
  if(source.includes('<React.Suspense fallback={null}>'))continue;
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),sections=[];
  function visit(node,inside=false){
    const section=ts.isJsxElement(node)&&node.openingElement.tagName.getText(tree)==='section';
    if(section&&!inside)sections.push(node);
    ts.forEachChild(node,child=>visit(child,inside||section));
  }
  visit(tree);
  for(const node of sections.slice(1).reverse())source=source.slice(0,node.getStart(tree))+'<React.Suspense fallback={null}>'+source.slice(node.getStart(tree),node.end)+'</React.Suspense>'+source.slice(node.end);
  fs.writeFileSync(file,source);
  console.log(file+': '+(sections.length-1)+' section hydration boundaries');
}
