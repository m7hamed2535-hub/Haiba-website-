const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net');
const {DatabaseSync}=require('node:sqlite');
const PASS=process.env.ADMIN_PASSWORD,DIR=process.env.DATA_DIR||path.join(__dirname,'data');
if(!PASS||PASS.length<10){console.error('Set ADMIN_PASSWORD (10+ characters)');process.exit(1)}
fs.mkdirSync(DIR+'/uploads',{recursive:true});
const db=new DatabaseSync(DIR+'/haiba.db');
db.exec(`CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,data TEXT,status TEXT DEFAULT 'submitted',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,data TEXT)`);
const getP=id=>{const r=db.prepare('SELECT data FROM products WHERE id=?').get(id);return r&&JSON.parse(r.data)};
const saveP=(id,p)=>id?db.prepare('UPDATE products SET data=? WHERE id=?').run(JSON.stringify(p),id):db.prepare('INSERT INTO products(data) VALUES(?)').run(JSON.stringify(p));
const all=t=>db.prepare(`SELECT * FROM ${t} ORDER BY id DESC`).all().map(r=>({...r,data:JSON.parse(r.data)}));
const settings=()=>JSON.parse(db.prepare('SELECT data FROM settings WHERE id=1').get().data);
if(db.prepare('INSERT OR IGNORE INTO settings VALUES(1,?)').run('{"wa":"249968017315","feeK":15000,"feeOther":25000}').changes)
 saveP(0,{k:'t',n:['High Waist Trousers','بنطال بخصر عالٍ'],p:70000,q:15,sz:['30','32','34','36'],c:['black','char','navy'],cat:'formal new best',d:['Classic trousers with a high waist.','بنطال كلاسيكي بخصر عالٍ.'],f:['',''],img:[],on:false});
const clean=v=>String(v??'').replace(/[<>"`\\]/g,'').trim().slice(0,500);
const num=v=>v!==''&&v!=null&&Number.isSafeInteger(+v)&&+v>=0?+v:null;
const list=(v,ok)=>clean(v).split(/[,،]/).map(s=>s.trim()).filter(s=>s&&(!ok||ok.includes(s)));
const STATES=['Khartoum','Al Jazirah','River Nile','Northern','Red Sea','Kassala','Gedaref','Sennar','Blue Nile','White Nile','North Kordofan','South Kordofan','West Kordofan','North Darfur','South Darfur','East Darfur','West Darfur','Central Darfur'];
const sessions=new Map(),fails=new Map(),orderLimits=new Map(),photoLimits=new Map();
const hash=s=>crypto.createHash('sha256').update(String(s)).digest();
const token=q=>/(?:^|; )s=([a-f0-9]{64})/.exec(q.headers.cookie||'')?.[1];
const clientIp=q=>{const cf=String(q.headers['cf-connecting-ip']||'').trim();if(net.isIP(cf))return cf;const forwarded=String(q.headers['x-forwarded-for']||'').split(',').map(x=>x.trim()).filter(Boolean);const last=forwarded.at(-1);return last&&net.isIP(last)?last:(q.socket.remoteAddress||'unknown')};
function trimBuckets(map){const now=Date.now();for(const [k,v] of map)if(v.until<=now)map.delete(k);while(map.size>10000)map.delete(map.keys().next().value)}
function blocked(map,key,max){const v=map.get(key);return !!v&&v.until>Date.now()&&v.count>=max}
function recordFailure(map,key,windowMs){const now=Date.now(),v=map.get(key);if(!v||v.until<=now)map.set(key,{count:1,until:now+windowMs});else v.count++;if(map.size>10000)trimBuckets(map)}
function consumeLimit(map,key,max,windowMs){const now=Date.now();let v=map.get(key);if(!v||v.until<=now){v={count:0,until:now+windowMs};map.set(key,v)}if(v.count>=max)return false;v.count++;if(map.size>10000)trimBuckets(map);return true}
let swept=0;function sweepSessions(){const now=Date.now();if(now-swept<300000)return;swept=now;for(const [k,v] of sessions)if(v<=now)sessions.delete(k)}
function sameOrigin(q){if(q.headers['sec-fetch-site']==='cross-site')return false;const o=q.headers.origin;if(!o)return true;try{return new URL(o).host.toLowerCase()===String(q.headers.host||'').toLowerCase()}catch{return false}}
async function body(q,max=256*1024){if(!q.headers['content-type']?.startsWith('application/json'))throw Object.assign(Error(),{statusCode:415});const len=Number(q.headers['content-length']||0);if(len>max)throw Object.assign(Error(),{statusCode:413});let s='',n=0;for await(const c of q){n+=c.length;if(n>max)throw Object.assign(Error(),{statusCode:413});s+=c}return JSON.parse(s)}
http.createServer(async(q,res)=>{
const json=(code,o,h={})=>{res.writeHead(code,{'Content-Type':'application/json',...h});res.end(JSON.stringify(o))};
const file=(f,type,h={})=>fs.readFile(f,(e,d)=>{res.writeHead(e?404:200,{'Content-Type':type,...h});res.end(e?'':d)});
const secure=String(q.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https';
res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Cache-Control','no-store');
res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self' 'unsafe-inline'; connect-src 'self'");
if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
sweepSessions();
try{
const u=new URL(q.url,'http://x'),r=(q.method==='HEAD'?'GET':q.method)+' '+u.pathname;
if(u.pathname.startsWith('/api/')&&['POST','PUT','PATCH','DELETE'].includes(q.method)&&!sameOrigin(q))return json(403,{error:'Cross-origin request blocked'});
if(r==='GET /')return file(path.join(__dirname,'index.html'),'text/html; charset=utf-8');
if(r==='GET /admin')return file(path.join(__dirname,'admin.html'),'text/html; charset=utf-8');
const up=/^GET \/uploads\/([a-f0-9]+\.jpg)$/.exec(r);if(up)return file(DIR+'/uploads/'+up[1],'image/jpeg',{'Cache-Control':'public, max-age=31536000, immutable'});
if(r==='GET /api/shop')return json(200,{settings:settings(),products:Object.fromEntries(all('products').filter(x=>x.data.on).map(x=>[x.id,x.data]))});
if(r==='POST /api/orders'){
 const ip=clientIp(q);if(!consumeLimit(orderLimits,ip,8,900000))return json(429,{error:'Too many order attempts. Please try again later.'});
 const b=await body(q,65536),st=settings(),state=num(b.state),used={};
 if(!b||!Array.isArray(b.items)||b.items.length<1||b.items.length>20)throw 0;
 const items=b.items.map(x=>{if(!x||typeof x!=='object')throw 0;const pid=num(x.id),p=pid!==null&&pid>0?getP(pid):null,n=num(x.q);if(!p?.on||n===null||n<1||n>10)throw 0;used[pid]=(used[pid]||0)+n;if(!Number.isSafeInteger(used[pid])||used[pid]>p.q||!p.sz.includes(x.s)||!p.c.includes(x.c))throw 0;return{id:pid,name:p.n[0],s:x.s,c:x.c,q:n,price:p.p}});
 const name=clean(b.name).slice(0,100),area=clean(b.area).slice(0,120),notes=clean(b.notes).slice(0,500);
 if(state===null||state>17||!name||!area)throw 0;
 const fee=state?st.feeOther:st.feeK,total=items.reduce((a,i)=>a+i.price*i.q,fee);if(!Number.isSafeInteger(total))throw 0;
 if(+b.total!==total)return json(409,{error:'Prices or fees changed. Reload the page.'});
 return json(200,{id:Number(db.prepare('INSERT INTO orders(data) VALUES(?)').run(JSON.stringify({name,state:STATES[state],area,notes,items,fee,total})).lastInsertRowid)});
}
if(r==='POST /api/login'){
 const b=await body(q,8192),ip=clientIp(q);if(blocked(fails,ip,5))return json(429,{error:'Too many tries. Wait 15 minutes.'});
 if(!crypto.timingSafeEqual(hash(b.password),hash(PASS))){recordFailure(fails,ip,900000);return json(401,{error:'Wrong password'})}
 fails.delete(ip);const t=crypto.randomBytes(32).toString('hex');sessions.set(t,Date.now()+432e5);
 return json(200,{},{'Set-Cookie':`s=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure?'; Secure':''}`});
}
if(!(sessions.get(token(q))>Date.now()))return json(401,{error:'Please log in'});
if(r==='GET /api/admin')return json(200,{products:all('products'),orders:all('orders'),settings:settings()});
if(r==='DELETE /api/admin/product'){const b=await body(q);db.prepare('DELETE FROM products WHERE id=?').run(+b.id);return json(200,{})}
if(q.method!=='POST')return json(404,{error:'Not found'});
const b=await body(q,u.pathname==='/api/admin/photo'?3900000:131072);
if(u.pathname==='/api/logout'){sessions.delete(token(q));return json(200,{},{'Set-Cookie':`s=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure?'; Secure':''}`})}
else if(u.pathname==='/api/admin/photo'){
 const ip=clientIp(q);if(!consumeLimit(photoLimits,ip,20,900000))return json(429,{error:'Upload limit reached. Please try later.'});
 const m=/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(b.data||''));if(!m)return json(400,{error:'Upload a valid JPEG image'});
 const d=Buffer.from(m[1],'base64');if(d.length>2800000||d.length<4||d.subarray(0,3).toString('hex')!=='ffd8ff'||d[d.length-2]!==255||d[d.length-1]!==217)return json(400,{error:'Image is invalid or too large'});
 const name=crypto.randomBytes(12).toString('hex')+'.jpg';fs.writeFileSync(DIR+'/uploads/'+name,d);return json(200,{url:'/uploads/'+name});
}else if(u.pathname==='/api/admin/product'){
 const p={k:['s','t','o'].includes(b.k)?b.k:'t',n:[clean(b.en),clean(b.ar)||clean(b.en)],p:num(b.price),q:num(b.stock),sz:list(b.sizes),c:list(b.colors,['ivory','black','char','sand','navy']),cat:list(b.cat).join(' '),d:[clean(b.den),clean(b.dar)],f:['',''],img:(b.img||[]).filter(x=>/^\/uploads\/[a-f0-9]+\.jpg$/.test(x)),on:!!b.on};
 if(!p.n[0]||p.p===null||p.q===null||!p.sz.length||!p.c.length)return json(400,{error:'Check name, price, stock, sizes and colors'});
 const productId=num(b.id);if(productId===0)return json(400,{error:'Invalid product id'});saveP(productId,p);
}else if(u.pathname==='/api/admin/order'){
 db.exec('BEGIN IMMEDIATE');try{
 const o=db.prepare('SELECT * FROM orders WHERE id=?').get(+b.id),done=s=>+(s==='confirmed'||s==='delivered');
 if(!o||!['submitted','confirmed','delivered','cancelled'].includes(b.status))throw 0;
 const delta=done(b.status)-done(o.status),items=JSON.parse(o.data).items;
 if(delta>0&&items.some(i=>!(getP(i.id)?.q>=i.q))){db.exec('ROLLBACK');return json(400,{error:'Not enough stock'})}
 if(delta)for(const i of items){const p=getP(i.id);if(p){p.q-=delta*i.q;saveP(i.id,p)}}
 db.prepare('UPDATE orders SET status=? WHERE id=?').run(b.status,o.id);db.exec('COMMIT');
 }catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
}else if(u.pathname==='/api/admin/settings'){
 const s={wa:clean(b.wa).replace(/\D/g,''),feeK:num(b.feeK),feeOther:num(b.feeOther),hero:/^\/uploads\/[a-f0-9]+\.jpg$/.test(b.hero)?b.hero:'',logo:/^\/uploads\/[a-f0-9]+\.jpg$/.test(b.logo)?b.logo:''};
 if(!s.wa||s.feeK===null||s.feeOther===null)throw 0;
 db.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify(s));
}else return json(404,{error:'Not found'});
json(200,{});
}catch(e){json(e.statusCode||400,{error:e.statusCode===413?'Request too large':e.statusCode===415?'JSON request required':'Request not accepted. Check the details or product stock.'})}
}).listen(process.env.PORT||3000,()=>console.log('HAIBA BRAND running'));
