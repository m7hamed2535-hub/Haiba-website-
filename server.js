const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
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
const sessions=new Map(),fails=new Map();
const hash=s=>crypto.createHash('sha256').update(String(s)).digest();
const token=q=>/(?:^|; )s=([a-f0-9]{64})/.exec(q.headers.cookie||'')?.[1];
async function body(q){if(!q.headers['content-type']?.startsWith('application/json'))throw 0;let s='';for await(const c of q){s+=c;if(s.length>4e6)throw 0}return JSON.parse(s)}
http.createServer(async(q,res)=>{
const json=(code,o,h={})=>{res.writeHead(code,{'Content-Type':'application/json',...h});res.end(JSON.stringify(o))};
const file=(f,type)=>fs.readFile(f,(e,d)=>{res.writeHead(e?404:200,{'Content-Type':type});res.end(e?'':d)});
res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Cache-Control','no-store');
try{
const u=new URL(q.url,'http://x'),r=(q.method==='HEAD'?'GET':q.method)+' '+u.pathname;
if(r==='GET /')return file(path.join(__dirname,'index.html'),'text/html; charset=utf-8');
if(r==='GET /admin')return file(path.join(__dirname,'admin.html'),'text/html; charset=utf-8');
const up=/^GET \/uploads\/([a-f0-9]+\.jpg)$/.exec(r);if(up)return file(DIR+'/uploads/'+up[1],'image/jpeg');
if(r==='GET /api/shop')return json(200,{settings:settings(),products:Object.fromEntries(all('products').filter(x=>x.data.on).map(x=>[x.id,x.data]))});
if(r==='POST /api/orders'){
 const b=await body(q),st=settings(),state=num(b.state),used={};
 const items=b.items.map(x=>{const p=getP(+x.id),n=num(x.q);used[x.id]=(used[x.id]||0)+n;
  if(!p?.on||!n||used[x.id]>p.q||!p.sz.includes(x.s)||!p.c.includes(x.c))throw 0;
  return{id:+x.id,name:p.n[0],s:x.s,c:x.c,q:n,price:p.p}});
 if(!items.length||state===null||state>17||!clean(b.name)||!clean(b.area))throw 0;
 const fee=state?st.feeOther:st.feeK,total=items.reduce((a,i)=>a+i.price*i.q,fee);
 const o={name:clean(b.name),state:STATES[state],area:clean(b.area),notes:clean(b.notes),items,fee,total};
 if(+b.total!==total)return json(409,{error:'Prices or fees changed. Reload the page.'});
 return json(200,{id:Number(db.prepare('INSERT INTO orders(data) VALUES(?)').run(JSON.stringify(o)).lastInsertRowid)});
}
if(r==='POST /api/login'){
 const b=await body(q),ip=(process.env.TRUST_PROXY&&q.headers['x-forwarded-for']?.split(',').pop().trim())||q.socket.remoteAddress,f=fails.get(ip),recent=f&&f.until>Date.now();
 if(recent&&f.n>=5)return json(429,{error:'Too many tries. Wait 15 minutes.'});
 if(!crypto.timingSafeEqual(hash(b.password),hash(PASS))){fails.set(ip,{n:recent?f.n+1:1,until:Date.now()+9e5});return json(401,{error:'Wrong password'})}
 const t=crypto.randomBytes(32).toString('hex');sessions.set(t,Date.now()+432e5);
 return json(200,{},{'Set-Cookie':`s=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${q.headers['x-forwarded-proto']==='https'?'; Secure':''}`});
}
if(!(sessions.get(token(q))>Date.now()))return json(401,{error:'Please log in'});
if(r==='GET /api/admin')return json(200,{products:all('products'),orders:all('orders'),settings:settings()});
if(r==='DELETE /api/admin/product'){const b=await body(q);db.prepare('DELETE FROM products WHERE id=?').run(+b.id);return json(200,{})}
if(q.method!=='POST')return json(404,{error:'Not found'});
const b=await body(q);
if(u.pathname==='/api/logout')sessions.delete(token(q));
else if(u.pathname==='/api/admin/photo'){
 const d=Buffer.from(String(b.data).split(',')[1]||'','base64');if(d.subarray(0,3).toString('hex')!=='ffd8ff')throw 0;
 const name=crypto.randomBytes(12).toString('hex')+'.jpg';fs.writeFileSync(DIR+'/uploads/'+name,d);return json(200,{url:'/uploads/'+name});
}else if(u.pathname==='/api/admin/product'){
 const p={k:['s','t','o'].includes(b.k)?b.k:'t',n:[clean(b.en),clean(b.ar)||clean(b.en)],p:num(b.price),q:num(b.stock),sz:list(b.sizes),c:list(b.colors,['ivory','black','char','sand','navy']),cat:list(b.cat).join(' '),d:[clean(b.den),clean(b.dar)],f:['',''],img:(b.img||[]).filter(x=>/^\/uploads\/[a-f0-9]+\.jpg$/.test(x)),on:!!b.on};
 if(!p.n[0]||p.p===null||p.q===null||!p.sz.length||!p.c.length)return json(400,{error:'Check name, price, stock, sizes and colors'});
 saveP(num(b.id),p);
}else if(u.pathname==='/api/admin/order'){
 const o=db.prepare('SELECT * FROM orders WHERE id=?').get(+b.id),done=s=>+(s==='confirmed'||s==='delivered');
 if(!o||!['submitted','confirmed','delivered','cancelled'].includes(b.status))throw 0;
 const delta=done(b.status)-done(o.status),items=JSON.parse(o.data).items;
 if(delta>0&&items.some(i=>!(getP(i.id)?.q>=i.q)))return json(400,{error:'Not enough stock'});
 if(delta)for(const i of items){const p=getP(i.id);if(p){p.q-=delta*i.q;saveP(i.id,p)}}
 db.prepare('UPDATE orders SET status=? WHERE id=?').run(b.status,o.id);
}else if(u.pathname==='/api/admin/settings'){
 const s={wa:clean(b.wa).replace(/\D/g,''),feeK:num(b.feeK),feeOther:num(b.feeOther),hero:/^\/uploads\/[a-f0-9]+\.jpg$/.test(b.hero)?b.hero:'',logo:/^\/uploads\/[a-f0-9]+\.jpg$/.test(b.logo)?b.logo:''};
 if(!s.wa||s.feeK===null||s.feeOther===null)throw 0;
 db.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify(s));
}else return json(404,{error:'Not found'});
json(200,{});
}catch{json(400,{error:'Request not accepted. Check the details or product stock.'})}
}).listen(process.env.PORT||3000,()=>console.log('HAIBA BRAND running'));
