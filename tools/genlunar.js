// 用 Node 內建（完整 ICU）的中國曆法，產生 1950–2099 農曆對照表：每年 [春節距離 1/1 的天數, 閏月(0=無), 各月大小 bit(1=30天)]
const f=new Intl.DateTimeFormat('zh-TW-u-ca-chinese',{timeZone:'Asia/Taipei',year:'numeric',month:'long',day:'numeric'});
const P=d=>{const o={};f.formatToParts(d).forEach(p=>o[p.type]=p.value);return o;};
const M=['正月','二月','三月','四月','五月','六月','七月','八月','九月','十月','冬月','臘月'];
const out=[];
for(let Y=1950;Y<=2100;Y++){
  // 找這一年的春節
  let d=new Date(Date.UTC(Y,0,1,4)); let ny=null;
  for(let i=0;i<70;i++){const p=P(d);if(p.month==='正月'&&+p.day===1){ny=i;break;} d=new Date(d.getTime()+864e5);}
  // 往後走到下一個春節，紀錄每個月長度
  const months=[];let leap=0;let cur=null,len=0,idx=0;let dd=new Date(d);
  for(let i=0;i<400;i++){const p=P(dd);
    if(+p.day===1){ if(cur!==null){months.push(len);} if(cur!==null&&p.month==='正月')break; cur=p.month; len=0; idx++; if(/^閏/.test(p.month)) leap=M.indexOf(p.month.slice(1))+1; }
    len++; dd=new Date(dd.getTime()+864e5);}
  let bits=0; months.forEach((l,i)=>{ if(l===30) bits|=1<<i; });
  out.push(`${ny.toString(36)}${leap.toString(16)}${bits.toString(36).padStart(3,'0')}`);
}
console.log(JSON.stringify(out.join('')).length, out.length);
require('fs').writeFileSync('lunar_table.txt', out.join(','));
