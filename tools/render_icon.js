// 依 app.json 的 icon 產生：APK 的自適應圖示（滿版背景）、舊版圓角圖示、網頁圖示
const {chromium}=require('playwright');const fs=require('fs');const R=__dirname+'/..';
(async()=>{const cfg=JSON.parse(fs.readFileSync(R+'/app.json','utf8'));
const b=await chromium.launch();const shot=async(html,size,out,tr)=>{const p=await b.newPage({viewport:{width:size,height:size}});await p.setContent('<style>html,body{margin:0;background:transparent}svg{display:block}</style>'+html);await p.screenshot({path:out,omitBackground:!!tr});await p.close()};
const res=R+'/app/src/main/res/';await shot('',432,res+'drawable-xxxhdpi/ic_fg.png',true);
for(let k=0;k<5;k++){const svg=fs.readFileSync(__dirname+'/icons/i'+(k+1)+'.svg','utf8');const full=s=>svg.replace('<svg','<svg width="'+s+'" height="'+s+'"');
 await shot(full(432),432,res+'drawable-xxxhdpi/ic_bg_'+k+'.png');
 const round=s=>`<div style="width:${s}px;height:${s}px;border-radius:22%;overflow:hidden">${full(s)}</div>`;
 for(const [d,s] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]) await shot(round(s),s,res+'mipmap-'+d+'/ic_launcher_'+k+'.png',true);
 if(k===0){await shot(full(192),192,R+'/web/icon-192.png');await shot(full(512),512,R+'/web/icon-512.png');}}
await b.close();console.log('icons ok',cfg.icon)})();
