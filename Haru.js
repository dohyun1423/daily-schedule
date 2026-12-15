// Scriptable host. Run node build.js to embed the offline interface.
function plan(data, now) {
  const jobs = []
  for (const x of data.items) {
    if (!x.alarm) continue
    const [h,m] = x.start.split(':').map(Number)
    for (const day of x.days || [null]) {
      for (const offset of x.alarm === 2 ? [0,5] : [0]) {
        const id = 'harugyeol.' + x.id + '.' + day + '.' + offset
        const total = h*60+m+offset
        const end = x.endDate && x.endDate!==x.date ? x.endDate+' '+x.end : x.end
        const job = {id, title:x.name, body:x.start+' – '+end+(offset?' · 시작한 지 5분이 지났어요.':' · 지금 시작하세요.')}
        if (day === null) {
          const [y,month,d] = x.date.split('-').map(Number)
          job.date = new Date(y,month-1,d,h,m+offset)
          if (job.date <= now) continue
        } else {
          job.weekly = [(day+Math.floor(total/1440))%7+1,Math.floor(total/60)%24,total%60,true]
        }
        jobs.push(job)
      }
    }
  }
  return jobs
}

async function sync(data) {
  const jobs = plan(data,new Date())
  const pending = await Notification.allPending()
  const wanted = new Set(jobs.map(j=>j.id))
  const stale = pending.map(n=>n.identifier).filter(id=>id.startsWith('harugyeol.')&&!wanted.has(id))
  if (stale.length) await Notification.removePending(stale)
  for (const job of jobs) {
    const n = new Notification()
    n.identifier = job.id
    n.title = job.title
    n.body = job.body
    n.sound = 'default'
    n.openURL = URLScheme.forRunningScript()
    if (job.weekly) n.setWeeklyTrigger(...job.weekly)
    else n.setTriggerDate(job.date)
    await n.schedule()
  }
  const ids = new Set((await Notification.allPending()).map(n=>n.identifier))
  const missing = jobs.filter(j=>!ids.has(j.id)).length
  return missing ? '알림 '+missing+'건이 예약되지 않았어요. 알림 설정과 예약 수를 확인하세요.' : ''
}

async function runPlanner(message='', ready=()=>{}) {
  const fm = FileManager.local()
  const file = fm.joinPath(fm.documentsDirectory(),'harugyeol-v1.json')
  const data = fm.fileExists(file) ? JSON.parse(fm.readString(file)) : {items:[],done:{}}
  const view = new WebView()
  const html = "<!doctype html>\n<html lang=\"ko\"><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>하루결 · Daily Schedule</title>\n<style>\n*{box-sizing:border-box}\n:root{--ink:#20263c;--blue:#5549dc;--gray:#70788e;--line:#ebedf4}\nbody{margin:0;background:#eef0f7;color:var(--ink);font:15px -apple-system,BlinkMacSystemFont,\"Malgun Gothic\",sans-serif;letter-spacing:-.4px}\nmain,nav{max-width:520px;margin:auto;background:white}\nmain{min-height:100vh;padding:calc(22px + env(safe-area-inset-top)) 20px 140px}\nbutton,input,select{font:inherit;color:inherit;border:none;background:none;padding:0;min-width:0}\nbutton{cursor:pointer;touch-action:manipulation;font-weight:600;border-radius:13px;min-height:40px}\nbutton:active{opacity:.6}\n.row,header,nav,article{display:flex;align-items:center;justify-content:space-between;gap:8px}\nheader{margin:7px 0 19px}\nh1,h2,p{margin:0}\nh1{font-size:25px;letter-spacing:-1px;flex:1}\nh2{font-size:19px}\nsmall,p{color:var(--gray);font-size:13px;line-height:1.65}\n.brand{font-size:12px;font-weight:750;letter-spacing:2px;color:var(--blue)}\nsvg{width:22px;height:22px;vertical-align:middle;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}\n.soft,.arrow{background:#f3f3fc;color:var(--blue);padding:0 12px;font-size:13px}\n.arrow{background:white;padding:0 5px;color:var(--ink)}\n.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center}\n.grid small{font-size:12px;padding:3px}\n.day{height:46px;position:relative;font-size:15px;font-weight:500;padding-bottom:6px}\n.day:nth-child(7n){color:#d44e65}\n.dots{position:absolute;bottom:6px;left:0;right:0;display:flex;gap:3px;justify-content:center}\ni{display:inline-block;border-radius:50%;width:5px;height:5px;background:var(--c);box-shadow:0 0 0 .6px #2223}\n.today{box-shadow:inset 0 0 0 1px #b7b1fa;color:var(--blue)}\n.on,.primary{background:var(--blue);color:white!important}\n.on i{box-shadow:0 0 0 .6px white}\nsection{margin:20px -20px 0;border-top:7px solid #f6f7fb;padding:21px 20px}\n.progress{height:5px;background:#eff0f7;border-radius:9px;margin:12px 0 22px;overflow:hidden}\n.progress div{height:100%;background:var(--blue)}\narticle{margin:10px 0;position:relative;gap:12px}\ntime{align-self:flex-start;padding-top:12px;font-size:14px;font-weight:650;font-variant-numeric:tabular-nums}\ntime small{display:block;font-weight:400;font-size:12px;margin-top:3px}\n.card{background:var(--bg);flex:1;border-radius:16px;padding:11px 12px;min-width:0}\n.item{text-align:left;flex:1;overflow-wrap:anywhere;border-left:3px solid var(--c);border-radius:0;padding-left:11px}\n.item small{display:block;font-weight:450;font-size:12px;color:#515970;margin-top:3px}\n.item svg{width:14px;height:14px}\n.check{width:38px;color:var(--ink)}\n.check svg{width:26px;height:26px}\n.done b{text-decoration:line-through;color:var(--gray)}\n.empty{text-align:center;padding:26px 0}\n.empty p{margin:10px 0 17px}\n.empty svg{width:36px;height:36px;color:var(--blue)}\nnav{position:fixed;bottom:0;left:0;right:0;padding:11px 18px calc(12px + env(safe-area-inset-bottom));box-shadow:0 -5px 25px #3038720b;border-top:1px solid var(--line)}\nnav button{flex:1;color:var(--gray);font-size:12px}\nnav svg{display:block;margin:0 auto 5px}\nnav .active{color:var(--blue)}\n#add{flex:none;width:52px;height:52px;border-radius:18px;box-shadow:0 6px 14px #5549dc3d}\n#add svg{margin:auto;width:27px;height:27px}\ndialog{width:min(100%,520px);max-width:100%;margin:auto auto 0;border:0;border-radius:25px 25px 0 0;color:inherit;padding:20px 22px calc(24px + env(safe-area-inset-bottom));max-height:94dvh}\ndialog::backdrop{background:#17163266}\nlabel,legend{display:block;font-weight:600;margin:16px 0 6px;font-size:14px}\nlabel{flex:1;min-width:0}\ninput,select{display:block;width:100%;border-radius:12px;background:#f4f5fa;padding:10px;margin:6px 0;font-size:16px;min-height:46px}\n.primary{width:100%;min-height:49px;font-size:16px}\n#colors{display:grid;grid-template-columns:repeat(7,1fr);align-items:center;padding:4px 0 8px}\n#presets{display:contents}\n#colors button,#spectrum{width:100%;height:44px;display:grid;place-items:center;position:relative}\n#colors span{width:min(30px,8vw);height:min(30px,8vw);border-radius:50%;background:var(--c);color:white;display:grid;place-items:center;box-shadow:inset 0 0 0 1px #12153017}\n#colors .chosen span{outline:2px solid var(--ink);outline-offset:2px}\n#spectrum{--c:conic-gradient(#ff475b,#ffba27,#bbef45,#15d690,#2ccfff,#4961ff,#c343fc,#ff475b)}\n#custom{position:absolute;inset:0;margin:0;width:100%;height:100%;min-height:0;opacity:0;cursor:pointer}\n#spectrum:focus-within{outline:2px solid var(--blue);border-radius:12px}\ninput[type=date],input[type=time]{padding:10px 5px;text-align:center}\n.card{box-shadow:inset 0 0 0 1px #141a350a}\n#remove,#error{color:#ba3556}\n#remove{width:100%}\n[hidden]{display:none!important}\n#notice{position:fixed;bottom:105px;left:50%;transform:translateX(-50%);background:var(--ink);color:white;border-radius:14px;padding:12px;width:max-content;max-width:90%;font-size:14px}\n#banner{background:#eeeefe;color:#4436ae;border-radius:16px;padding:13px;margin:12px 0;overflow-wrap:anywhere}\n.today-tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:4px;background:#f3f3fa;border-radius:15px}\n.today-tabs button[aria-pressed=true]{background:white;color:var(--blue);box-shadow:0 1px 5px #27205719}\n.today-list{position:relative}\n.today-list::before{content:'';position:absolute;top:0;bottom:0;left:54px;width:1px;background:var(--line)}\n.today-list time{width:48px;flex:none}\n.clock-face{display:block;width:min(100%,350px);height:auto;margin:8px auto;color:var(--ink);overflow:visible}\n.clock-face text{fill:currentColor;stroke:none;font-size:11px;font-weight:650;text-anchor:middle;dominant-baseline:central}\n.clock-face .clock-now{font-size:24px;letter-spacing:-.8px}\n.clock-face .clock-caption{fill:var(--gray);font-size:10px}\n.clock-face .clock-tick{stroke:#9ca2b4}\n.clock-key{display:grid;gap:1px}\n.clock-key .item{border-left:0;padding-left:0}\n.clock-key .card{background:#f6f7fb}\n.key-color{flex:0 0 13px;height:13px;background:var(--c);border-radius:50%;box-shadow:inset 0 0 0 1px #20263c22;margin-left:4px}\n.done .key-color{opacity:.5}\n</style>\n<main>\n<div class=\"row\"><div class=\"brand\">하루결 <small>1.3</small></div><button class=\"soft\" id=\"todayButton\" onclick=\"go(tab===1?0:1)\">오늘 일정</button></div>\n<p id=\"update\" role=\"status\"></p>\n<div id=\"view\">달력을 불러오는 중입니다.</div>\n<p id=\"status\"></p>\n</main>\n<nav></nav>\n<div id=\"notice\" role=\"status\" hidden></div>\n<dialog id=\"sheet\"><form id=\"editor\">\n<div class=\"row\"><h2 id=\"heading\"></h2><button type=\"button\" onclick=\"sheet.close()\">취소</button></div>\n<label>일정 이름<input id=\"task\" required maxlength=\"70\" placeholder=\"예) 한국사 기출 풀기\"></label>\n<div id=\"single\" class=\"row\">\n<label>시작일<input type=\"date\" id=\"when\" required></label>\n<label>종료일<input type=\"date\" id=\"until\" required></label>\n</div>\n<div id=\"weekly\"><label>매주 반복할 요일</label><div class=\"grid\" id=\"days\"></div></div>\n<div class=\"row\"><label>시작<input type=\"time\" id=\"start\" required></label><label>종료<input type=\"time\" id=\"end\" required></label></div>\n<label for=\"custom\">색상</label><div id=\"colors\">\n<div id=\"presets\"></div>\n<div id=\"spectrum\"><span id=\"swatch\"></span><input type=\"color\" id=\"custom\" aria-label=\"직접 색상 선택\"></div>\n</div>\n<label>알림<select id=\"alarm\"><option value=\"0\">끄기</option><option value=\"1\">시작할 때</option><option value=\"2\">시작할 때 + 5분 뒤 한 번 더</option></select></label>\n<p id=\"hint\"></p><p id=\"error\" role=\"alert\"></p><br>\n<button class=\"primary\">저장</button><button type=\"button\" id=\"remove\">삭제</button>\n</form></dialog>\n<script>\nconst $=id=>document.getElementById(id)\nconst icons={\n calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4',\n repeat:'M3 11V9q0-3 3-3h14l-3-3m3 3-3 3M21 13v2q0 3-3 3H4l3 3m-3-3 3-3',\n plus:'M12 4v16M4 12h16',left:'M14 6l-6 6 6 6',right:'M10 6l6 6-6 6',\n bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 2 4 0',\n check:'M6 12l4 4 8-8',circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0'}\nconst icon=k=>'<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"'+icons[k]+'\"/></svg>'\nconst palette=['#6758df','#3283dd','#13977c','#e58c21','#df5778','#9355b4']\nconst isHex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)\nconst colorOf=c=>isHex(c)?c:palette[c]||palette[0]\nconst week=[1,2,3,4,5,6,0], names='일월화수목금토'\nconst pad=n=>String(n).padStart(2,'0')\nconst dateKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')\nconst minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3))\nconst safe=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')\nconst native=window.initialData!==undefined\nlet data=native?window.initialData:JSON.parse(localStorage.getItem('harugyeol-v1')||'{\"items\":[],\"done\":{}}')\nlet date=new Date(),weekday=date.getDay(),tab=0,editing,chosen,days,repeatMode,timer\nlet todayMode='table'\nconst sheet=$('sheet')\nfunction toast(s){\n clearTimeout(timer);$('notice').textContent=s;$('notice').hidden=false\n timer=setTimeout(()=>$('notice').hidden=true,3500)\n}\nconst queue=[]\nwindow.haruReadRequest=()=>queue.shift()||''\nfunction save(next){\n if(native){\n   queue.push(JSON.stringify(next))\n }else{\n   try{localStorage.setItem('harugyeol-v1',JSON.stringify(next))}\n   catch{toast('저장 공간을 확인해 주세요.');return false}\n }\n data=next;render();return true\n}\nconst spans=x=>!!x.endDate&&x.endDate>x.date\nconst firstTime=(x,key)=>spans(x)&&key>x.date?'00:00':x.start\nconst lastTime=(x,key)=>spans(x)&&key<x.endDate?'24:00':x.end\nfunction entries(d){\n const key=dateKey(d)\n return data.items.filter(x=>x.days?x.days.includes(d.getDay()):x.date<=key&&key<=(x.endDate||x.date))\n  .sort((a,b)=>firstTime(a,key).localeCompare(firstTime(b,key)))\n}\nfunction activeAt(x,now){\n const key=dateKey(now),t=now.getHours()*60+now.getMinutes()\n return minutes(firstTime(x,key))<=t && t<minutes(lastTime(x,key))\n}\nfunction remaining(x,now){\n const key=dateKey(now)\n if(spans(x)&&x.endDate>key)return x.endDate.slice(5).replace('-','/')+' '+x.end+' 종료'\n return (minutes(x.end)-now.getHours()*60-now.getMinutes())+'분 남음'\n}\nfunction go(t){\n if(t===1)date=new Date()\n tab=t;render();window.scrollTo(0,0)\n}\nfunction setTodayMode(mode){\n todayMode=mode\n render()\n document.querySelector('[data-today-mode=\"'+mode+'\"]')?.focus?.({preventScroll:true})\n}\nfunction shift(n){\n date.setDate(1);date.setMonth(date.getMonth()+n)\n render()\n}\nfunction pick(key){date=new Date(key+'T12:00');render()}\nfunction calendar(){\n const y=date.getFullYear(),m=date.getMonth(),first=(new Date(y,m,1).getDay()+6)%7\n let html='<div class=\"grid\">'+week.map(d=>'<small>'+names[d]+'</small>').join('')\n html+='<span></span>'.repeat(first)\n for(let i=0;i<new Date(y,m+1,0).getDate();i++){\n   const d=new Date(y,m,1+i),key=dateKey(d)\n   const dots=[...new Set(entries(d).map(x=>colorOf(x.color)))].slice(0,4).map(c=>'<i style=\"--c:'+c+'\"></i>').join('')\n   html+=`<button class=\"day ${key===dateKey(date)?'on':key===dateKey(new Date())?'today':''}\" onclick=\"pick('${key}')\">${d.getDate()}<span class=\"dots\">${dots}</span></button>`\n }\n return html+'</div>'\n}\nfunction clockPoint(minute,radius){\n const angle=minute*Math.PI/720-Math.PI/2\n return [160+Math.cos(angle)*radius,160+Math.sin(angle)*radius].map(n=>n.toFixed(2))\n}\nfunction clockPath(start,end,radius){\n if(end-start>=1440){\n   return 'M '+clockPoint(start,radius).join(' ')+' A '+radius+' '+radius+' 0 0 1 '+clockPoint(start+720,radius).join(' ')+' A '+radius+' '+radius+' 0 0 1 '+clockPoint(start,radius).join(' ')\n }\n return 'M '+clockPoint(start,radius).join(' ')+' A '+radius+' '+radius+' 0 '+(end-start>720?1:0)+' 1 '+clockPoint(end,radius).join(' ')\n}\nfunction renderClock(list,key,now){\n const rings=[]\n const intervals=list.map(x=>{\n   const start=minutes(firstTime(x,key)),end=minutes(lastTime(x,key))\n   let lane=rings.findIndex(previousEnd=>previousEnd<=start)\n   if(lane<0)lane=rings.length\n   rings[lane]=end\n   return {x,start,end,lane}\n })\n const step=Math.min(14,52/Math.max(1,rings.length))\n const tracks=rings.map((_,i)=>`<circle cx=\"160\" cy=\"160\" r=\"${109-i*step}\" stroke=\"#ebeaf3\" stroke-width=\"${step*.68}\"/>`).join('')\n const arcs=intervals.map(({x,start,end,lane})=>{\n   if(end<=start)return ''\n   const radius=109-lane*step\n   const opacity=data.done[key+'_'+x.id] ? 0.42 : 1\n   return `<path d=\"${clockPath(start,end,radius)}\" stroke=\"${colorOf(x.color)}\" stroke-width=\"${step*.75}\" stroke-linecap=\"round\" opacity=\"${opacity}\"/>`\n }).join('')\n const marks=Array.from({length:24},(_,hour)=>{\n   const m=hour*60\n   const [x,y]=clockPoint(m,141)\n   const [x1,y1]=clockPoint(m,124),[x2,y2]=clockPoint(m,hour%3===0?130:127)\n   return `<line class=\"clock-tick\" x1=\"${x1}\" y1=\"${y1}\" x2=\"${x2}\" y2=\"${y2}\"/>`+\n     (hour%3===0?`<text x=\"${x}\" y=\"${y}\">${pad(hour)}</text>`:'')\n }).join('')\n const minute=now.getHours()*60+now.getMinutes()\n const [nx,ny]=clockPoint(minute,118),[px,py]=clockPoint(minute,54)\n return `<svg class=\"clock-face\" viewBox=\"0 0 320 320\" role=\"img\" aria-label=\"24시간 일과표. 일정 시간은 아래 목록에서도 확인할 수 있습니다.\">\n   ${tracks}${arcs}${marks}\n   <line x1=\"${px}\" y1=\"${py}\" x2=\"${nx}\" y2=\"${ny}\" stroke=\"#20263c\" stroke-width=\"2\"/>\n   <circle cx=\"${nx}\" cy=\"${ny}\" r=\"3.5\" fill=\"#20263c\" stroke=\"white\"/>\n   <text class=\"clock-now\" x=\"160\" y=\"154\">${pad(now.getHours())}:${pad(now.getMinutes())}</text>\n   <text class=\"clock-caption\" x=\"160\" y=\"177\">현재 시각</text>\n   </svg>`\n}\nfunction render(){\n const routine=tab===2,today=tab===1,now=new Date()\n if(today)date=now\n const key=dateKey(date),current=key===dateKey(now),clock=today&&todayMode==='clock'\n const list=routine?data.items.filter(x=>x.days?.includes(weekday)).sort((a,b)=>a.start.localeCompare(b.start)):entries(date)\n const count=list.filter(x=>data.done[key+'_'+x.id]).length\n const label=routine?names[weekday]+'요일 루틴':date.getMonth()+1+'월 '+date.getDate()+'일 '+names[date.getDay()]+'요일'\n const title=today?'오늘 일정':routine?'주간 루틴':date.getFullYear()+'년 '+(date.getMonth()+1)+'월'\n let html='<header><h1>'+title+'</h1>'\n if(!routine&&!today)html+='<button class=\"soft\" onclick=\"date=new Date();render()\">오늘</button>'+[-1,1].map(n=>`<button class=\"arrow\" aria-label=\"${n<0?'이전':'다음'}\" onclick=\"shift(${n})\">${icon(n<0?'left':'right')}</button>`).join('')\n html+='</header>'\n if(today){\n   html+='<div class=\"today-tabs\" role=\"group\" aria-label=\"오늘 일정 보기 방식\">'+\n     [['table','시간표'],['clock','시계형 일과표']].map(([mode,label])=>`<button data-today-mode=\"${mode}\" aria-pressed=\"${todayMode===mode}\" onclick=\"setTodayMode('${mode}')\">${label}</button>`).join('')+'</div>'\n }else if(routine){\n   html+='<div class=\"grid\">'+week.map(d=>`<button class=\"${weekday===d?'on':''}\" onclick=\"weekday=${d};render()\">${names[d]}</button>`).join('')+'</div>'\n }else html+=calendar()\n html+='<section><div class=\"row\"><h2>'+label+'</h2><small>'+(routine?list.length+'개':count+' / '+list.length+' 완료')+'</small></div>'\n if(!routine)html+='<div class=\"progress\"><div style=\"width:'+100*count/(list.length||1)+'%\"></div></div>'\n else html+='<p>선택한 요일마다 같은 시간에 반복돼요.</p>'\n if(clock)html+=renderClock(list,key,now)\n if(!list.length)html+='<div class=\"empty\">'+icon(routine?'repeat':'calendar')+'<p>'+(routine?'반복할 일과를 정해 보세요.':'아직 일정이 없어요.')+'</p><button class=\"soft\" onclick=\"edit()\">＋ '+(routine?'루틴':'일정')+' 추가</button></div>'\n html+='<div class=\"'+(clock?'clock-key':today?'today-list':'')+'\">'\n for(const x of list){\n   const done=!routine&&data.done[key+'_'+x.id], c=colorOf(x.color)\n   const active=current&&!routine&&!done&&activeAt(x,now)\n   const type=x.days?'매주 '+x.days.map(d=>names[d]).join('·'):spans(x)?\n     x.date.slice(5).replace('-','/')+' – '+x.endDate.slice(5).replace('-','/')+' · '+(key===x.date?'시작':key===x.endDate?'종료':'종일'):'일정'\n   html+=`<article class=\"${done?'done':''}\" style=\"--c:${c};--bg:${c}18\">\n    ${clock?'':`<time>${firstTime(x,key)}<small>${lastTime(x,key)}</small></time>`}\n    ${clock?'<span class=\"key-color\" aria-hidden=\"true\"></span>':''}\n    <div class=\"row card\"><button class=\"item\" onclick=\"edit('${x.id}')\"><b>${safe(x.name)}</b><small>${clock?firstTime(x,key)+'–'+lastTime(x,key)+' · ':''}${active?'진행 중 · ':''}${type} ${x.alarm?icon('bell'):''}</small></button>\n    ${routine?'':`<button class=\"check\" aria-label=\"완료\" aria-pressed=\"${!!done}\" onclick=\"toggle('${x.id}')\">${icon(done?'check':'circle')}</button>`}</div></article>`\n }\n html+='</div>'\n const live=entries(now).filter(x=>x.alarm&&activeAt(x,now)&&!data.done[dateKey(now)+'_'+x.id])\n const banner=live.length?`<div id=\"banner\" role=\"status\"><b>지금 할 일</b> · ${live.map(x=>safe(x.name)+' ('+remaining(x,now)+')').join(', ')}</div>`:''\n $('view').innerHTML=banner+html+'</section>'\n $('todayButton').textContent=today?'달력으로':'오늘 일정'\n document.querySelector('nav').innerHTML=[[0,'calendar','캘린더'],[2,'repeat','루틴']].map(([i,k,s])=>`<button class=\"${i===(today?0:tab)?'active':''}\" onclick=\"go(${i})\">${icon(k)}${s}</button>`).join('')+'<button id=\"add\" class=\"primary\" aria-label=\"추가\" onclick=\"edit()\">'+icon('plus')+'</button>'\n}\nfunction toggle(id){\n const k=dateKey(date)+'_'+id,done={...data.done}\n if(done[k])delete done[k];else done[k]=true\n save({...data,done})\n}\nfunction options(){\n $('days').innerHTML=week.map(d=>`<button type=\"button\" class=\"${days.includes(d)?'on':''}\" onclick=\"changeDay(${d})\">${names[d]}</button>`).join('')\n $('presets').innerHTML=palette.map((c,i)=>`<button type=\"button\" aria-label=\"${['보라','파랑','초록','주황','분홍','자주'][i]}\" style=\"--c:${c}\" class=\"${i===chosen?'chosen':''}\" onclick=\"chosen=${i};options()\"><span>${i===chosen?icon('check'):''}</span></button>`).join('')\n $('spectrum').className=isHex(chosen)?'chosen':''\n $('swatch').style.background=isHex(chosen)?chosen:''\n}\n$('custom').oninput=$('custom').onchange=()=>{\n chosen=$('custom').value\n options()\n}\nfunction rangeHint(){\n $('until').min=$('when').value\n $('hint').textContent=repeatMode?'수정과 삭제는 반복되는 모든 주에 적용돼요.':\n   $('until').value>$('when').value?'전체 기간에 적용되며 알림은 시작일 기준이에요.':''\n}\n$('when').onchange=()=>{\n const start=$('when').value\n if($('until').value<start||$('until').value===$('until').min)$('until').value=start\n rangeHint()\n}\n$('until').onchange=rangeHint\nfunction changeDay(d){days=days.includes(d)?days.filter(v=>v!==d):days.concat(d);options()}\nfunction edit(id){\n editing=data.items.find(x=>x.id===id)\n const x=editing||{}\n repeatMode=editing?!!x.days:tab===2\n $('heading').textContent=(repeatMode?'주간 루틴':'일정')+(editing?' 수정':' 추가')\n $('task').value=x.name||''\n $('single').hidden=repeatMode;$('weekly').hidden=!repeatMode\n $('when').value=x.date||dateKey(date)\n $('until').value=x.endDate||$('when').value\n $('when').disabled=$('until').disabled=repeatMode\n $('start').value=x.start||'10:00';$('end').value=x.end||'11:00'\n $('alarm').value=x.alarm??1\n rangeHint()\n $('error').textContent='';$('remove').hidden=!editing;$('remove').textContent='삭제'\n chosen=x.color??0;$('custom').value=colorOf(chosen);days=x.days||[weekday];options();sheet.showModal()\n}\n$('remove').onclick=()=>{\n if($('remove').textContent==='삭제'){$('remove').textContent='한 번 더 눌러 삭제';return}\n if(save({...data,items:data.items.filter(x=>x!==editing)}))sheet.close()\n}\n$('editor').onsubmit=e=>{\n e.preventDefault()\n const id=editing?.id||(Date.now().toString(36)+Math.random().toString(36).slice(2))\n const x={id,name:$('task').value.trim(),start:$('start').value,end:$('end').value,color:chosen,alarm:+$('alarm').value}\n const fail=s=>$('error').textContent=s\n if(!x.name)return fail('이름을 입력해 주세요.')\n if(!repeatMode&&$('when').value>$('until').value)return fail('종료일은 시작일과 같거나 이후여야 해요.')\n if((repeatMode||$('when').value===$('until').value)&&x.start>=x.end)return fail('종료 시간을 시작보다 늦게 설정하세요.')\n if(repeatMode&&!days.length)return fail('요일을 하나 이상 선택하세요.')\n if(repeatMode)x.days=week.filter(d=>days.includes(d))\n else {x.date=$('when').value;x.endDate=$('until').value}\n if(!repeatMode){\n   if(!editing||dateKey(date)<x.date||dateKey(date)>x.endDate)date=new Date(x.date+'T12:00')\n   const todayKey=dateKey(new Date())\n   if(tab===1&&(todayKey<x.date||todayKey>x.endDate))tab=0\n }\n else if(tab===2&&!days.includes(weekday))weekday=x.days[0]\n const items=[...data.items.filter(v=>v!==editing),x]\n const done={...data.done}\n if(editing?.date)for(const k of Object.keys(done)){\n   if(k.endsWith('_'+x.id)&&(k.slice(0,10)<x.date||k.slice(0,10)>x.endDate))delete done[k]\n }\n if(save({items,done})){\n   sheet.close();toast(native?'기기에 저장 중…':'저장했어요')\n }\n}\nlet last=''\nfunction tick(){\n const now=new Date(),stamp=dateKey(now)+'_'+now.getHours()+'_'+now.getMinutes()\n if(stamp===last)return\n last=stamp;render()\n const t=now.getHours()*60+now.getMinutes()\n const due=entries(now).filter(x=>x.alarm&&(x.days||x.date===dateKey(now))&&[0,x.alarm===2?5:0].includes(t-minutes(x.start))&&!data.done[dateKey(now)+'_'+x.id])\n if(due.length)toast('지금 시작할 시간이에요 · '+due.map(x=>x.name).join(', '))\n}\nif(!native)$('status').textContent='브라우저에서는 이 화면을 열어 둔 동안만 알림이 표시돼요.'\ntick();setInterval(tick,3000)\nif(native && typeof requestAnimationFrame==='function'){\n  requestAnimationFrame(()=>requestAnimationFrame(()=>{window.scrollTo(0,0);render()}))\n}\n</script></html>\n"
  const encoded = JSON.stringify(data).replace(/</g,'\\u003c')
  await view.loadHTML(html.replace('<script>',()=>'<script>window.initialData='+encoded+';'))
  const loaded=await view.evaluateJavaScript("typeof window.haruReadRequest==='function' && !!document.getElementById('view').innerHTML.includes('<header>')",false)
  if(!loaded)throw new Error('달력을 초기화하지 못했습니다.')
  if(message)await view.evaluateJavaScript("document.getElementById('update').textContent="+JSON.stringify(message)+";void 0",false)
  let open = true
  async function report(message) {
    if (open) await view.evaluateJavaScript("$('status').textContent="+JSON.stringify(message)+";toast("+JSON.stringify(message||'저장했어요')+");void 0")
  }
  async function listen() {
    while (open) {
      // Never hold an evaluateJavaScript callback open during presentation.
      await new Promise(resolve => Timer.schedule(300, false, () => resolve()))
      if (!open) break
      const raw = await view.evaluateJavaScript('window.haruReadRequest()',false)
      if (!raw) continue
      let next
      try {
        next = JSON.parse(raw)
        fm.writeString(file,raw)
      } catch {
        await report('저장 실패 · 기기 저장 공간을 확인하세요.')
        continue
      }
      let warning = ''
      try { warning = await sync(next) }
      catch { warning = '일정 저장 완료 · 알림 예약 실패. Scriptable 알림 권한을 확인하고 다시 저장하세요.' }
      await report(warning)
    }
  }
  const shown = view.present(false)
  ready()
  const bridge = listen().catch(async e=>{
    if (!open) return
    console.error(String(e))
    await view.evaluateJavaScript("document.getElementById('status').textContent='저장 연결이 끊겼어요. 화면을 닫고 다시 실행해 주세요.';void 0")
  })
  await shown
  open = false
  await bridge
}

// Scriptable bootstrap. The public modulus and minimum release are pinned at build time.
const publicN = 'b46753650b22a9362390658441dc7f54534277a01e42897a91716d660b1ab8c347934e717f37728013ccb7a00beffa803630adc7aee653f5b41147d7b5cbf6b5ffbf751fea4831de110700dce85e97876ef1cea8c1bcc2e13387b7db60ce81d8382c1d8781148dffc733decfaac042559c46fe4397205c18e87f0031e97fce24d326912be5b3441cd2378accf34270c34d26c5ffb01c108f4408747c2e67b13299ecd105d17516708777cd9208a9c8af4da9f1bd691924d83a5b4669654d62038f9f357a56b44f27afe012d919087f48cd4d7a3bf2d44e5a44ace0daf78ca6e31f46bc043090423a7493bf2dc1db0ee00138717390840c8d9c334e1380dc29a1538e73545743514c22c1e9cb2fb60b612a7bd51210ceacd8ecfcb9545e3725f3766ae3597458dfca60bf39e55797a3d2e1ab754592eb5691cd17c49040179fd82b3f0695ab07c69276239d52ec79cdb136c93e59f71eb15e1df0117cd8ebf5db5e640e685421b10a07351d150fec0b99a24d7e52713b4b92d40b946725bd12f1'
const builtIn = 130
const base = 'https://raw.githubusercontent.com/dohyun1423/daily-schedule/main/'

// Scriptable's JS context has neither node:crypto nor the browser's SubtleCrypto.
// SHA-256, UTF-8 input, releases limited to 2 MB.
function sha256(text){
  const bytes = Array.from(encodeURIComponent(text).replace(/%([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))),c=>c.charCodeAt(0))
  const bits=bytes.length*8
  bytes.push(128)
  while(bytes.length%64!==56)bytes.push(0)
  bytes.push(0,0,0,0,bits>>>24,(bits>>>16)&255,(bits>>>8)&255,bits&255)
  const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]
  const K=[
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]
  const r=(x,n)=>(x>>>n)|(x<<(32-n))
  for(let off=0;off<bytes.length;off+=64){
    const w=[]
    let [a,b,c,d,e,f,g,h]=H
    for(let i=0;i<64;i++){
      const p=off+i*4
      if(i<16)w[i]=bytes[p]<<24|bytes[p+1]<<16|bytes[p+2]<<8|bytes[p+3]
      else{
        const x=w[i-15],y=w[i-2]
        w[i]=(w[i-16]+(r(x,7)^r(x,18)^x>>>3)+w[i-7]+(r(y,17)^r(y,19)^y>>>10))|0
      }
      const t1=h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[i]+w[i]
      const t2=(r(a,2)^r(a,13)^r(a,22))+((a&b)^(a&c)^(b&c))
      h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0
    }
    ;[a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0)
  }
  return H.map(n=>(n>>>0).toString(16).padStart(8,'0')).join('')
}

// Exact RSA PKCS#1 v1.5 encoding, SHA-256 DigestInfo, public exponent 65537.
function authentic(m){
  if(!m||!Number.isSafeInteger(m.revision)||m.revision<1||
     typeof m.hash!=='string'||!/^[0-9a-f]{64}$/.test(m.hash)||
     typeof m.signature!=='string'||m.signature.length!==publicN.length||!/^[0-9a-f]+$/.test(m.signature))return false
  const n=BigInt('0x'+publicN),s=BigInt('0x'+m.signature)
  if(s>=n)return false
  let v=s
  for(let i=0;i<16;i++)v=v*v%n
  const digest='3031300d060960864801650304020105000420'+sha256('haru-v1:'+m.revision+':'+m.hash)
  const expected='0001'+'ff'.repeat((publicN.length-digest.length-6)/2)+'00'+digest
  return (v*s%n).toString(16).padStart(publicN.length,'0')===expected
}

async function download(name){
  const req=new Request(base+name)
  req.timeoutInterval=4
  req.onRedirect=()=>null
  const result=await req.loadString()
  if(req.response.statusCode!==200||!result||result.length>2000000)throw new Error('download')
  return result
}

async function launch(){
  const fs=FileManager.local()
  const dir=fs.joinPath(fs.documentsDirectory(),'haru-releases')
  const path=name=>fs.joinPath(dir,name)
  let message='',candidate=null,previous=[]
  function verified(m){
    const file=path('app-'+m.revision+'.js')
    if(sha256(fs.readString(file))!==m.hash)throw new Error('hash')
    return file
  }
  try{
    if(!fs.fileExists(dir))fs.createDirectory(dir,true)
    for(const name of fs.listContents(dir).filter(n=>/^release-\d+\.json$/.test(n))){
      try{
        const m=JSON.parse(fs.readString(path(name)))
        if(m.revision>builtIn&&authentic(m)){
          verified(m)
          previous.push(m)
        }
      }catch{message='저장된 업데이트를 확인할 수 없어 이전 버전을 사용해요.'}
    }
    previous.sort((a,b)=>b.revision-a.revision)
    const current=previous.length?previous[0].revision:builtIn
    const m=JSON.parse(await download('version.json?check='+Math.floor(Date.now()/60000)))
    if(!authentic(m))throw new Error('signature')
    if(m.revision>current){
      const code=await download('HaruApp.js?rev='+m.revision)
      if(sha256(code)!==m.hash)throw new Error('hash')
      fs.writeString(path('app-'+m.revision+'.js'),code)
      verified(m)
      candidate=m
    }
  }catch(e){
    message='업데이트 확인 실패 · 기기에 저장된 버전으로 실행합니다.'
    console.log(String(e))
  }
  for(const m of candidate?[candidate,...previous]:previous){
    let started=false
    try{
      const app=importModule(verified(m))
      await app.runPlanner(m===candidate?'새 버전을 적용했어요.':message,()=>{
        started=true
        if(m!==candidate)return
        try{
          fs.writeString(path('release-'+m.revision+'.json'),JSON.stringify(m))
          // Keep the latest working release, its predecessor and the embedded version.
          for(const old of previous.slice(1)){
            fs.remove(path('release-'+old.revision+'.json'))
            fs.remove(path('app-'+old.revision+'.js'))
          }
        }catch(e){console.log(String(e))}
      })
      return
    }catch(e){
      if(started)throw e
      console.log(String(e))
      message='새 버전을 열 수 없어 이전 버전으로 실행합니다.'
    }
  }
  await runPlanner(message)
}
await launch()
Script.complete()
