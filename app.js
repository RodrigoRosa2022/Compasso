const STORAGE_KEY = 'compasso-static-v3';
const OLD_STORAGE_KEY = 'compasso-static';
const DEMO_STORAGE_KEY = 'compasso-demo-v1';
const DEMO_ACTIVE_KEY = 'compasso-demo-active';
const DAMAGED_LOCAL_KEY = 'compasso-damaged-local-recovery-v1';
const ONBOARDING_KEY = 'compasso-onboarding-complete-v1';
const ONBOARDING_AUTH_KEY = 'compasso-onboarding-google-pending';
const APP_VERSION = '1.1.37';
const COLORS = ['#668981','#d47c63','#7973a5','#c0924e','#b36d83','#5683a0','#648c88'];
const DAYS = ['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
const STAGES = ['Em espera','Aprendendo','Executando'];
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const money = value => Number(value || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const todayISO = () => {const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const initials = name => name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();

function migrate(raw){
  if(raw?.schemaVersion===2&&window.CompassoDataV2)return window.CompassoDataV2.hydrate(raw);
  const freshInstall=!raw||!Array.isArray(raw.alunos), source = freshInstall ? {alunos:[],pagamentos:[],livros:[],repertorio:[],classRecords:[],settings:{},demoEligible:false,demoKurtSeyit:true} : raw;
  source.alunos = source.alunos.map((a,index)=>{
    const musics=(a.musicas||a.repertorio||[]).map(m=>typeof m==='string'?{nome:m,autor:'',status:'Aprendendo',inicio:todayISO()}:({...m,status:m.status||m.etapa||'Aprendendo'}));
    const history=a.livrosHistorico||a.livros?.map((l,i)=>typeof l==='string'?{nome:l,inicio:a.desde||todayISO(),...(i<a.livros.length-1?{fim:todayISO()}:{})}:l)||[];
    if(a.livro && !history.some(h=>norm(h.nome)===norm(a.livro))) history.push({nome:a.livro,inicio:a.desde||todayISO()});
    const aulas=a.aulas&&Array.isArray(a.aulas)?a.aulas:[{dia:a.dia||'Segunda',hora:a.hora||'10:00',duracao:a.duracao||50}];
return {...a,id:a.id??Date.now()+index,ini:a.ini||initials(a.nome),cor:a.cor||COLORS[index%COLORS.length],desde:a.desde||todayISO(),ativo:a.ativo!==false,aulas,dia:aulas[0]?.dia||a.dia||'Segunda',hora:aulas[0]?.hora||a.hora||'10:00',duracao:aulas[0]?.duracao||a.duracao||50,livrosHistorico:history,musicas:musics};
  });
  source.pagamentos=(source.pagamentos||[]).map(p=>({...p,alunoId:p.alunoId??p.aluno}));
  const bookNames=[...source.alunos.flatMap(a=>a.livrosHistorico.map(h=>h.nome)),...(source.livros||[]).map(x=>typeof x==='string'?x:x.nome)].filter(Boolean);
  const repertoireRows=[...source.alunos.flatMap(a=>a.musicas),...(source.repertorio||[])];
  source.livros=[...new Map(bookNames.map(nome=>[norm(nome),{nome,comentarios:(source.livros||[]).find(x=>norm(x.nome)===norm(nome))?.comentarios||''}])).values()];
  source.repertorio=[...new Map(repertoireRows.map(x=>{const item=typeof x==='string'?{nome:x,autor:'',comentarios:''}:x;return [norm(item.nome),{nome:item.nome,autor:item.autor||'',comentarios:item.comentarios||''}]})).values()];
  source.demoEligible=source.demoEligible===true&&!freshInstall;
  return source;
}

const realStoredRaw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(OLD_STORAGE_KEY);
const existingInstall=!!realStoredRaw;
let demoMode=localStorage.getItem(DEMO_ACTIVE_KEY)==='true';
if(!localStorage.getItem(ONBOARDING_KEY))localStorage.setItem(ONBOARDING_KEY,existingInstall?'true':'pending');
const initialStoredRaw=demoMode?localStorage.getItem(DEMO_STORAGE_KEY):realStoredRaw;
let initialStoredData=null;
let initialStorageIssue='';
try{initialStoredData=JSON.parse(initialStoredRaw||'null')}catch(error){initialStoredData=null;initialStorageIssue='Os dados deste aparelho não puderam ser lidos.'}
if(!demoMode&&initialStoredData?.schemaVersion===2){
  try{window.CompassoDataV2.validateCanonical(initialStoredData)}
  catch(error){initialStoredData=null;initialStorageIssue='Os dados deste aparelho estão danificados.'}
}
if(initialStorageIssue&&!demoMode&&initialStoredRaw){try{localStorage.setItem(DAMAGED_LOCAL_KEY,initialStoredRaw)}catch(error){}}
let data=migrate(initialStoredData);
data.settings=data.settings||{teacherName:'',schoolName:''};
let ui={page:'inicio',selectedStudent:null,selectedItem:null,selectedPayment:null,selectedClass:null,libraryKind:'musica',search:'',paymentFilter:'all',scheduleDay:DAYS[(new Date().getDay()+6)%7],paymentMonth:0,moneyVisible:false,agendaView:'week',agendaMonth:0};
const app=$('#app');
function toast(message){document.body.insertAdjacentHTML('beforeend',`<div class="toast">✓ ${esc(message)}</div>`);setTimeout(()=>$('.toast')?.remove(),2200)}
function photoSource(photo){return typeof photo==='string'?photo:photo?.src||''}
function avatar(a){return a.foto?`<i class="avatar photo" data-photo-view="${esc(photoSource(a.foto))}" style="${photoStyle(a.foto)}" aria-label="Abrir foto de ${esc(a.nome||'perfil')}"></i>`:`<i class="avatar" style="background:${a.cor}">${esc(a.ini)}</i>`}
function thumb(item,kind){return item?.foto?`<i class="thumb" data-photo-view="${esc(photoSource(item.foto))}" style="${photoStyle(item.foto)}" aria-label="Abrir foto"></i>`:`<i class="${kind==='livro'?'book':''}">${kind==='livro'?'▤':'♫'}</i>`}
function header(label,title,action=''){return `<header><div><small>${esc(label)}</small><h1>${esc(title)}</h1></div>${action}</header>`}
function searchBox(placeholder='Buscar por palavra-chave'){return `<label class="search">⌕<input id="page-search" value="${esc(ui.search)}" placeholder="${esc(placeholder)}"><button type="button" id="clear-search">${ui.search?'×':'⌕'}</button></label>`}

function legacyHome(){
  const today=data.alunos.filter(a=>a.dia===ui.scheduleDay).sort((a,b)=>a.hora.localeCompare(b.hora));
  return header('ESTÚDIO DE PIANO','Olá 👋','<button class="top-button" aria-label="Notificações">♧</button>')+
  `<section class="welcome"><div><small>VISÃO DO DIA</small><h2>${today.length} ${today.length===1?'aula':'aulas'} hoje</h2><p>Sua rotina musical, organizada e tranquila.</p></div><span>♫</span></section>
  <div class="summary home-summary"><button data-page="agenda"><b>▦</b><span><strong>${data.alunos.length}</strong><small>Alunos ativos na semana</small></span>›</button><button data-page="acervo"><b>♫</b><span><strong>${data.repertorio.length}</strong><small>Peças no repertório</small></span>›</button></div>
  <div class="section-title"><div><small>${esc(ui.scheduleDay.toUpperCase())}</small><h2>Próximas aulas</h2></div><button data-page="agenda">Ver agenda</button></div>
  <div class="rows">${today.length?today.map(studentRow).join(''):'<p class="empty">Nenhuma aula neste dia.</p>'}</div>`;
}
function classSlots(a){return (a.aulas&&a.aulas.length?a.aulas:[{dia:a.dia,hora:a.hora,duracao:a.duracao}]).filter(x=>x.dia&&x.hora)}
function studentRow(a,slot=classSlots(a)[0]){return `<button class="row" data-student="${a.id}"><strong class="time">${esc(slot.hora)}<small>${slot.duracao||50} min</small></strong>${avatar(a)}<span><b>${esc(a.nome)}</b><small>${esc(a.livro||'Sem livro definido')}</small></span>›</button>`}
function inactiveStudents(){const list=data.alunos.filter(a=>a.ativo===false).sort(compareNames);return header('HISTÓRICO','Alunos que não têm mais aulas','<button class="close" data-page="alunos">×</button>')+`<div class="cards">${list.length?list.map(a=>`<button class="student" data-student="${a.id}">${avatar(a)}<b>${esc(a.nome)}</b><small>Encerrado em ${esc(a.encerradoEm||'—')}</small></button>`).join(''):'<p class="empty">Nenhum aluno encerrado.</p>'}</div>`}

function secretMoney(value){return `<span class="money ${ui.moneyVisible?'revealed':''}" data-value="${esc(money(value))}"><b>${ui.moneyVisible?esc(money(value)):'••••••'}</b></span>`}
function payments(){
  const month=monthLabel(ui.paymentMonth),list=data.pagamentos.filter(p=>norm(p.ref).includes(norm(month.label.split(' ')[0]))||norm(p.ref).includes(norm(month.key))).filter(p=>ui.paymentFilter==='all'||(ui.paymentFilter==='paid'?p.pago:!p.pago));
  const total=data.pagamentos.reduce((s,p)=>s+Number(p.valor),0), paid=data.pagamentos.filter(p=>p.pago).reduce((s,p)=>s+Number(p.valor),0);
  return header('CONTROLE FINANCEIRO','Pagamentos',`<div class="header-actions"><button id="money-eye" class="eye" aria-label="Segure para mostrar valores" title="Segure para mostrar valores">◉</button><button class="add" data-modal="pagamento" aria-label="Novo pagamento">＋</button></div>`)+
  `<div class="month"><button data-month="-1">‹</button><b>${esc(month.label)}</b><button data-month="1">›</button></div><p class="hold-hint">Segure o botão de olho para visualizar os valores.</p><div class="finance"><span><small>Recebido</small>${secretMoney(paid)}</span><span><small>A receber</small>${secretMoney(total-paid)}</span></div><div class="filters">${[['all','Todos'],['paid','Recebidos'],['pending','Pendentes']].map(x=>`<button class="${ui.paymentFilter===x[0]?'active':''}" data-filter="${x[0]}">${x[1]}</button>`).join('')}</div><div class="rows payments">${list.length?list.map(p=>{const a=data.alunos.find(x=>x.id===p.alunoId);if(!a)return '';return `<div class="payment" data-payment="${p.id}"><button class="person" data-student="${a.id}">${avatar(a)}<span><b>${esc(a.nome)}</b><small>${esc(p.ref)} · ${esc(a.plano)}</small></span></button><span class="payment-actions">${secretMoney(p.valor)}${p.pago?'<small class="ok">✓ Recebido</small>':`<button class="confirm" data-pay="${p.id}">Confirmar</button>`}</span></div>`}).join(''):'<p class="empty">Nenhum pagamento registrado neste mês.</p>'}</div>`;
}

function library(){
  const source=ui.libraryKind==='livro'?data.livros:data.repertorio;
  const list=source.filter(item=>norm(`${item.nome} ${item.autor||''}`).includes(norm(ui.search))).sort(compareNames);
  const label=ui.libraryKind==='livro'?'livro':'música';
  return header('MATERIAL PEDAGÓGICO','Acervo',`<button class="add" data-modal="${label}" aria-label="Adicionar ${label}">＋</button>`)+
  `<div class="switch"><button class="${ui.libraryKind==='musica'?'active':''}" data-kind="musica">♫ Repertório</button><button class="${ui.libraryKind==='livro'?'active':''}" data-kind="livro">▤ Livros</button></div>${searchBox(`Buscar ${label}`)}<div class="library">${list.length?list.map(item=>{const users=currentUsers(ui.libraryKind,item.nome);return `<button data-item="${esc(item.nome)}">${thumb(item,ui.libraryKind)}<span><b>${esc(item.nome)}</b>${item.autor?`<small>${esc(item.autor)}</small>`:''}<em>${users.length} ${users.length===1?'aluno atual':'alunos atuais'}</em></span>›</button>`}).join(''):'<p class="empty">Nenhum item encontrado.</p>'}</div>`;
}
function currentUsers(kind,name){return data.alunos.filter(a=>kind==='livro'?norm(a.livro)===norm(name):a.musicas.some(m=>norm(m.nome)===norm(name)&&!m.fim))}
function historicUsers(kind,name){return data.alunos.filter(a=>kind==='livro'?a.livrosHistorico.some(h=>norm(h.nome)===norm(name)&&h.fim):a.musicas.some(m=>norm(m.nome)===norm(name)&&m.fim))}
function personLine(a){return `<button class="person-line" data-student="${a.id}">${avatar(a)}<span><b>${esc(a.nome)}</b><small>${esc(a.dia)}, ${esc(a.hora)}</small></span>›</button>`}


function render(){lastRenderedDate=todayISO();let body=ui.selectedClass?classDetail():ui.selectedStudent?studentProfile():ui.selectedItem?itemDetail():ui.selectedPayment?paymentDetail():ui.page==='inicio'?home():ui.page==='agenda'?schedule():ui.page==='alunos'?students():ui.page==='inativos'?inactiveStudents():ui.page==='pagamentos'?payments():library();app.innerHTML=`<main class="layout">${nav()}<section class="content">${demoMode?demoBanner():''}${body}</section></main>`;bind()}

function bind(){
  $$('[data-page]').forEach(el=>el.onclick=()=>{ui.page=el.dataset.page;ui.selectedStudent=null;ui.selectedItem=null;ui.selectedPayment=null;ui.selectedClass=null;ui.search='';render()});
  $$('[data-profile-settings]').forEach(el=>el.addEventListener('click',()=>openProfileSettings()));
  $$('[data-student]').forEach(el=>el.onclick=()=>{ui.selectedStudent=resolveStudentId(el.dataset.student);ui.selectedItem=null;ui.selectedClass=null;render()});
  $$('[data-day]').forEach(el=>el.onclick=()=>{ui.scheduleDay=el.dataset.day;render()});
  $$('[data-kind]').filter(el=>el.tagName==='BUTTON').forEach(el=>el.onclick=()=>{ui.libraryKind=el.dataset.kind;ui.search='';render()});
  $$('[data-item]').forEach(el=>el.onclick=()=>{ui.selectedItem={kind:el.dataset.itemKind||ui.libraryKind,name:el.dataset.item};ui.selectedStudent=null;render()});
  $('[data-close-item]')?.addEventListener('click',()=>{ui.selectedItem=null;render()});
  $('[data-close-payment]')?.addEventListener('click',()=>{ui.selectedPayment=null;render()});
  $('#page-search')?.addEventListener('input',e=>{ui.search=e.target.value;const pos=e.target.selectionStart;render();const next=$('#page-search');next?.focus();next?.setSelectionRange(pos,pos)});
  $('#clear-search')?.addEventListener('click',()=>{ui.search='';render()});
  $$('[data-filter]').forEach(el=>el.onclick=()=>{ui.paymentFilter=el.dataset.filter;render()});
  $$('[data-month]').forEach(el=>el.onclick=()=>{ui.paymentMonth+=Number(el.dataset.month);ui.moneyVisible=false;render()});
  $$('[data-payment]').forEach(el=>el.onclick=()=>{ui.selectedPayment=el.dataset.payment;render()});
  $$('[data-pay]').forEach(el=>el.onclick=e=>{e.stopPropagation();openPaymentConfirmation(el.dataset.pay)});
  $$('[data-cancel-payment]').forEach(el=>el.onclick=()=>showActionDialog({title:'Cancelar confirmação?',message:'O pagamento voltará a ficar pendente. O histórico do recebimento será preservado.',actions:[{label:'Cancelar confirmação',tone:'danger',run:()=>cancelPaymentSparse(el.dataset.cancelPayment)},{label:'Voltar',tone:'neutral'}]}));
  $$('[data-modal]').forEach(el=>el.onclick=()=>{openModal(el.dataset.modal);if(el.dataset.modal==='aluno')setTimeout(setupPlanValueLabel)});
  $$('[data-edit-student]').forEach(el=>el.onclick=()=>{openStudentModal(resolveStudentId(el.dataset.editStudent));setTimeout(setupPlanValueLabel)});
  $$('[data-stop-student]').forEach(el=>el.onclick=()=>stopStudent(resolveStudentId(el.dataset.stopStudent)));
  $$('[data-assign-book]').forEach(el=>el.onclick=()=>openAssignmentModal('livro',resolveStudentId(el.dataset.assignBook)));
  $$('[data-assign-music]').forEach(el=>el.onclick=()=>openAssignmentModal('musica',resolveStudentId(el.dataset.assignMusic)));
  $$('[data-book-history]').forEach(el=>el.onclick=()=>openBookHistoryModal(resolveStudentId(el.dataset.bookHistory)));
  $$('[data-book-status]').forEach(el=>el.onclick=()=>cycleBookStatus(resolveStudentId(el.dataset.studentId),Number(el.dataset.bookStatus)));
  $$('[data-edit-book-link][data-student-id]').forEach(el=>el.onclick=()=>openBookRelationModal(resolveStudentId(el.dataset.studentId),Number(el.dataset.editBookLink)));
  $$('[data-edit-music-link]').forEach(el=>el.onclick=()=>openMusicRelationModal(resolveStudentId(el.dataset.studentId),Number(el.dataset.editMusicLink)));
  $$('[data-toggle-goners]').forEach(el=>el.onclick=()=>{ui.showGoners=!ui.showGoners;render()});
  $$('[data-stage-student]').forEach(el=>el.onclick=()=>cycleStage(resolveStudentId(el.dataset.stageStudent),el.dataset.stageMusic));
  $$('[data-remove-music]').forEach(el=>el.onclick=()=>archiveMusic(resolveStudentId(el.dataset.studentId),el.dataset.removeMusic));
  $$('[data-student-note]').forEach(el=>el.onchange=()=>{const a=data.alunos.find(x=>x.id===resolveStudentId(el.dataset.studentNote));a.notas=el.value;if(!save())return;toast('Observações salvas')});
  $$('[data-item-note]').forEach(el=>el.onchange=()=>{const list=el.dataset.kind==='livro'?data.livros:data.repertorio;const item=list.find(x=>norm(x.nome)===norm(el.dataset.itemNote));item.comentarios=el.value;if(!save())return;toast('Comentários salvos')});
  $$('[data-class]').forEach(el=>el.onclick=()=>{ui.selectedClass=el.dataset.class;render()});
  $$('[data-class-status]').forEach(el=>el.onclick=()=>setClassStatus(el.dataset.classStatus));
  $('[data-close-class]')?.addEventListener('click',()=>{ui.selectedClass=null;render()});
  $('[data-reschedule]')?.addEventListener('click',openRescheduleModal);
  $('[data-edit-item]')?.addEventListener('click',openItemEditModal);
  $$('[data-agenda-view]').forEach(el=>el.onclick=()=>{ui.agendaView=el.dataset.agendaView;render()});
  $$('[data-agenda-month]').forEach(el=>el.onclick=()=>{ui.agendaMonth+=Number(el.dataset.agendaMonth);render()});
  $$('[data-photo-view]').forEach(el=>el.onclick=e=>{e.preventDefault();e.stopPropagation();openPhotoViewer(el.dataset.photoView)});
  $('[data-exit-demo]')?.addEventListener('click',confirmExitDemoMode);
  $('[data-class-note]')?.addEventListener('change',e=>saveClassNoteSparse(e.target.value));
  $('[data-payment-note]')?.addEventListener('change',e=>savePaymentNoteSparse(e.target.value));
  const eye=$('#money-eye');if(eye){const show=e=>{e.preventDefault();ui.moneyVisible=true;updateMoneyDisplay()},hide=e=>{e.preventDefault();ui.moneyVisible=false;updateMoneyDisplay()};['pointerdown','touchstart','mousedown'].forEach(n=>eye.addEventListener(n,show,{passive:false}));['pointerup','pointercancel','pointerleave','touchend','mouseup','blur'].forEach(n=>eye.addEventListener(n,hide,{passive:false}));}
}
function updateMoneyDisplay(){$$('.money').forEach(el=>{el.classList.toggle('revealed',ui.moneyVisible);$('b',el).textContent=ui.moneyVisible?el.dataset.value:'••••••'})}

function field(label,id,type='text',value='',extra=''){return `<label>${esc(label)}<input id="${id}" type="${type}" value="${esc(value)}" ${extra}></label>`}
function selectField(label,id,options,value){return `<label>${esc(label)}<select id="${id}">${options.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`}
function openModal(type){if(type==='aluno')return openStudentModal();if(type==='pagamento')return openPaymentModal();return openCatalogModal(type)}

function openPaymentModal(){modalShell('Registrar pagamento',`${selectField('Aluno','f-student',data.alunos.map(a=>`${a.id}|${a.nome}`),'')}${field('Referência','f-ref','text','','placeholder="Ex.: Setembro/2026" required')}<div class="form-grid">${field('Valor','f-value','number','','min="0" step="0.01" required')}${selectField('Situação','f-paid',['Pendente','Recebido'],'Pendente')}</div>`);$('#f-student').innerHTML=data.alunos.map(a=>`<option value="${a.id}">${esc(a.nome)}</option>`).join('');$('.modal').onsubmit=e=>{e.preventDefault();data.pagamentos.push({id:Date.now(),alunoId:resolveStudentId($('#f-student').value),ref:$('#f-ref').value.trim(),valor:Number($('#f-value').value),pago:$('#f-paid').value==='Recebido'});if(!save())return;closeModal();toast('Pagamento registrado');render()}}
function autocompleteField(label,id,value,items,placeholder){return `<label class="autocomplete">${esc(label)}<input id="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" required><div class="suggestions" id="${id}-suggestions"></div></label>`}
function bindAutocomplete(id,items,onSelect=()=>{}){items=[...items].sort(compareText);const input=$(`#${id}`),box=$(`#${id}-suggestions`);const refresh=()=>{const q=norm(input.value);const matches=q?items.filter(x=>norm(x).includes(q)).slice(0,6):[];box.innerHTML=matches.map(x=>`<button type="button" data-suggestion="${esc(x)}"><b>${esc(x)}</b><small>Já cadastrado — usar este</small></button>`).join('');$$('[data-suggestion]',box).forEach(btn=>btn.onclick=()=>{input.value=btn.dataset.suggestion;box.innerHTML='';onSelect(btn.dataset.suggestion)})};input.oninput=refresh;input.onfocus=refresh}
function showDuplicate(message){let note=$('.duplicate-note');if(!note){$('.save').insertAdjacentHTML('beforebegin','<p class="duplicate-note"></p>');note=$('.duplicate-note')}note.textContent=message}
function ensureBook(name){if(!data.livros.some(x=>norm(x.nome)===norm(name)))data.livros.push({nome:name,comentarios:''})}
function openCatalogModal(type){const isBook=type==='livro';const list=isBook?data.livros:data.repertorio;modalShell(isBook?'Cadastrar livro':'Cadastrar música',`${autocompleteField(isBook?'Título do livro':'Título da música','f-title','',list.map(x=>x.nome),'Digite para verificar duplicatas')}${isBook?'':field('Compositor ou artista','f-author')}${photoField(isBook?'Foto da capa':'Foto da música','f-photo')}${field('Comentários gerais','f-comments')}`);bindAutocomplete('f-title',list.map(x=>x.nome));let photoData='';$('#f-photo')?.addEventListener('change',e=>readPhoto(e.target,file=>photoData=file));$('.modal').onsubmit=e=>{e.preventDefault();const name=$('#f-title').value.trim(),duplicate=list.find(x=>norm(x.nome)===norm(name));if(duplicate){showDuplicate(`“${duplicate.nome}” já está cadastrado. Selecione a sugestão existente para evitar duplicatas.`);return}list.push({nome:name,autor:isBook?'':$('#f-author').value.trim(),comentarios:$('#f-comments').value.trim(),foto:photoData});if(!save())return;closeModal();toast(isBook?'Livro cadastrado':'Música cadastrada');render()}}

function bindSlotRemove(){$$('[data-remove-slot]').forEach(btn=>btn.onclick=()=>{const rows=$$('[data-slot-row]',$('.modal'));if(rows.length>1){btn.closest('[data-slot-row]').remove();markFormDirty();updateScheduleEffectiveField()}})}

function openCropper(src,onSave){
  let zoom=100,x=50,y=50,start=null;
  document.body.insertAdjacentHTML('beforeend',`<div class="modal-back crop-back"><section class="modal crop-modal"><small>FOTO</small><h2>Ajustar miniatura</h2><p>Arraste a imagem para posicionar. Use o controle para aproximar.</p><div class="crop-frame"><img src="${src}" alt="Prévia da foto"></div><label>Aproximação<input class="crop-zoom" type="range" min="100" max="260" value="100"></label><div class="crop-actions"><button type="button" class="close-crop">Cancelar</button><button type="button" class="save crop-save">Usar foto</button></div></section></div>`);
  const back=$('.crop-back'),frame=$('.crop-frame',back),img=$('img',frame),slider=$('.crop-zoom',back);
  const paint=()=>{img.style.width=`${zoom}%`;img.style.left=`${x}%`;img.style.top=`${y}%`;img.style.transform='translate(-50%,-50%)'};
  slider.oninput=()=>{zoom=Number(slider.value);paint()};
  frame.onpointerdown=e=>{start={px:e.clientX,py:e.clientY,x,y};frame.setPointerCapture?.(e.pointerId)};
  frame.onpointermove=e=>{if(!start)return;x=Math.max(0,Math.min(100,start.x+(e.clientX-start.px)/2));y=Math.max(0,Math.min(100,start.y+(e.clientY-start.py)/2));paint()};
  frame.onpointerup=()=>start=null;$('.close-crop',back).onclick=()=>back.remove();$('.crop-save',back).onclick=()=>{onSave({src,zoom,x,y});back.remove()};paint();
}
function localISO(date){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');return `${y}-${m}-${d}`}
function monthDate(offset=0){const now=new Date();return new Date(now.getFullYear(),now.getMonth()+offset,1)}
function monthKey(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`}
function monthLabel(offset=0){const date=monthDate(offset),label=date.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});return {date,label:label[0].toUpperCase()+label.slice(1),key:monthKey(date)}}
function datesForSlotInMonth(date,slot){const target=DAYS.indexOf(slot.dia)+1,out=[],last=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();for(let d=1;d<=last;d++){const day=new Date(date.getFullYear(),date.getMonth(),d);if(day.getDay()===target%7)out.push(localISO(day))}return out}
function ensurePaymentsForMonth(offset=0){
  const date=monthDate(offset),key=monthKey(date),monthName=date.toLocaleDateString('pt-BR',{month:'long'}),year=date.getFullYear();
  data.alunos.filter(a=>a.ativo!==false).forEach(a=>{
    if(a.plano==='Mensal'){
      const autoKey=`${a.id}-monthly-${key}`,existing=data.pagamentos.find(p=>p.autoKey===autoKey||(!p.autoKey&&p.alunoId===a.id&&norm(p.ref).includes(norm(monthName))));
      if(existing){existing.autoKey=autoKey;existing.dueDate=existing.dueDate||`${key}-01`}else data.pagamentos.push({id:Date.now()+Math.random(),alunoId:a.id,ref:`${monthName[0].toUpperCase()+monthName.slice(1)}/${year}`,valor:a.valor,pago:false,dueDate:`${key}-01`,autoKey});
    }else classSlots(a).forEach((slot,slotIndex)=>datesForSlotInMonth(date,slot).forEach(day=>{
      const autoKey=`${a.id}-class-${day}-${slotIndex}`;if(!data.pagamentos.some(p=>p.autoKey===autoKey))data.pagamentos.push({id:Date.now()+Math.random(),alunoId:a.id,ref:`Aula ${day.split('-').reverse().slice(0,2).join('/')}`,valor:a.valor,pago:false,dueDate:day,autoKey});
    }));
  });save();
}
function payments(){
  ensurePaymentsForMonth(ui.paymentMonth);const month=monthLabel(ui.paymentMonth),allMonth=data.pagamentos.filter(p=>p.dueDate?.startsWith(month.key)||(norm(p.ref).includes(norm(month.label.split(' ')[0]))&&String(p.ref).includes(String(month.date.getFullYear())))),list=allMonth.filter(p=>ui.paymentFilter==='all'||(ui.paymentFilter==='paid'?p.pago:!p.pago)),total=allMonth.reduce((s,p)=>s+Number(p.valor),0),paid=allMonth.filter(p=>p.pago).reduce((s,p)=>s+Number(p.valor),0);
  return header('CONTROLE FINANCEIRO','Pagamentos',`<div class="header-actions"><button id="money-eye" class="eye floating-eye" aria-label="Segure para mostrar valores" title="Segure para mostrar valores">◉</button><button class="add" data-modal="pagamento" aria-label="Novo pagamento">＋</button></div>`)+`<div class="month"><button data-month="-1">‹</button><b>${esc(month.label)}</b><button data-month="1">›</button></div><p class="hold-hint">Segure o botão de olho para visualizar os valores.</p><div class="finance"><span><small>Recebido</small>${secretMoney(paid)}</span><span><small>A receber</small>${secretMoney(total-paid)}</span></div><div class="filters">${[['all','Todos'],['paid','Recebidos'],['pending','Pendentes']].map(x=>`<button class="${ui.paymentFilter===x[0]?'active':''}" data-filter="${x[0]}">${x[1]}</button>`).join('')}</div><div class="rows payments">${list.length?list.map(p=>{const a=data.alunos.find(x=>x.id===p.alunoId);if(!a)return '';return `<div class="payment" data-payment="${p.id}"><button class="person" data-student="${a.id}">${avatar(a)}<span><b>${esc(a.nome)}</b><small>${esc(p.ref)} · ${esc(a.plano)}</small></span></button><span class="payment-actions">${secretMoney(p.valor)}${p.pago?'<small class="ok">✓ Recebido</small>':`<button class="confirm" data-pay="${p.id}">Confirmar</button>`}</span></div>`}).join(''):'<p class="empty">Nenhum pagamento registrado neste mês.</p>'}</div>`;
}
function weekStart(){const now=new Date(),day=now.getDay()||7;return new Date(now.getFullYear(),now.getMonth(),now.getDate()-day+1)}
function setClassStatus(status){const r=data.classRecords?.find(x=>x.id===ui.selectedClass);if(!r)return;r.status=status;r.updatedAt=todayISO();if(!save())return;toast('Situação da aula atualizada');render()}
function openRescheduleModal(){const original=data.classRecords.find(x=>x.id===ui.selectedClass);if(!original)return;modalShell('Reagendar aula',`${field('Nova data','f-class-date','date',original.rescheduledTo?.date||todayISO(),'required')}${field('Novo horário','f-class-time','time',original.rescheduledTo?.time||original.time,'required')}${field('Duração em minutos','f-class-duration','number',original.duration||50,'min="10" max="240" step="5"')}`);$('.modal').onsubmit=e=>{e.preventDefault();const date=$('#f-class-date').value,time=$('#f-class-time').value,duration=Number($('#f-class-duration').value)||50,day=DAYS[(new Date(`${date}T12:00:00`).getDay()+6)%7],id=`rescheduled-${original.studentId}-${date}-${time.replace(':','')}`;data.classRecords=data.classRecords.filter(r=>r.originId!==original.id);data.classRecords.push({id,originId:original.id,studentId:original.studentId,date,time,duration,day,status:'pending',rescheduled:true});original.rescheduledTo={date,time};if(!save())return;closeModal();toast('Aula reagendada');ui.selectedClass=id;render()}}
function setupPlanValueLabel(){const plan=$('#f-plan'),value=$('#f-value');if(!plan||!value)return;const refresh=()=>{const label=value.closest('label');if(label?.firstChild)label.firstChild.textContent=plan.value==='Por aula'?'Valor por aula':'Valor mensal'};plan.addEventListener('change',refresh);refresh()}
function payments(){
  ensurePaymentsForMonth(ui.paymentMonth);const month=monthLabel(ui.paymentMonth),allMonth=data.pagamentos.filter(p=>p.dueDate?.startsWith(month.key)||(norm(p.ref).includes(norm(month.label.split(' ')[0]))&&String(p.ref).includes(String(month.date.getFullYear())))),visible=allMonth.filter(p=>ui.paymentFilter==='all'||(ui.paymentFilter==='paid'?p.pago:!p.pago)),monthly=visible.filter(p=>data.alunos.find(a=>a.id===p.alunoId)?.plano==='Mensal'),perClass=visible.filter(p=>data.alunos.find(a=>a.id===p.alunoId)?.plano==='Por aula'),total=allMonth.reduce((s,p)=>s+Number(p.valor),0),paid=allMonth.filter(p=>p.pago).reduce((s,p)=>s+Number(p.valor),0),groups=[...new Set(perClass.map(p=>p.alunoId))].map(id=>({student:data.alunos.find(a=>a.id===id),items:perClass.filter(p=>p.alunoId===id)})).filter(g=>g.student);
  return header('CONTROLE FINANCEIRO','Pagamentos',`<div class="header-actions"><button id="money-eye" class="eye floating-eye" aria-label="Segure para mostrar valores" title="Segure para mostrar valores">◉</button><button class="add" data-modal="pagamento" aria-label="Novo pagamento">＋</button></div>`)+`<div class="month"><button data-month="-1">‹</button><b>${esc(month.label)}</b><button data-month="1">›</button></div><p class="hold-hint">Segure o botão de olho para visualizar os valores.</p><div class="finance"><span><small>Recebido</small>${secretMoney(paid)}</span><span><small>A receber</small>${secretMoney(total-paid)}</span></div><div class="filters">${[['all','Todos'],['paid','Recebidos'],['pending','Pendentes']].map(x=>`<button class="${ui.paymentFilter===x[0]?'active':''}" data-filter="${x[0]}">${x[1]}</button>`).join('')}</div><section class="payment-plan"><div class="section-title"><div><small>PLANO MENSAL</small><h2>Mensalidades</h2></div><span>${monthly.length}</span></div><div class="rows payments">${monthly.length?monthly.map(p=>paymentRow(p,data.alunos.find(a=>a.id===p.alunoId))).join(''):'<p class="empty">Nenhuma mensalidade neste filtro.</p>'}</div></section><section class="payment-plan per-class"><div class="section-title"><div><small>PAGAMENTO POR AULA</small><h2>Aulas avulsas</h2></div><span>${perClass.length}</span></div>${groups.length?groups.map(g=>`<article class="payment-cluster"><div class="cluster-head">${avatar(g.student)}<span><b>${esc(g.student.nome)}</b><small>${g.items.length} ${g.items.length===1?'aula':'aulas'} · ${esc(money(g.student.valor))} por aula</small></span><div><small>Subtotal</small>${secretMoney(g.items.reduce((s,p)=>s+Number(p.valor),0))}</div></div><div class="rows payments">${g.items.sort((a,b)=>(a.dueDate||'').localeCompare(b.dueDate||'')).map(p=>paymentRow(p,g.student)).join('')}</div></article>`).join(''):'<p class="empty">Nenhum pagamento por aula neste filtro.</p>'}</section>`;
}
function readPhoto(input,callback){const file=input.files?.[0];if(!file)return;const reader=new FileReader();reader.onerror=()=>toast('Não foi possível abrir esta foto');reader.onload=()=>openCropper(reader.result,callback);reader.readAsDataURL(file)}
function openPhotoViewer(src){if(!src)return;document.body.insertAdjacentHTML('beforeend',`<div class="photo-viewer" role="dialog" aria-label="Foto ampliada"><button type="button" aria-label="Fechar">×</button><img src="${src}" alt="Foto ampliada"></div>`);const viewer=$('.photo-viewer');viewer.onclick=e=>{if(e.target===viewer||e.target.tagName==='BUTTON')viewer.remove()}}
function openItemEditModal(){const {kind,name}=ui.selectedItem,list=kind==='livro'?data.livros:data.repertorio,item=list.find(x=>norm(x.nome)===norm(name));if(!item)return;let photoData=item.foto||'';modalShell(kind==='livro'?'Editar livro':'Editar repertório',`${photoField(kind==='livro'?'Foto da capa':'Imagem do repertório','f-item-photo',photoData)}${field('Nome','f-item-name','text',item.nome,'required')}${kind==='musica'?field('Compositor ou artista','f-item-author','text',item.autor||''):''}${field('Comentários gerais','f-item-comments','text',item.comentarios||'')}`);bindPhotoEditor('f-item-photo',photoData,file=>photoData=file);$('.modal').onsubmit=e=>{e.preventDefault();const old=item.nome,newName=$('#f-item-name').value.trim();if(list.some(x=>x!==item&&norm(x.nome)===norm(newName))){showDuplicate('Já existe outro item com esse nome.');return}item.nome=newName;item.comentarios=$('#f-item-comments').value.trim();item.foto=photoData;if(kind==='musica')item.autor=$('#f-item-author').value.trim();data.alunos.forEach(a=>{if(kind==='livro'){if(norm(a.livro)===norm(old))a.livro=newName;a.livrosHistorico.forEach(h=>{if(norm(h.nome)===norm(old))h.nome=newName})}else a.musicas.forEach(m=>{if(norm(m.nome)===norm(old)){m.nome=newName;m.autor=item.autor}})});ui.selectedItem={kind,name:newName};if(!save())return;closeModal();toast('Item atualizado');render()}}
function agendaSwitch(){return `<div class="agenda-switch"><button class="${ui.agendaView==='week'?'active':''}" data-agenda-view="week">Rotina semanal</button><button class="${ui.agendaView==='month'?'active':''}" data-agenda-view="month">Histórico mensal</button></div>`}
function schedule(){return ui.agendaView==='month'?monthlyAgenda():weeklyAgenda()}
function paymentRow(p,a){return `<div class="payment" data-payment="${p.id}"><div class="person">${avatar(a)}<span><b>${esc(a.nome)}</b><small>${esc(p.ref)}</small></span></div><span class="payment-actions">${secretMoney(p.valor)}${p.pago?'<small class="ok">✓ Recebido</small>':`<button class="confirm" data-pay="${p.id}">Confirmar</button>`}</span></div>`}
function ensurePaymentsForMonth(offset=0){
  const date=monthDate(offset),key=monthKey(date),monthName=date.toLocaleDateString('pt-BR',{month:'long'}),year=date.getFullYear(),first=`${key}-01`,last=localISO(new Date(date.getFullYear(),date.getMonth()+1,0));
  data.alunos.filter(a=>a.ativo!==false&&(!a.desde||a.desde<=last)).forEach(a=>{
    if(a.plano==='Mensal'){
      const dueDate=a.desde&&a.desde>first?a.desde:first,autoKey=`${a.id}-monthly-${key}`,existing=data.pagamentos.find(p=>p.autoKey===autoKey||(!p.autoKey&&p.alunoId===a.id&&norm(p.ref).includes(norm(monthName))&&String(p.ref).includes(String(year))));
      if(existing){existing.autoKey=autoKey;existing.dueDate=existing.dueDate||dueDate}else data.pagamentos.push({id:Date.now()+Math.random(),alunoId:a.id,ref:`${monthName[0].toUpperCase()+monthName.slice(1)}/${year}`,valor:a.valor,pago:false,dueDate,autoKey});
    }else classSlots(a).forEach((slot,slotIndex)=>datesForSlotInMonth(date,slot).filter(day=>(!a.desde||day>=a.desde)&&(!a.encerradoEm||day<=a.encerradoEm)).forEach(day=>{const autoKey=`${a.id}-class-${day}-${slotIndex}`;if(!data.pagamentos.some(p=>p.autoKey===autoKey))data.pagamentos.push({id:Date.now()+Math.random(),alunoId:a.id,ref:`Aula ${day.split('-').reverse().slice(0,2).join('/')}`,valor:a.valor,pago:false,dueDate:day,autoKey})}));
  });save();
}
async function openDirectCamera(fallbackInput,onCapture){let stream;try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('unsupported');stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});document.body.insertAdjacentHTML('beforeend',`<div class="camera-screen"><video autoplay playsinline muted></video><div class="camera-bar"><button type="button" class="camera-cancel">×</button><button type="button" class="camera-shutter" aria-label="Tirar foto"><i></i></button><button type="button" class="camera-gallery" aria-label="Escolher foto">▧</button></div></div>`);const screen=$('.camera-screen'),video=$('video',screen),stop=()=>{stream?.getTracks().forEach(track=>track.stop());screen.remove()};video.srcObject=stream;await video.play();$('.camera-cancel',screen).onclick=stop;$('.camera-gallery',screen).onclick=()=>{stop();fallbackInput.click()};$('.camera-shutter',screen).onclick=()=>{if(!video.videoWidth){toast('A câmera ainda está iniciando');return}const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);const src=canvas.toDataURL('image/jpeg',.88);stop();openCropper(src,onCapture)}}catch(error){stream?.getTracks().forEach(track=>track.stop());if(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError'){toast('Permita o uso da câmera nas configurações do Compasso ou do Chrome');return}fallbackInput.click()}}
function save(){try{localStorage.setItem(demoMode?DEMO_STORAGE_KEY:STORAGE_KEY,JSON.stringify(data));return true}catch(error){toast('Armazenamento cheio. Remova algumas fotos ou dados antes de continuar.');return false}}
function nav(){const items=[['inicio','⌂','Início'],['agenda','▦','Agenda'],['alunos','♙','Alunos'],['pagamentos','$','Pagamentos'],['acervo','♫','Acervo']];return `<aside><div class="brand"><b>C</b><strong>Compasso</strong></div>${items.map(x=>`<button class="${ui.page===x[0]&&!ui.selectedStudent&&!ui.selectedItem?'on':''}" data-page="${x[0]}"><i>${x[1]}</i>${x[2]}</button>`).join('')}<button class="user user-button" data-profile-settings>${profileShortcutAvatar()}<span><b>${esc(data.settings.teacherName||'Professor de piano')}</b><small>${esc(data.settings.schoolName||'Definir escola')}</small></span></button></aside><nav class="mobile-nav">${items.map(x=>`<button class="${ui.page===x[0]&&!ui.selectedStudent&&!ui.selectedItem?'on':''}" data-page="${x[0]}"><i>${x[1]}</i><small>${x[2]}</small></button>`).join('')}</nav>`}
function openEraseAllDataModal(){
  const cloud=window.CompassoCloud?.state,cloudActive=!!cloud?.user;
  modalShell('Apagar todos os dados',`<div class="erase-warning"><b>Esta ação não pode ser desfeita.</b><p>Todos os alunos, livros, repertórios, aulas, pagamentos e históricos serão apagados deste aparelho. Se a sincronização estiver ativa, esses dados também serão removidos da nuvem. Seu nome, escola e foto serão mantidos.</p></div><label>Para confirmar, digite exatamente:<strong>apagar todos os dados</strong><input id="erase-confirmation" type="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" data-lpignore="true" data-1p-ignore="true" name="compasso-delete-confirmation-${Date.now()}" required></label>`);
  const submit=$('.modal .save');submit.textContent='Apagar definitivamente';
  $('.modal').onsubmit=async event=>{
    event.preventDefault();
    if($('#erase-confirmation').value!=='apagar todos os dados'){showDuplicate('A frase não corresponde. Digite exatamente: apagar todos os dados');return}
    const previousData=data,teacher={...data.settings};
    data={alunos:[],pagamentos:[],livros:[],repertorio:[],classRecords:[],settings:teacher,demoKurtSeyit:true,demoEligible:false,dataErased:true};
    submit.disabled=true;submit.textContent=cloudActive?'Apagando neste aparelho e na nuvem…':'Apagando…';
    if(!saveBeforeCloud()){data=previousData;submit.disabled=false;submit.textContent='Apagar definitivamente';return}
    try{
      if(cloudActive)await window.CompassoCloud.eraseCloudData(createBackupDocument());
    }catch(error){
      data=previousData;saveBeforeCloud();submit.disabled=false;submit.textContent='Apagar definitivamente';showDuplicate('Não foi possível apagar a cópia da nuvem. Nada foi removido; confira sua conexão e tente novamente.');return;
    }
    localStorage.removeItem(DAMAGED_LOCAL_KEY);
    localStorage.removeItem(OLD_STORAGE_KEY);
    resetWorkspaceUi();closeModal(true);toast(cloudActive?'Dados apagados deste aparelho e da nuvem':'Todos os dados foram apagados');render();
  };
}
async function openDirectCamera(fallbackInput,onCapture){let stream;try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('unsupported');stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});document.body.insertAdjacentHTML('beforeend',`<div class="camera-screen"><video autoplay playsinline muted></video><div class="camera-bar"><button type="button" class="camera-cancel">×</button><button type="button" class="camera-shutter" aria-label="Tirar foto"><i></i></button><button type="button" class="camera-gallery" aria-label="Escolher foto">▧</button></div></div>`);const screen=$('.camera-screen'),video=$('video',screen),stop=()=>{stream?.getTracks().forEach(track=>track.stop());screen.remove()};video.srcObject=stream;await video.play();$('.camera-cancel',screen).onclick=stop;$('.camera-gallery',screen).onclick=()=>{stop();fallbackInput.click()};$('.camera-shutter',screen).onclick=()=>{if(!video.videoWidth){toast('A câmera ainda está iniciando');return}const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);const src=canvas.toDataURL('image/jpeg',.88);stop();openCropper(src,onCapture)}}catch(error){stream?.getTracks().forEach(track=>track.stop());if(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError')toast('A câmera foi bloqueada. Verifique as permissões do Compasso ou do Chrome.');fallbackInput.click()}}
function profileShortcutAvatar(){const photo=data.settings?.foto;return photo?`<i class="avatar photo" style="${photoStyle(photo)}"></i>`:'<i class="avatar profile-fallback">P</i>'}
function home(){const today=data.alunos.filter(a=>a.ativo!==false&&classSlots(a).some(s=>s.dia===ui.scheduleDay)).flatMap(a=>classSlots(a).filter(s=>s.dia===ui.scheduleDay).map(s=>({a,slot:s}))).sort((x,y)=>x.slot.hora.localeCompare(y.slot.hora));return header('ESTÚDIO DE PIANO',data.settings?.teacherName?`Olá, ${data.settings.teacherName} 👋`:'Sua semana',`<button class="top-button profile-shortcut profile-thumbnail" data-profile-settings aria-label="Editar perfil do professor">${profileShortcutAvatar()}</button>`)+`<section class="welcome"><div><small>VISÃO DO DIA</small><h2>${today.length} ${today.length===1?'aula':'aulas'} hoje</h2><p>Sua rotina musical, organizada e tranquila.</p></div><span>♫</span></section><div class="summary home-summary"><button data-page="agenda"><b>▦</b><span><strong>${data.alunos.filter(a=>a.ativo!==false).length}</strong><small>Alunos ativos na semana</small></span>›</button><button data-page="acervo"><b>♫</b><span><strong>${data.repertorio.length}</strong><small>Peças no repertório</small></span>›</button></div><div class="section-title"><div><small>${esc(ui.scheduleDay.toUpperCase())}</small><h2>Próximas aulas</h2></div><button data-page="agenda">Ver agenda</button></div><div class="rows">${today.length?today.map(x=>studentRow(x.a,x.slot)).join(''):'<p class="empty">Nenhuma aula neste dia.</p>'}</div>`}
function classDetail(){ensureWeekRecords();const r=data.classRecords.find(x=>x.id===ui.selectedClass),a=data.alunos.find(x=>x.id===r?.studentId);if(!r||!a){ui.selectedClass=null;return schedule()}const labels={pending:'Não registrada',held:'Aula realizada',teacher_cancel:'Cancelada pelo professor',student_cancel:'Cancelada pelo aluno',no_show:'Aluno não compareceu'};return header('AULA',a.nome,'<button class="close" data-close-class>×</button>')+`<div class="profile">${avatar(a)}<span><small>${r.rescheduled?'● AULA REAGENDADA':'AULA DA SEMANA'}</small><h2>${esc(r.day)}, ${esc(r.time)}</h2><p>${r.duration||50} minutos · ${esc(r.date.split('-').reverse().join('/'))}</p></span></div><section class="panel"><h3>Situação da aula</h3><div class="class-statuses">${[['held','✓','Aconteceu'],['teacher_cancel','×','Professor cancelou'],['student_cancel','×','Aluno cancelou'],['no_show','!','Não compareceu']].map(x=>`<button class="${r.status===x[0]?'active':''}" data-class-status="${x[0]}"><i>${x[1]}</i><span>${x[2]}</span></button>`).join('')}</div><p class="status-note">Atual: <b>${labels[r.status]||labels.pending}</b></p>${['teacher_cancel','student_cancel'].includes(r.status)?`<button class="save" data-reschedule>${r.rescheduledTo?'Alterar reagendamento':'Reagendar aula'}</button>`:''}</section><section class="panel"><h3>Comentário da aula</h3><textarea data-class-note placeholder="Conteúdo trabalhado, exercícios, comportamento ou lembretes...">${esc(r.notes||'')}</textarea></section><button class="person-line" data-student="${a.id}">${avatar(a)}<span><b>Abrir cadastro do aluno</b><small>Livro, repertório e observações</small></span>›</button>`}

// Academic relationship history and birthday-aware views (v1.1.2)
function validDate(value,fallback=todayISO()){return /^\d{4}-\d{2}-\d{2}$/.test(value||'')?value:fallback}
function formatDateBR(value){return value?value.split('-').reverse().join('/'):'—'}
function ageOf(birth,reference=new Date()){if(!birth)return null;const [year,month,day]=birth.split('-').map(Number);if(!year||!month||!day)return null;let age=reference.getFullYear()-year;const before=reference.getMonth()+1<month||(reference.getMonth()+1===month&&reference.getDate()<day);return age-(before?1:0)}
function birthdayDate(student,year){if(!student.nascimento)return null;const [,month,day]=student.nascimento.split('-').map(Number),last=new Date(year,month,0).getDate();return new Date(year,month-1,Math.min(day,last),12)}
function hasBirthdayOn(student,date){const birthday=birthdayDate(student,date.getFullYear());return !!birthday&&localISO(birthday)===localISO(date)}
function studentActiveOn(student,date){return CompassoDataV2.studentActiveOn({startDate:student.desde,endDate:student.encerradoEm,enrollmentPeriods:student.enrollmentPeriods},date)}
function birthdayStudentsOn(date){const key=localISO(date);return data.alunos.filter(a=>studentActiveOn(a,key)&&hasBirthdayOn(a,date)).sort(compareNames)}
function relationLastDate(relation){return [relation.fim,relation.inicio,...(relation.statusHistorico||[]).map(h=>h.data)].filter(Boolean).sort().at(-1)||'0000-00-00'}
function relationshipDates(relation){const changes=(relation.statusHistorico||[]).map(h=>`${h.status}: ${formatDateBR(h.data)}`);return [`Início: ${formatDateBR(relation.inicio)}`,...changes.slice(1),...(relation.fim?[`Arquivado: ${formatDateBR(relation.fim)}`]:[])].join(' · ')}
function migrateAcademicLinks(){
  data.alunos.forEach(student=>{
    student.nascimento=student.nascimento||'';
    student.aulas=classSlots(student).map(slot=>({...slot,duracao:Number(slot.duracao)||50,criadoEm:validDate(slot.criadoEm,student.desde||todayISO())}));
    student.musicas=(student.musicas||[]).map(relation=>{const inicio=validDate(relation.inicio,student.desde||todayISO()),status=STAGES.includes(relation.status)?relation.status:'Aprendendo';let history=Array.isArray(relation.statusHistorico)?relation.statusHistorico.filter(h=>STAGES.includes(h.status)).map(h=>({status:h.status,data:validDate(h.data,inicio)})):[];if(!history.length)history=[{status,data:inicio}];if(history.at(-1)?.status!==status)history.push({status,data:validDate(relation.fim,inicio)});return {...relation,inicio,status,statusHistorico:history.sort((a,b)=>a.data.localeCompare(b.data))}});
    student.livrosHistorico=(student.livrosHistorico||[]).map((relation,index,array)=>{const inicio=validDate(relation.inicio,student.desde||todayISO()),status=relation.fim?'Concluído':(index===array.length-1?'Atual':'Concluído'),fim=status==='Concluído'?validDate(relation.fim,inicio):undefined;let history=Array.isArray(relation.statusHistorico)?relation.statusHistorico.filter(h=>['Atual','Concluído'].includes(h.status)).map(h=>({status:h.status,data:validDate(h.data,inicio)})):[];if(!history.length)history=[{status:'Atual',data:inicio}];if(status==='Concluído'&&!history.some(h=>h.status==='Concluído'))history.push({status:'Concluído',data:fim});return {...relation,inicio,status,fim,statusHistorico:history.sort((a,b)=>a.data.localeCompare(b.data))}});
    const current=[...student.livrosHistorico].reverse().find(h=>!h.fim);if(current){current.status='Atual';student.livro=current.nome}
  });
  data.academicLinksVersion=1;
}

function slotMarkup(slot={dia:'Segunda',hora:'10:00',duracao:50,criadoEm:todayISO()},index){const created=validDate(slot.criadoEm,todayISO());return `<div class="slot-row" data-slot-row data-slot-id="${esc(slot.id||'')}" data-created-at="${created}" data-original-day="${esc(slot.dia)}" data-original-time="${esc(slot.hora)}"><select data-slot-day>${DAYS.map(d=>`<option ${d===slot.dia?'selected':''}>${d}</option>`).join('')}</select><input type="time" required data-slot-time value="${esc(slot.hora)}"><input type="number" data-slot-duration min="10" max="240" step="5" value="${slot.duracao||50}"><button type="button" data-remove-slot="${index}" aria-label="Remover horário">×</button></div>`}

function changeBook(student,newBook){if(norm(student.livro)===norm(newBook))return;const date=todayISO(),current=[...student.livrosHistorico].reverse().find(h=>!h.fim);if(current){current.fim=date;current.status='Concluído';current.statusHistorico=current.statusHistorico||[{status:'Atual',data:current.inicio||date}];current.statusHistorico.push({status:'Concluído',data:date})}student.livro=newBook;student.livrosHistorico.push({nome:newBook,inicio:date,status:'Atual',statusHistorico:[{status:'Atual',data:date}]})}
function repertoireTimelineError(start,events,end){if(!start)return 'Informe a data de início.';let previous=start;for(const event of events){if(!event.date||event.date<previous)return 'As etapas devem ocorrer após o início e em ordem cronológica.';previous=event.date}if(end&&end<previous)return 'O arquivamento não pode ser anterior à última etapa.';return ''}
function cycleStage(studentId,musicName){const student=data.alunos.find(x=>x.id===studentId),relation=student?.musicas.find(x=>norm(x.nome)===norm(musicName)&&!x.fim);if(!relation)return;const current=STAGES.indexOf(relation.status),next=STAGES[(current+1)%STAGES.length];modalShell('Atualizar etapa',`<p>Escolha a etapa atual de <b>${esc(relation.nome)}</b>.</p>${selectField('Etapa','f-stage',STAGES,next)}${field('Data da alteração','f-stage-date','date',todayISO(),'required')}`);$('.modal .save').textContent='Confirmar etapa';$('.modal').onsubmit=e=>{e.preventDefault();const status=$('#f-stage').value,date=$('#f-stage-date').value||todayISO();if(status!==relation.status){const history=relation.statusHistorico||[{status:relation.status,data:relation.inicio||date}],lastDate=history.at(-1)?.data||relation.inicio;if(date<relation.inicio||date<lastDate){showDuplicate('A nova etapa deve ocorrer após o início e a etapa anterior.');return}relation.status=status;relation.statusHistorico=history;history.push({status,data:date})}if(!save())return;closeModal();toast('Etapa atualizada');render()}}
function archiveMusic(studentId,musicName){const student=data.alunos.find(x=>x.id===studentId),relation=student?.musicas.find(x=>norm(x.nome)===norm(musicName)&&!x.fim);if(!relation)return;const date=todayISO(),lastDate=relation.statusHistorico?.at(-1)?.data||relation.inicio;if(date<relation.inicio||date<lastDate){showDuplicate('A data de arquivamento não pode ser anterior à última etapa. Ajuste as datas do repertório primeiro.');return}relation.fim=date;if(!save())return;toast('Música movida para o histórico');render()}
function openMusicRelationModal(studentId,index){const student=data.alunos.find(x=>x.id===studentId),relation=student?.musicas?.[index];if(!relation)return;const history=(relation.statusHistorico||[]).map((entry,i)=>field(`Data — ${entry.status}`,'f-music-status-'+i,'date',entry.data,'required')).join('');modalShell('Datas do repertório',`<div class="relation-title"><b>${esc(relation.nome)}</b><small>${esc(student.nome)}</small></div>${field('Data de início','f-music-start','date',relation.inicio,'required')}${history}${field('Data de arquivamento','f-music-end','date',relation.fim||'')}<button type="button" class="danger-action" id="delete-music-link">Excluir deste aluno</button>`);$('#delete-music-link').onclick=()=>showActionDialog({
  title:'Remover repertório deste aluno?',
  message:'O vínculo e seu histórico serão excluídos. A música continuará no acervo.',
  actions:[
    {label:'Remover vínculo',tone:'danger',run:()=>{
      const before=[...student.musicas];student.musicas.splice(index,1);
      if(!save()){student.musicas=before;return}
      closeModal(true);toast('Repertório removido do aluno');render();
    }},
    {label:'Voltar',tone:'neutral'}
  ]
});$('.modal').onsubmit=e=>{e.preventDefault();const start=$('#f-music-start').value,end=$('#f-music-end').value||undefined,events=(relation.statusHistorico||[]).map((entry,i)=>({date:$('#f-music-status-'+i).value})),problem=repertoireTimelineError(start,events,end);if(problem){showDuplicate(problem);return}relation.inicio=start;relation.fim=end;(relation.statusHistorico||[]).forEach((entry,i)=>entry.data=events[i].date);if(!save())return;closeModal();toast('Datas atualizadas');render()}}

function openBookHistoryModal(studentId){const student=data.alunos.find(x=>x.id===studentId);if(!student)return;const rows=[...student.livrosHistorico].map((relation,index)=>({relation,index})).sort((a,b)=>relationLastDate(b.relation).localeCompare(relationLastDate(a.relation)));modalShell('Histórico de livros',`<div class="relation-list">${rows.length?rows.map(({relation,index})=>`<button type="button" class="relation-card" data-edit-book-link="${index}"><i class="book">▤</i><span><b>${esc(relation.nome)}</b><small>${relation.fim?'Concluído em '+formatDateBR(relation.fim):'Livro atual · desde '+formatDateBR(relation.inicio)}</small></span>✎</button>`).join(''):'<p class="empty">Nenhum livro no histórico.</p>'}</div>`);$('.modal .save').textContent='Fechar';$('.modal').onsubmit=e=>{e.preventDefault();closeModal()};$$('[data-edit-book-link]',$('.modal')).forEach(button=>button.onclick=()=>openBookRelationModal(studentId,Number(button.dataset.editBookLink)))}

function students(){const active=data.alunos.filter(a=>a.ativo!==false).sort(compareNames),goners=data.alunos.filter(a=>a.ativo===false).sort(compareNames),list=active.filter(a=>norm(a.nome).includes(norm(ui.search)));const card=a=>{const age=ageOf(a.nascimento);return `<button class="student" data-student="${a.id}"><div>${avatar(a)}<small>${esc(a.plano)}</small></div><b>${esc(a.nome)}</b><small>${age===null?'Idade não informada':age+' anos'} · ${classSlots(a).map(s=>`${esc(s.dia)} ${esc(s.hora)}`).join(' · ')}</small><hr><span><small>▤ ${esc(a.livro||'Sem livro definido')}</small></span></button>`};return header(`${active.length} ALUNOS ATIVOS`,'Alunos','<button class="add" data-modal="aluno" aria-label="Novo aluno">＋</button>')+searchBox('Buscar aluno')+`<div class="cards">${list.length?list.map(card).join(''):'<p class="empty">Nenhum aluno encontrado.</p>'}</div><section class="goner-drawer ${ui.showGoners?'open':''}"><button type="button" data-toggle-goners><span>Ex-alunos</span><small>${goners.length}</small><i>${ui.showGoners?'⌄':'⌃'}</i></button>${ui.showGoners?`<div class="cards goner-list">${goners.length?goners.map(card).join(''):'<p class="empty">Nenhum ex-aluno.</p>'}</div>`:''}</section>`}

function relationPersonLine(link,kind){const relation=link.relation,student=link.student,status=kind==='livro'?(relation.fim?'Concluído':'Atual'):relation.status;return `<button class="person-line relation-person" data-student="${student.id}">${avatar(student)}<span><b>${esc(student.nome)}</b><small>${esc(status)} · ${formatDateBR(relation.inicio)}${relation.fim?' — '+formatDateBR(relation.fim):''}</small></span>›</button>`}
function itemDetail(){const {kind,name}=ui.selectedItem,source=kind==='livro'?data.livros:data.repertorio,item=source.find(x=>norm(x.nome)===norm(name));if(!item){ui.selectedItem=null;return library()}let clusters;if(kind==='livro'){const links=data.alunos.flatMap(student=>student.livrosHistorico.filter(relation=>norm(relation.nome)===norm(item.nome)).map(relation=>({student,relation})));clusters=[['Atual',links.filter(x=>!x.relation.fim)],['Concluído',links.filter(x=>!!x.relation.fim)]]}else{const links=data.alunos.flatMap(student=>student.musicas.filter(relation=>norm(relation.nome)===norm(item.nome)).map(relation=>({student,relation})));clusters=[['Em espera',links.filter(x=>!x.relation.fim&&x.relation.status==='Em espera')],['Estudando',links.filter(x=>!x.relation.fim&&x.relation.status==='Aprendendo')],['Executando',links.filter(x=>!x.relation.fim&&x.relation.status==='Executando')]];if(links.some(x=>x.relation.fim))clusters.push(['Histórico',links.filter(x=>!!x.relation.fim)])}return header(kind==='livro'?'LIVRO':'REPERTÓRIO',item.nome,`<div class="header-actions"><button class="edit" data-edit-item aria-label="Editar">✎</button><button class="close" data-close-item>×</button></div>`)+`<div class="item-hero">${thumb(item,kind)}<div><small>${kind==='livro'?'MATERIAL DIDÁTICO':'PEÇA MUSICAL'}</small><h2>${esc(item.nome)}</h2>${item.autor?`<p>${esc(item.autor)}</p>`:''}</div></div><div class="relation-clusters">${clusters.map(([label,links])=>`<section class="panel relation-cluster"><div class="cluster-title"><h3>${label}</h3><span>${links.length}</span></div>${links.length?links.sort((a,b)=>relationLastDate(b.relation).localeCompare(relationLastDate(a.relation))).map(link=>relationPersonLine(link,kind)).join(''):'<p class="empty">Nenhum aluno neste grupo.</p>'}</section>`).join('')}</div><section class="panel"><h3>Comentários gerais</h3><textarea data-item-note="${esc(item.nome)}" data-kind="${kind}">${esc(item.comentarios||'')}</textarea></section>`}

function ensureWeekRecords(){data.classRecords=data.classRecords||[];const monday=weekStart();data.alunos.filter(a=>a.ativo!==false).forEach(student=>classSlots(student).forEach((slot,index)=>{const date=new Date(monday);date.setDate(monday.getDate()+DAYS.indexOf(slot.dia));const day=localISO(date),effectiveStart=[student.desde,slot.criadoEm].filter(Boolean).sort().at(-1);if((effectiveStart&&day<effectiveStart)||(student.encerradoEm&&day>student.encerradoEm))return;const id=`regular-${student.id}-${day}-${index}`;if(!data.classRecords.some(record=>record.id===id))data.classRecords.push({id,studentId:student.id,date:day,time:slot.hora,duration:slot.duracao||50,status:'pending',day:slot.dia})}));save()}
function ensureMonthClassRecords(offset=0){data.classRecords=data.classRecords||[];const base=monthDate(offset),last=new Date(base.getFullYear(),base.getMonth()+1,0).getDate();data.alunos.forEach(student=>classSlots(student).forEach((slot,index)=>{const wanted=(DAYS.indexOf(slot.dia)+1)%7,effectiveStart=[student.desde,slot.criadoEm].filter(Boolean).sort().at(-1);for(let d=1;d<=last;d++){const date=new Date(base.getFullYear(),base.getMonth(),d),day=localISO(date);if(date.getDay()!==wanted||(effectiveStart&&day<effectiveStart)||(student.encerradoEm&&day>student.encerradoEm))continue;const id=`regular-${student.id}-${day}-${index}`;if(!data.classRecords.some(record=>record.id===id))data.classRecords.push({id,studentId:student.id,date:day,time:slot.hora,duration:slot.duracao||50,status:'pending',day:slot.dia})}}));save()}
function weekDateForDay(monday,day){const date=new Date(monday);date.setDate(monday.getDate()+DAYS.indexOf(day));return date}
function weeklyAgenda(){ensureWeekRecords();const monday=weekStart(),sunday=new Date(monday);sunday.setDate(monday.getDate()+6);const from=localISO(monday),to=localISO(sunday),today=todayISO(),records=data.classRecords.filter(r=>r.date>=from&&r.date<=to&&data.alunos.some(a=>a.id===r.studentId&&studentActiveOn(a,r.date)));const dayContent=day=>{const date=weekDateForDay(monday,day),dateKey=localISO(date),entries=records.filter(r=>r.day===day).sort((a,b)=>a.time.localeCompare(b.time)),ghosts=data.alunos.filter(a=>a.ativo!==false).flatMap(student=>classSlots(student).filter(slot=>slot.dia===day).filter(slot=>{const effective=[student.desde,slot.criadoEm].filter(Boolean).sort().at(-1);return dateKey<today&&effective&&dateKey<effective&&effective<=to}).map(slot=>({student,slot}))).filter(({student,slot})=>!entries.some(r=>r.studentId===student.id&&r.time===slot.hora)),birthdays=birthdayStudentsOn(date).filter(student=>!entries.some(r=>r.studentId===student.id)&&!ghosts.some(g=>g.student.id===student.id));return {date,entries,ghosts,birthdays}};const contents=DAYS.map(day=>({day,...dayContent(day)})),days=contents.filter((content,index)=>index<5||content.entries.length||content.ghosts.length||content.birthdays.length);return header('ROTINA E HISTÓRICO','Agenda','<button class="add" data-modal="aluno" aria-label="Novo aluno">＋</button>')+agendaSwitch()+`<div class="status-legend"><i class="held"></i>Realizada<i class="cancelled"></i>Cancelada<i class="missed"></i>Falta<i class="rescheduled"></i>Reagendada<i class="birthday"></i>Aniversário</div><div class="week-agenda">${days.map(({day,entries,ghosts,birthdays})=>{const count=entries.length;return `<section class="week-day"><div><b>${day}</b><small>${count} ${count===1?'aula':'aulas'}</small></div>${entries.map(classAgendaEntry).join('')}${ghosts.map(({student,slot})=>ghostClassEntry(student,slot,weekDateForDay(monday,day))).join('')}${birthdays.map(birthdayOnlyEntry).join('')}${!entries.length&&!ghosts.length&&!birthdays.length?'<p>—</p>':''}</section>`}).join('')}</div>`}
function weekGroup(date){const value=new Date(`${date}T12:00:00`),day=value.getDay()||7;value.setDate(value.getDate()-day+1);return localISO(value)}
function monthlyAgenda(){ensureMonthClassRecords(ui.agendaMonth);const month=monthLabel(ui.agendaMonth),records=(data.classRecords||[]).filter(r=>r.date.startsWith(month.key)).sort((a,b)=>`${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),birthdayDates=data.alunos.flatMap(student=>{const date=birthdayDate(student,month.date.getFullYear());if(!date)return[];const key=localISO(date);return key.startsWith(month.key)&&studentActiveOn(student,key)?[key]:[]}),groups=[...new Set([...records.map(r=>r.date),...birthdayDates])].sort();let previousWeek='';return header('HISTÓRICO DE AULAS','Agenda')+agendaSwitch()+`<div class="month"><button data-agenda-month="-1">‹</button><b>${esc(month.label)}</b><button data-agenda-month="1">›</button></div><div class="status-legend"><i class="held"></i>Realizada<i class="cancelled"></i>Cancelada<i class="missed"></i>Falta<i class="rescheduled"></i>Reagendada<i class="birthday"></i>Aniversário</div><div class="month-history">${groups.length?groups.map(date=>{const currentWeek=weekGroup(date),breakClass=previousWeek&&currentWeek!==previousWeek?'week-break':'';previousWeek=currentWeek;const dayRecords=records.filter(r=>r.date===date),dayDate=new Date(`${date}T12:00:00`),birthdays=birthdayStudentsOn(dayDate).filter(student=>!dayRecords.some(r=>r.studentId===student.id));return `<section class="${breakClass}"><div class="history-date"><b>${esc(dayDate.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}))}</b><small>${esc(DAYS[(dayDate.getDay()+6)%7])}</small></div><div>${dayRecords.map(classAgendaEntry).join('')}${birthdays.map(birthdayOnlyEntry).join('')}</div></section>`}).join(''):'<p class="empty">Nenhuma aula neste mês.</p>'}</div>`}

function paymentDetail(){const payment=data.pagamentos.find(x=>x.id===ui.selectedPayment),student=data.alunos.find(x=>x.id===payment?.alunoId);if(!payment||!student){ui.selectedPayment=null;return payments()}return header('PAGAMENTO',payment.ref,'<button class="close" data-close-payment>×</button>')+`<section class="panel payment-detail"><button class="payment-person payment-student-link" data-student="${student.id}">${avatar(student)}<span><b>${esc(student.nome)}</b><small>${esc(student.plano)}${student.plano==='Por aula'?' · valor por aula':''}</small></span><i>›</i></button><div class="detail-line"><span>Status</span><b class="${payment.pago?'ok':'pending-text'}">${payment.pago?'Recebido':'Pendente'}</b></div><div class="detail-line"><span>Valor</span>${secretMoney(payment.valor)}</div><div class="detail-line"><span>Confirmado em</span><b>${payment.pagoEm?formatDateBR(payment.pagoEm):'Ainda não confirmado'}</b></div><label class="detail-note">Comentário<textarea data-payment-note placeholder="Comprovante, forma de pagamento ou observação...">${esc(payment.notes||'')}</textarea></label>${payment.pago?`<button class="cancel-payment" data-cancel-payment="${payment.id}">Cancelar confirmação</button>`:`<button class="save" data-pay="${payment.id}">Confirmar pagamento</button>`}</section><p class="hold-hint payment-detail-hint">Segure o olho para visualizar o valor.</p><button id="money-eye" class="eye floating-eye" aria-label="Segure para mostrar o valor" title="Segure para mostrar o valor">◉</button>`}

// Faster optional birth date, visible book status and protected form closing (v1.1.3)
function modalShell(title,content){document.body.insertAdjacentHTML('beforeend',`<div class="modal-back"><form class="modal" data-dirty="false"><button type="button" class="modal-close" aria-label="Fechar">×</button><small>COMPASSO</small><h2>${esc(title)}</h2>${content}<button class="save" type="submit">Salvar</button></form></div>`);const modal=$('.modal'),back=$('.modal-back');const markDirty=event=>{if(!['erase-confirmation','backup-file'].includes(event.target.id))modal.dataset.dirty='true'};modal.addEventListener('input',markDirty);modal.addEventListener('change',markDirty);modal.addEventListener('submit',()=>{modal.dataset.committing='true';setTimeout(()=>{if(modal.isConnected)delete modal.dataset.committing},0)},{capture:true});$('.modal-close',modal).onclick=()=>closeModal();back.onpointerdown=e=>{if(e.target===e.currentTarget)closeModal()}}
function closeModal(force=false,afterClose){
  const back=$('.modal-back');if(!back)return true;
  const modal=$('.modal',back),dirty=modal?.dataset.dirty==='true',committing=modal?.dataset.committing==='true';
  if(!force&&dirty&&!committing){
    showActionDialog({
      title:'Salvar alterações?',message:'Você tem alterações não salvas.',
      actions:[
        {label:'Salvar',run:()=>{modal.requestSubmit();if(!back.isConnected)afterClose?.()}},
        {label:'Descartar alterações',tone:'danger',run:()=>{back.remove();afterClose?.()}}
      ]
    });
    return false;
  }
  back.remove();return true;
}
function showActionDialog({title,message,actions}){
  if(document.querySelector('.action-dialog-back'))return;
  const previousFocus=document.activeElement,underlying=document.querySelector('.modal-back');
  const previouslyInert=underlying?.inert;
  const back=document.createElement('div');
  back.className='action-dialog-back';
  back.innerHTML=`<section class="action-dialog" role="dialog" aria-modal="true" aria-labelledby="action-dialog-title" aria-describedby="action-dialog-message"><button type="button" class="action-dialog-close" aria-label="Voltar sem alterações">×</button><small>COMPASSO</small><h2 id="action-dialog-title">${esc(title)}</h2><p id="action-dialog-message">${esc(message)}</p><div class="action-dialog-actions">${actions.map((action,index)=>`<button type="button" data-dialog-action="${index}" class="action-dialog-button ${action.tone||'primary'}">${esc(action.label)}</button>`).join('')}</div></section>`;
  document.body.appendChild(back);
  if(underlying)underlying.inert=true;
  const dismiss=()=>{back.remove();if(underlying)underlying.inert=previouslyInert;previousFocus?.focus?.()};
  back.querySelector('.action-dialog-close').onclick=dismiss;
  back.onpointerdown=event=>{if(event.target===back)dismiss()};
  back.querySelectorAll('[data-dialog-action]').forEach(button=>button.onclick=()=>{const action=actions[Number(button.dataset.dialogAction)];dismiss();action.run?.()});
  back.onkeydown=event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss()}
    if(event.key==='Tab'){
      const buttons=[...back.querySelectorAll('button')],first=buttons[0],last=buttons.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    }
  };
  back.querySelector('.action-dialog-close').focus();
}
function birthdayFields(value=''){const [year='',month='',day='']=value?value.split('-'):[],months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];return `<fieldset class="birthday-picker"><legend>Data de nascimento <small>opcional</small></legend><div><label>Dia<input id="f-birth-day" type="number" inputmode="numeric" min="1" max="31" placeholder="DD" value="${esc(day)}"></label><label>Mês<select id="f-birth-month"><option value="">Mês</option>${months.map((name,index)=>`<option value="${String(index+1).padStart(2,'0')}" ${Number(month)===index+1?'selected':''}>${name}</option>`).join('')}</select></label><label>Ano<input id="f-birth-year" type="number" inputmode="numeric" min="1900" max="${new Date().getFullYear()}" placeholder="1994" value="${esc(year)}"></label></div></fieldset>`}
function readBirthday(){const day=$('#f-birth-day').value.trim(),month=$('#f-birth-month').value,year=$('#f-birth-year').value.trim();if(!day&&!month&&!year)return '';if(!day||!month||!year)return null;const numericYear=Number(year),numericMonth=Number(month),numericDay=Number(day),date=new Date(numericYear,numericMonth-1,numericDay,12);if(numericYear<1900||numericYear>new Date().getFullYear()||date.getFullYear()!==numericYear||date.getMonth()!==numericMonth-1||date.getDate()!==numericDay)return null;return `${numericYear}-${String(numericMonth).padStart(2,'0')}-${String(numericDay).padStart(2,'0')}`}
function optionalAutocompleteField(label,id,value,items,placeholder){return `<label class="autocomplete">${esc(label)} <small class="optional-label">opcional</small><input id="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"><div class="suggestions" id="${id}-suggestions"></div></label>`}
function realBookName(name){return norm(name)==='sem livro definido'?'':String(name||'').trim()}
function clearCurrentBook(student,date=todayISO()){const current=[...student.livrosHistorico].reverse().find(relation=>!relation.fim&&realBookName(relation.nome));if(current){current.fim=date;current.status='Concluído';current.statusHistorico=(current.statusHistorico||[{status:'Atual',data:current.inicio||date}]).concat({status:'Concluído',data:date})}student.livro=''}
function cleanOptionalBooks(){data.alunos.forEach(student=>{if(!realBookName(student.livro))student.livro='';student.livrosHistorico=(student.livrosHistorico||[]).filter(relation=>realBookName(relation.nome))});data.livros=(data.livros||[]).filter(book=>realBookName(book.nome))}

function applyBookStatus(student,relation,status,date){if(status==='Atual'){student.livrosHistorico.forEach(other=>{if(other!==relation&&!other.fim){other.fim=date;other.status='Concluído';other.statusHistorico=(other.statusHistorico||[{status:'Atual',data:other.inicio||date}]).concat({status:'Concluído',data:date})}});relation.fim=undefined;relation.status='Atual';student.livro=relation.nome}else{relation.fim=date;relation.status='Concluído';if(norm(student.livro)===norm(relation.nome))student.livro=student.livrosHistorico.find(other=>other!==relation&&!other.fim)?.nome||''}relation.statusHistorico=relation.statusHistorico||[{status:'Atual',data:relation.inicio||date}];if(relation.statusHistorico.at(-1)?.status!==status)relation.statusHistorico.push({status,data:date})}
function cycleBookStatus(studentId,index){const student=data.alunos.find(x=>x.id===studentId),relation=student?.livrosHistorico?.[index];if(!relation)return;const current=relation.fim?'Concluído':'Atual',next=current==='Atual'?'Concluído':'Atual';modalShell('Atualizar livro',`<p>Escolha a situação de <b>${esc(relation.nome)}</b>.</p>${selectField('Situação','f-book-stage',['Atual','Concluído'],next)}${field('Data da alteração','f-book-stage-date','date',todayISO(),'required')}`);$('.modal .save').textContent='Confirmar situação';$('.modal').onsubmit=e=>{e.preventDefault();applyBookStatus(student,relation,$('#f-book-stage').value,$('#f-book-stage-date').value||todayISO());if(!save())return;closeModal();toast('Situação do livro atualizada');render()}}
function openBookRelationModal(studentId,index){const student=data.alunos.find(x=>x.id===studentId),relation=student?.livrosHistorico?.[index];if(!relation||!closeModal(false,()=>openBookRelationModal(studentId,index)))return;modalShell('Editar vínculo com livro',`<div class="relation-title"><b>${esc(relation.nome)}</b><small>${esc(student.nome)}</small></div>${field('Data de início','f-book-start','date',relation.inicio,'required')}${selectField('Situação','f-book-status',['Atual','Concluído'],relation.fim?'Concluído':'Atual')}${field('Data da situação','f-book-end','date',relation.fim||todayISO(),'required')}`);$('.modal').onsubmit=e=>{e.preventDefault();relation.inicio=$('#f-book-start').value;applyBookStatus(student,relation,$('#f-book-status').value,$('#f-book-end').value||todayISO());if(!save())return;closeModal();toast('Histórico do livro atualizado');render()}}
function birthdayClassLabel(student,date){const age=ageOf(student.nascimento,date);return `🎂 Aniversário aluno${age===null?'':` · ${age} anos`}`}
function classAgendaEntry(record){const student=data.alunos.find(x=>x.id===record.studentId),date=new Date(`${record.date}T12:00:00`),birthday=student&&hasBirthdayOn(student,date);return `<button class="class-entry status-${record.status||'pending'} ${record.rescheduled?'is-rescheduled':''} ${birthday?'has-birthday':''}" data-class="${record.id}"><strong>${esc(record.time)}</strong><span>${esc(student?.nome||'Aluno')}</span>${record.rescheduled?'<em>Reagendada</em>':''}${birthday?`<em class="birthday-mark">${birthdayClassLabel(student,date)}</em>`:''}</button>`}
function ghostClassEntry(student,slot,date){const birthday=hasBirthdayOn(student,date);return `<div class="class-entry ghost-class ${birthday?'has-birthday':''}"><strong>${esc(slot.hora)}</strong><span>(${esc(student.nome)})</span>${birthday?`<em class="birthday-mark">${birthdayClassLabel(student,date)}</em>`:''}</div>`}
function birthdayOnlyEntry(student){return `<div class="birthday-entry"><strong>🎂</strong><span>${esc(student.nome)}</span><em>Aniversário aluno</em></div>`}
if(typeof window!=='undefined'&&!window.__compassoUnsavedGuard){window.__compassoUnsavedGuard=true;window.addEventListener('beforeunload',event=>{const modal=$('.modal');if(modal?.dataset.dirty==='true'&&modal.dataset.committing!=='true'){event.preventDefault();event.returnValue=''}})}
function protectPerClassRates(html){return html.replace(/(<small>\d+ (?:aula|aulas)) · ([^<]+) por aula(<\/small>)/g,(_,start,value,end)=>`${start} · <span class="money inline-money ${ui.moneyVisible?'revealed':''}" data-value="${esc(value)}"><b>${ui.moneyVisible?esc(value):'••••••'}</b></span> por aula${end}`)}
const paymentsBeforePrivacyFix=payments;
payments=function(){return protectPerClassRates(paymentsBeforePrivacyFix())};
const weeklyAgendaWithBirthdayEvents=weeklyAgenda;
weeklyAgenda=function(){return weeklyAgendaWithBirthdayEvents().replace('','')};
const monthlyAgendaWithBirthdayEvents=monthlyAgenda;
monthlyAgenda=function(){return monthlyAgendaWithBirthdayEvents().replace('','')};

migrateAcademicLinks();
cleanOptionalBooks();
save();render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');

// Portable, photo-free backups (v1.1.5)
const BACKUP_FORMAT='compasso-backup';
const BACKUP_VERSION=1;
const BACKUP_MAX_BYTES=10*1024*1024;
function photoFreeClone(value){return JSON.parse(JSON.stringify(value,(key,item)=>key==='foto'?undefined:item))}
function backupFileStamp(date=new Date(),withTime=false){const day=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;return withTime?`${day}-${String(date.getHours()).padStart(2,'0')}${String(date.getMinutes()).padStart(2,'0')}`:day}
function formatBackupDate(value){if(!value)return 'Nenhum backup exportado';const date=new Date(value);return Number.isNaN(date.getTime())?'Data não disponível':date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}
function formatFileSize(bytes){if(bytes<1024)return `${bytes} B`;if(bytes<1024*1024)return `${(bytes/1024).toFixed(1).replace('.',',')} KB`;return `${(bytes/1024/1024).toFixed(1).replace('.',',')} MB`}
function createBackupDocument(exportedAt=new Date().toISOString()){const backupData=photoFreeClone(data);backupData.settings=backupData.settings||{};backupData.settings.lastBackupAt=exportedAt;return {format:BACKUP_FORMAT,backupVersion:BACKUP_VERSION,appVersion:APP_VERSION,exportedAt,data:backupData}}
function triggerJsonDownload(documentData,filename){const json=JSON.stringify(documentData,null,2),blob=new Blob([json],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;link.hidden=true;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return {json,size:blob.size,filename}}
function downloadBackup({prefix='compasso-backup',updateTimestamp=true,withTime=false}={}){const exportedAt=new Date().toISOString(),documentData=createBackupDocument(exportedAt),filename=`${prefix}-${backupFileStamp(new Date(),withTime)}.json`,result=triggerJsonDownload(documentData,filename);if(updateTimestamp){data.settings=data.settings||{};data.settings.lastBackupAt=exportedAt;save()}return {...result,document:documentData}}
function validateBackupDocument(documentData){if(!documentData||typeof documentData!=='object'||Array.isArray(documentData))throw new Error('O arquivo não contém um backup válido.');if(documentData.format!==BACKUP_FORMAT)throw new Error('Este arquivo não foi criado pelo backup do Compasso.');if(documentData.backupVersion!==BACKUP_VERSION)throw new Error('Esta versão do arquivo de backup ainda não é compatível.');if(!documentData.data||typeof documentData.data!=='object'||Array.isArray(documentData.data))throw new Error('Os dados do backup estão ausentes.');for(const key of ['alunos','pagamentos','livros','repertorio'])if(!Array.isArray(documentData.data[key]))throw new Error(`A lista de ${key} está ausente ou danificada.`);if(documentData.data.classRecords!==undefined&&!Array.isArray(documentData.data.classRecords))throw new Error('O histórico de aulas está danificado.');if(documentData.data.settings!==undefined&&(!documentData.data.settings||typeof documentData.data.settings!=='object'||Array.isArray(documentData.data.settings)))throw new Error('As configurações do backup estão danificadas.');if(documentData.data.alunos.some(item=>!item||typeof item!=='object')||documentData.data.pagamentos.some(item=>!item||typeof item!=='object'))throw new Error('Há cadastros danificados no arquivo.');return documentData}
function backupSummary(backupData){const students=backupData.alunos||[];return {active:students.filter(student=>student.ativo!==false).length,former:students.filter(student=>student.ativo===false).length,classes:(backupData.classRecords||[]).length,payments:(backupData.pagamentos||[]).length,books:(backupData.livros||[]).length,repertoire:(backupData.repertorio||[]).length}}
function showBackupFailure(message){showActionDialog({title:'Backup não restaurado',message,actions:[{label:'Voltar',tone:'neutral'}]})}
function openBackupRestoreConfirmation(documentData,file){const importedData=photoFreeClone(documentData.data),summary=backupSummary(importedData),exported=formatBackupDate(documentData.exportedAt);modalShell('Restaurar backup',`<div class="backup-file"><i>↑</i><span><b>${esc(file.name)}</b><small>${esc(formatFileSize(file.size))} · exportado em ${esc(exported)}</small></span></div><div class="backup-summary"><span><b>${summary.active}</b><small>Alunos ativos</small></span><span><b>${summary.former}</b><small>Ex-alunos</small></span><span><b>${summary.classes}</b><small>Aulas salvas</small></span><span><b>${summary.payments}</b><small>Pagamentos</small></span><span><b>${summary.books}</b><small>Livros</small></span><span><b>${summary.repertoire}</b><small>Repertórios</small></span></div><div class="restore-warning"><b>Os cadastros atuais serão substituídos. O histórico de recebimentos será preservado.</b><p>Antes disso, o Compasso baixará um backup de segurança. As fotos não fazem parte dos backups e serão removidas.</p></div>`);$('.modal .save').textContent='Restaurar dados';$('.modal').onsubmit=event=>{event.preventDefault();const previousData=data;try{downloadBackup({prefix:'compasso-backup-antes-restauracao',updateTimestamp:false,withTime:true})}catch(error){delete $('.modal').dataset.committing;showBackupFailure('Não foi possível baixar a cópia de segurança. Nenhum dado foi substituído.');return}try{const restored=migrate(photoFreeClone(importedData));restored.classRecords=Array.isArray(restored.classRecords)?restored.classRecords:[];restored.settings={teacherName:'',schoolName:'',...(restored.settings||{}),lastImportAt:new Date().toISOString()};restored.demoEligible=false;restored.demoKurtSeyit=true;preservePaymentHistory(restored,previousData);data=restored;migrateAcademicLinks();cleanOptionalBooks();if(!save()){data=previousData;delete $('.modal').dataset.committing;showBackupFailure('Não foi possível salvar o backup neste aparelho. Seus dados atuais foram mantidos.');return}}catch(error){data=previousData;delete $('.modal').dataset.committing;showBackupFailure(`Não foi possível restaurar este arquivo: ${error.message||'erro desconhecido'}. Seus dados atuais foram mantidos.`);return}ui={...ui,page:'inicio',selectedStudent:null,selectedItem:null,selectedPayment:null,selectedClass:null,search:'',paymentMonth:0,moneyVisible:false,agendaView:'week',agendaMonth:0,showGoners:false};closeModal(true);toast('Backup restaurado com sucesso');render()}}
async function readBackupFile(file){if(!file)return;if(file.size>BACKUP_MAX_BYTES){showBackupFailure('O arquivo ultrapassa o limite de 10 MB. Escolha um backup válido do Compasso.');return}try{const documentData=validateBackupDocument(JSON.parse(await file.text()));closeModal(true);openBackupRestoreConfirmation(documentData,file)}catch(error){showBackupFailure(error instanceof SyntaxError?'O arquivo não é um JSON válido.':error.message||'Não foi possível ler este backup.')}}
function openProfileSettings(){let photoData=data.settings.foto||'';modalShell('Dados do professor',`${photoField('Foto do professor','f-photo',photoData)}${field('Seu nome','f-teacher','text',data.settings.teacherName||'','placeholder="Ex.: Alex Silva"')}${field('Nome da escola','f-school','text',data.settings.schoolName||'','placeholder="Ex.: Escola de Música Harmonia"')}<section class="backup-zone"><div class="backup-heading"><i>↕</i><span><b>Dados e backup</b><p>Salve uma cópia portátil dos cadastros, sem as fotos.</p></span></div><div class="backup-actions"><button type="button" class="backup-action" id="export-backup"><i>↓</i><span><b>Exportar</b><small>Criar arquivo</small></span></button><button type="button" class="backup-action" id="import-backup"><i>↑</i><span><b>Restaurar</b><small>Abrir backup</small></span></button></div><small class="backup-status" id="backup-status">${data.settings.lastBackupAt?`Último backup: ${esc(formatBackupDate(data.settings.lastBackupAt))}`:'Nenhum backup exportado'}</small><input id="backup-file" type="file" accept=".json,application/json" hidden></section><section class="erase-zone"><b>Apagar dados do aplicativo</b><p>Apaga alunos, acervo, aulas, pagamentos e históricos. Mantém apenas o perfil do professor.</p><button type="button" class="danger-action" id="open-erase-data">Apagar todos os dados</button></section><small class="app-version">Compasso ${APP_VERSION}</small>`);const profileSave=$('.modal>.save');profileSave.textContent='Salvar perfil';profileSave.classList.add('profile-save');$('#f-school').closest('label').insertAdjacentElement('afterend',profileSave);bindPhotoEditor('f-photo',photoData,file=>photoData=file);const persistProfile=()=>{data.settings.teacherName=$('#f-teacher').value.trim();data.settings.schoolName=$('#f-school').value.trim();data.settings.foto=photoData;return save()};$('#export-backup').onclick=()=>{if(!persistProfile())return;const result=downloadBackup();$('.modal').dataset.dirty='false';$('#backup-status').textContent=`Último backup: ${formatBackupDate(result.document.exportedAt)}`;toast(`Backup exportado · ${formatFileSize(result.size)}`)};$('#import-backup').onclick=()=>{
  const chooseFile=()=>$('#backup-file').click();
  if($('.modal').dataset.dirty!=='true'){chooseFile();return}
  showActionDialog({
    title:'Salvar alterações do perfil?',
    message:'Antes de escolher o backup, decida o que fazer com suas alterações.',
    actions:[
      {label:'Salvar e continuar',run:()=>{if(!persistProfile())return;$('.modal').dataset.dirty='false';chooseFile()}},
      {label:'Descartar e continuar',tone:'danger',run:()=>{closeModal(true);openProfileSettings();chooseFile()}}
    ]
  });
};$('#backup-file').onchange=event=>{const file=event.target.files?.[0];event.target.value='';readBackupFile(file)};$('#open-erase-data').onclick=()=>{if(closeModal(false,openEraseAllDataModal))openEraseAllDataModal()};$('.modal').onsubmit=event=>{event.preventDefault();if(!persistProfile())return;closeModal();toast('Dados atualizados');render()}}

// Student contact, profile-managed books and reusable photo crops (v1.1.6)
function cropPercent(value){const number=Number(value);return Number.isFinite(number)?Math.max(0,Math.min(100,number)):50}
function whatsappDigits(contact){const raw=String(contact||'').trim(),explicitCountry=raw.startsWith('+');let digits=raw.replace(/\D/g,'');if(digits.startsWith('0'))digits=digits.slice(1);if(!explicitCountry&&(digits.length===10||digits.length===11))digits=`55${digits}`;return digits.length>=8?digits:''}
function whatsappHref(digits,userAgent=navigator.userAgent){const web=`https://wa.me/${digits}`;return /Android/i.test(userAgent)?`intent://send?phone=${digits}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(web)};end`:web}
function openStudentModal(studentId){
  const existing=data.alunos.find(student=>String(student.id)===String(studentId));
  if(!existing&&!canActivateStudent()){showStudentLimit();return}
  const slots=existing?.aulas?.length?existing.aulas:[{dia:'Segunda',hora:'10:00',duracao:50,criadoEm:todayISO()}];
  let photoData=existing?.foto||'';
  modalShell(existing?'Editar aluno':'Novo aluno',`${photoField('Foto do aluno','f-photo',photoData)}${field('Nome completo','f-name','text',existing?.nome||'','required')}${field('Contato (WhatsApp)','f-contact','tel',existing?.contato||'','inputmode="tel" autocomplete="tel" placeholder="(11) 99999-9999"')}${birthdayFields(existing?.nascimento||'')}${field('Data de início','f-since','date',existing?.desde||todayISO())}<div class="panel compact"><div class="panel-head"><h3>Horários fixos</h3><button type="button" id="add-slot">＋ Horário</button></div><div id="slot-list">${slots.map(slotMarkup).join('')}</div></div>${existing?`<div id="schedule-effective-wrap" hidden>${field('Aplicar horários a partir de','f-schedule-effective','date',todayISO(),'required')}</div>`:''}<div class="form-grid">${selectField('Plano','f-plan',['Mensal','Por aula'],existing?.plano||'Mensal')}${field('Valor combinado','f-value','number',existing?.valor||'', 'min="0" step="0.01"')}</div>${field('Observações','f-note','text',existing?.notas||'')}`);
  const form=$('.modal');
  form.dataset.originalSlots=JSON.stringify(slots.map(slot=>({id:slot.id||'',dia:slot.dia,hora:slot.hora,duracao:Number(slot.duracao)||50})));
  form.dataset.editingStudent=existing?'true':'false';
  bindPhotoEditor('f-photo',photoData,file=>photoData=file);
  $('#add-slot').onclick=()=>{$('#slot-list').insertAdjacentHTML('beforeend',slotMarkup({dia:'Segunda',hora:'10:00',duracao:50,criadoEm:todayISO()},$$('[data-slot-row]',form).length));bindSlotRemove();markFormDirty();updateScheduleEffectiveField()};
  bindSlotRemove();setupPlanValueLabel();
  form.addEventListener('input',updateScheduleEffectiveField);form.addEventListener('change',updateScheduleEffectiveField);
  form.onsubmit=event=>{
    event.preventDefault();
    const nascimento=readBirthday(),name=$('#f-name').value.trim();
    if(!name){showDuplicate('Informe o nome do aluno.');return}
    if(nascimento===null){showDuplicate('Preencha a data de nascimento corretamente ou deixe em branco.');return}
    const aulas=readScheduleSlots(),changed=scheduleFormChanged(),effective=changed&&existing?$('#f-schedule-effective').value:todayISO();
    if(!aulas.length||aulas.some(slot=>!slot.hora)){showDuplicate('Informe ao menos um horário completo.');return}
    const start=$('#f-since').value||todayISO();
    if(changed&&existing&&effective<todayISO()){showDuplicate('A alteração de horários deve começar hoje ou em uma data futura.');return}
    const values={nome:name,contato:$('#f-contact').value.trim(),nascimento,desde:start,plano:$('#f-plan').value,valor:Number($('#f-value').value||0),notas:$('#f-note').value.trim(),foto:photoData,aulas,dia:aulas[0].dia,hora:aulas[0].hora,duracao:aulas[0].duracao};
    const candidate=structuredClone(data),id=existing?.id||schemaV2Engine.newId('student');
    let student=candidate.alunos.find(item=>String(item.id)===String(id));
    if(student)Object.assign(student,values,{ini:initials(name),...(changed?{_scheduleEffectiveDate:effective}:{})});
    else{student={id,...values,livro:'',ini:initials(name),cor:COLORS[data.alunos.length%COLORS.length],ativo:true,livrosHistorico:[],musicas:[]};candidate.alunos.push(student)}
    const commit=()=>{
      if(!existing&&!canActivateStudent()){showStudentLimit();return}
      const previous=data;data=candidate;
      if(!save()){data=previous;return}
      closeModal(true);ui.page='alunos';ui.selectedStudent=id;ui.selectedItem=null;ui.selectedPayment=null;ui.selectedClass=null;ui.search='';
      toast(existing?'Aluno atualizado':'Aluno adicionado');render();
    };
    const conflicts=(!existing||changed)?scheduleConflicts(candidate,id,effective):[];
    if(conflicts.length){
      showActionDialog({title:'Horários sobrepostos',message:conflicts.slice(0,3).join(' · ')+'. Deseja manter esses horários?',actions:[{label:'Salvar mesmo assim',run:commit},{label:'Revisar horários',tone:'neutral'}]});
    }else commit();
  };
}
function readScheduleSlots(){
  return $$('[data-slot-row]',$('.modal')).map(row=>({id:row.dataset.slotId||undefined,dia:$('[data-slot-day]',row).value,hora:$('[data-slot-time]',row).value,duracao:Number($('[data-slot-duration]',row).value)||50,criadoEm:row.dataset.createdAt||todayISO()}));
}
function scheduleFormChanged(){
  const form=$('.modal');if(!form?.dataset.originalSlots)return false;
  const current=readScheduleSlots().map(slot=>({id:slot.id||'',dia:slot.dia,hora:slot.hora,duracao:slot.duracao}));
  return JSON.stringify(current)!==form.dataset.originalSlots;
}
function updateScheduleEffectiveField(){
  const wrapper=$('#schedule-effective-wrap');if(wrapper)wrapper.hidden=!scheduleFormChanged();
}
function scheduleConflicts(candidate,studentId,from){
  schemaV2Engine.sync(candidate);
  const messages=new Set(),minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3)),overlap=(a,b)=>minutes(a.time)<minutes(b.time)+b.duration&&minutes(b.time)<minutes(a.time)+a.duration;
  const schedules=candidate.classSchedules,students=new Map(candidate.students.map(student=>[String(student.id),student]));
  const target=schedules.filter(slot=>String(slot.studentId)===String(studentId)&&(!slot.validTo||slot.validTo>=from));
  for(const a of target)for(const b of schedules){
    if(a.id===b.id||a.weekday!==b.weekday||!overlap(a,b))continue;
    const sa=students.get(String(a.studentId)),sb=students.get(String(b.studentId));if(!sa||!sb)continue;
    for(const pa of schemaV2Engine.enrollmentPeriods(sa))for(const pb of schemaV2Engine.enrollmentPeriods(sb)){
      const start=[from,a.validFrom,b.validFrom,pa.startDate,pb.startDate].filter(Boolean).sort().at(-1),end=[a.validTo,b.validTo,pa.endDate,pb.endDate].filter(Boolean).sort()[0]||'9999-12-31';
      const date=new Date(start+'T12:00:00'),wanted=(DAYS.indexOf(a.weekday)+1)%7;
      date.setDate(date.getDate()+(wanted-date.getDay()+7)%7);
      if(localISO(date)<=end)messages.add(`${sb.name}: ${b.weekday}, ${b.time}`);
    }
  }
  return [...messages];
}
function openAssignmentModal(type,studentId){const student=data.alunos.find(item=>item.id===studentId),isBook=type==='livro',source=isBook?data.livros:data.repertorio;modalShell(isBook?'Adicionar livro':'Adicionar ao repertório',`${autocompleteField(isBook?'Livro':'Música','f-title','',source.map(item=>item.nome),'Digite para ver sugestões existentes')}${isBook?'':field('Compositor ou artista','f-author')}`);bindAutocomplete('f-title',source.map(item=>item.nome),selected=>{if(!isBook){const item=data.repertorio.find(entry=>norm(entry.nome)===norm(selected));if(item)$('#f-author').value=item.autor||''}});$('.modal').onsubmit=event=>{event.preventDefault();const name=$('#f-title').value.trim(),date=todayISO();if(!name)return;if(isBook){if(norm(student.livro)===norm(name)){showDuplicate('Este já é o livro atual do aluno.');return}ensureBook(name);changeBook(student,name)}else{let item=data.repertorio.find(entry=>norm(entry.nome)===norm(name));if(!item){item={nome:name,autor:$('#f-author').value.trim(),comentarios:''};data.repertorio.push(item)}if(student.musicas.some(music=>norm(music.nome)===norm(name)&&!music.fim)){showDuplicate('Esta música já está no repertório atual deste aluno.');return}student.musicas.push({nome:item.nome,autor:item.autor,status:'Aprendendo',inicio:date,statusHistorico:[{status:'Aprendendo',data:date}]})}if(!save())return;closeModal();toast(isBook?'Livro adicionado':'Música adicionada');render()}}
function studentProfile(){const student=data.alunos.find(item=>item.id===ui.selectedStudent);if(!student){ui.selectedStudent=null;return students()}const age=ageOf(student.nascimento),musicRows=[...student.musicas].map((relation,index)=>({relation,index})).sort((a,b)=>relationLastDate(b.relation).localeCompare(relationLastDate(a.relation))),scheduleText=classSlots(student).map(slot=>`${slot.dia}, ${slot.hora}`).join(' · '),currentBookIndex=student.livrosHistorico.findIndex(relation=>!relation.fim&&norm(relation.nome)===norm(student.livro)),currentBook=currentBookIndex>=0?student.livrosHistorico[currentBookIndex]:null;return header('ALUNO',student.nome,`<div class="header-actions"><button class="edit" data-edit-student="${student.id}">✎</button><button class="close" data-page="alunos">×</button></div>`)+`<div class="profile">${avatar(student)}<span><small>● ${student.ativo===false?'EX-ALUNO':'ALUNO ATIVO'}</small><h2>${esc(student.nome)}</h2><p>${age===null?'Idade não informada':age+' anos'} · ${esc(scheduleText)}</p></span></div>${whatsappContact(student)}<div class="info"><span><small>Plano</small><b>${esc(student.plano)}</b></span><span><small>Início das aulas</small><b>${formatDateBR(student.desde)}</b></span></div><section class="panel"><div class="panel-head"><h3>Livros</h3><div class="panel-actions"><button data-book-history="${student.id}" aria-label="Abrir livros arquivados" title="Livros arquivados">◷</button><button data-assign-book="${student.id}">＋ Livro</button></div></div>${currentBook?`<div class="mini relation-row book-relation-row"><span>▤</span><button class="music-link" data-item="${esc(currentBook.nome)}" data-item-kind="livro"><b>${esc(currentBook.nome)}</b><small>${esc(relationshipDates(currentBook))}</small></button><button class="stage" data-book-status="${currentBookIndex}" data-student-id="${student.id}">Atual</button><button class="relation-edit" data-edit-book-link="${currentBookIndex}" data-student-id="${student.id}" aria-label="Editar datas do livro">✎</button></div>`:'<p class="empty">Nenhum livro registrado.</p>'}</section><section class="panel"><div class="panel-head"><h3>Repertório</h3><button data-assign-music="${student.id}">＋ Música</button></div>${musicRows.length?musicRows.map(({relation,index})=>`<div class="mini relation-row ${relation.fim?'archived':''}"><span>♫</span><button class="music-link" data-item="${esc(relation.nome)}" data-item-kind="musica"><b>${esc(relation.nome)}</b><small>${esc(relationshipDates(relation))}</small></button>${relation.fim?`<em>Arquivado</em>`:`<button class="stage" data-stage-student="${student.id}" data-stage-music="${esc(relation.nome)}">${esc(relation.status)}</button>`}<button class="relation-edit" data-edit-music-link="${index}" data-student-id="${student.id}" aria-label="Editar datas">✎</button>${!relation.fim?`<button class="remove-mini" data-remove-music="${esc(relation.nome)}" data-student-id="${student.id}" title="Concluir e arquivar">×</button>`:''}</div>`).join(''):'<p class="empty">Nenhum repertório registrado.</p>'}</section><section class="panel"><h3>Observações</h3><textarea data-student-note="${student.id}">${esc(student.notas||'')}</textarea></section>${student.ativo===false?`<button class="save" data-stop-student="${student.id}">Retomar aulas</button>`:`<button class="cancel-payment" data-stop-student="${student.id}">Encerrar aulas</button>`}`}

// Mobile visual refinements (v1.1.7)
let requestedCropShape='avatar';
function photoField(label,id,current=''){const src=photoSource(current),shape=id==='f-item-photo'?'cover':'avatar';return `<div class="photo-editor photo-editor-${shape}"><span>${esc(label)}</span><div class="photo-editor-preview is-${shape} ${src?'has-photo':''}" id="${id}-preview" ${src?`style="${photoStyle(current)}"`:''}><i>♬</i><button type="button" class="photo-adjust-action" data-adjust-photo-for="${id}" aria-label="Reposicionar foto" title="Reposicionar foto" ${src?'':'hidden'}><span>✥</span></button><button type="button" class="camera-action" data-camera-for="${id}" aria-label="Abrir câmera" title="Trocar foto"><span></span></button><input class="camera-file-fallback" id="${id}" type="file" accept="image/*" capture="environment" tabindex="-1"></div><small>${src?'Use o ajuste para reposicionar ou a câmera para trocar.':'Toque na câmera para fotografar.'}</small></div>`}
function bindPhotoEditor(id,current,onChange){const input=$(`#${id}`),preview=$(`#${id}-preview`),camera=$(`[data-camera-for="${id}"]`),adjust=$(`[data-adjust-photo-for="${id}"]`),shape=id==='f-item-photo'?'cover':'avatar';if(!input)return;let selected=current;const apply=photo=>{selected=photo;if(preview){preview.classList.add('has-photo');preview.setAttribute('style',photoStyle(photo));preview.closest('.modal')?.setAttribute('data-dirty','true')}if(adjust)adjust.hidden=false;onChange(photo)};input.onchange=()=>{requestedCropShape=shape;readPhoto(input,apply)};if(camera)camera.onclick=()=>{requestedCropShape=shape;openDirectCamera(input,apply)};if(adjust)adjust.onclick=()=>{const src=photoSource(selected);if(src){requestedCropShape=shape;openCropper(selected,apply,shape)}}}
function openPaymentConfirmation(paymentId){const payment=data.pagamentos.find(item=>item.id===paymentId),student=data.alunos.find(item=>item.id===payment?.alunoId);if(!payment||!student)return;modalShell('Confirmar pagamento',`<div class="payment-confirm-card"><div class="payment-confirm-person">${avatar(student)}<span><small>ALUNO</small><b>${esc(student.nome)}</b></span></div><div class="payment-confirm-meta"><span><small>Referência</small><b>${esc(payment.ref)}</b></span><span><small>Valor</small><b>${esc(money(payment.valor))}</b></span></div><p>Confirmar que este pagamento foi recebido?</p></div>`);$('.modal .save').textContent='Confirmar recebimento';$('.modal').onsubmit=event=>{event.preventDefault();payment.pago=true;payment.pagoEm=todayISO();if(!save())return;closeModal();toast('Pagamento confirmado');render()}}

// Compact student profile identity (v1.1.8)
const studentProfileBeforeCompactHeader=studentProfile;
studentProfile=function(){const student=data.alunos.find(item=>item.id===ui.selectedStudent);if(!student)return studentProfileBeforeCompactHeader();const age=ageOf(student.nascimento),ageLabel=age===null?'Idade não informada':`${age} anos`,slots=classSlots(student),scheduleText=slots.map(slot=>`${slot.dia}, ${slot.hora}`).join(' · '),status=student.ativo===false?'EX-ALUNO':'ALUNO ATIVO',contact=whatsappContact(student),legacy=`<div class="profile">${avatar(student)}<span><small>● ${status}</small><h2>${esc(student.nome)}</h2><p>${ageLabel} · ${esc(scheduleText)}</p></span></div>${contact}`,compact=`<div class="profile student-profile-header">${avatar(student)}<div class="student-profile-copy"><small>● ${status}</small><b>${esc(ageLabel)}</b></div><div class="student-schedule-pills" aria-label="Horários fixos">${slots.map(slot=>`<div class="student-schedule-pill"><small>${esc(slot.dia.slice(0,3).toUpperCase())}</small><b>${esc(slot.hora)}</b></div>`).join('')}</div>${contact}</div>`;return studentProfileBeforeCompactHeader().replace(legacy,compact)};

// Natural photo dragging and compact contact action (v1.1.9)
function photoStyle(photo){const value=typeof photo==='string'?{src:photo}:photo||{},zoom=Math.max(100,Math.min(340,Number(value.zoom)||100)),x=cropPercent(value.x),y=cropPercent(value.y),size=value.fit==='height'?`auto ${zoom}%`:`${zoom}% auto`;return `background-image:url('${value.src||''}');background-size:${size};background-position:${x}% ${y}%`}
function openCropper(photo,onSave,shape=requestedCropShape){const current=typeof photo==='string'?{src:photo}:photo||{},src=current.src||'',frameRatio=shape==='cover'?48/58:1;let zoom=Math.max(100,Math.min(340,Number(current.zoom)||100)),x=cropPercent(current.x),y=cropPercent(current.y),fit=current.shape===shape&&(current.fit==='height'||current.fit==='width')?current.fit:'',start=null;document.body.insertAdjacentHTML('beforeend',`<div class="modal-back crop-back"><section class="modal crop-modal"><small>FOTO</small><h2>Ajustar miniatura</h2><p>Segure e arraste a foto na mesma direção do dedo.</p><div class="crop-stage crop-stage-${shape}"><div class="crop-frame crop-${shape}"><img class="crop-loader" src="${esc(src)}" alt=""></div></div><label>Aproximação<input class="crop-zoom" type="range" min="100" max="340" value="${zoom}"></label><div class="crop-actions"><button type="button" class="close-crop">Cancelar</button><button type="button" class="save crop-save">Usar foto</button></div></section></div>`);const back=$('.crop-back'),stage=$('.crop-stage',back),frame=$('.crop-frame',stage),loader=$('.crop-loader',frame),slider=$('.crop-zoom',back),geometry=()=>{const ratio=loader.naturalWidth&&loader.naturalHeight?loader.naturalWidth/loader.naturalHeight:frameRatio,fw=frame.clientWidth||220,fh=frame.clientHeight||220,scale=zoom/100,baseWidth=fit==='height'?fh*ratio:fw,baseHeight=fit==='height'?fh:fw/ratio;return {fw,fh,imageWidth:baseWidth*scale,imageHeight:baseHeight*scale}},paint=()=>{if(fit)frame.setAttribute('style',photoStyle({src,zoom,x,y,fit}))};slider.oninput=()=>{zoom=Number(slider.value);paint()};stage.onpointerdown=event=>{start={px:event.clientX,py:event.clientY,x,y};stage.classList.add('is-dragging');stage.setPointerCapture?.(event.pointerId)};stage.onpointermove=event=>{if(!start)return;const {fw,fh,imageWidth,imageHeight}=geometry(),overflowX=imageWidth-fw,overflowY=imageHeight-fh,deltaX=event.clientX-start.px,deltaY=event.clientY-start.py;if(overflowX>.5)x=Math.max(0,Math.min(100,start.x-deltaX/overflowX*100));if(overflowY>.5)y=Math.max(0,Math.min(100,start.y-deltaY/overflowY*100));paint()};stage.onpointerup=stage.onpointercancel=()=>{start=null;stage.classList.remove('is-dragging')};$('.close-crop',back).onclick=()=>back.remove();$('.crop-save',back).onclick=()=>{onSave({src,zoom,x,y,fit:fit||'width',shape});back.remove();toast('Miniatura ajustada')};loader.onload=()=>{if(!fit)fit=loader.naturalWidth/loader.naturalHeight>=frameRatio?'height':'width';paint()};if(loader.complete)loader.onload()}
function formatContactNumber(contact){const raw=String(contact||'').trim();if(!raw)return '';let digits=raw.replace(/\D/g,'');if(digits.startsWith('0')&&(digits.length===11||digits.length===12))digits=digits.slice(1);let country='';if(digits.startsWith('55')&&(digits.length===12||digits.length===13)){country='+55 ';digits=digits.slice(2)}if(digits.length===11)return `${country}(${digits.slice(0,2)}) ${digits.slice(2,7)}-${digits.slice(7)}`;if(digits.length===10)return `${country}(${digits.slice(0,2)}) ${digits.slice(2,6)}-${digits.slice(6)}`;if(digits.length===9)return `${digits.slice(0,5)}-${digits.slice(5)}`;if(digits.length===8)return `${digits.slice(0,4)}-${digits.slice(4)}`;return raw}
function whatsappContact(student){const contact=String(student.contato||'').trim();if(!contact)return '';const digits=whatsappDigits(contact),android=/Android/i.test(navigator.userAgent),button=digits?`<a class="whatsapp-contact whatsapp-contact-compact" href="${whatsappHref(digits)}"${android?'':' target="_blank" rel="noopener noreferrer"'} aria-label="Conversar com ${esc(student.nome)} no WhatsApp Messenger" title="WhatsApp"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.3-4.3a8.5 8.5 0 1 1 15.7-4.4Z"/><path d="M8.2 7.6c.2-.4.5-.4.8-.4h.5c.2 0 .4.1.5.4l.8 2c.1.3.1.5-.1.7l-.6.8c-.2.2-.1.5.1.8.7 1.2 1.7 2.1 3 2.7.3.2.6.1.8-.1l.9-1.1c.2-.2.4-.3.7-.2l2 .9c.3.1.4.3.4.6 0 .4-.2 1.3-.8 1.8-.6.6-1.5.9-2.4.7-1.1-.2-2.8-.8-4.7-2.4-1.6-1.4-2.7-3.1-3-4.3-.3-1.1 0-2.1.5-2.7l.6-.2Z"/></svg></i></a>`:'';return `<div class="student-profile-contact"><span class="student-profile-contact-copy"><small>CONTATO</small><b>${esc(formatContactNumber(contact))}</b></span>${button}</div>`}

// Open a newly created student immediately (v1.1.11)
const openStudentModalBeforeAutoOpen=openStudentModal;
openStudentModal=function(studentId){const editing=studentId!==undefined&&studentId!==null,knownIds=new Set(data.alunos.map(student=>student.id));openStudentModalBeforeAutoOpen(studentId);if(editing)return;const form=$('.modal'),submit=form?.onsubmit;if(!form||!submit)return;form.onsubmit=event=>{submit.call(form,event);if(form.isConnected)return;const created=[...data.alunos].reverse().find(student=>!knownIds.has(student.id));if(!created)return;ui.page='alunos';ui.selectedStudent=created.id;ui.selectedItem=null;ui.selectedPayment=null;ui.selectedClass=null;ui.search='';render()}}

// Normalized and sparse data layer (schema v2 · app v1.1.12)
const schemaV2Engine=window.CompassoDataV2;
const SCHEMA_V1_RECOVERY_KEY='compasso-schema-v1-recovery';
try{const previousRaw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(OLD_STORAGE_KEY),previousDocument=previousRaw?JSON.parse(previousRaw):null;if(previousDocument&&previousDocument.schemaVersion!==2&&!localStorage.getItem(SCHEMA_V1_RECOVERY_KEY))localStorage.setItem(SCHEMA_V1_RECOVERY_KEY,previousRaw)}catch(error){}
if(schemaV2Engine)data=schemaV2Engine.hydrate(schemaV2Engine.fromLegacy(data));
if(initialStorageIssue&&!demoMode){data.meta=data.meta||{};data.meta.syncIntegrityIssue=initialStorageIssue+' Uma cópia de recuperação foi mantida neste aparelho.'}

var lastSavedState=structuredClone(data);
save=function(){
  try{
    const candidate=structuredClone(data),canonical=schemaV2Engine.canonicalOnly(candidate);
    localStorage.setItem(demoMode?DEMO_STORAGE_KEY:STORAGE_KEY,JSON.stringify(canonical));
    restoreRuntime(data,candidate);
    lastSavedState=structuredClone(data);
    paymentProjectionCacheV2?.clear();classProjectionCacheV2?.clear();
    if(!demoMode&&canonical.meta?.dataErased){try{localStorage.removeItem(SCHEMA_V1_RECOVERY_KEY)}catch(error){}}
    return true;
  }catch(error){
    if(lastSavedState)restoreRuntime(data,lastSavedState);
    toast('Não foi possível salvar. Seus dados anteriores foram mantidos. Libere espaço e tente novamente.');
    return false;
  }
};
function restoreRuntime(target,source){
  if(Array.isArray(target)&&Array.isArray(source)){
    const key=item=>item&&typeof item==='object'?(item.id??item.key??item.linkId):undefined;
    const old=[...target],restored=source.map((item,index)=>{
      const match=key(item)!==undefined?old.find(value=>key(value)===key(item)):old[index];
      if(item&&typeof item==='object'&&match&&typeof match==='object'&&Array.isArray(item)===Array.isArray(match)){restoreRuntime(match,item);return match}
      return structuredClone(item);
    });
    target.splice(0,target.length,...restored);return;
  }
  Object.keys(target).forEach(key=>{if(!(key in source))delete target[key]});
  Object.entries(source).forEach(([key,value])=>{
    if(value&&typeof value==='object'&&target[key]&&typeof target[key]==='object'&&Array.isArray(value)===Array.isArray(target[key]))restoreRuntime(target[key],value);
    else target[key]=structuredClone(value);
  });
}
function resolveStudentId(id){return data.alunos.find(student=>String(student.id)===String(id))?.id??id}
var lastRenderedDate=todayISO();
function refreshCalendarDate(){
  if(document.visibilityState==='hidden'||$('.modal-back')||$('.camera-screen')||$('.action-dialog-back'))return;
  const date=todayISO();if(date===lastRenderedDate)return;
  const monthShift=(Number(date.slice(0,4))-Number(lastRenderedDate.slice(0,4)))*12+Number(date.slice(5,7))-Number(lastRenderedDate.slice(5,7));
  if(ui.paymentMonth)ui.paymentMonth-=monthShift;
  if(ui.agendaMonth)ui.agendaMonth-=monthShift;
  lastRenderedDate=date;ui.moneyVisible=false;render();
}
window.addEventListener('focus',refreshCalendarDate);
window.addEventListener('pageshow',refreshCalendarDate);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){ui.moneyVisible=false;updateMoneyDisplay()}else refreshCalendarDate()});
setInterval(refreshCalendarDate,30000);
function markFormDirty(){const form=$('.modal');if(form)form.dataset.dirty='true'}

function photoFreeCanonical(value){return JSON.parse(JSON.stringify(value,(key,item)=>key==='foto'||key==='photo'?undefined:item))}
createBackupDocument=function(exportedAt=new Date().toISOString()){const backupData=photoFreeCanonical(schemaV2Engine.canonicalOnly(data));backupData.settings=backupData.settings||{};backupData.settings.lastBackupAt=exportedAt;if(backupData.meta){delete backupData.meta.syncJournal;delete backupData.meta.syncIntegrityIssue}return {format:BACKUP_FORMAT,backupVersion:2,appVersion:APP_VERSION,exportedAt,data:backupData}};
backupSummary=function(backupData){if(backupData?.schemaVersion===2){const students=backupData.students||[];return {active:students.filter(student=>student.active!==false).length,former:students.filter(student=>student.active===false).length,classes:(backupData.classOverrides||[]).length,payments:(backupData.paymentRecords||[]).length,books:(backupData.books||[]).length,repertoire:(backupData.repertoire||[]).length}}const students=backupData.alunos||[];return {active:students.filter(student=>student.ativo!==false).length,former:students.filter(student=>student.ativo===false).length,classes:(backupData.classRecords||[]).length,payments:(backupData.pagamentos||[]).length,books:(backupData.livros||[]).length,repertoire:(backupData.repertorio||[]).length}};
validateBackupDocument=function(documentData){
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  if(!object(documentData)||documentData.format!==BACKUP_FORMAT)throw new Error('Este arquivo não é um backup do Compasso.');
  if(![1,2].includes(documentData.backupVersion))throw new Error('Versão de backup não suportada.');
  if(!object(documentData.data))throw new Error('Dados do backup ausentes.');
  let canonical;
  if(documentData.data.schemaVersion===2)canonical=documentData.data;
  else{
    if(documentData.data.schemaVersion!==undefined&&documentData.data.schemaVersion!==1)throw new Error('Versão dos dados não suportada.');
    for(const key of ['alunos','pagamentos','livros','repertorio'])if(!Array.isArray(documentData.data[key])||documentData.data[key].some(item=>!object(item)))throw new Error('Lista danificada: '+key);
    canonical=schemaV2Engine.fromLegacy(documentData.data);
  }
  schemaV2Engine.validateCanonical(canonical);
  return documentData;
};

var paymentProjectionCacheV2=new Map();
function projectedPaymentsV2(offset=ui.paymentMonth){const rows=schemaV2Engine.projectPayments(data,monthDate(offset),DAYS);rows.forEach(payment=>{if(payment.kind==='manual'){const student=data.alunos.find(item=>String(item.id)===String(payment.alunoId));payment._manual=true;payment.kind=student?.plano==='Por aula'?'per_class':'monthly'}});paymentProjectionCacheV2=new Map(rows.map(payment=>[String(payment.id),payment]));return rows.sort((a,b)=>compareNames(paymentStudent(a),paymentStudent(b))||(a.dueDate||'').localeCompare(b.dueDate||'')||String(a.id).localeCompare(String(b.id)))}
function paymentByIdV2(id){const key=String(id);return data.pagamentos.find(payment=>String(payment.id)===key||String(payment.autoKey)===key)||paymentProjectionCacheV2.get(key)||projectedPaymentsV2().find(payment=>String(payment.id)===key)}
function persistPaymentSparse(payment){const key=String(payment.autoKey||payment.id),existing=data.pagamentos.find(item=>String(item.autoKey||item.id)===key);if(existing)return existing;const stored={...payment,id:key,autoKey:key,_persisted:true,_virtual:false,history:[...(payment.history||[])]};data.pagamentos.push(stored);return stored}
function paymentEventSparse(payment,type){payment.history=payment.history||[];payment.history.push({type,at:new Date().toISOString()});payment._persisted=true}
function cancelPaymentSparse(paymentId){const projected=paymentByIdV2(paymentId);if(!projected)return;const payment=persistPaymentSparse(projected);payment.pago=false;delete payment.pagoEm;paymentEventSparse(payment,'confirmation_cancelled');if(!save())return;toast('Confirmação cancelada');render()}
function savePaymentNoteSparse(note){const projected=paymentByIdV2(ui.selectedPayment);if(!projected)return;const payment=persistPaymentSparse(projected);payment.notes=note;paymentEventSparse(payment,'note_updated');if(!save())return;toast('Comentário do pagamento salvo')}

ensurePaymentsForMonth=function(offset=0){return projectedPaymentsV2(offset)};
payments=function(){const month=monthLabel(ui.paymentMonth),allMonth=projectedPaymentsV2(ui.paymentMonth),visible=allMonth.filter(payment=>ui.paymentFilter==='all'||(ui.paymentFilter==='paid'?payment.pago:!payment.pago)),monthly=visible.filter(payment=>payment.kind==='monthly'),perClass=visible.filter(payment=>payment.kind==='per_class'),manual=visible.filter(payment=>payment.kind==='manual'),total=allMonth.reduce((sum,payment)=>sum+Number(payment.valor),0),paid=allMonth.filter(payment=>payment.pago).reduce((sum,payment)=>sum+Number(payment.valor),0),groups=[...new Set(perClass.map(payment=>payment.alunoId))].map(id=>({student:paymentStudent(perClass.find(payment=>String(payment.alunoId)===String(id))),items:perClass.filter(payment=>String(payment.alunoId)===String(id))})).filter(group=>group.student),manualRows=manual.map(payment=>paymentRow(payment,paymentStudent(payment))).join('');return header('CONTROLE FINANCEIRO','Pagamentos',`<div class="header-actions"><button id="money-eye" class="eye floating-eye" aria-label="Segure para mostrar valores" title="Segure para mostrar valores">◉</button><button class="add" data-modal="pagamento" aria-label="Novo pagamento">＋</button></div>`)+`<div class="month"><button data-month="-1">‹</button><b>${esc(month.label)}</b><button data-month="1">›</button></div><p class="hold-hint">Segure o botão de olho para visualizar os valores.</p><div class="finance"><span><small>Recebido</small>${secretMoney(paid)}</span><span><small>A receber</small>${secretMoney(total-paid)}</span></div><div class="filters">${[['all','Todos'],['paid','Recebidos'],['pending','Pendentes']].map(option=>`<button class="${ui.paymentFilter===option[0]?'active':''}" data-filter="${option[0]}">${option[1]}</button>`).join('')}</div><section class="payment-plan"><div class="section-title"><div><small>PLANO MENSAL</small><h2>Mensalidades</h2></div><span>${monthly.length}</span></div><div class="rows payments">${monthly.length?monthly.map(payment=>paymentRow(payment,paymentStudent(payment))).join(''):'<p class="empty">Nenhuma mensalidade neste filtro.</p>'}</div></section><section class="payment-plan per-class"><div class="section-title"><div><small>PAGAMENTO POR AULA</small><h2>Aulas avulsas</h2></div><span>${perClass.length}</span></div>${groups.length?groups.map(group=>`<article class="payment-cluster"><div class="cluster-head">${avatar(group.student)}<span><b>${esc(group.student.nome)}</b><small>${group.items.length} ${group.items.length===1?'aula':'aulas'} · Por aula</small></span><div><small>Subtotal</small>${secretMoney(group.items.reduce((sum,payment)=>sum+Number(payment.valor),0))}</div></div><div class="rows payments">${group.items.sort((a,b)=>(a.dueDate||'').localeCompare(b.dueDate||'')).map(payment=>paymentRow(payment,group.student)).join('')}</div></article>`).join(''):'<p class="empty">Nenhum pagamento por aula neste filtro.</p>'}</section>${manual.length?`<section class="payment-plan"><div class="section-title"><div><small>REGISTROS MANUAIS</small><h2>Outros pagamentos</h2></div><span>${manual.length}</span></div><div class="rows payments">${manualRows}</div></section>`:''}`};
paymentDetail=function(){const payment=paymentByIdV2(ui.selectedPayment),student=paymentStudent(payment);if(!payment||!student){ui.selectedPayment=null;return payments()}return header('PAGAMENTO',payment.ref,'<button class="close" data-close-payment>×</button>')+`<section class="panel payment-detail"><button class="payment-person payment-student-link" ${student.removed?'disabled':`data-student="${student.id}"`}>${avatar(student)}<span><b>${esc(student.nome)}</b><small>${payment.kind==='per_class'?'Por aula':payment.kind==='monthly'?'Mensal':'Pagamento manual'}</small></span>${student.removed?'':'<i>›</i>'}</button><div class="detail-line"><span>Status</span><b class="${payment.pago?'ok':'pending-text'}">${payment.pago?'Recebido':'Pendente'}</b></div><div class="detail-line"><span>Valor</span>${secretMoney(payment.valor)}</div><div class="detail-line"><span>Confirmado em</span><b>${payment.pagoEm?formatDateBR(payment.pagoEm):'Ainda não confirmado'}</b></div><label class="detail-note">Comentário<textarea data-payment-note placeholder="Comprovante, forma de pagamento ou observação...">${esc(payment.notes||'')}</textarea></label>${payment.pago?`<button class="cancel-payment" data-cancel-payment="${esc(payment.id)}">Cancelar confirmação</button>`:`<button class="save" data-pay="${esc(payment.id)}">Confirmar pagamento</button>`}</section><p class="hold-hint payment-detail-hint">Segure o olho para visualizar o valor.</p><button id="money-eye" class="eye floating-eye" aria-label="Segure para mostrar o valor" title="Segure para mostrar o valor">◉</button>`};
openPaymentConfirmation=function(paymentId){const projected=paymentByIdV2(paymentId),student=paymentStudent(projected);if(!projected||!student)return;modalShell('Confirmar pagamento',`<div class="payment-confirm-card"><div class="payment-confirm-person">${avatar(student)}<span><small>ALUNO</small><b>${esc(student.nome)}</b></span></div><div class="payment-confirm-meta"><span><small>Referência</small><b>${esc(projected.ref)}</b></span><span><small>Valor</small><b>${esc(money(projected.valor))}</b></span></div><p>Confirmar que este pagamento foi recebido?</p></div>`);$('.modal .save').textContent='Confirmar recebimento';$('.modal').onsubmit=event=>{event.preventDefault();const payment=persistPaymentSparse(projected);payment.pago=true;payment.pagoEm=todayISO();paymentEventSparse(payment,'confirmed');if(!save())return;closeModal();toast('Pagamento confirmado');render()}};
openPaymentModal=function(){modalShell('Registrar pagamento',`${selectField('Aluno','f-student',[...data.alunos].sort(compareNames).map(student=>`${student.id}|${student.nome}`),'')}${field('Referência','f-ref','text','','placeholder="Ex.: Setembro/2026" required')}<div class="form-grid">${field('Valor','f-value','number','','min="0" step="0.01" required')}${selectField('Situação','f-paid',['Pendente','Recebido'],'Pendente')}</div>`);$('#f-student').innerHTML=[...data.alunos].sort(compareNames).map(student=>`<option value="${student.id}">${esc(student.nome)}</option>`).join('');$('.modal').onsubmit=event=>{event.preventDefault();const key=`payment:manual:${schemaV2Engine.newId('entry')}`,paid=$('#f-paid').value==='Recebido',payment={id:key,autoKey:key,alunoId:Number($('#f-student').value),ref:$('#f-ref').value.trim(),valor:Number($('#f-value').value),pago:paid,pagoEm:paid?todayISO():undefined,dueDate:`${monthLabel(ui.paymentMonth).key}-01`,kind:'manual',history:paid?[{type:'confirmed',at:new Date().toISOString()}]:[],_persisted:true};data.pagamentos.push(payment);if(!save())return;closeModal();toast('Pagamento registrado');render()}};

var classProjectionCacheV2=new Map();
function projectedClassesV2(from,to){const rows=schemaV2Engine.projectClasses(data,from,to,DAYS);classProjectionCacheV2=new Map(rows.map(record=>[String(record.id),record]));return rows}
function classByIdV2(id){const key=String(id),stored=data.classRecords?.find(record=>String(record.id)===key);if(stored)return stored;if(classProjectionCacheV2.has(key))return classProjectionCacheV2.get(key);const date=(key.match(/\d{4}-\d{2}-\d{2}/)||[])[0];return date?projectedClassesV2(date,date).find(record=>String(record.id)===key):null}
function persistClassSparse(record){const existing=data.classRecords?.find(item=>String(item.id)===String(record.id));if(existing)return existing;const stored={...record};data.classRecords=data.classRecords||[];data.classRecords.push(stored);return stored}
function saveClassNoteSparse(note){const projected=classByIdV2(ui.selectedClass);if(!projected)return;const record=persistClassSparse(projected);record.notes=note;record.updatedAt=new Date().toISOString();if(!save())return;toast('Comentário da aula salvo')}

ensureWeekRecords=function(){const monday=weekStart(),sunday=new Date(monday);sunday.setDate(monday.getDate()+6);return projectedClassesV2(localISO(monday),localISO(sunday))};
ensureMonthClassRecords=function(offset=0){const month=monthLabel(offset),last=localISO(new Date(month.date.getFullYear(),month.date.getMonth()+1,0));return projectedClassesV2(`${month.key}-01`,last)};
weeklyAgenda=function(){const monday=weekStart(),sunday=new Date(monday);sunday.setDate(monday.getDate()+6);const from=localISO(monday),to=localISO(sunday),today=todayISO(),records=projectedClassesV2(from,to);const dayContent=day=>{const date=weekDateForDay(monday,day),dateKey=localISO(date),entries=records.filter(record=>record.day===day).sort((a,b)=>a.time.localeCompare(b.time)),ghosts=data.alunos.filter(student=>student.ativo!==false&&(!student.desde||dateKey>=student.desde)).flatMap(student=>classSlots(student).filter(slot=>slot.dia===day).filter(slot=>{const slotStart=slot.criadoEm||student.desde;return dateKey<today&&slotStart&&dateKey<slotStart&&slotStart<=to}).map(slot=>({student,slot}))).filter(({student,slot})=>!entries.some(record=>String(record.studentId)===String(student.id)&&record.time===slot.hora)),birthdays=birthdayStudentsOn(date).filter(student=>!entries.some(record=>String(record.studentId)===String(student.id))&&!ghosts.some(ghost=>String(ghost.student.id)===String(student.id)));return {date,entries,ghosts,birthdays}};const contents=DAYS.map(day=>({day,...dayContent(day)})),days=contents.filter((content,index)=>index<5||content.entries.length||content.ghosts.length||content.birthdays.length);return header('ROTINA E HISTÓRICO','Agenda','<button class="add" data-modal="aluno" aria-label="Novo aluno">＋</button>')+agendaSwitch()+`<div class="status-legend"><i class="held"></i>Realizada<i class="cancelled"></i>Cancelada<i class="missed"></i>Falta<i class="rescheduled"></i>Reagendada</div><div class="week-agenda">${days.map(({day,entries,ghosts,birthdays})=>{const count=entries.length;return `<section class="week-day"><div><b>${day}</b><small>${count} ${count===1?'aula':'aulas'}</small></div>${entries.map(classAgendaEntry).join('')}${ghosts.map(({student,slot})=>ghostClassEntry(student,slot,weekDateForDay(monday,day))).join('')}${birthdays.map(birthdayOnlyEntry).join('')}${!entries.length&&!ghosts.length&&!birthdays.length?'<p>—</p>':''}</section>`}).join('')}</div>`};
monthlyAgenda=function(){const month=monthLabel(ui.agendaMonth),last=localISO(new Date(month.date.getFullYear(),month.date.getMonth()+1,0)),records=projectedClassesV2(`${month.key}-01`,last),birthdayDates=data.alunos.flatMap(student=>{const date=birthdayDate(student,month.date.getFullYear());if(!date)return[];const key=localISO(date);return key.startsWith(month.key)&&studentActiveOn(student,key)?[key]:[]}),groups=[...new Set([...records.map(record=>record.date),...birthdayDates])].sort();let previousWeek='';return header('HISTÓRICO DE AULAS','Agenda')+agendaSwitch()+`<div class="month"><button data-agenda-month="-1">‹</button><b>${esc(month.label)}</b><button data-agenda-month="1">›</button></div><div class="status-legend"><i class="held"></i>Realizada<i class="cancelled"></i>Cancelada<i class="missed"></i>Falta<i class="rescheduled"></i>Reagendada</div><div class="month-history">${groups.length?groups.map(date=>{const currentWeek=weekGroup(date),breakClass=previousWeek&&currentWeek!==previousWeek?'week-break':'';previousWeek=currentWeek;const dayRecords=records.filter(record=>record.date===date),dayDate=new Date(`${date}T12:00:00`),birthdays=birthdayStudentsOn(dayDate).filter(student=>!dayRecords.some(record=>String(record.studentId)===String(student.id)));return `<section class="${breakClass}"><div class="history-date"><b>${esc(dayDate.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}))}</b><small>${esc(DAYS[(dayDate.getDay()+6)%7])}</small></div><div>${dayRecords.map(classAgendaEntry).join('')}${birthdays.map(birthdayOnlyEntry).join('')}</div></section>`}).join(''):'<p class="empty">Nenhuma aula ou aniversário neste mês.</p>'}</div>`};
classDetail=function(){const record=classByIdV2(ui.selectedClass),student=data.alunos.find(item=>String(item.id)===String(record?.studentId));if(!record||!student){ui.selectedClass=null;return schedule()}const labels={pending:'Não registrada',held:'Aula realizada',teacher_cancel:'Cancelada pelo professor',student_cancel:'Cancelada pelo aluno',no_show:'Aluno não compareceu'};return header('AULA',student.nome,'<button class="close" data-close-class>×</button>')+`<div class="profile">${avatar(student)}<span><small>${record.rescheduled?'● AULA REAGENDADA':'AULA DA SEMANA'}</small><h2>${esc(record.day)}, ${esc(record.time)}</h2><p>${record.duration||50} minutos · ${formatDateBR(record.date)}</p></span></div><section class="panel"><h3>Situação da aula</h3><div class="class-statuses">${[['held','✓','Aconteceu'],['teacher_cancel','×','Professor cancelou'],['student_cancel','×','Aluno cancelou'],['no_show','!','Não compareceu']].map(option=>`<button class="${record.status===option[0]?'active':''}" data-class-status="${option[0]}"><i>${option[1]}</i><span>${option[2]}</span></button>`).join('')}</div><p class="status-note">Atual: <b>${labels[record.status]||labels.pending}</b></p>${['teacher_cancel','student_cancel'].includes(record.status)?`<button class="save" data-reschedule>${record.rescheduledTo?'Alterar reagendamento':'Reagendar aula'}</button>`:''}</section><section class="panel"><h3>Comentário da aula</h3><textarea data-class-note placeholder="Conteúdo trabalhado, exercícios, comportamento ou lembretes...">${esc(record.notes||'')}</textarea></section><button class="person-line" data-student="${student.id}">${avatar(student)}<span><b>Abrir cadastro do aluno</b><small>Livro, repertório e observações</small></span>›</button>`};
setClassStatus=function(status){const projected=classByIdV2(ui.selectedClass);if(!projected)return;const record=persistClassSparse(projected);record.status=status;record.updatedAt=new Date().toISOString();if(!save())return;toast('Situação da aula atualizada');render()};
openRescheduleModal=function(){
  const projected=classByIdV2(ui.selectedClass);if(!projected)return;
  const originalId=projected.id,student=data.alunos.find(item=>String(item.id)===String(projected.studentId));
  const replacements=()=>data.classRecords.filter(record=>String(record.originId)===String(originalId));
  const protectedReplacement=()=>replacements().some(record=>{
    const paymentKey=projected.scheduleId?schemaV2Engine.classPaymentKey(projected.studentId,projected.scheduleId,projected.date):'';
    return record.status!=='pending'||!!record.notes||record.date<=todayISO()||record.history?.length||data.pagamentos.some(payment=>String(payment.autoKey||payment.id)===paymentKey&&hasPaymentReceipt(payment));
  });
  const explain=()=>showActionDialog({title:'Reposição com histórico',message:'Esta reposição já tem registros ou recebimento associado. Seu histórico será mantido. Abra a reposição para revisar os registros.',actions:[{label:'Voltar',tone:'neutral'}]});
  if(protectedReplacement()){explain();return}
  modalShell('Reagendar aula',`${field('Nova data','f-class-date','date',projected.rescheduledTo?.date||todayISO(),'required')}${field('Novo horário','f-class-time','time',projected.rescheduledTo?.time||projected.time,'required')}${field('Duração em minutos','f-class-duration','number',projected.duration||50,'min="10" max="240" step="5"')}`);
  $('.modal').onsubmit=event=>{
    event.preventDefault();const date=$('#f-class-date').value,time=$('#f-class-time').value,duration=Number($('#f-class-duration').value)||50;
    if(!studentActiveOn(student,date)){showDuplicate('Escolha uma data dentro do período de aulas do aluno.');return}
    if(protectedReplacement()){explain();return}
    const clashes=projectedClassesV2(date,date).filter(record=>record.id!==originalId&&!replacements().some(item=>item.id===record.id)&&!['teacher_cancel','student_cancel'].includes(record.status)).filter(record=>{
      const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
      return minutes(time)<minutes(record.time)+record.duration&&minutes(record.time)<minutes(time)+duration;
    });
    const commit=()=>{
      const original=persistClassSparse(classByIdV2(originalId)||projected),id=`rescheduled:${schemaV2Engine.newId('class')}`,day=DAYS[(new Date(date+'T12:00:00').getDay()+6)%7];
      data.classRecords=data.classRecords.filter(record=>String(record.originId)!==String(originalId));
      const rescheduled={id,originId:originalId,studentId:original.studentId,date,time,duration,day,status:'pending',rescheduled:true};
      data.classRecords.push(rescheduled);original.rescheduledTo={date,time};original.updatedAt=new Date().toISOString();
      if(!save())return;
      closeModal(true);ui.selectedClass=id;toast('Aula reagendada');render();
    };
    if(clashes.length)showActionDialog({title:'Horário sobreposto',message:'Já existe uma aula nesse intervalo. Deseja manter a reposição?',actions:[{label:'Reagendar mesmo assim',run:commit},{label:'Revisar horário',tone:'neutral'}]});
    else commit();
  };
};

stopStudent=function(studentId){
  const student=data.alunos.find(item=>String(item.id)===String(studentId));if(!student)return;
  if(student.ativo===false){
    modalShell('Retomar aulas',`${field('Retomar aulas a partir de','f-resume-date','date',todayISO(),'required')}<p class="archive-copy">O período sem aulas continuará preservado no histórico.</p>`);
    $('.modal .save').textContent='Retomar aulas';
    $('.modal').onsubmit=event=>{
      event.preventDefault();const date=$('#f-resume-date').value;
      if(!canActivateStudent()){showStudentLimit();return}
      const periods=structuredClone(student.enrollmentPeriods||[{startDate:student.desde,endDate:student.encerradoEm}]);
      const last=periods.at(-1);
      if(!date||date<todayISO()||(last?.endDate&&date<=last.endDate)){showDuplicate('Escolha uma data a partir de hoje e posterior ao encerramento.');return}
      student.enrollmentPeriods=[...periods,{startDate:date,endDate:null}];
      student._scheduleEffectiveDate=date;
      student.ativo=true;delete student.encerradoEm;
      if(!save())return;
      closeModal(true);toast('Aluno reativado');render();
    };return;
  }
  modalShell('Encerrar aulas',`<div class="archive-summary">${avatar(student)}<span><b>${esc(student.nome)}</b><small>O aluno ficará em Ex-alunos.</small></span></div><p class="archive-copy">Os próximos horários serão liberados. Pagamentos recebidos e pendências até hoje serão mantidos.</p><button type="button" class="archive-cancel">Continuar aulas</button>`);
  const modal=$('.modal');modal.classList.add('archive-modal');
  $('.save',modal).textContent='Encerrar aulas';
  $('.archive-cancel',modal).onclick=()=>closeModal(true);
  modal.onsubmit=event=>{
    event.preventDefault();
    const before=structuredClone(data),end=todayISO();
    student.ativo=false;student.encerradoEm=end;
    data.classRecords=(data.classRecords||[]).filter(record=>String(record.studentId)!==String(student.id)||record.date<=end);
    data.pagamentos=(data.pagamentos||[]).filter(payment=>hasPaymentReceipt(payment)||String(payment.alunoId)!==String(student.id)||!payment.dueDate||payment.dueDate<=end);
    billingArchiveWrite=true;
    let archived=false;
    try{archived=save()}finally{billingArchiveWrite=false}
    if(!archived){data=before;return}
    closeModal(true);toast('Aluno arquivado. Histórico de recebimentos preservado.');render();
  };
};

// Daily projection and academic list polish (v1.1.13)
function withActiveAcademicLinksFirst(callback){const originalRelationLastDate=relationLastDate;relationLastDate=relation=>`${relation?.fim?'0':'1'}:${originalRelationLastDate(relation)}`;try{return callback()}finally{relationLastDate=originalRelationLastDate}}

const studentProfileBeforeAcademicOrdering=studentProfile;
studentProfile=function(){return withActiveAcademicLinksFirst(()=>studentProfileBeforeAcademicOrdering())};

const openBookHistoryBeforeAcademicOrdering=openBookHistoryModal;
openBookHistoryModal=function(studentId){return withActiveAcademicLinksFirst(()=>openBookHistoryBeforeAcademicOrdering(studentId))};

home=function(){const date=todayISO(),day=DAYS[(new Date().getDay()+6)%7];ui.scheduleDay=day;const today=projectedClassesV2(date,date).map(record=>({a:data.alunos.find(student=>String(student.id)===String(record.studentId)),slot:{hora:record.time,duracao:record.duration||50}})).filter(entry=>entry.a).sort((left,right)=>left.slot.hora.localeCompare(right.slot.hora));return header('ESTÚDIO DE PIANO',data.settings?.teacherName?`Olá, ${data.settings.teacherName} 👋`:'Sua semana',`<button class="top-button profile-shortcut profile-thumbnail" data-profile-settings aria-label="Editar perfil do professor">${profileShortcutAvatar()}</button>`)+`<section class="welcome"><div><small>VISÃO DO DIA</small><h2>${today.length} ${today.length===1?'aula':'aulas'} hoje</h2><p>Sua rotina musical, organizada e tranquila.</p></div><span>♫</span></section><div class="summary home-summary"><button data-page="agenda"><b>▦</b><span><strong>${data.alunos.filter(student=>student.ativo!==false).length}</strong><small>Alunos ativos na semana</small></span>›</button><button data-page="acervo"><b>♫</b><span><strong>${data.repertorio.length}</strong><small>Peças no repertório</small></span>›</button></div><div class="section-title"><div><small>${esc(day.toUpperCase())}</small><h2>Aulas de hoje</h2></div><button data-page="agenda">Ver agenda</button></div><div class="rows">${today.length?today.map(entry=>studentRow(entry.a,entry.slot)).join(''):'<p class="empty">Nenhuma aula neste dia.</p>'}</div>`};

openAssignmentModal=function(type,studentId){const student=data.alunos.find(item=>String(item.id)===String(studentId)),isBook=type==='livro',source=isBook?data.livros:data.repertorio;if(!student)return;modalShell(isBook?'Adicionar livro':'Adicionar ao repertório',`${autocompleteField(isBook?'Livro':'Música','f-title','',source.map(item=>item.nome),'Digite para ver sugestões existentes')}${isBook?'':`<div id="f-author-wrap">${field('Compositor ou artista','f-author')}</div>`}`);let selectedExisting=false;const updateExistingSelection=()=>{if(isBook)return;const title=$('#f-title').value.trim(),item=data.repertorio.find(entry=>norm(entry.nome)===norm(title)),wrapper=$('#f-author-wrap'),author=$('#f-author');selectedExisting=!!item;if(wrapper)wrapper.hidden=selectedExisting;if(author){if(item)author.value=item.autor||'';else if(selectedExisting===false&&author.dataset.fromExisting==='true')author.value='';author.dataset.fromExisting=String(selectedExisting)}};bindAutocomplete('f-title',source.map(item=>item.nome),updateExistingSelection);$('#f-title').addEventListener('input',updateExistingSelection);$('.modal').onsubmit=event=>{event.preventDefault();const name=$('#f-title').value.trim(),date=todayISO();if(!name)return;if(isBook){if(norm(student.livro)===norm(name)){showDuplicate('Este já é o livro atual do aluno.');return}ensureBook(name);changeBook(student,name)}else{let item=data.repertorio.find(entry=>norm(entry.nome)===norm(name));if(!item){item={nome:name,autor:$('#f-author').value.trim(),comentarios:''};data.repertorio.push(item)}if(student.musicas.some(music=>norm(music.nome)===norm(name)&&!music.fim)){showDuplicate('Esta música já está no repertório atual deste aluno.');return}student.musicas.push({nome:item.nome,autor:item.autor,status:'Aprendendo',inicio:date,statusHistorico:[{status:'Aprendendo',data:date}]})}if(!save())return;closeModal();toast(isBook?'Livro adicionado':'Música adicionada');render()}};

weeklyAgenda=function(){const monday=weekStart(),sunday=new Date(monday);sunday.setDate(monday.getDate()+6);const from=localISO(monday),to=localISO(sunday),today=todayISO(),records=projectedClassesV2(from,to);const dayContent=day=>{const date=weekDateForDay(monday,day),dateKey=localISO(date),entries=records.filter(record=>record.day===day).sort((a,b)=>a.time.localeCompare(b.time)),ghosts=data.alunos.filter(student=>student.ativo!==false).flatMap(student=>classSlots(student).filter(slot=>slot.dia===day).filter(slot=>{const effectiveStart=[student.desde,slot.criadoEm].filter(Boolean).sort().at(-1);return dateKey<today&&effectiveStart&&dateKey<effectiveStart&&effectiveStart>=from&&effectiveStart<=to}).map(slot=>({student,slot}))).filter(({student,slot})=>!entries.some(record=>String(record.studentId)===String(student.id)&&record.time===slot.hora)),birthdays=birthdayStudentsOn(date).filter(student=>!entries.some(record=>String(record.studentId)===String(student.id))&&!ghosts.some(ghost=>String(ghost.student.id)===String(student.id)));return {date,entries,ghosts,birthdays}};const contents=DAYS.map(day=>({day,...dayContent(day)})),days=contents.filter((content,index)=>index<5||content.entries.length||content.ghosts.length||content.birthdays.length);return header('ROTINA E HISTÓRICO','Agenda','<button class="add" data-modal="aluno" aria-label="Novo aluno">＋</button>')+agendaSwitch()+`<div class="status-legend"><i class="held"></i>Realizada<i class="cancelled"></i>Cancelada<i class="missed"></i>Falta<i class="rescheduled"></i>Reagendada</div><div class="week-agenda">${days.map(({day,entries,ghosts,birthdays})=>{const count=entries.length;return `<section class="week-day"><div><b>${day}</b><small>${count} ${count===1?'aula':'aulas'}</small></div>${entries.map(classAgendaEntry).join('')}${ghosts.map(({student,slot})=>ghostClassEntry(student,slot,weekDateForDay(monday,day))).join('')}${birthdays.map(birthdayOnlyEntry).join('')}${!entries.length&&!ghosts.length&&!birthdays.length?'<p>—</p>':''}</section>`}).join('')}</div>`};

if(schemaV2Engine){save();render()}

function compareText(a,b){return String(a||'').localeCompare(String(b||''),'pt-BR',{sensitivity:'base',numeric:true})}
function compareNames(a,b){return compareText(a?.nome,b?.nome)}
function hasPaymentReceipt(payment){return payment.pago||!!payment.pagoEm||(payment.history||[]).some(event=>event.type==='confirmed')}
function paymentStudent(payment){
  if(!payment)return null;
  const student=data.alunos.find(item=>String(item.id)===String(payment.alunoId));
  if(student)return student;
  const name=payment.studentName||'Aluno removido';
  return {id:payment.alunoId,nome:name,ini:initials(name),cor:COLORS[0],plano:payment.kind==='per_class'?'Por aula':'Mensal',removed:true};
}
function preservePaymentHistory(target,previous){
  const records=schemaV2Engine.canonicalOnly(previous).paymentRecords.map(schemaV2Engine.runtimePayment).filter(hasPaymentReceipt);
  const retained=new Map((target.pagamentos||[]).map(payment=>[String(payment.autoKey||payment.id),payment]));
  records.forEach(payment=>retained.set(String(payment.autoKey||payment.id),payment));
  target.pagamentos=[...retained.values()];
}

// Private Google cloud copy (v1.1.20). Photos deliberately stay only on the device.
window.CompassoCloudBackup=()=>demoMode?null:createBackupDocument();
window.CompassoCloudOperations=()=>demoMode?null:structuredClone({entries:data.meta?.syncJournal?.entries||[],issue:data.meta?.syncIntegrityIssue||''});
const saveBeforeCloud=save;
let billingArchiveWrite=false;
let lastUserAction=null;
function captureUserAction(event){
  if(demoMode||!event.isTrusted)return;
  const target=event.target?.closest?.('button,input,select,textarea,form');
  if(!target)return;
  try{
    const label=target.textContent?.trim().slice(0,80)||target.getAttribute('aria-label')||target.name||target.id||event.type;
    lastUserAction={label,at:new Date().toISOString(),before:window.CompassoJournal.material(schemaV2Engine.canonicalOnly(structuredClone(data)))};
  }catch(error){lastUserAction=null}
}
for(const type of ['click','change','submit'])document.addEventListener(type,captureUserAction,true);
save=function(){
  if(billingReadOnly()&&!billingArchiveWrite){restoreRuntime(data,lastSavedState);return false}
  if(!demoMode){
    try{
      const journal=window.CompassoJournal;
      const before=journal.material(schemaV2Engine.canonicalOnly(structuredClone(lastSavedState)));
      schemaV2Engine.sync(data); // Assign stable IDs before recording the exact proposed change.
      const after=journal.material(data);
      const delta=journal.changes(before,after);
      if(delta.length){
        data.meta=data.meta||{};
        if(!lastUserAction||!journal.same(lastUserAction.before,before)){
          data.meta.syncIntegrityIssue='Há alterações locais sem uma ação correspondente. Nada será enviado à nuvem.';
        }else{
          const pending=data.meta.syncJournal||{entries:[]};
          pending.entries.push({id:schemaV2Engine.newId('operation'),at:lastUserAction.at,label:lastUserAction.label,changes:delta});
          data.meta.syncJournal=pending;
        }
      }
    }catch(error){data.meta=data.meta||{};data.meta.syncIntegrityIssue='Não foi possível conferir a alteração local.'}
  }
  lastUserAction=null;
  const saved=saveBeforeCloud();
  if(saved&&!demoMode)window.CompassoCloud?.sync?.(createBackupDocument());
  return saved;
};
window.addEventListener('compasso-cloud-ack',event=>{
  const accepted=new Set(event.detail?.ids||[]);
  const pending=data.meta?.syncJournal;
  if(!pending?.entries?.length)return;
  pending.entries=pending.entries.filter(entry=>!accepted.has(entry.id));
  if(!pending.entries.length)delete data.meta.syncJournal;
  saveBeforeCloud();
});
const FREE_STUDENT_LIMIT=5;
function activeStudentCount(){return data.alunos.filter(student=>student.ativo!==false).length}
function billingReadOnly(){const access=window.CompassoCloud?.state;return !demoMode&&activeStudentCount()>FREE_STUDENT_LIMIT&&['ready','error'].includes(access?.accessState)&&access.proSource==='google_play'&&!access.proAccess}
function canActivateStudent(){return demoMode||!billingReadOnly()&&(activeStudentCount()<FREE_STUDENT_LIMIT||window.CompassoCloud?.state?.proAccess===true)}
function showStudentLimit(){
  const access=window.CompassoCloud?.state;
  const message=access?.accessState==='checking'?'Aguarde a verificação do seu acesso Pro e tente novamente. Seus alunos existentes continuam disponíveis.':access?.accessState==='error'?'Não foi possível verificar o acesso Pro. Confira a conexão e toque em “Tentar novamente” no cartão do plano em Dados do professor. Seus alunos existentes continuam disponíveis.':'O plano gratuito permite até 5 alunos ativos. Seus alunos e históricos continuam disponíveis; para cadastrar ou reativar mais alunos, será necessário o Pro.';
  showActionDialog({title:'Limite de alunos ativos',message,actions:[{label:'Ver opções Pro',run:openProPlans},{label:'Agora não',tone:'neutral'}]});
}
const PLAY_SUBSCRIPTIONS_URL='https://play.google.com/store/account/subscriptions';
const PLAY_PLAN_PERIODS={
  compasso_pro_mensal:'P1M',
  compasso_pro_semestral:'P6M',
  compasso_pro_anual:'P1Y'
};
const PLAY_PLAN_NAMES={P1M:'Mensal',P6M:'Semestral',P1Y:'Anual'};

function playPlanPeriodLabel(period){
  const match=/^P(\d+)([DWMY])$/.exec(period);
  if(!match)return '';
  const count=Number(match[1]);
  const units={D:['dia','dias'],W:['semana','semanas'],M:['mês','meses'],Y:['ano','anos']};
  const [singular,plural]=units[match[2]];
  return count===1?singular:`${count} ${plural}`;
}

function playPlanMarkup(item,index){
  const period=item.subscriptionPeriod||PLAY_PLAN_PERIODS[item.itemId];
  const name=PLAY_PLAN_NAMES[period]||'Assinatura Pro';
  const interval=playPlanPeriodLabel(period);
  const price=new Intl.NumberFormat('pt-BR',{style:'currency',currency:item.price.currency}).format(item.price.value);
  return `<article class="pro-offer">
    <h3>${name}</h3>
    <div class="pro-price"><strong>${esc(price)}</strong>${interval?`<span> / ${esc(interval)}</span>`:''}</div>
    ${item.itemId==='compasso_pro_mensal'?'<p class="pro-renewal">Renovação automática</p>':''}
    <button type="button" class="pro-subscribe" data-play-buy="${index}" aria-label="Assinar ${name} pela Google Play">Assinar pela Google Play</button>
  </article>`;
}

function openProPlans(fromProfile=false){
  const returnToProfile=fromProfile===true;
  if($('.modal-back')){
    const showPlans=()=>openProPlans(returnToProfile);
    if(closeModal(false,showPlans))showPlans();
    return;
  }
  modalShell('Compasso Pro',`
    <header class="pro-hero"><p>Gerencie seu estúdio com alunos ilimitados.</p></header>
    <div class="pro-body">
      <div class="pro-options" data-play-plans aria-busy="true"><p class="pro-catalog-message">Carregando planos da Google Play…</p></div>
      <p class="pro-feedback" role="status" data-play-status></p>
      <p class="pro-account-note">A assinatura fica vinculada à sua conta do Compasso.</p>
      <div class="pro-support">
        <button type="button" data-restore-purchases>Restaurar compras</button>
        <a href="${PLAY_SUBSCRIPTIONS_URL}" target="_blank" rel="noopener">Gerenciar ou cancelar</a>
      </div>
      ${returnToProfile||!window.CompassoCloud?.state.user?'<button type="button" class="pro-back" data-pro-back>Voltar ao perfil</button>':''}
    </div>`);
  const modal=$('.modal');
  const hero=$('.pro-hero',modal);
  const title=$(':scope > h2',modal);
  const close=$('.modal-close',modal);
  title.id='compasso-pro-title';
  modal.dataset.proPlans='true';
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby',title.id);
  hero.prepend(title,close);
  $(':scope > small',modal).remove();
  $(':scope > .save',modal).remove();
  close.focus({preventScroll:true});
  modal.addEventListener('keydown',event=>{if(event.key==='Escape')closeModal()});
  $('[data-pro-back]',modal)?.addEventListener('click',()=>{closeModal(true);openProfileSettings()});

  const plans=$('[data-play-plans]',modal);
  const status=$('[data-play-status]',modal);
  const restore=$('[data-restore-purchases]',modal);
  let busy=false;
  function updateButtons(){
    restore.disabled=busy;
    $$('[data-play-buy]',plans).forEach(button=>{
      button.disabled=busy||window.CompassoCloud?.state.proAccess===true;
    });
  }
  function showStatus(message,tone='neutral'){
    status.dataset.tone=tone;
    status.textContent=message;
  }
  async function runBilling(action,progress,inactiveMessage){
    if(busy)return;
    busy=true;
    updateButtons();
    showStatus(progress);
    try{
      const active=await action();
      showStatus(active?'Compasso Pro ativo. Seu acesso já está liberado.':inactiveMessage,active?'success':'neutral');
    }catch(error){
      showStatus(error.name==='AbortError'?'Compra cancelada.':error.message,error.name==='AbortError'?'neutral':'error');
    }finally{
      busy=false;
      updateButtons();
    }
  }
  restore.onclick=()=>runBilling(
    ()=>window.CompassoBilling.restore(),
    'Conferindo compras…',
    'Nenhuma assinatura ativa encontrada para esta conta.'
  );
  window.CompassoBilling.prepare().then(items=>{
    if(!modal.isConnected)return;
    plans.innerHTML=items.length?items.map(playPlanMarkup).join(''):'<p class="pro-catalog-message">Nenhum plano disponível nesta conta da Google Play.</p>';
    $$('[data-play-buy]',plans).forEach((button,index)=>{
      button.onclick=()=>runBilling(
        ()=>window.CompassoBilling.buy(items[index]),
        'Abrindo o pagamento na Google Play…',
        'Aguardando confirmação do pagamento. O acesso será liberado automaticamente.'
      );
    });
    updateButtons();
  }).catch(error=>{
    if(!modal.isConnected)return;
    plans.innerHTML='<p class="pro-catalog-message"></p>';
    $('.pro-catalog-message',plans).textContent=error.message;
  }).finally(()=>plans.setAttribute('aria-busy','false'));
}

function planPanelMarkup(){
  const count=activeStudentCount();
  const access=window.CompassoCloud?.state;
  const pro=access?.proAccess===true;
  const locked=billingReadOnly();
  const title=pro?'Compasso Pro':locked?'Plano Pro encerrado':'Plano gratuito';
  const studentCount=`${count} ${count===1?'aluno ativo':'alunos ativos'}`;
  const detail=pro?`${studentCount} · sem limite de alunos`:
    count>FREE_STUDENT_LIMIT?`${studentCount} · limite do plano gratuito: ${FREE_STUDENT_LIMIT}`:
      `${count} de ${FREE_STUDENT_LIMIT} alunos ativos`;
  const validity=pro&&access?.paidPlanExpiresAt?`Acesso até ${formatDateBR(access.paidPlanExpiresAt.slice(0,10))}`:'';
  const note=locked?`Renove o Pro ou arquive alunos até ficar com ${FREE_STUDENT_LIMIT} ativos.`:
    pro?validity:'Cadastre quantos alunos quiser com o Compasso Pro.';
  const accessState=access?.accessState;
  return `<section class="plan-zone" data-plan-zone data-plan-state="${pro?'pro':locked?'locked':'free'}">
    <div class="plan-heading">
      <span class="plan-mark" aria-hidden="true">♫</span>
      <div><h3>${title}</h3><p>${detail}</p></div>
      ${pro?`<span class="plan-badge">${access?.complimentaryPro?'Cortesia':'Ativo'}</span>`:''}
    </div>
    ${note?`<p class="plan-note">${esc(note)}</p>`:''}
    ${!pro?`<button type="button" class="plan-cta" data-pro-options>${locked?'Renovar Pro':'Conhecer o Pro'} <span aria-hidden="true">→</span></button>`:''}
    ${access?.proSource==='google_play'?`<a class="plan-link" href="${PLAY_SUBSCRIPTIONS_URL}" target="_blank" rel="noopener">Gerenciar assinatura</a>`:''}
    ${accessState==='checking'?'<p class="plan-access-status" role="status">Conferindo seu plano…</p>':''}
    ${accessState==='error'&&access?.user?'<div class="plan-retry"><p role="status">Não foi possível conferir seu plano.</p><button type="button" class="plan-link" data-refresh-access>Tentar novamente</button></div>':''}
  </section>`;
}
function bindPlanPanel(){
  $('[data-refresh-access]')?.addEventListener('click',()=>window.CompassoCloud.refreshAccess());
  $('[data-pro-options]')?.addEventListener('click',()=>openProPlans(true));
}
function cloudPanelMarkup(){
  const cloud=window.CompassoCloud?.state;
  if(!cloud)return `<section class="cloud-zone" data-cloud-zone><div class="backup-heading"><i>☁</i><span><b>Cópia na nuvem</b><p>Preparando proteção dos dados…</p></span></div></section>`;
  if(!cloud.user)return `<section class="cloud-zone" data-cloud-zone><div class="backup-heading"><i>☁</i><span><b>Cópia na nuvem</b><p>${esc(cloud.status)}</p></span></div><button type="button" class="cloud-action" data-cloud-sign-in>Entrar com Google</button></section>`;
  const account=cloud.user.displayName||cloud.user.email||'Conta Google';
  const problem=['error','conflict'].includes(cloud.checkState);
  const busy=cloud.checkState==='checking';
  return `<section class="cloud-zone${problem?' cloud-error':''}" data-cloud-zone><div class="backup-heading"><i>${problem?'!':'☁'}</i><span><b>${problem?'Sincronização precisa de atenção':busy?'Conferindo seus dados…':'Cópia na nuvem'}</b><p>${esc(cloud.status)} · ${esc(account)}</p></span></div>${cloud.checkState==='conflict'&&cloud.hasCloudCopy?'<button type="button" class="cloud-action" data-cloud-review>Revisar diferenças</button>':cloud.checkState==='error'?'<button type="button" class="cloud-action" data-cloud-retry>Verificar novamente</button>':''}<button type="button" class="cloud-link" data-cloud-sign-out>Sair desta conta</button></section>`;
}
function conflictValue(value,field){
  if(value===null||value===undefined)return '<em>não informado</em>';
  if(field==='amountCents')return secretMoney(Number(value)/100);
  if(typeof value==='object')return '<em>histórico alterado</em>';
  return esc(String(value).slice(0,90));
}
function conflictDescription(change){
  if(change.before===null)return '<small>Existe neste aparelho, mas não na nuvem.</small>';
  if(change.after===null)return '<small>Existe na nuvem, mas não neste aparelho.</small>';
  if(typeof change.before!=='object'||typeof change.after!=='object')return `<small>Nuvem: ${conflictValue(change.before,change.id)} · Aparelho: ${conflictValue(change.after,change.id)}</small>`;
  const labels={name:'Nome',title:'Título',active:'Situação',status:'Situação',completedAt:'Conclusão',startedAt:'Início',amountCents:'Valor',confirmedAt:'Recebido em',notes:'Comentário',comments:'Comentários',time:'Horário',duration:'Duração',contact:'Contato',studentId:'Aluno',bookId:'Livro',repertoireId:'Música'};
  return Object.keys({...change.before,...change.after}).filter(key=>key!=='id'&&key!=='key'&&JSON.stringify(change.before[key])!==JSON.stringify(change.after[key])).slice(0,5).map(key=>`<small><b>${esc(labels[key]||key)}:</b> nuvem ${conflictValue(change.before[key],key)} · aparelho ${conflictValue(change.after[key],key)}</small>`).join('');
}
async function openCloudConflictReview(){
  try{
    const review=await window.CompassoCloud.inspectConflict();
    if(!review.differences.length){await window.CompassoCloud.retry();toast('As cópias já estão iguais');return}
    const profileModal=$('.modal');
    if(profileModal?.dataset.dirty==='true'){toast('Salve ou descarte as alterações do perfil antes de revisar os dados.');return}
    if(profileModal)closeModal(true);
    modalShell('Conferir dados',`<div class="conflict-heading"><p class="conflict-intro">Encontramos diferenças. Nada será substituído até você escolher a versão correta de cada registro. Guarde as duas cópias se tiver dúvida.</p><button type="button" class="eye" data-conflict-eye aria-label="Segure para mostrar valores" title="Segure para mostrar valores">◉</button></div><div class="conflict-downloads"><button type="button" data-conflict-export="local">Baixar cópia do aparelho</button><button type="button" data-conflict-export="cloud">Baixar cópia da nuvem</button></div><div class="conflict-list">${review.differences.map((change,index)=>`<fieldset class="conflict-item"><legend>${esc(change.label)}</legend>${conflictDescription(change)}<div class="conflict-choices"><label><input type="radio" name="conflict-${index}" value="cloud" required> Nuvem</label><label><input type="radio" name="conflict-${index}" value="local" required> Aparelho</label></div></fieldset>`).join('')}</div><p class="conflict-foot">Se as escolhas não formarem um cadastro válido, nenhuma cópia será alterada.</p>`);
    const modal=$('.modal');modal.dataset.cloudReview='true';modal.querySelector('.save').textContent='Aplicar escolhas';
    const eye=$('[data-conflict-eye]',modal),show=event=>{event.preventDefault();ui.moneyVisible=true;updateMoneyDisplay()},hide=event=>{event.preventDefault();ui.moneyVisible=false;updateMoneyDisplay()};
    ['pointerdown','touchstart','mousedown'].forEach(type=>eye.addEventListener(type,show,{passive:false}));
    ['pointerup','pointercancel','pointerleave','touchend','mouseup','blur'].forEach(type=>eye.addEventListener(type,hide,{passive:false}));
    $$('[data-conflict-export]',modal).forEach(button=>button.onclick=()=>{const backup=button.dataset.conflictExport==='cloud'?review.remoteBackup:review.localBackup;triggerJsonDownload(backup,`compasso-${button.dataset.conflictExport}-antes-de-revisar.json`)});
    modal.addEventListener('change',event=>{if(event.target.matches('input[type=radio]'))modal.dataset.dirty='false'});
    modal.onsubmit=async event=>{
      event.preventDefault();
      const choices=review.differences.map((_,index)=>modal.querySelector(`input[name="conflict-${index}"]:checked`)?.value||'');
      if(choices.some(choice=>!choice)){showDuplicate('Escolha Nuvem ou Aparelho em cada diferença.');return}
      const button=modal.querySelector('.save');button.disabled=true;
      try{await window.CompassoCloud.resolveConflict(choices);closeModal(true);toast('Dados conferidos e sincronizados');render()}
      catch(error){button.disabled=false;showDuplicate(error?.message||'Não foi possível aplicar as escolhas. Nada foi descartado.')}
    };
  }catch(error){showActionDialog({title:'Não foi possível comparar',message:error?.message||'Confira a conexão e tente novamente.',actions:[{label:'Voltar',tone:'neutral'}]})}
}
function bindCloudPanel(){
  const zone=$('[data-cloud-zone]');if(!zone)return;
  const run=async(action)=>{try{await action()}catch(error){toast(error?.message||'Não foi possível concluir agora.')}};
  $('[data-cloud-sign-in]',zone)?.addEventListener('click',()=>run(async()=>{
    await window.CompassoCloud.signIn();
    toast('Conta Google conectada');
  }));
  $('[data-cloud-retry]',zone)?.addEventListener('click',()=>run(()=>window.CompassoCloud.retry()));
  $('[data-cloud-review]',zone)?.addEventListener('click',openCloudConflictReview);
  $('[data-cloud-sign-out]',zone)?.addEventListener('click',()=>run(async()=>{await window.CompassoCloud.signOut();toast('Conta desconectada')}));
}
async function forceAppRefresh(){
  if(!navigator.onLine){toast('Conecte-se à internet para buscar uma nova versão');return}
  try{
    const stamp=Date.now();
    const probe=await fetch(`index.html?compasso-update=${stamp}`,{cache:'no-store'});if(!probe.ok)throw new Error('offline');
    const registration=await navigator.serviceWorker?.getRegistration?.();
    await registration?.unregister?.();
    if('caches' in window){const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('compasso-static-')).map(key=>caches.delete(key)))}
    sessionStorage.setItem('compasso-refresh-notice',APP_VERSION);
    const modal=$('.modal');if(modal)modal.dataset.committing='true';
    const url=new URL(location.href);url.searchParams.set('compasso-update',String(stamp));location.replace(url.toString());
  }catch(error){toast('Não foi possível buscar a nova versão. Confira sua conexão e tente novamente.')}
}
function confirmAppRefresh(){
  showActionDialog({title:'Buscar a versão mais recente?',message:'O Compasso será fechado e aberto novamente. Seus alunos, pagamentos, fotos e login não serão apagados.',actions:[{label:'Atualizar agora',run:forceAppRefresh},{label:'Voltar',tone:'neutral'}]});
}
function requestAppRefresh(){
  const modal=$('.modal');
  if(modal?.dataset.dirty==='true'){
    showActionDialog({title:'Salvar o perfil antes de atualizar?',message:'Há alterações no nome, escola ou foto que ainda não foram salvas.',actions:[{label:'Salvar e atualizar',run:()=>{modal.requestSubmit();if(!modal.isConnected)confirmAppRefresh()}},{label:'Atualizar sem salvar',tone:'danger',run:confirmAppRefresh}]});return;
  }
  confirmAppRefresh();
}
const openProfileSettingsBeforeCloud=openProfileSettings;
openProfileSettings=function(){
  openProfileSettingsBeforeCloud();
  window.appendAccountControls?.();
  const backup=$('.backup-zone');
  if(!backup)return;
  const updateTarget=$('.erase-zone')||$('.app-version');
  updateTarget?.insertAdjacentHTML('beforebegin',`<section class="update-zone"><div><i>↻</i><span><b>Atualização do aplicativo</b><p>Busque a versão mais recente sem apagar seus dados.</p></span></div><button type="button" data-hard-refresh>Buscar atualização</button></section>`);
  $('[data-hard-refresh]')?.addEventListener('click',requestAppRefresh);
  if(demoMode){backup.insertAdjacentHTML('beforebegin','<section class="demo-profile-note"><b>Modo demonstração</b><p>Backup, importação e nuvem ficam desativados neste espaço. Seus dados reais continuam separados.</p><button type="button" data-exit-demo>Sair da demonstração</button></section>');backup.remove();$('.erase-zone')?.remove();$('[data-exit-demo]')?.addEventListener('click',confirmExitDemoMode);return}
  backup.insertAdjacentHTML('beforebegin',planPanelMarkup());
  bindPlanPanel();
  backup.insertAdjacentHTML('beforebegin','<section class="tutorial-zone"><span><b>Conhecer o Compasso</b><p>Explore um exemplo separado, sem alterar seus cadastros.</p></span><button type="button" data-enter-demo>Ver demonstração</button></section>');
  $('[data-enter-demo]')?.addEventListener('click',()=>{if(closeModal(false,enterDemoMode))enterDemoMode()});
  backup.insertAdjacentHTML('beforebegin',cloudPanelMarkup());
  bindCloudPanel();
};
window.addEventListener('compasso-cloud-state',()=>{
  const zone=$('[data-cloud-zone]');
  if(zone){zone.outerHTML=cloudPanelMarkup();bindCloudPanel()}
  const plan=$('[data-plan-zone]');
  if(plan){plan.outerHTML=planPanelMarkup();bindPlanPanel()}
  handleOnboardingCloudState();
  syncBillingUi();
});
window.addEventListener('compasso-cloud-restore',event=>{
  const {backup,automatic,resolve,reject}=event.detail;
  try{
    validateBackupDocument(backup);
    const previous=structuredClone(data),photo=data.settings?.foto;
    let quarantined=null;
    const cloudUid=window.CompassoCloud?.state.user?.uid;
    const localOwner=localStorage.getItem('compasso-cloud-owner-v1')||localStorage.getItem('compasso-cloud-sync-user');
    if(cloudUid&&localOwner===cloudUid){
      try{
        const raw=JSON.parse(localStorage.getItem(DAMAGED_LOCAL_KEY)||'null');
        if(raw?.schemaVersion===2){schemaV2Engine.validateCanonical(raw);quarantined=schemaV2Engine.hydrate(raw)}
      }catch(error){/* A damaged recovery copy must never prevent the cloud restore. */}
    }
    if(!automatic&&(previous.alunos?.length||previous.livros?.length||previous.repertorio?.length))downloadBackup({prefix:'compasso-backup-antes-restauracao-nuvem',updateTimestamp:false,withTime:true});
    data=schemaV2Engine.hydrate(structuredClone(backup.data));
    if(photo||quarantined?.settings?.foto)data.settings.foto=photo||quarantined.settings.foto;
    const keepPhotos=(next,old,matchName=true)=>{for(const item of next||[]){const match=(old||[]).find(entry=>String(entry.id)===String(item.id))||(matchName?(old||[]).find(entry=>norm(entry.nome)===norm(item.nome)):null);if(match?.foto&&!item.foto)item.foto=match.foto}};
    keepPhotos(data.alunos,previous.alunos);keepPhotos(data.livros,previous.livros);keepPhotos(data.repertorio,previous.repertorio);
    if(quarantined){keepPhotos(data.alunos,quarantined.alunos,false);keepPhotos(data.livros,quarantined.livros,false);keepPhotos(data.repertorio,quarantined.repertorio,false)}
    data.settings.lastCloudRestoreAt=new Date().toISOString();
    data.demoEligible=false;data.demoKurtSeyit=true;
    if(!saveBeforeCloud()){data=previous;throw new Error('Não foi possível salvar a cópia neste aparelho.');}
    ui={...ui,page:'inicio',selectedStudent:null,selectedItem:null,selectedPayment:null,selectedClass:null,search:'',paymentMonth:0,moneyVisible:false,agendaView:'week',agendaMonth:0,showGoners:false};
    closeModal(true);toast('Dados restaurados da nuvem');render();resolve?.();
  }catch(error){reject?.(error);}
});

// Isolated tutorial workspace and first-use onboarding (v1.1.23)
function demoBanner(){return `<div class="demo-banner"><span><b>Modo demonstração</b><small>Explore à vontade. Nada daqui será enviado à nuvem ou misturado aos seus dados.</small></span><button type="button" data-exit-demo>Sair</button></div>`}
function resetWorkspaceUi(){ui={...ui,page:'inicio',selectedStudent:null,selectedItem:null,selectedPayment:null,selectedClass:null,search:'',paymentMonth:0,moneyVisible:false,agendaView:'week',agendaMonth:0,showGoners:false}}
function runtimeFromStored(raw){return schemaV2Engine?schemaV2Engine.hydrate(raw?.schemaVersion===2?raw:schemaV2Engine.fromLegacy(raw||{})):migrate(raw)}
async function enterDemoMode(){
  try{
    const response=await fetch('demo-data.json',{cache:'no-store'});if(!response.ok)throw new Error('Não foi possível abrir a demonstração.');
    const example=await response.json();if(!Array.isArray(example.alunos))throw new Error('A demonstração está danificada.');
    demoMode=true;localStorage.setItem(DEMO_ACTIVE_KEY,'true');sessionStorage.removeItem(ONBOARDING_AUTH_KEY);
    data=runtimeFromStored(example);lastSavedState=structuredClone(data);if(!save())throw new Error('Não foi possível preparar a demonstração.');
    $('.onboarding-back')?.remove();closeModal(true);resetWorkspaceUi();render();toast('Demonstração aberta');
  }catch(error){demoMode=false;localStorage.removeItem(DEMO_ACTIVE_KEY);localStorage.removeItem(DEMO_STORAGE_KEY);const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(OLD_STORAGE_KEY);data=runtimeFromStored(JSON.parse(raw||'null'));lastSavedState=structuredClone(data);toast(error?.message||'Não foi possível abrir a demonstração.');throw error}
}
function exitDemoMode(){
  demoMode=false;localStorage.removeItem(DEMO_ACTIVE_KEY);localStorage.removeItem(DEMO_STORAGE_KEY);
  const raw=localStorage.getItem(STORAGE_KEY)||localStorage.getItem(OLD_STORAGE_KEY);data=runtimeFromStored(JSON.parse(raw||'null'));lastSavedState=structuredClone(data);resetWorkspaceUi();render();
  window.CompassoCloud?.retry?.().catch(()=>{});
  if(localStorage.getItem(ONBOARDING_KEY)==='pending'){openOnboarding();toast('Escolha como deseja começar')}
  else toast('Seus dados reais estão de volta');
}
function confirmExitDemoMode(){showActionDialog({title:'Sair da demonstração?',message:'As alterações feitas no exemplo serão descartadas. Seus dados reais permanecem intactos.',actions:[{label:'Sair da demonstração',run:exitDemoMode},{label:'Continuar explorando',tone:'neutral'}]})}
let onboardingCloudBusy=false;
function onboardingCloudMessage(title,message,action=''){
  const area=$('[data-onboarding-cloud-state]');if(!area)return;
  area.hidden=false;area.innerHTML=`<b>${esc(title)}</b><small>${esc(message)}</small>${action}`;
}
function completeCloudOnboarding(message){
  localStorage.setItem(ONBOARDING_KEY,'true');sessionStorage.removeItem(ONBOARDING_AUTH_KEY);onboardingCloudBusy=false;
  $('.onboarding-back')?.remove();resetWorkspaceUi();render();toast(message);
}
async function waitForCompassoCloud(){
  for(let attempt=0;attempt<50;attempt++){if(window.CompassoCloud)return window.CompassoCloud;await new Promise(resolve=>setTimeout(resolve,100))}
  throw new Error('O acesso ao Google ainda não ficou disponível. Verifique sua conexão e tente novamente.');
}
function bindOnboardingCloudAction(selector,action){
  const button=$(selector);if(!button)return;
  button.onclick=async()=>{button.disabled=true;try{await action()}catch(error){onboardingCloudBusy=false;onboardingCloudMessage('Não foi possível continuar',error?.message||'Confira sua conexão e tente novamente.',`<button type="button" data-onboarding-retry>Tentar novamente</button>`);bindOnboardingCloudAction('[data-onboarding-retry]',()=>window.CompassoCloud?.retry?.())}finally{if(button.isConnected)button.disabled=false}};
}
function handleOnboardingCloudState(){
  if(localStorage.getItem(ONBOARDING_KEY)!=='pending'||sessionStorage.getItem(ONBOARDING_AUTH_KEY)!=='true'||!$('.onboarding-back'))return;
  const cloud=window.CompassoCloud?.state;if(!cloud||!cloud.ready){onboardingCloudMessage('Preparando o acesso…','Aguarde só um instante.');return}
  if(!cloud.user){onboardingCloudMessage('Entre com sua conta Google','Uma janela segura do Google será aberta.');return}
  const account=cloud.user.displayName||cloud.user.email||'sua conta Google';
  if(cloud.checkState==='checking'){onboardingCloudMessage('Procurando seus dados…',account);return}
  if(cloud.checkState==='error'){
    onboardingCloudMessage('Não foi possível consultar a nuvem',cloud.status||'Confira sua conexão e tente novamente.',`<button type="button" data-onboarding-retry>Tentar novamente</button>`);
    bindOnboardingCloudAction('[data-onboarding-retry]',()=>window.CompassoCloud.retry());return;
  }
  if(cloud.checkState==='conflict'){
    completeCloudOnboarding('Conta conectada · confira a sincronização em Dados do professor');return;
  }
  if(cloud.syncEnabled){
    completeCloudOnboarding(cloud.checkState==='pending'?'Conta conectada · seus dados serão sincronizados':'Dados conectados à sua conta Google');return;
  }
}
async function startOnboardingGoogle(button){
  sessionStorage.setItem(ONBOARDING_AUTH_KEY,'true');button.disabled=true;onboardingCloudMessage('Abrindo o Google…','Escolha a conta que protegerá seus dados.');
  try{
    const cloud=await waitForCompassoCloud();
    if(cloud.state.user)handleOnboardingCloudState();else await cloud.signIn();
    handleOnboardingCloudState();
  }catch(error){
    sessionStorage.removeItem(ONBOARDING_AUTH_KEY);onboardingCloudBusy=false;button.disabled=false;
    onboardingCloudMessage(error?.code==='auth/popup-closed-by-user'?'Entrada cancelada':'Não foi possível entrar',error?.code==='auth/popup-closed-by-user'?'Você pode tentar novamente ou explorar a demonstração.':error?.message||'Confira sua conexão e tente novamente.');
  }
}
function openOnboarding(){
  if(document.querySelector('.onboarding-back'))return;
  document.body.insertAdjacentHTML('beforeend',`<div class="onboarding-back"><section class="onboarding-card" role="dialog" aria-modal="true" aria-labelledby="onboarding-title"><div class="onboarding-mark">C</div><small>COMPASSO</small><h2 id="onboarding-title">Seu estúdio começa aqui</h2><p>Entre com o Google para salvar seus dados ou conheça o aplicativo com um exemplo separado.</p><div class="onboarding-actions"><button type="button" class="onboarding-primary" data-onboarding-cloud><i>G</i><span><b>Continuar com Google</b><small>Crie ou recupere seu espaço sincronizado</small></span></button><button type="button" data-onboarding-demo><i>♫</i><span><b>Explorar demonstração</b><small>Teste à vontade sem misturar dados</small></span></button></div><div class="onboarding-cloud-state" data-onboarding-cloud-state hidden></div></section></div>`);
  $('[data-onboarding-cloud]').onclick=event=>startOnboardingGoogle(event.currentTarget);
  $('[data-onboarding-demo]').onclick=event=>{event.currentTarget.disabled=true;event.currentTarget.querySelector('small').textContent='Preparando exemplo…';enterDemoMode().catch(()=>{if(event.currentTarget?.isConnected){event.currentTarget.disabled=false;event.currentTarget.querySelector('small').textContent='Conheça o Compasso sem misturar dados'}})};
  if(sessionStorage.getItem(ONBOARDING_AUTH_KEY)==='true')handleOnboardingCloudState();
}
const readOnlyExportOriginal=new WeakMap();
function syncBillingUi(){
  const content=$('.content');if(!content)return;
  $('.billing-notice',content)?.remove();
  const locked=billingReadOnly();
  $$('[data-student-note],[data-item-note],[data-class-note],[data-payment-note]',content).forEach(field=>field.readOnly=locked);
  if(!locked){const exportButton=$('#export-backup');if(exportButton&&readOnlyExportOriginal.has(exportButton)){exportButton.onclick=readOnlyExportOriginal.get(exportButton);readOnlyExportOriginal.delete(exportButton)}return}
  content.insertAdjacentHTML('afterbegin',`<section class="billing-notice" role="status"><span><b>Plano Pro encerrado</b><small>Seus dados continuam disponíveis. Renove o Pro ou arquive alunos até restarem 5 ativos para voltar ao plano gratuito.</small></span><button type="button" data-billing-options>Ver opções</button></section>`);
  $('[data-billing-options]',content).onclick=openProPlans;
  bindReadOnlyExport();
}
function bindReadOnlyExport(){
  const button=$('#export-backup');if(!button)return;
  if(!readOnlyExportOriginal.has(button))readOnlyExportOriginal.set(button,button.onclick);
  button.onclick=()=>{const result=downloadBackup({updateTimestamp:false});$('#backup-status').textContent=`Backup exportado: ${formatBackupDate(result.document.exportedAt)}`;toast(`Backup exportado · ${formatFileSize(result.size)}`)};
}
const renderBeforeBilling=render;
render=function(){renderBeforeBilling();syncBillingUi()};
document.addEventListener('click',event=>{
  if(!billingReadOnly())return;
  const target=event.target.closest('button');if(!target)return;
  if(target.matches('[data-stop-student]')&&data.alunos.some(student=>String(student.id)===target.dataset.stopStudent&&student.ativo!==false))return;
  const modal=target.closest('.modal');
  const safeModalButton=target.matches('.modal-close,.archive-cancel,#export-backup,[data-refresh-access],[data-pro-options],[data-cloud-sign-in],[data-cloud-retry],[data-cloud-review],[data-cloud-sign-out],[data-hard-refresh],[data-enter-demo]')||modal?.classList.contains('archive-modal')||modal?.dataset.proPlans==='true'||modal?.dataset.cloudReview==='true';
  const blocked=target.matches('[data-modal],[data-edit-student],[data-edit-item],[data-assign-book],[data-assign-music],[data-book-status],[data-edit-book-link],[data-edit-music-link],[data-stage-student],[data-remove-music],[data-pay],[data-cancel-payment],[data-class-status],[data-reschedule],[data-stop-student]')||modal&&!safeModalButton;
  if(!blocked)return;
  event.preventDefault();event.stopImmediatePropagation();
  showActionDialog({title:'Edição pausada',message:'O plano Pro terminou e há mais de 5 alunos ativos. Seus dados permanecem disponíveis. Você pode arquivar alunos até ficar com 5 ou renovar o Pro.',actions:[{label:'Ver opções Pro',run:openProPlans},{label:'Voltar',tone:'neutral'}]});
},true);
document.addEventListener('submit',event=>{
  if(!billingReadOnly()||event.target?.dataset?.proPlans==='true'||event.target?.classList?.contains('archive-modal'))return;
  event.preventDefault();event.stopImmediatePropagation();
  showActionDialog({title:'Edição pausada',message:'O plano Pro terminou. Arquive alunos até ficar com 5 ativos ou renove para salvar outras alterações.',actions:[{label:'Entendi',tone:'neutral'}]});
},true);
const openProfileSettingsBeforeBilling=openProfileSettings;
openProfileSettings=function(){
  openProfileSettingsBeforeBilling();
  if(!billingReadOnly())return;
  bindReadOnlyExport();
};
if(localStorage.getItem(ONBOARDING_KEY)==='pending'&&!demoMode)setTimeout(openOnboarding,0);
if(typeof sessionStorage!=='undefined'&&sessionStorage.getItem('compasso-refresh-notice')){sessionStorage.removeItem('compasso-refresh-notice');const url=new URL(location.href);url.searchParams.delete('compasso-update');history.replaceState(null,'',`${url.pathname}${url.search}${url.hash}`);setTimeout(()=>toast(`Compasso ${APP_VERSION} carregado`),250)}
