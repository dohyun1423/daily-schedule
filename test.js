const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const crypto = require('node:crypto')
const host = fs.readFileSync('ios.js','utf8')
const pending = new Map([['other',{}],['harugyeol.old',{}]])
class Notification {
  static async allPending(){return [...pending.keys()].map(identifier=>({identifier}))}
  static async removePending(ids){ids.forEach(id=>pending.delete(id))}
  setWeeklyTrigger(...args){this.weekly=args}
  setTriggerDate(d){this.date=d}
  async schedule(){pending.set(this.identifier,this)}
}
const {plan,sync} = new Function('Notification','URLScheme',host.split('await runPlanner()')[0]+';return {plan,sync}')(Notification,{forRunningScript:()=>''})
const x={name:'한국사',days:[6,1],start:'23:57',end:'23:59',alarm:2,id:'abc'}
const data={items:[x]}
const jobs=plan(data,new Date())
assert.equal(jobs.length,4)
assert.deepEqual(jobs[1].weekly,[1,0,2,true])
assert.deepEqual(jobs[2].weekly,[2,23,57,true])
const one={items:[{...x,days:null,date:'2026-12-31'}]}
assert.equal(plan(one,new Date(2026,11,31,23,59))[0].date.getFullYear(),2027)
assert.equal(plan(one,new Date(2027,0,2)).length,0)
async function testUpdates(){
  const manifest=JSON.parse(fs.readFileSync('version.json','utf8'))
  const app=fs.readFileSync('HaruApp.js','utf8')
  const files=new Map()
  const fm={
    documentsDirectory:()=>'/local',joinPath:(dir,name)=>dir+'/'+name,
    fileExists:name=>files.has(name),createDirectory(){},
    listContents:()=>[...files.keys()].map(k=>k.split('/').pop()),
    readString:k=>files.get(k),writeString:(k,v)=>files.set(k,v),remove:k=>files.delete(k)
  }
  const raw=fs.readFileSync('Haru.js','utf8').split('await launch()')[0]
  let server=manifest,source=app,broken=false,loads=0,result,downloads=0
  class Request{
    constructor(url){this.url=url;this.response={statusCode:200}}
    async loadString(){
      if(!server)throw Error('offline')
      if(this.url.includes('version.json'))return JSON.stringify(server)
      downloads++
      return source
    }
  }
  function importModule(name){
    loads++
    assert.equal(files.get(name),app)
    const module={exports:{}}
    new Function('module',app)(module)
    assert.equal(typeof module.exports.runPlanner,'function')
    return {async runPlanner(message,ready){
      if(broken)throw Error('startup failure')
      ready();result='updated'
    }}
  }
  const runtime=rev=>new Function('FileManager','Request','importModule','console',
    raw.replace('const builtIn = '+manifest.revision,'const builtIn = '+rev)+
    ';runPlanner=async()=>{return fallback()}; return {launch,sha256,authentic};function fallback(){FileManager.fallback()}'
  )({local:()=>fm,fallback:()=>{result='embedded'}},Request,importModule,{log(){}})
  const {authentic,sha256,launch}=runtime(manifest.revision-1)
  for(const s of ['','abc','a'.repeat(56),'한글 🟣',app]){
    assert.equal(sha256(s),crypto.createHash('sha256').update(s).digest('hex'))
  }
  assert.ok(authentic(manifest))
  assert.ok(!authentic({...manifest,revision:1+manifest.revision}))
  assert.ok(!authentic({...manifest,signature:'0'.repeat(manifest.signature.length)}))
  if(sha256(app)!==manifest.hash){
    if(process.argv.includes('--release'))throw Error('Unsigned bundle')
    console.log('Preview mode: run node test.js --release after signing to check installation')
    return
  }
  await runtime(manifest.revision).launch()
  assert.equal(downloads,0)
  server={...manifest,revision:manifest.revision+1}
  await launch();assert.equal(downloads,0)
  server=manifest;source=app+'!'
  await launch();assert.equal(loads,0);assert.equal(result,'embedded')
  source=app;broken=true
  await launch();assert.equal(result,'embedded')
  assert.ok(!fm.listContents().some(n=>n.endsWith('.json')))
  broken=false
  await launch();assert.equal(result,'updated')
  const count=downloads
  await launch();assert.equal(downloads,count)
  server=null;result=''
  await launch();assert.equal(result,'updated')
  files.set('/local/haru-releases/app-'+manifest.revision+'.js','modified')
  await launch();assert.equal(result,'embedded')
  console.log('PASS: signature, module install, no duplicate download, offline launch, corruption and rollback')
}
async function test(){
  await testUpdates()
  await sync(data)
  assert.equal(pending.size,5)
  x.start='10:00';x.alarm=1
  await sync(data)
  assert.equal(pending.size,3)
  assert.deepEqual(pending.get('harugyeol.abc.1.0').weekly,[2,10,0,true])
  await sync({items:[]})
  assert.deepEqual([...pending.keys()],['other'])
  const nodes={}
  const el=id=>nodes[id]??={style:{},showModal(){},close(){}}
  const context={document:{getElementById:el,querySelector:el},window:{scrollTo(){}},localStorage:{getItem(){},setItem(){}},setInterval(){},setTimeout(){},clearTimeout(){}}
  const run=code=>vm.runInNewContext(code,context)
  run(fs.readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0])
  run("Date.now=()=>12345;pick('2026-12-15');edit();$('task').value='면접';$('editor').onsubmit({preventDefault(){}})")
  run("go(2);weekday=2;edit();$('task').value='한국사';$('editor').onsubmit({preventDefault(){}});go(0)")
  assert.equal(run('entries(date).length'),2)
  run('toggle(data.items[1].id)')
  assert.match(nodes.view.innerHTML,/1 \/ 2 완료/)
  run("pick('2026-12-22')")
  assert.match(nodes.view.innerHTML,/0 \/ 1 완료/)
  run("edit(data.items[1].id);$('remove').onclick();$('remove').onclick()")
  assert.equal(run('entries(date).length'),0)
  assert.doesNotMatch(nodes.nav.innerHTML,/하루/)
  assert.equal((nodes.nav.innerHTML.match(/<button/g)||[]).length,3)
  run("pick('2026-12-31');edit();$('task').value='여행';$('start').value='18:00';$('end').value='11:00';$('editor').onsubmit({preventDefault(){}})")
  assert.ok(nodes.error.textContent)
  run("$('until').value='2027-01-02';$('custom').value='#15a5a3';$('custom').oninput();$('editor').onsubmit({preventDefault(){}})")
  assert.match(nodes.view.innerHTML,/18:00<small>24:00/)
  const trip=run("data.items.find(v=>v.name==='여행')")
  assert.equal(trip.color,'#15a5a3')
  assert.equal(plan({items:[trip]},new Date(2026,11,30)).length,1)
  assert.equal(plan({items:[trip]},new Date(2027,0,1)).length,0)
  run("pick('2027-01-01')")
  assert.match(nodes.view.innerHTML,/00:00<small>24:00/)
  assert.match(nodes.view.innerHTML,/#15a5a3/)
  run("pick('2027-01-02')")
  assert.match(nodes.view.innerHTML,/00:00<small>11:00/)
  run("edit(entries(date)[0].id)")
  assert.equal(nodes.swatch.style.background,'#15a5a3')
  run("$('custom').value='#112233';$('custom').onchange();$('editor').onsubmit({preventDefault(){}})")
  assert.equal(run('entries(date)[0].color'),'#112233')
  assert.equal(run("entries(new Date(2027,0,3)).length"),0)
  run("edit(entries(date)[0].id);$('remove').onclick();$('remove').onclick()")
  assert.equal(run("entries(new Date(2026,11,31)).length"),0)
  run("go(2);edit();$('task').value='공부';$('custom').value='#ff1122';$('custom').oninput();$('editor').onsubmit({preventDefault(){}})")
  assert.equal(run('data.items.at(-1).color'),'#ff1122')
  run(`{
    const today=dateKey(new Date()),weekday=new Date().getDay()
    data.items=[
      {id:'trip',name:'여행',date:'2000-01-01',endDate:'2099-12-31',start:'17:00',end:'12:00',color:'#51bbaa',alarm:0},
      {id:'run',name:'운동',days:[weekday],start:'08:00',end:'09:00',color:0,alarm:0},
      {id:'plan',name:'약속',date:today,start:'08:20',end:'09:30',color:1,alarm:0}
    ]
    go(1)
  }`)
  assert.match(nodes.view.innerHTML,/오늘 일정.*시간표.*시계형 일과표/)
  assert.match(nodes.view.innerHTML,/08:00<small>09:00/)
  assert.doesNotMatch(nodes.view.innerHTML,/clock-face/)
  run("setTodayMode('clock')")
  assert.match(nodes.view.innerHTML,/clock-face/)
  assert.match(nodes.view.innerHTML,/00:00–24:00/)
  assert.match(nodes.view.innerHTML,/08:00–09:00/)
  assert.match(nodes.view.innerHTML,/08:20–09:30/)
  assert.equal(run("clockPath(0,1440,109).split(' A ').length"),3)
  assert.equal((nodes.view.innerHTML.match(/<circle cx="160" cy="160"/g)||[]).length,3)
  run("toggle('run')")
  assert.match(nodes.view.innerHTML,/1 \/ 3 완료/)
  run("go(0);go(1)")
  assert.match(nodes.view.innerHTML,/clock-face/)
  assert.equal(nodes.todayButton.textContent,'달력으로')
  assert.doesNotMatch(nodes.nav.innerHTML,/오늘 일정/)
  console.log('PASS: today navigation, table, 24-hour clock, overlaps and completion')
  console.log('PASS: navigation, date range, one start alarm, custom color and re-selection')
  console.log('PASS: calendar, routine, completion, removal, midnight, notification reconciliation')
  let saved, close, report
  const dismissed=new Promise(resolve=>{close=resolve})
  const fm={documentsDirectory:()=>'',joinPath:(_,name)=>name,fileExists:()=>false,createDirectory(){},listContents:()=>[],writeString:(_,s)=>{saved=JSON.parse(s)}}
  const ios=vm.createContext({...context,scrollTo(){}})
  ios.window=ios
  class WebView {
    async loadHTML(html){vm.runInContext(html.split('<script>')[1].split('</script>')[0],ios)}
    present(fullscreen){assert.equal(fullscreen,false);return dismissed}
    async evaluateJavaScript(js,callback){
      assert.ok(!callback)
      const value=vm.runInContext(js,ios)
      if(js.includes('toast('))report()
      return value
    }
  }
  const execute=new (async()=>{}).constructor('FileManager','WebView','Notification','URLScheme','Script','Timer','Request',fs.readFileSync('Haru.js','utf8'))
  const running=execute({local:()=>fm},WebView,Notification,{forRunningScript:()=>''},{complete(){}},{schedule:(_,repeats,cb)=>setTimeout(cb,5)},class {
    response={statusCode:200}
    async loadString(){return fs.readFileSync('version.json','utf8')}
  })
  const timeout=setTimeout(()=>{console.error('bridge timeout');process.exit(1)},3000)
  await new Promise(resolve=>setImmediate(resolve))
  const written=new Promise(resolve=>{report=resolve})
  vm.runInContext("go(2);weekday=1;edit();$('task').value='코테';$('editor').onsubmit({preventDefault(){}})",ios)
  await written
  assert.equal(saved.items[0].name,'코테')
  assert.ok(pending.has('harugyeol.'+saved.items[0].id+'.1.0'))
  close()
  await running
  clearTimeout(timeout)
  console.log('PASS: bundled WebView mock, local storage and notification bridge')
}
test().catch(e=>{console.error(e);process.exitCode=1})
