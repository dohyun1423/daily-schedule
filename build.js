const fs = require('node:fs')
const crypto = require('node:crypto')
const read = name => fs.readFileSync(name,'utf8').replace(/\r\n/g,'\n')
const privateFile = '.haru-private.pem'
if(process.argv.includes('--init')){
  if(fs.existsSync('public.pem')||fs.existsSync('haru-public.key'))throw new Error('Signing key already configured')
  const pair=crypto.generateKeyPairSync('rsa',{modulusLength:3072,publicExponent:65537})
  fs.writeFileSync(privateFile,pair.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600})
  fs.writeFileSync('haru-public.key',pair.publicKey.export({type:'spki',format:'pem'}),{flag:'wx'})
}
const pub=crypto.createPublicKey(read('haru-public.key'))
const {n,e}=pub.export({format:'jwk'})
if(e!=='AQAB')throw new Error('Unexpected exponent')
const modulus=Buffer.from(n,'base64url').toString('hex')
const app=read('ios.js').replace('/*HTML*/""',()=>JSON.stringify(read('index.html')))
const source=app+'\nmodule.exports = {runPlanner}\n'
const hash=crypto.createHash('sha256').update(source).digest('hex')
let manifest=fs.existsSync('version.json')?JSON.parse(read('version.json')):null
const revision=Number(process.argv.find(s=>s.startsWith('--release='))?.split('=')[1])
if(process.argv.some(s=>s.startsWith('--release='))){
  if(!Number.isSafeInteger(revision)||revision<1||revision<=(manifest?.revision||0))throw new Error('Increase the release number')
  const payload=Buffer.from('haru-v1:'+revision+':'+hash)
  const sig=crypto.sign('sha256',payload,read(privateFile))
  if(!crypto.verify('sha256',payload,pub,sig))throw new Error('Wrong signing key')
  manifest={revision,hash,signature:sig.toString('hex')}
  fs.writeFileSync('version.json',JSON.stringify(manifest,null,2)+'\n')
}else if(hash!==manifest?.hash){
  console.warn('Local preview only. Sign a new release before publishing.')
}
const loader=read('loader.js').replace('PUBLIC_MODULUS',modulus).replace('RELEASE_NUMBER',String(manifest?.revision||0))
const bundle=app+'\n'+loader
fs.writeFileSync('HaruApp.js',source)
fs.writeFileSync('Haru.js',bundle)
fs.writeFileSync('Haru.txt',bundle)
