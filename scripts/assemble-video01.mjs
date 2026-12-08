import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const dir=path.resolve('artifacts/video01');
const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
const preencode=process.env.VIDEO01_PREENCODE==='1';
const main=read('video01-evidence.json'),responsive=read('retakes.json'),cms=read('cms-retake/video01-evidence.json'),evidence=preencode?{chapters:[]}:read('evidence-recording.json');
const completion=read('completion-retake/video01-evidence.json');
if(preencode&&!completion.rawVideo)completion.rawVideo=fs.readdirSync(path.join(dir,'completion-retake')).filter(n=>n.endsWith('.webm')).map(n=>path.join(dir,'completion-retake',n)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs)[0];
const cacheFile=path.join(dir,'segment-cache.json');
const cache=fs.existsSync(cacheFile)?JSON.parse(fs.readFileSync(cacheFile,'utf8')):{};
const clips=[];
function add(report,c,overrides={}){if(c)clips.push({source:report.rawVideo,start:c.start,duration:c.end-c.start,title:c.title,detail:c.detail,...overrides});}
add(main,main.chapters[0],{duration:main.chapters[0].end-18,title:'Visitor website review',detail:'Fourteen public routes; homepage CTA verified separately in the following retake.'});
for(const c of responsive.chapters.slice(0,2)){if(c.status!=='PASS')throw Error('Responsive retake did not pass');add(responsive,c);}
for(const c of main.chapters.filter(c=>/^(03|04) /.test(c.title)&&c.status==='PASS'))add(main,c);
for(const n of ['05','06','07','08','09','10','11','12']){
  if(preencode&&['11','12'].includes(n))continue;
  const c=cms.chapters.find(c=>c.title.startsWith(n+' ')&&c.status==='PASS');
  if(c)add(cms,c);
  else if(completion.chapters.some(c=>c.title.startsWith(n+' ')&&c.status==='PASS'))add(completion,completion.chapters.find(c=>c.title.startsWith(n+' ')&&c.status==='PASS'));
  else if(n==='07')add(main,main.chapters.find(c=>c.title.startsWith('07 ')&&c.status==='PASS'));
  if(n==='07'){
    const archive=path.resolve('artifacts/inline-cms-20261203/inline-cms-workflow.mp4');
    const probe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',archive],{encoding:'utf8',windowsHide:true});
    const duration=Number(probe.stdout.trim());if(!duration)throw Error('Archival video unavailable');
    clips.push({source:archive,start:0,duration,title:'ARCHIVAL INSERT — previously recorded CMS and AI workflow',detail:'Recorded earlier. No fresh AI requests are made for Video 01.',archival:true});
  }
}
for(const c of evidence.chapters)add(evidence,c);
let cursor=0;
for(let i=0;i<clips.length;i++){
  const clip=clips[i],stem='segment-'+String(i+1).padStart(2,'0');
  clip.finalStart=cursor;cursor+=clip.duration;clip.finalEnd=cursor;
  const cacheKey=JSON.stringify({encoding:'h264-ultrafast-crf21-v1',source:clip.source,start:clip.start,duration:clip.duration,title:clip.title,detail:clip.detail});
  clip.segment=stem+'.mp4';
  if(cache[stem]===cacheKey&&fs.existsSync(path.join(dir,clip.segment))){console.log('Reusing verified '+stem);continue;}
  const ms=Math.ceil(clip.duration*1000),h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000);
  const end=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')},${String(ms%1000).padStart(3,'0')}`;
  fs.writeFileSync(path.join(dir,stem+'.srt'),`1\n00:00:00,000 --> ${end}\n${clip.title}\n${clip.detail}\n`);
  const assEnd=`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(Math.floor(ms%1000/10)).padStart(2,'0')}`;
  const assText=(clip.title+'\\N'+clip.detail).replaceAll('{','(').replaceAll('}',')');
  fs.writeFileSync(path.join(dir,stem+'.ass'),`[Script Info]\nScriptType: v4.00+\nPlayResX: 1440\nPlayResY: 1100\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,22,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,1,0,2,30,30,12,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.00,${assEnd},Default,,0,0,0,,${assText}\n`);
  console.log('Encoding '+(i+1)+'/'+clips.length+': '+clip.title);
  const result=spawnSync('ffmpeg',['-y','-threads','4','-ss',String(clip.start),'-t',String(clip.duration),'-i',clip.source,'-an','-vf',
    `fps=25,scale=1440:1000:force_original_aspect_ratio=decrease,pad=1440:1100:(ow-iw)/2:0,setsar=1,ass=${stem}.ass`,
    '-c:v','libx264','-threads','4','-preset','ultrafast','-crf','21','-pix_fmt','yuv420p',stem+'.mp4'],{cwd:dir,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});
  fs.writeFileSync(path.join(dir,stem+'.log'),result.stderr||'');if(result.status!==0)throw Error('Encoding failed: '+stem);
  const durationProbe=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',clip.segment],{cwd:dir,windowsHide:true,encoding:'utf8'});
  if(Math.abs(Number(durationProbe.stdout.trim())-clip.duration)>.2)throw Error('Unexpected segment duration: '+stem);
  cache[stem]=cacheKey;fs.writeFileSync(cacheFile,JSON.stringify(cache,null,2));
}
if(preencode){console.log('Completed footage encoded; remaining chapters will be added after recording.');process.exit(0);}
fs.writeFileSync(path.join(dir,'concat.txt'),clips.map(c=>`file '${c.segment}'`).join('\n'));
const timecode=seconds=>{const ms=Math.round(seconds*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms%3600000/60000)).padStart(2,'0')}:${String(Math.floor(ms%60000/1000)).padStart(2,'0')},${String(ms%1000).padStart(3,'0')}`;};
fs.writeFileSync(path.join(dir,'final-chapters.srt'),clips.map((c,i)=>`${i+1}\n${timecode(c.finalStart)} --> ${timecode(c.finalEnd)}\n${c.title}\n${c.detail}\n`).join('\n'));
const metaEscape=value=>value.replaceAll('\\','\\\\').replaceAll('=','\\=').replaceAll(';','\\;').replaceAll('#','\\#');
fs.writeFileSync(path.join(dir,'final-chapters.ffmeta'),';FFMETADATA1\ntitle=Video 01 — Complete Website and Inline CMS Acceptance\ncomment=Local demonstration; no fresh AI requests; archival footage labelled.\n'+clips.map(c=>`\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(c.finalStart*1000)}\nEND=${Math.round(c.finalEnd*1000)}\ntitle=${metaEscape(c.title)}\n`).join(''));
const filename='VIDEO-01-Complete-Website-Inline-CMS-Acceptance.mp4';
const final=spawnSync('ffmpeg',['-y','-f','concat','-safe','0','-i','concat.txt','-f','ffmetadata','-i','final-chapters.ffmeta','-map','0:v:0','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart',filename],{cwd:dir,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});
fs.writeFileSync(path.join(dir,'final-encoding.log'),final.stderr||'');if(final.status!==0)throw Error('Final assembly failed');
fs.writeFileSync(path.join(dir,'final-manifest.json'),JSON.stringify({title:'Video 01 — Complete Website & Inline CMS Acceptance',status:'LOCAL_DEMONSTRATION_WITH_REMAINING_ACCEPTANCE_CHECKS',freshExternalAiRequests:false,productionWrites:false,mp4:path.join(dir,filename),durationSeconds:cursor,clips,remainingCmsChapters:[...new Set([...cms.chapters,...completion.chapters].filter(c=>c.status!=='PASS'&&![...cms.chapters,...completion.chapters].some(other=>other.title===c.title&&other.status==='PASS')).map(c=>c.title))]},null,2));
console.log('Final MP4 ready: '+path.join(dir,filename));
