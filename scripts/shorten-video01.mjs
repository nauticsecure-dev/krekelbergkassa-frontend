import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const root=path.resolve('artifacts/video01');
const output=path.join(root,'short');fs.mkdirSync(output,{recursive:true});
const full=JSON.parse(fs.readFileSync(path.join(root,'final-manifest.json'),'utf8'));
const target=300,minimum=9;
const total=full.clips.reduce((sum,c)=>sum+c.duration,0);
const chapters=[];let position=0;
function run(args,log){
  const result=spawnSync('ffmpeg',args,{cwd:output,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});
  fs.writeFileSync(path.join(output,log),result.stderr||'');
  if(result.status!==0)throw Error('Encoding failed; inspect '+log);
}
for(let i=0;i<full.clips.length;i++){
  const clip=full.clips[i],duration=minimum+(target-minimum*full.clips.length)*clip.duration/total;
  const speed=clip.duration/duration,stem='short-'+String(i+1).padStart(2,'0');
  const endSeconds=Math.ceil(duration*100)/100;
  const assEnd=`0:${String(Math.floor(endSeconds/60)).padStart(2,'0')}:${(endSeconds%60).toFixed(2).padStart(5,'0')}`;
  const label=`Accelerated ${speed.toFixed(1)}x | Full 29:05 recording available | No new tests or AI requests`;
  fs.writeFileSync(path.join(output,stem+'.ass'),`[Script Info]\nScriptType: v4.00+\nPlayResX: 1440\nPlayResY: 1136\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,18,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,1,0,8,20,20,8,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.00,${assEnd},Default,,0,0,0,,${label}\n`);
  console.log(`${i+1}/${full.clips.length}: ${clip.title} (${speed.toFixed(1)}x)`);
  run(['-y','-threads','4','-i',path.join(root,clip.segment),'-an','-vf',`setpts=(PTS-STARTPTS)/${speed},fps=25,pad=1440:1136:0:36,ass=${stem}.ass`,'-t',String(duration),'-c:v','libx264','-threads','4','-preset','ultrafast','-crf','21','-pix_fmt','yuv420p',stem+'.mp4'],stem+'.log');
  const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',stem+'.mp4'],{cwd:output,windowsHide:true,encoding:'utf8'});
  const actual=Number(probe.stdout.trim());if(!actual||Math.abs(actual-duration)>.15)throw Error('Unexpected short chapter duration');
  chapters.push({title:clip.title,start:position,end:position+actual,speed,source:clip.segment,segment:stem+'.mp4'});position+=actual;
}
const esc=value=>value.replaceAll('\\','\\\\').replaceAll('=','\\=').replaceAll(';','\\;').replaceAll('#','\\#');
fs.writeFileSync(path.join(output,'chapters.ffmeta'),';FFMETADATA1\ntitle=Video 01 — Short Testing Overview\n'+chapters.map(c=>`\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(c.start*1000)}\nEND=${Math.round(c.end*1000)}\ntitle=${esc(c.title)}\n`).join(''));
fs.writeFileSync(path.join(output,'concat.txt'),chapters.map(c=>`file '${c.segment}'`).join('\n'));
const filename=path.join(root,'VIDEO-01-Short-Testing-Overview.mp4');
run(['-y','-f','concat','-safe','0','-i','concat.txt','-f','ffmetadata','-i','chapters.ffmeta','-map','0:v:0','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart',filename],'assembly.log');
const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,pix_fmt','-of','json',filename],{windowsHide:true,encoding:'utf8'});
if(probe.status!==0)throw Error('Short MP4 verification failed');
const verification=JSON.parse(probe.stdout);
if(Math.abs(Number(verification.format.duration)-target)>1||verification.streams[0].codec_name!=='h264')throw Error('Unexpected final short video');
for(const [index,time] of [15,150,290].entries())run(['-y','-v','error','-threads','1','-ss',String(time),'-i',filename,'-frames:v','1','-threads','1',`preview-${index}.png`],`preview-${index}.log`);
fs.writeFileSync(path.join(root,'short-manifest.json'),JSON.stringify({mp4:filename,fullRecording:full.mp4,allOriginalChaptersIncluded:chapters.length===full.clips.length,newTestsRun:false,freshAiRequests:false,acceptanceStatus:full.status,chapters,verification},null,2));
console.log(JSON.stringify({mp4:filename,duration:verification.format.duration,size:verification.format.size,chapters:chapters.length}));
