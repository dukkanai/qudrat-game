// Offline QA only. Render the production meshes and shaders into a 1376x456 contact sheet.
const fs = require("fs"),
  ts = require("typescript");
let body = "const modules={};function require(s){return modules[s]}";
for (const name of ["ground", "types", "mesh", "physics", "renderer"]) {
  const js = ts.transpileModule(
    fs.readFileSync("dune/" + name + ".ts", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  body += "(function(exports){" + js + '})(modules["./' + name + '"]={});\n';
}
body += `
const {initialDrive,step}=require('./physics');
const {makeRenderer}=require('./renderer');
for(let [surface,x] of [['soft',0],['firm',27],['firm',55],['firm',84]]){
 const canvas=document.createElement('canvas');
 canvas.width=344;canvas.height=456;document.body.appendChild(canvas);
 const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true});
 if(!gl)throw Error('no webgl2');
 gl.endFrameEXP=()=>gl.finish();
 const scene=makeRenderer(gl,surface);
 let s=initialDrive(surface);
 while(s.x<x&&s.tick<900)s=step(s,{gas:1,brake:0});
 scene.draw(s);
 scene.dispose();
 if(gl.getError()!==0) throw Error('gl error');
}
`;
fs.mkdirSync("build", { recursive: true });
fs.writeFileSync(
  "build/dune-preview.html",
  '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}canvas{display:block;float:left}</style><body><script>try{' +
    body +
    "}catch(e){document.body.innerText=e.stack;}</script>",
);
