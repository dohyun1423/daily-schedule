// Scriptable bootstrap. The public modulus and minimum release are pinned at build time.
const publicN = 'PUBLIC_MODULUS'
const builtIn = RELEASE_NUMBER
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
