const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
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
async function test(){
  await sync(data)
  assert.equal(pending.size,5)
  x.start='10:00';x.alarm=1
  await sync(data)
  assert.equal(pending.size,3)
  assert.deepEqual(pending.get('harugyeol.abc.1.0').weekly,[2,10,0,true])
  await sync({items:[]})
  assert.deepEqual([...pending.keys()],['other'])
  const nodes={}
  const el=id=>nodes[id]??={showModal(){},close(){}}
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
  console.log('PASS: calendar, routine, completion, removal, midnight, notification reconciliation')
  let saved, close, report
  const dismissed=new Promise(resolve=>{close=resolve})
  const received=new Promise(resolve=>{report=resolve})
  const fm={documentsDirectory:()=>'',joinPath:(_,name)=>name,fileExists:()=>false,writeString:(_,s)=>{saved=JSON.parse(s)}}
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
  const execute=new (async()=>{}).constructor('FileManager','WebView','Notification','URLScheme','Script','Timer',fs.readFileSync('Haru.js','utf8'))
  const running=execute({local:()=>fm},WebView,Notification,{forRunningScript:()=>''},{complete(){}},{schedule:(_,repeats,cb)=>setTimeout(cb,5)})
  const timeout=setTimeout(()=>{console.error('bridge timeout');process.exit(1)},3000)
  await new Promise(resolve=>setImmediate(resolve))
  nodes.testAlarm.onclick()
  await received
  assert.ok(pending.has('haruTest.single'))
  const written=new Promise(resolve=>{report=resolve})
  vm.runInContext("go(2);weekday=1;edit();$('task').value='코테';$('editor').onsubmit({preventDefault(){}})",ios)
  await written
  assert.equal(saved.items[0].name,'코테')
  assert.ok(pending.has('harugyeol.'+saved.items[0].id+'.1.0'))
  close()
  await running
  clearTimeout(timeout)
  console.log('PASS: bundled WebView mock, test notification, local storage bridge')
}
test().catch(e=>{console.error(e);process.exitCode=1})
