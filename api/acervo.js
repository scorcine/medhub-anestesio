const { createHash, timingSafeEqual } = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { get } = require('@vercel/blob');
const ACCESS_HASH = Buffer.from('3e9056c692c3fe5d8eb0ffa13c3b35750b60956a762ce5803ad8b22951d46107', 'hex');
const HOST = 'https://k0gca0z1dzc3az8y.private.blob.vercel-storage.com/';
const COOKIE = 'medhub_acervo';
const thematicImage = /^me1-tematico-v1\/imagens\/p(0[1-9]|1[0-9])\/me1_ponto_\1_\d{3}(?:_rec|_rev)?_\d{2}\.png$/;
function valid(token) {
  return typeof token === 'string' && token.length <= 128 && timingSafeEqual(createHash('sha256').update(token).digest(), ACCESS_HASH);
}
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const image = req.method === 'GET';
  if (!image && req.method !== 'POST') return res.status(405).json({error:'Método não permitido'});
  let body=req.body;
  let name;
  if (image) {
    name = new URL(req.url,'http://localhost').searchParams.get('figura');
    if (!thematicImage.test(name)) return res.status(404).end();
  } else {
    if (typeof body==='string') { try { body=JSON.parse(body); } catch { return res.status(400).end(); } }
    if (!body || typeof body!=='object') return res.status(400).end();
    if (body.action==='login') {
      if (!valid(body.token)) return res.status(401).json({error:'Acesso inválido'});
      res.setHeader('Set-Cookie', COOKIE+'='+body.token+'; HttpOnly; Secure; SameSite=Strict; Path=/api/acervo; Max-Age=31536000');
      return res.status(200).json({ok:true});
    }
    if (body.action==='logout') {
      res.setHeader('Set-Cookie', COOKIE+'=; HttpOnly; Secure; SameSite=Strict; Path=/api/acervo; Max-Age=0');
      return res.status(200).json({ok:true});
    }
    name=body.name;
  }
  // Quiz e simulados do ME1 ficam abertos até a página de login ficar pronta.
  const me1=image||name==='me1-questoes.zip'||name==='me1-ponto-01-revisado-v2.zip'||name==='me1-tematico-v1.zip'||name==='me1-tematico-v2.zip'||
    (typeof name==='string'&&/^me1-simulados-v[12](?:\.json|-\d{3}-\d{2}\.bin)$/.test(name));
  if (!me1) {
    const cookie=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='));
    if (!valid(cookie?.slice(COOKIE.length+1))) return res.status(401).json({error:'Acesso privado necessário'});
    if (typeof name!=='string'|| !/^(me1-bank\.zip|catalogo\.json|[a-f0-9]{24}\.(pdf|xlsx)|lote-[0-9]+\.zip)$/.test(name)) {
      return res.status(400).json({error:'Arquivo inválido'});
    }
  }
  try {
    let stream;
    if (me1) {
      const storeId=process.env.ME1_STORE_ID;
      if (!storeId) return res.status(404).json({error:'Acervo ME1 não conectado'});
      const blob=await get(name,{access:'private',storeId});
      if (!blob) return res.status(404).json({error:'Arquivo não disponível'});
      stream=blob.stream;
    } else {
      const token=process.env.BLOB_READ_WRITE_TOKEN;
      if (!token) return res.status(503).json({error:'Acervo não conectado'});
      const r=await fetch(HOST+name,{headers:{Authorization:'Bearer '+token},redirect:'error'});
      if (r.status===404) return res.status(404).json({error:'Arquivo não disponível'});
      if (!r.ok) return res.status(502).json({error:'Acervo temporariamente indisponível'});
      stream=r.body;
    }
    if (!stream) return res.status(502).json({error:'Acervo temporariamente indisponível'});
    const types={zip:'application/zip',json:'application/json',pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
    res.setHeader('Content-Type',image?'image/png':types[name.split('.').pop()]||'application/octet-stream');
    if (!image) res.setHeader('Content-Disposition','attachment; filename="'+name+'"');
    res.status(200);
    await pipeline(Readable.fromWeb(stream),res);
  } catch (_) { if (!res.headersSent) res.status(502).json({error:'Falha ao acessar o acervo'}); else res.destroy(); }
};
