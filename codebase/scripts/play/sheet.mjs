import fs from 'node:fs';import {createRequire} from 'node:module';
const req=createRequire(import.meta.url);const jpeg=req('jpeg-js'),{PNG}=req('pngjs');
const [,,out,cols,...files]=process.argv;const W=Math.floor(1900/+cols),H=Math.floor(W*9/16);const rows=Math.ceil(files.length/cols);
const D=Buffer.alloc(W*cols*H*rows*4,40);files.forEach((f,i)=>{const b=fs.readFileSync(f);const im=f.endsWith('.png')?PNG.sync.read(b):jpeg.decode(b,{maxMemoryUsageInMB:2000});const s=Math.min(W/im.width,H/im.height);const cx=(i%cols)*W,cy=Math.floor(i/cols)*H;
for(let y=0;y<im.height*s|0;y++)for(let x=0;x<im.width*s|0;x++){const a=((y/s|0)*im.width+(x/s|0))*4,o=((cy+y)*W*cols+cx+x)*4;im.data.copy(D,o,a,a+4);}});
fs.writeFileSync(out,jpeg.encode({data:D,width:W*cols,height:H*rows},85).data);
