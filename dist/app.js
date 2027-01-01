(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const configKey = 'yohaku.config.v1';
  const sessionKey = 'yohaku.session.v1';
  let config = readJson(configKey);
  let session = readJson(sessionKey);
  let entries = [];
  let selectedId = null;
  let editingId = null;
  let moodFilter = '';
  let selectedDateFilter = '';
  let calendarMonth = new Date();
  calendarMonth.setDate(1);
  let authMode = 'login';
  let toastTimer;

  function readJson(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
  function saveSession(value) { session = value; value ? localStorage.setItem(sessionKey, JSON.stringify(value)) : localStorage.removeItem(sessionKey); }
  function localDate() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function formatDate(value) { const d = new Date(`${value}T12:00:00`); return new Intl.DateTimeFormat('ja-JP', {year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(d); }
  function toast(message) { const el=$('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),3800); }
  function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function show(view) { for(const id of ['setupView','authView','diaryView']) $(id).hidden=id!==view; $('topActions').hidden=view!=='diaryView'; }
  function setSync(text) { $('syncState').textContent=text; }

  async function request(path, {method='GET', body, authenticated=true, headers={}}={}) {
    if (!config) throw new Error('接続設定がありません');
    const url = new URL(path, config.url);
    const send = async () => fetch(url, {method, headers:{apikey:config.key, ...(authenticated && session?.access_token ? {Authorization:`Bearer ${session.access_token}`} : {}), ...(body !== undefined ? {'Content-Type':'application/json'} : {}), ...headers}, body:body===undefined ? undefined : JSON.stringify(body)});
    let response=await send();
    if(response.status===401 && authenticated && session?.refresh_token) { await refreshSession(); response=await send(); }
    const raw=await response.text(); let data; try { data=raw ? JSON.parse(raw) : null; } catch { data=raw; }
    if(!response.ok) throw new Error(data?.msg || data?.message || data?.error_description || data?.error || `通信エラー (${response.status})`);
    return data;
  }
  async function refreshSession() {
    if (!session?.refresh_token) throw new Error('再ログインしてください');
    const response=await fetch(new URL('/auth/v1/token?grant_type=refresh_token',config.url),{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});
    if(!response.ok) {saveSession(null); show('authView'); throw new Error('ログイン期限が切れました。再ログインしてください');}
    saveSession(await response.json());
  }
  async function ensureSession() {
    if(!session) return false;
    if(Date.now() >= (session.expires_at || 0)*1000-60000) await refreshSession();
    return true;
  }
  function friendlyError(error) { const m=error?.message || String(error); if(/Failed to fetch|NetworkError/i.test(m)) return '接続できません。ネットワークとProject URLを確認してください。'; if(/Invalid login credentials/i.test(m)) return 'メールアドレスかパスワードが違います。'; return m; }

  async function loadEntries() {
    setSync('同期中…');
    try {
      entries=await request('/rest/v1/entries?select=id,entry_date,title,body,mood,created_at,updated_at&order=entry_date.desc,created_at.desc');
      if(selectedId && !entries.some(x=>x.id===selectedId)) selectedId=null;
      render(); setSync('同期済み');
    } catch(error) {setSync('同期できません'); toast(friendlyError(error));}
  }
  function renderCalendar() {
    const year=calendarMonth.getFullYear(), month=calendarMonth.getMonth();
    $('calendarMonth').textContent=`${year}年${month+1}月`;
    const start=new Date(year,month,1).getDay();
    const days=new Date(year,month+1,0).getDate();
    const counts=new Map();
    for(const entry of entries) counts.set(entry.entry_date,(counts.get(entry.entry_date)||0)+1);
    let html=['日','月','火','水','木','金','土'].map(day=>`<span class="calendar-weekday">${day}</span>`).join('');
    html+='<span class="calendar-spacer" aria-hidden="true"></span>'.repeat(start);
    for(let day=1;day<=days;day++) {
      const iso=`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const count=counts.get(iso)||0;
      html+=`<button type="button" class="calendar-day ${count?'has-entry':''} ${iso===selectedDateFilter?'selected':''} ${iso===localDate()?'today':''}" data-date="${iso}" aria-label="${month+1}月${day}日、日記${count}件">${day}${count?'<span class="calendar-dot" aria-hidden="true"></span>':''}</button>`;
    }
    $('calendarGrid').innerHTML=html;
    $('calendarClear').hidden=!selectedDateFilter;
  }
  function render() {
    const q=$('search').value.trim().toLocaleLowerCase();
    const visible=entries.filter(x=>(!selectedDateFilter || x.entry_date===selectedDateFilter) && (!moodFilter || x.mood===moodFilter) && (!q || `${x.title} ${x.body} ${x.entry_date}`.toLocaleLowerCase().includes(q)));
    renderCalendar();
    $('entryCount').textContent=`${entries.length} 件`;
    $('entryList').innerHTML=visible.length ? visible.map(x=>`<div class="entry-card ${x.id===selectedId?'selected':''}"><button type="button" class="entry-card-main" data-id="${escapeHtml(x.id)}"><div class="entry-card-top"><span>${escapeHtml(formatDate(x.entry_date))}</span><span>${moodIcon(x.mood)}</span></div><h3>${escapeHtml(x.title)}</h3><p>${escapeHtml(x.body.replace(/\s+/g,' ').slice(0,90))}</p></button><div class="card-actions"><button type="button" data-edit="${escapeHtml(x.id)}">編集</button><button type="button" data-delete="${escapeHtml(x.id)}">削除</button></div></div>`).join('') : '<p class="list-empty">日記がありません。<br>今日のことを書いてみましょう。</p>';
    const current=entries.find(x=>x.id===selectedId);
    $('entryDetail').innerHTML=current ? `<div class="detail-header"><div class="detail-meta"><span>${escapeHtml(formatDate(current.entry_date))}</span><span class="mood-badge">${moodIcon(current.mood)} ${escapeHtml(current.mood)}</span></div><div class="detail-actions"><button class="secondary" type="button" id="editEntry">編集</button><button class="secondary danger" type="button" id="deleteEntry">削除</button></div></div><h2>${escapeHtml(current.title)}</h2><div class="detail-body">${escapeHtml(current.body)}</div>` : '<div class="empty-detail"><span>✳</span><h2>日記を選んでください</h2><p>左の一覧から、あの日へ。</p></div>';
  }
  function moodIcon(mood) {return ({'良い':'☀','普通':'☁','疲れた':'☂'})[mood] || '✳';}
  function openEditor(entry=null, date=localDate()) {
    editingId=entry?.id || null; $('editorTitle').textContent=entry ? '日記を編集' : '日記を書く';
    $('entryError').hidden=true; $('entryError').textContent='';
    $('entryDate').value=entry?.entry_date || date; $('entryTitle').value=entry?.title || ''; $('entryBody').value=entry?.body || '';
    const radio=document.querySelector(`input[name="mood"][value="${entry?.mood || '普通'}"]`); if(radio) radio.checked=true;
    $('editorDialog').showModal(); updateEditorViewport(); $('entryTitle').focus();
  }
  function updateEditorViewport() {
    const dialog=$('editorDialog'); if(!dialog.open) return;
    const viewport=window.visualViewport;
    const visibleHeight=viewport?.height || window.innerHeight;
    const top=viewport?.offsetTop || 0;
    const wide=window.innerWidth>=800;
    const height=Math.min(wide?520:680,Math.max(220,visibleHeight-40));
    dialog.classList.toggle('compact-keyboard',visibleHeight<500);
    dialog.style.height=`${height}px`;
    dialog.style.top=`${top+Math.max(16,(visibleHeight-height)/2)}px`;
    const focused=document.activeElement;
    if(focused && dialog.contains(focused)) requestAnimationFrame(()=>focused.scrollIntoView({block:'nearest'}));
  }
  window.visualViewport?.addEventListener('resize',updateEditorViewport);
  window.visualViewport?.addEventListener('scroll',updateEditorViewport);
  window.addEventListener('resize',updateEditorViewport);
  async function deleteEntry(entry) {
    if(!entry || !confirm(`「${entry.title}」を削除しますか？`)) return;
    try {setSync('保存中…');await request(`/rest/v1/entries?id=eq.${encodeURIComponent(entry.id)}`,{method:'DELETE'});if(selectedId===entry.id)selectedId=null;await loadEntries();toast('日記を削除しました');}
    catch(error){setSync('同期できません');toast(friendlyError(error));}
  }
  function csvCell(value) {return `"${String(value ?? '').replace(/"/g,'""')}"`;}
  function exportCsv() {
    const columns=['id','entry_date','title','body','mood','created_at','updated_at'];
    const csv='\uFEFF'+[columns.join(','),...entries.map(entry=>columns.map(key=>csvCell(entry[key])).join(','))].join('\r\n');
    const link=document.createElement('a'); link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); link.download=`yohaku-diary-${localDate()}.csv`; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000); toast(`${entries.length}件を書き出しました`);
  }
  function parseCsv(text) {
    text=text.replace(/^\uFEFF/,''); const rows=[]; let row=[],cell='',quoted=false;
    for(let i=0;i<text.length;i++) {const c=text[i]; if(quoted) {if(c==='"' && text[i+1]==='"') {cell+='"';i++;} else if(c==='"') quoted=false; else cell+=c;} else if(c==='"') quoted=true; else if(c===','){row.push(cell);cell='';} else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';} else cell+=c;}
    if(quoted) throw new Error('CSVの引用符が閉じていません');
    if(cell || row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}
    if(!rows.length) throw new Error('CSVが空です');
    const headers=rows.shift(); for(const required of ['entry_date','title','body','mood']) if(!headers.includes(required)) throw new Error(`CSVに${required}列がありません`);
    return rows.filter(r=>r.some(Boolean)).map((r,i)=>{if(r.length!==headers.length) throw new Error(`${i+2}行目の列数が違います`); return Object.fromEntries(headers.map((h,j)=>[h,r[j]]));});
  }
  async function importCsv(file) {
    const rows=parseCsv(await file.text());
    if(!rows.length) {toast('読み込む日記がありません');return;}
    if(!confirm(`${rows.length}件の日記を読み込みます。同じIDの日記は更新されます。続けますか？`)) return;
    const userId=session.user.id; let imported=0;
    setSync('読み込み中…');
    for(const row of rows) {
      if(!/^\d{4}-\d{2}-\d{2}$/.test(row.entry_date) || !row.title || !row.body || !['良い','普通','疲れた'].includes(row.mood)) throw new Error(`${imported+2}行目の内容を確認してください`);
      const data={entry_date:row.entry_date,title:row.title,body:row.body,mood:row.mood};
      if(row.id && /^[0-9a-f-]{36}$/i.test(row.id)) {data.id=row.id;data.user_id=userId; await request('/rest/v1/entries?on_conflict=id',{method:'POST',body:[data],headers:{Prefer:'resolution=merge-duplicates,return=minimal'}});}
      else {await request('/rest/v1/entries',{method:'POST',body:{...data,user_id:userId},headers:{Prefer:'return=minimal'}});}
      imported++;
    }
    await loadEntries(); toast(`${imported}件を読み込みました`);
  }

  $('setupForm').addEventListener('submit',async(e)=>{e.preventDefault(); const url=$('projectUrl').value.trim().replace(/\/$/,'');const key=$('projectKey').value.trim(); if(!/^https:\/\/[\w.-]+$/.test(url)) {toast('正しいHTTPSのProject URLを入力してください');return;} config={url,key};localStorage.setItem(configKey,JSON.stringify(config));saveSession(null);show('authView');toast('接続設定を保存しました');});
  $('authToggle').addEventListener('click',()=>{authMode=authMode==='login'?'signup':'login';$('authSubmit').firstChild.textContent=authMode==='login'?'ログイン ':'新規登録 ';$('authToggle').textContent=authMode==='login'?'はじめての方はこちら（新規登録）':'アカウントをお持ちの方（ログイン）';$('password').autocomplete=authMode==='login'?'current-password':'new-password';});
  $('authForm').addEventListener('submit',async(e)=>{e.preventDefault();const button=$('authSubmit');button.disabled=true;try{const path=authMode==='login'?'/auth/v1/token?grant_type=password':'/auth/v1/signup';const data=await request(path,{method:'POST',body:{email:$('email').value.trim(),password:$('password').value},authenticated:false});if(!data.access_token){authMode='login';$('authSubmit').firstChild.textContent='ログイン ';$('authToggle').textContent='はじめての方はこちら（新規登録）';toast('確認メールを送信しました。メールを確認してからログインしてください。');return;}saveSession(data);$('accountEmail').textContent=data.user.email;show('diaryView');await loadEntries();}catch(error){toast(friendlyError(error));}finally{button.disabled=false;}});
  $('changeConnection').addEventListener('click',()=>{if(config){$('projectUrl').value=config.url;$('projectKey').value=config.key;}show('setupView');});
  $('entryList').addEventListener('click',(e)=>{const edit=e.target.closest('[data-edit]');if(edit){openEditor(entries.find(x=>x.id===edit.dataset.edit));return;}const remove=e.target.closest('[data-delete]');if(remove){deleteEntry(entries.find(x=>x.id===remove.dataset.delete));return;}const button=e.target.closest('[data-id]');if(button){selectedId=button.dataset.id;render();if(innerWidth<800)$('entryDetail').scrollIntoView({behavior:'smooth',block:'start'});}});
  $('search').addEventListener('input',render);
  function changeCalendarMonth(delta) {calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+delta,1);selectedDateFilter='';render();}
  $('calendarPrev').addEventListener('click',()=>changeCalendarMonth(-1));
  $('calendarNext').addEventListener('click',()=>changeCalendarMonth(1));
  $('calendarClear').addEventListener('click',()=>{selectedDateFilter='';render();});
  $('calendarGrid').addEventListener('click',(e)=>{const button=e.target.closest('[data-date]');if(!button)return;const date=button.dataset.date;const match=entries.find(x=>x.entry_date===date);if(match){selectedDateFilter=date;selectedId=match.id;render();if(innerWidth<800)$('entryDetail').scrollIntoView({behavior:'smooth',block:'start'});}else openEditor(null,date);});
  document.querySelectorAll('.filter').forEach(button=>button.addEventListener('click',()=>{moodFilter=button.dataset.mood;document.querySelectorAll('.filter').forEach(b=>b.classList.toggle('active',b===button));render();}));
  $('newEntry').addEventListener('click',()=>openEditor());
  $('entryDetail').addEventListener('click',(e)=>{if(e.target.id==='editEntry') openEditor(entries.find(x=>x.id===selectedId));if(e.target.id==='deleteEntry') deleteEntry(entries.find(x=>x.id===selectedId));});
  $('entryForm').addEventListener('submit',async(e)=>{e.preventDefault();const button=$('saveEntry');button.disabled=true;$('entryError').hidden=true;setSync('保存中…');try{const body={entry_date:$('entryDate').value,title:$('entryTitle').value.trim(),body:$('entryBody').value.trim(),mood:document.querySelector('input[name="mood"]:checked').value};if(!body.title||!body.body)throw new Error('タイトルと本文を入力してください');if(editingId){await request(`/rest/v1/entries?id=eq.${encodeURIComponent(editingId)}`,{method:'PATCH',body,headers:{Prefer:'return=minimal'}});}else{const created=await request('/rest/v1/entries',{method:'POST',body:{...body,user_id:session.user.id},headers:{Prefer:'return=representation'}});selectedId=created[0]?.id;}selectedDateFilter=body.entry_date;calendarMonth=new Date(`${body.entry_date}T12:00:00`);calendarMonth.setDate(1);$('editorDialog').close();await loadEntries();toast('日記を保存しました');}catch(error){setSync('同期できません');const message=friendlyError(error);$('entryError').textContent=`保存できませんでした：${message}`;$('entryError').hidden=false;toast(message);}finally{button.disabled=false;}});
  document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
  $('settingsButton').addEventListener('click',()=>{$('accountEmail').textContent=session?.user?.email || '';$('settingsDialog').showModal();});
  $('exportCsv').addEventListener('click',exportCsv);
  $('importCsv').addEventListener('change',async(e)=>{const file=e.target.files[0];if(!file)return;try{await importCsv(file);}catch(error){setSync('同期できません');toast(friendlyError(error));await loadEntries();}finally{e.target.value='';}});
  $('signOut').addEventListener('click',async()=>{try{await request('/auth/v1/logout',{method:'POST'});}catch{}saveSession(null);entries=[];selectedId=null;$('settingsDialog').close();show('authView');toast('ログアウトしました');});
  $('todayLabel').textContent=formatDate(localDate());
  (async()=>{if(!config){show('setupView');return;}try{if(await ensureSession()){$('accountEmail').textContent=session.user.email;show('diaryView');await loadEntries();}else show('authView');}catch(error){show('authView');toast(friendlyError(error));}})();
  if('serviceWorker' in navigator && location.protocol==='https:') navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
