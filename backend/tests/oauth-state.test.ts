import test from 'node:test';
import assert from 'node:assert/strict';

test('Google OAuth initiation binds state to HttpOnly cookie and rejects missing or incorrect state before token exchange',async()=>{
  process.env.GOOGLE_CLIENT_ID='test-client';process.env.GOOGLE_CLIENT_SECRET='test-secret';process.env.GOOGLE_CALLBACK_URL='https://example.test/backend/auth/google/callback';process.env.FRONTEND_URL='https://example.test';
  const {createApp}=await import('../src/app.js');
  const server=createApp().listen(0);await new Promise<void>(resolve=>server.once('listening',resolve));
  const addr=server.address();assert.ok(addr&&typeof addr!=='string');const url=`http://127.0.0.1:${addr.port}`;
  try {
    const start=await fetch(`${url}/auth/google`,{redirect:'manual'});assert.equal(start.status,302);
    const location=new URL(start.headers.get('location')!);const state=location.searchParams.get('state');
    assert.match(state!,/^[a-f0-9]{64}$/);const cookie=start.headers.get('set-cookie')!;assert.match(cookie,/HttpOnly/i);assert.match(cookie,/SameSite=Lax/i);assert.match(cookie,new RegExp(`googleLoginState=${state}`));
    const bad=await fetch(`${url}/auth/google/callback?code=fake&state=${'a'.repeat(64)}`,{redirect:'manual',headers:{cookie:cookie.split(';')[0]!}});
    assert.equal(bad.status,302);assert.match(bad.headers.get('location')!,/error=authentication_failed/);assert.match(bad.headers.get('set-cookie')!,/googleLoginState=/);
    const missing=await fetch(`${url}/auth/google/callback?code=fake`,{redirect:'manual'});assert.equal(missing.status,302);assert.match(missing.headers.get('location')!,/error=authentication_failed/);
  } finally {await new Promise<void>(resolve=>server.close(()=>resolve()));}
});

test('mocked full Google callback issues a session and redirects without placing access token in the query',async()=>{
  const passport=(await import('../src/modules/auth/passport.js')).default;
  const strategy=(passport as any)._strategy('google');
  assert.ok(strategy);
  const {AuthService}=await import('../src/modules/auth/auth.service.js');
  const {generateAccessToken}=await import('../src/modules/auth/jwt.js');
  const user={id:42,google_id:'12345678901234567890',email:'person@example.test',name:'Person',avatar:null,created_at:'',updated_at:''};
  const oldGetToken=strategy._oauth2.getOAuthAccessToken,oldProfile=strategy.userProfile;
  const oldFind=AuthService.prototype.findUserByGoogleId,oldCreate=AuthService.prototype.createSession;
  strategy._oauth2.getOAuthAccessToken=(_code:any,_params:any,cb:any)=>cb(null,'fake-google-access','fake-google-refresh',{});
  strategy.userProfile=(_token:any,cb:any)=>cb(null,{id:user.google_id,emails:[{value:user.email}],displayName:user.name,photos:[]});
  AuthService.prototype.findUserByGoogleId=async()=>user;
  AuthService.prototype.createSession=async()=>({accessToken:generateAccessToken({userId:user.id,email:user.email,googleId:user.google_id}),refreshToken:'fake-site-refresh'});
  const {createApp}=await import('../src/app.js');const server=createApp().listen(0);await new Promise<void>(r=>server.once('listening',r));
  const addr=server.address();assert.ok(addr&&typeof addr!=='string');const url=`http://127.0.0.1:${addr.port}`;
  try {
    const start=await fetch(`${url}/auth/google`,{redirect:'manual'});const state=new URL(start.headers.get('location')!).searchParams.get('state');
    const cookie=start.headers.get('set-cookie')!.split(';')[0]!;
    const callback=await fetch(`${url}/auth/google/callback?code=fake&state=${state}`,{redirect:'manual',headers:{cookie}});
    assert.equal(callback.status,302);const location=new URL(callback.headers.get('location')!);
    assert.equal(location.origin,'https://example.test');assert.equal(location.pathname,'/auth/callback');assert.equal(location.search,'');
    const token=new URLSearchParams(location.hash.slice(1)).get('token');assert.ok(token);assert.doesNotMatch(location.href,/fake-google-access|fake-site-refresh/);
    const cookies=callback.headers.get('set-cookie')!;assert.match(cookies,/refreshToken=fake-site-refresh/);assert.match(cookies,/HttpOnly/i);
    const me=await fetch(`${url}/auth/me`,{headers:{authorization:`Bearer ${token}`}});
    assert.equal(me.status,200);assert.equal((await me.json() as any).data.googleId,user.google_id);
  } finally {strategy._oauth2.getOAuthAccessToken=oldGetToken;strategy.userProfile=oldProfile;AuthService.prototype.findUserByGoogleId=oldFind;AuthService.prototype.createSession=oldCreate;await new Promise<void>(r=>server.close(()=>r()));}
});
