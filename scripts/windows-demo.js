'use strict';
const {spawn}=require('node:child_process');
const child=spawn(process.execPath,['scripts/demo-server.js'],{stdio:['ignore','pipe','inherit']});
let started=false;
child.stdout.on('data',async chunk=>{
  process.stdout.write(chunk);
  if(started || !chunk.toString().includes('Demo http'))return;
  started=true;
  try {
    const url='http://127.0.0.1:5177';
    const [web,api]=await Promise.all([fetch(url),fetch('http://127.0.0.1:3007/api/regions')]);
    if(!web.ok || !(await web.text()).includes('id="review"') || (await api.json()).regions.length!==6) throw Error('Demo kontrolu basarisiz');
    console.log('Web ve API hazir. Kapatmak icin Ctrl+C.');
    if(process.platform==='win32')spawn('explorer.exe',[url],{stdio:'ignore'}).on('error',()=>console.log(url));
  }catch(error){console.error(error.message);child.kill();process.exitCode=1}
});
child.on('exit',code=>{if(code)process.exitCode=code});
process.on('SIGINT',()=>child.kill());
