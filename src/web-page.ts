/** The single-page control panel served by the local web UI (src/web.ts). */
export const PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>mcp-telegram</title>
<style>
:root{
  --bg:#f4f5f7; --card:#fff; --border:#e4e7eb; --text:#15181d; --muted:#6b7280;
  --accent:#229ed9; --accent-press:#1c87b8; --danger:#e5484d; --ok:#1f9d55;
  --shadow:0 1px 2px rgba(16,24,40,.06),0 1px 3px rgba(16,24,40,.04);
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; --radius:14px;
}
@media (prefers-color-scheme:dark){
  :root{ --bg:#0f1216; --card:#171b21; --border:#272d36; --text:#e7eaee;
    --muted:#9aa3af; --accent:#3aa9e0; --accent-press:#2f93c6; --shadow:none; }
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);
  font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:560px;margin:0 auto;padding:48px 20px 40px}
.head{display:flex;align-items:center;gap:14px;margin-bottom:26px}
.logo{width:44px;height:44px;flex:0 0 auto;border-radius:12px}
h1{font-size:20px;margin:0;letter-spacing:-.01em}
.sub{margin:2px 0 0;color:var(--muted);font-size:13px}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);
  box-shadow:var(--shadow);padding:22px;margin-bottom:16px}
.card h2{font-size:15px;margin:0 0 4px}
.card .hint{color:var(--muted);font-size:13px;margin:0 0 16px}
label{display:block;font-size:13px;font-weight:600;margin:0 0 6px}
input{width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:10px;
  background:var(--bg);color:var(--text);font-size:15px;font-family:inherit}
input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px rgba(34,158,217,.15)}
.field{margin-bottom:14px}
button{font:inherit;border:0;border-radius:10px;padding:11px 16px;cursor:pointer;font-weight:600}
.btn{background:var(--accent);color:#fff;width:100%}
.btn:hover{background:var(--accent-press)}
.btn:disabled{opacity:.55;cursor:default}
.btn-ghost{background:transparent;color:var(--text);border:1px solid var(--border);width:100%}
.btn-ghost:hover{border-color:var(--accent)}
.btn-danger{background:transparent;color:var(--danger);border:1px solid var(--border);width:100%}
.btn-danger:hover{border-color:var(--danger);background:rgba(229,72,77,.06)}
.tabs{display:flex;gap:6px;background:var(--bg);border:1px solid var(--border);
  border-radius:12px;padding:4px;margin-bottom:18px}
.tab{flex:1;text-align:center;padding:8px;border-radius:9px;color:var(--muted);
  background:transparent;font-weight:600;font-size:13px;cursor:pointer}
.tab.active{background:var(--card);color:var(--text);box-shadow:var(--shadow)}
.status{display:flex;align-items:center;gap:10px}
.dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
.dot.on{background:var(--ok)} .dot.off{background:var(--muted)}
.qrbox{display:flex;justify-content:center;padding:16px;background:#fff;
  border-radius:12px;border:1px solid var(--border)}
.qrbox svg{width:230px;height:230px;display:block}
.msg{font-size:13px;padding:10px 12px;border-radius:10px;margin-top:12px}
.msg.err{background:rgba(229,72,77,.1);color:var(--danger)}
.msg.ok{background:rgba(31,157,85,.1);color:var(--ok)}
.code{font-family:var(--mono);font-size:12.5px;background:var(--bg);border:1px solid var(--border);
  border-radius:10px;padding:12px;white-space:pre;overflow:auto;margin:0}
ul.examples{margin:0;padding-left:18px} ul.examples li{margin:7px 0}
.foot{color:var(--muted);font-size:12px;text-align:center;margin-top:8px;line-height:1.6}
.muted{color:var(--muted)} .center{text-align:center}
.sep{height:1px;background:var(--border);margin:16px 0}
.linkbtn{background:none;border:0;color:var(--accent);padding:0;font-size:13px;width:auto;cursor:pointer}
.spin{display:inline-block;width:14px;height:14px;border:2px solid var(--border);
  border-top-color:var(--accent);border-radius:50%;animation:s .7s linear infinite;vertical-align:-2px}
@keyframes s{to{transform:rotate(360deg)}}
a{color:var(--accent)}
</style>
</head>
<body>
<main class="wrap">
  <header class="head">
    <svg class="logo" viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg">
      <circle cx="120" cy="120" r="120" fill="#229ED9"/>
      <path fill="#fff" d="M54 118l116-45c5-2 10 1 8 9l-20 93c-1 6-5 7-10 4l-27-20-13 13c-2 2-3 3-6 3l2-29 52-47c2-2 0-3-3-1l-64 40-28-9c-6-2-6-6 1-9z"/>
    </svg>
    <div>
      <h1>mcp-telegram</h1>
      <p class="sub">Local control panel</p>
    </div>
  </header>

  <section id="view">
    <div class="card center muted"><span class="spin"></span> &nbsp;Checking session…</div>
  </section>

  <footer class="foot">
    Everything runs on your machine. Encrypted via Telegram&rsquo;s MTProto &mdash;<br/>
    your keys, session and messages never leave this computer except to Telegram.
  </footer>
</main>

<script>
var view = document.getElementById('view');
var method = 'qr', poll = null, lastKey = '';

function h(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }

function api(m, url, body){
  return fetch(url, {
    method: m, headers: {'Content-Type':'application/json'},
    body: body ? JSON.stringify(body) : undefined
  }).then(function(r){ return r.json(); });
}

function stopPoll(){ if(poll){ clearInterval(poll); poll=null; } }
function startPoll(){ stopPoll(); poll=setInterval(refresh,1500); refresh(); }
function refresh(){ api('GET','/api/login/state').then(renderLogin); }

// ---- top-level routing ----------------------------------------------------
function init(){
  stopPoll(); lastKey='';
  view.innerHTML = '<div class="card center muted"><span class="spin"></span> &nbsp;Checking session…</div>';
  api('GET','/api/status').then(function(s){
    if(!s.hasConfig) return renderConfig();
    if(s.authorized) return renderSignedIn(s.me);
    renderSignIn();
  });
}

// ---- step 1: API credentials ---------------------------------------------
function renderConfig(err){
  view.innerHTML =
    '<div class="card">' +
      '<h2>Telegram API credentials</h2>' +
      '<p class="hint">One-time setup. Get your own from ' +
        '<a href="https://my.telegram.org" target="_blank" rel="noreferrer">my.telegram.org</a> ' +
        '&rarr; <b>API development tools</b> &rarr; create an app.</p>' +
      '<div class="field"><label>api_id</label><input id="aid" type="text" inputmode="numeric" placeholder="1234567" /></div>' +
      '<div class="field"><label>api_hash</label><input id="ahash" type="text" placeholder="0123456789abcdef0123456789abcdef" /></div>' +
      (err ? '<div class="msg err">'+h(err)+'</div>' : '') +
      '<div style="margin-top:6px"><button class="btn" id="save">Save &amp; continue</button></div>' +
    '</div>';
  document.getElementById('save').onclick = function(){
    var apiId = document.getElementById('aid').value.trim();
    var apiHash = document.getElementById('ahash').value.trim();
    if(!/^[0-9]+$/.test(apiId)) return renderConfig('api_id must be a number');
    if(apiHash.length < 8) return renderConfig('api_hash looks too short');
    this.disabled = true; this.textContent = 'Saving…';
    api('POST','/api/config',{apiId:Number(apiId),apiHash:apiHash}).then(function(r){
      if(r.error) return renderConfig(r.error);
      init();
    });
  };
}

// ---- step 2: sign in ------------------------------------------------------
function renderSignIn(){
  view.innerHTML =
    '<div class="card">' +
      '<h2>Sign in to Telegram</h2>' +
      '<p class="hint">A normal Telegram device login. Nothing leaves this machine except to Telegram.</p>' +
      '<div class="tabs">' +
        '<div class="tab" id="tab-qr">QR code</div>' +
        '<div class="tab" id="tab-phone">Phone number</div>' +
      '</div>' +
      '<div id="signbody"></div>' +
      '<div class="center" style="margin-top:16px"><button class="linkbtn" id="resetkeys">Reset API keys</button></div>' +
    '</div>';
  document.getElementById('tab-qr').onclick = function(){ switchMethod('qr'); };
  document.getElementById('tab-phone').onclick = function(){ switchMethod('phone'); };
  document.getElementById('resetkeys').onclick = deleteKeys;
  switchMethod('qr');
}

function switchMethod(m){
  method = m;
  document.getElementById('tab-qr').className = 'tab' + (m==='qr'?' active':'');
  document.getElementById('tab-phone').className = 'tab' + (m==='phone'?' active':'');
  stopPoll(); lastKey='';
  api('POST','/api/login/cancel').then(function(){
    if(m==='qr'){
      document.getElementById('signbody').innerHTML =
        '<div class="center muted"><span class="spin"></span> &nbsp;Generating QR…</div>';
      api('POST','/api/login/qr').then(function(){ startPoll(); });
    } else {
      renderPhoneForm();
    }
  });
}

function renderPhoneForm(err){
  document.getElementById('signbody').innerHTML =
    '<div class="field"><label>Phone number</label>' +
      '<input id="phone" type="tel" placeholder="+1 555 123 4567" /></div>' +
    '<p class="hint" style="margin:-4px 0 14px">Include the country code. A login code is sent in Telegram or by SMS.</p>' +
    (err ? '<div class="msg err">'+h(err)+'</div>' : '') +
    '<button class="btn" id="sendcode">Send code</button>';
  var inp = document.getElementById('phone'); inp.focus();
  document.getElementById('sendcode').onclick = function(){
    var phone = inp.value.trim();
    if(phone.length < 5) return renderPhoneForm('Enter a valid phone number');
    this.disabled = true; this.innerHTML = 'Sending… <span class="spin"></span>';
    api('POST','/api/login/phone',{phone:phone}).then(function(s){
      startPoll(); renderLogin(s);
    });
  };
}

// renders whatever step the server-side login is at (polled + on responses)
function renderLogin(s){
  if(!s || s.step===undefined) return;
  if(s.step==='done'){ stopPoll(); return init(); }
  var key = method + ':' + s.step + ':' + (s.qrUrl||'') + ':' + (s.error||'');
  if(key===lastKey) return;
  lastKey = key;
  var body = document.getElementById('signbody');
  if(!body) return;

  if(s.step==='qr'){
    body.innerHTML =
      '<div class="qrbox">'+(s.qrSvg||'')+'</div>' +
      '<p class="hint center" style="margin:14px 0 0">Open Telegram &rarr; <b>Settings &rarr; Devices &rarr; Link Desktop Device</b> and scan.</p>' +
      '<div class="center" style="margin-top:6px"><button class="linkbtn" id="usephone">Use phone number instead</button></div>';
    document.getElementById('usephone').onclick = function(){ switchMethod('phone'); };
  } else if(s.step==='code'){
    body.innerHTML =
      '<div class="field"><label>Login code</label><input id="code" type="text" inputmode="numeric" placeholder="12345" /></div>' +
      (s.error ? '<div class="msg err">'+h(s.error)+'</div>' : '') +
      '<button class="btn" id="verify" style="margin-top:6px">Verify</button>';
    var ci = document.getElementById('code'); ci.focus();
    document.getElementById('verify').onclick = function(){
      this.disabled = true; this.innerHTML = 'Verifying… <span class="spin"></span>';
      api('POST','/api/login/code',{code:ci.value.trim()}).then(renderLogin);
    };
  } else if(s.step==='password'){
    body.innerHTML =
      '<div class="field"><label>Two-step verification password</label>' +
        '<input id="pw" type="password" placeholder="cloud password" /></div>' +
      '<p class="hint" style="margin:-4px 0 12px">Your Telegram cloud password (Settings &rarr; Privacy &rarr; Two-Step Verification).</p>' +
      (s.error ? '<div class="msg err">'+h(s.error)+'</div>' : '') +
      '<button class="btn" id="confirm">Confirm</button>';
    var pi = document.getElementById('pw'); pi.focus();
    document.getElementById('confirm').onclick = function(){
      this.disabled = true; this.innerHTML = 'Checking… <span class="spin"></span>';
      api('POST','/api/login/password',{password:pi.value}).then(renderLogin);
    };
  } else if(s.step==='error'){
    body.innerHTML =
      '<div class="msg err">'+h(s.error||'Login failed')+'</div>' +
      '<button class="btn-ghost" id="retry" style="margin-top:12px">Try again</button>';
    document.getElementById('retry').onclick = function(){ switchMethod(method); };
  }
}

// ---- step 3: signed in ----------------------------------------------------
function renderSignedIn(me){
  var name = ((me&&me.first_name)||'') + (me&&me.last_name?(' '+me.last_name):'');
  var uname = me&&me.username ? ' &middot; @'+h(me.username) : '';
  view.innerHTML =
    '<div class="card">' +
      '<div class="status"><span class="dot on"></span><div><b>'+h(name||'Signed in')+'</b>'+
        '<span class="muted">'+uname+'</span></div></div>' +
    '</div>' +
    '<div class="card">' +
      '<h2>Use it in Claude Code</h2>' +
      '<p class="hint">Register this local server, then restart Claude Code and type <b>/mcp</b>.</p>' +
      '<button class="btn" id="addclaude">Add to Claude Code</button>' +
      '<div id="claudemsg"></div>' +
      '<div class="sep"></div>' +
      '<label>Or add manually</label>' +
      '<pre class="code" id="snippet">loading…</pre>' +
      '<div style="margin-top:10px"><button class="btn-ghost" id="copy">Copy config</button></div>' +
    '</div>' +
    '<div class="card">' +
      '<h2>Ask Claude things like</h2>' +
      '<ul class="examples">' +
        '<li>&laquo;Show my unread messages and prioritise them&raquo;</li>' +
        '<li>&laquo;Summarise the last 50 messages with &hellip;&raquo;</li>' +
        '<li>&laquo;Reply to &hellip; that I&rsquo;ll be there at 7pm&raquo;</li>' +
        '<li>&laquo;Find every message mentioning the contract&raquo;</li>' +
        '<li>&laquo;Make a weekly digest of @somechannel&raquo;</li>' +
      '</ul>' +
    '</div>' +
    '<div class="card">' +
      '<h2>Account</h2>' +
      '<p class="hint">Sign out revokes this session on Telegram and removes it from this computer. ' +
        'Deleting API keys also erases your api_id / api_hash and resets everything to first run.</p>' +
      '<button class="btn-danger" id="logout">Sign out of Telegram</button>' +
      '<div style="height:8px"></div>' +
      '<button class="btn-danger" id="delkeys">Delete API keys &amp; reset</button>' +
    '</div>';

  api('GET','/api/claude/snippet').then(function(r){
    document.getElementById('snippet').textContent = r.snippet || '';
  });
  document.getElementById('addclaude').onclick = function(){
    this.disabled = true; this.innerHTML = 'Adding… <span class="spin"></span>';
    var btn = this;
    api('POST','/api/claude').then(function(r){
      btn.disabled = false; btn.textContent = 'Add to Claude Code';
      document.getElementById('claudemsg').innerHTML =
        '<div class="msg '+(r.ok?'ok':'err')+'">'+h(r.message)+'</div>';
    });
  };
  document.getElementById('copy').onclick = function(){
    var t = document.getElementById('snippet').textContent;
    navigator.clipboard.writeText(t); this.textContent = 'Copied';
    var b=this; setTimeout(function(){ b.textContent='Copy config'; },1200);
  };
  document.getElementById('logout').onclick = function(){
    this.disabled = true; this.innerHTML = 'Signing out… <span class="spin"></span>';
    api('POST','/api/logout').then(function(){ init(); });
  };
  document.getElementById('delkeys').onclick = deleteKeys;
}

function deleteKeys(){
  if(!confirm('Delete api_id / api_hash and sign out? You will have to enter them again.')) return;
  api('POST','/api/config/delete').then(function(){ init(); });
}

init();
</script>
</body>
</html>`;
