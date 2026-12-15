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
  const html = /*HTML*/""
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
      if (raw === 'test') {
        try {
          const n = new Notification()
          n.identifier = 'haruTest.single'
          n.title = '하루결 · 알림 테스트'
          n.body = '일정 시작 알림도 이렇게 표시돼요.'
          n.sound = 'default'
          n.setTriggerDate(new Date(Date.now()+30000))
          await n.schedule()
          await report('테스트 알림을 예약했어요. 화면을 잠그고 30초 기다려 보세요.')
        } catch {
          await report('테스트 예약 실패 · 설정에서 Scriptable 알림 권한을 확인하세요.')
        }
        continue
      }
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
