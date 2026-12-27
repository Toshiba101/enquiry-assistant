/* Enquiry Assistant.
   Live mode:  server.py reads a website, builds a profile, and an AI model runs the chat.
   Demo mode:  no server or key needed; a scripted chat runs on the fictional businesses in samples.js.
   Both modes fill the same state object, so the team view is identical. */
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=u=>/^https?:\/\//i.test(u||"")?u:"";
const URGENT=/urgent|asap|\btoday\b|tomorrow|deadline|court|police|emergency|immediately|عاجل|طارئ|اليوم|غداً|محكم/i;
const ARABIC=/[\u0600-\u06FF]/;

let live=false, P=null, isLive=false, st=null, busy=false, run=0;

async function api(path,body){
  const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error||"Something went wrong. Please try again.");
  return d;
}

/* ---------- setup ---------- */
function useProfile(p,fromSite){
  P=p; isLive=!!fromSite;
  document.querySelectorAll("[data-sample]").forEach(b=>b.classList.toggle("on",!fromSite&&SAMPLES[+b.dataset.sample]===p));
  const src=u=>safeUrl(u)?` <a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><small>source</small></a>`:"";
  $("learned").innerHTML=`<div class="facts">
    <div><h2>${esc(p.name)} · ${esc(p.industry)}</h2><p style="margin:0">${esc(p.about)}</p><h2>Services</h2><ul>${p.services.map(s=>`<li>${esc(s.name)}${src(s.source_url)}</li>`).join("")}</ul></div>
    <div><h2>Facts it can share</h2><ul>${p.facts.map(f=>`<li><b>${esc(f.topic)}:</b> ${esc(f.text)}${src(f.source_url)}</li>`).join("")||"<li>None found</li>"}</ul>
    ${(p.not_found||[]).length?`<div class="gap">Not found on the website: ${esc(p.not_found.join(", "))}. The assistant will pass these questions to the team.</div>`:""}
    ${fromSite?`<p class="note">Read ${p.pages.length} page${p.pages.length>1?"s":""}. Client questions and checklists are suggested by AI; review them before real use.</p>`:""}</div></div>`;
  $("mode").textContent=isLive?"AI chat, using only facts from the website.":"Scripted demo on a fictional business.";
  const nums=[15,11,8,5,4,2,1];
  $("bars").innerHTML=p.services.slice(0,7).map((s,i)=>`<div class="bar-r"><span>${esc(s.name)}</span><div class="bar-t"><div class="bar-f" style="width:${Math.round(nums[i]/15*100)}%"></div></div><span class="num">${nums[i]}</span></div>`).join("");
  start();
}
$("samples").insertAdjacentHTML("beforeend",SAMPLES.map((s,i)=>`<button type="button" class="chip" data-sample="${i}">${esc(s.industry)}</button>`).join(""));
$("samples").addEventListener("click",e=>{const b=e.target.closest("[data-sample]");if(b&&!busy){$("setupMsg").innerHTML="";useProfile(SAMPLES[+b.dataset.sample],false);}});
$("siteForm").addEventListener("submit",async e=>{
  e.preventDefault(); const url=$("site").value.trim(); if(!url||busy) return;
  if(!live){$("setupMsg").innerHTML='<div class="gap">Reading a real website needs the server and an API key (see the README). Meanwhile, try one of the fictional businesses.</div>';return;}
  busy=true;$("build").disabled=true;$("setupMsg").innerHTML='<p class="note">Reading the website and learning the services. This can take up to a minute…</p>';
  try{const p=await api("api/profile",{url});$("setupMsg").innerHTML="";useProfile(p,true);}
  catch(err){$("setupMsg").innerHTML=`<div class="err">${esc(err.message)}</div>`;}
  finally{busy=false;$("build").disabled=false;}
});

/* ---------- chat ---------- */
const TX={
 en:{hi:p=>`Hello, welcome to ${p.name}. What can we help you with? Pick a service or type your question.`,which:"Which of these best fits your enquiry?",name:"Thank you. May I have your name?",
  contact:n=>`Thanks, ${n}. What's the best email or phone number to reach you?`,bad:"Could you share an email address or a phone number, so the team can reach you?",
  done:(n,r,u)=>`Thank you, ${n}. ${u?"I've marked this as urgent for the team.":"The team will contact you to arrange the next step."} Your reference is ${r}.`,again:"Your enquiry is with the team. Press Start over for a new one.",ph:"Type a message…"},
 ar:{hi:p=>`مرحباً بك في ${p.name_ar||p.name}. كيف يمكننا مساعدتك؟ اختر خدمة أو اكتب سؤالك.`,which:"أيٌّ من هذه الخدمات يناسب طلبك؟",name:"شكراً لك. هل يمكنني معرفة اسمك؟",
  contact:n=>`شكراً ${n}. ما أفضل بريد إلكتروني أو رقم هاتف للتواصل معك؟`,bad:"هل يمكنك مشاركة بريد إلكتروني أو رقم هاتف حتى يتواصل معك الفريق؟",
  done:(n,r,u)=>`شكراً ${n}. ${u?"صنّفنا طلبك كطلب عاجل.":"سيتواصل معك الفريق لترتيب الخطوة التالية."} رقم طلبك \u2066${r}\u2069.`,again:"طلبك لدى الفريق الآن. اضغط Start over لطلب جديد.",ph:"اكتب رسالتك…"}
};
const T=()=>TX[st.lang];
const ar=()=>st.lang==="ar";
const svcName=s=>ar()?(s.name_ar||s.name):s.name;
function add(html){$("chat").insertAdjacentHTML("beforeend",html);$("chat").scrollTop=$("chat").scrollHeight;return $("chat").lastElementChild;}
function bot(t){add(`<div class="m bot" dir="auto">${esc(t)}</div>`);st.log.push({role:"assistant",content:t});}
function chips(){add(`<div class="chips" dir="${ar()?"rtl":"ltr"}">${P.services.map((s,i)=>`<button type="button" class="chip" data-s="${i}">${esc(svcName(s))}</button>`).join("")}</div>`);}
function setLang(l){st.lang=l;document.querySelectorAll(".lang button").forEach(b=>b.classList.toggle("on",b.dataset.l===l));$("in").placeholder=T().ph;}
function start(){
  const lang=st?st.lang:"en"; run++;
  st={lang,log:[],phase:"svc",step:0,service:null,urgent:false,name:"",contact:"",details:[],summary:"",draft:"",done:false,files:[],ref:"ENQ-"+(1000+Math.floor(Math.random()*9000))};
  setLang(lang);$("chat").innerHTML="";bot(T().hi(P));chips();render();
}

/* scripted demo */
function pick(s){st.service=s;st.phase="q";if(s.urgent)st.urgent=true;add(`<span class="match" dir="auto">→ ${esc(svcName(s))}</span>`);bot((ar()?s.questions_ar:s.questions)[0]);render();}
const FAQ=[["Fees",/price|cost|\bfees?\b|how much|سعر|تكلف|رسوم|بكم/i],["Timelines",/how long|كم يستغرق|المدة/i],["Hours",/\bhours\b|\bopen\b|ساعات العمل|الدوام|مفتوح/i],["Location",/where are|address|location|العنوان|أين|وين/i]];
function fact(t){for(const [topic,re] of FAQ){const f=re.test(t)&&P.facts.find(x=>x.topic===topic);if(f)return ar()?P.facts_ar[topic]:f.text;}return "";}
function scripted(t){
  if(st.done) return bot(T().again);
  if(URGENT.test(t)) st.urgent=true;
  const f=fact(t);
  if(st.phase==="svc"){
    const s=P.services.find(x=>new RegExp(x.words,"i").test(t));
    if(f) bot(f);
    if(s) return pick(s);
    bot(T().which); return chips();
  }
  const s=st.service, qs=ar()?s.questions_ar:s.questions;
  if(f&&/[?؟]\s*$/.test(t)) return bot(f+" "+(st.phase==="q"?qs[st.step]:st.phase==="name"?T().name:T().bad));
  if(st.phase==="q"){
    st.details.push({label:s.labels[st.step],value:t}); st.step++;
    if(st.step<qs.length) bot(qs[st.step]); else {st.phase="name";bot(T().name);}
  } else if(st.phase==="name"){
    st.name=t.replace(/^(my name is|i am|i'm|this is|اسمي|أنا|انا)\s+/i,"").trim(); st.phase="contact"; bot(T().contact(st.name.split(" ")[0]));
  } else {
    const digits=t.replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[\s()-]/g,"");
    if(!/\S+@\S+\.\S+|\d{7,}/.test(digits)) return bot(T().bad);
    st.contact=t; st.done=true; const n=st.name.split(" ")[0];
    st.summary=`${s.name} enquiry: ${st.details[0].value}`;
    st.draft=ar()?`مرحباً ${n}،\n\nشكراً لتواصلك مع ${P.name_ar}. استلمنا طلبك بخصوص ${s.name_ar}، ويسعدنا مساعدتك.\n\nهل يمكنك مشاركة موعدين يناسبانك لمكالمة قصيرة؟\n\nمع أطيب التحيات،\n[الاسم]، ${P.name_ar}`
      :`Hi ${n},\n\nThank you for contacting ${P.name}. We have your ${s.name.toLowerCase()} enquiry and would be glad to help.\n\nCould you share two times that suit you for a short call?\n\nKind regards,\n[Name], ${P.name}`;
    bot(T().done(n,st.ref,st.urgent));
  }
  render();
}

/* live AI chat */
async function aiTurn(){
  busy=true;$("send").disabled=true; const mine=run, wait=add('<div class="m bot typing">…</div>');
  try{
    const d=await api("api/chat",{profile_id:P.id,messages:st.log,files:st.files});
    if(mine!==run) return;
    wait.remove(); bot(d.reply);
    st.service=P.services.find(s=>s.name===d.service)||st.service;
    Object.assign(st,{urgent:d.urgency==="High",name:d.contact_name,contact:d.contact_details,details:d.details,summary:d.summary,draft:d.reply_draft,done:d.complete});
    render();
  }catch(err){ if(mine===run){wait.remove();st.log.pop();add(`<div class="err">${esc(err.message)}</div>`);} }
  finally{busy=false;$("send").disabled=false;}
}
function say(t){
  if(busy) return false;
  if(!ar()&&ARABIC.test(t)) setLang("ar");
  add(`<div class="m me" dir="auto">${esc(t)}</div>`); st.log.push({role:"user",content:t});
  if(isLive) aiTurn(); else scripted(t);
  return true;
}
function send(){const t=$("in").value.trim();if(t&&say(t))$("in").value="";}
$("send").addEventListener("click",send);
$("in").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();send();}});
$("chat").addEventListener("click",e=>{const b=e.target.closest("[data-s]");if(!b||busy||st.service)return;const s=P.services[+b.dataset.s];
  if(isLive) return say(svcName(s));
  add(`<div class="m me" dir="auto">${esc(svcName(s))}</div>`);st.log.push({role:"user",content:svcName(s)});pick(s);});
$("reset").addEventListener("click",()=>{if(!busy)start();});
document.querySelectorAll(".lang button").forEach(b=>b.addEventListener("click",()=>{if(busy)return;st.lang=b.dataset.l;start();}));
$("att").addEventListener("click",()=>$("file").click());
$("file").addEventListener("change",()=>{for(const f of $("file").files){st.files.push(f.name);add(`<div class="m me file" dir="auto">📎 ${esc(f.name)}</div>`);}$("file").value="";render();});

/* ---------- what the team receives ---------- */
function followUp(){const d=new Date();d.setDate(d.getDate()+(st.urgent?0:2));return st.urgent?"Call today":"Follow up by "+d.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"});}
function render(){
  const s=st.service;
  if(!s&&!st.details.length){$("res").innerHTML=`<h2>What the team receives</h2><p class="idle">Waiting for the client. The record fills in with every answer.</p><div class="tags"><span class="tag wait">Service</span><span class="tag wait">Urgency</span><span class="tag wait">Follow-up</span></div>`;return;}
  const rows=[["Contact",st.name],["Email or phone",st.contact],...st.details.map(d=>[d.label,d.value]),["Service",s?s.name:""],["Documents",st.files.join(", ")],["Language",ar()?"Arabic":"English"],["Reference",st.ref],["Stage",st.done?"Ready for the team":"Qualifying"]];
  $("res").innerHTML=`<h2>What the team receives</h2>
  <div class="tags">${s?`<span class="tag">${esc(s.name)}</span>`:""}<span class="tag ${st.urgent?"high":"med"}">${st.urgent?"High":"Normal"} urgency</span></div>
  ${st.summary?`<p style="margin:0" dir="auto">${esc(st.summary)}</p>`:""}
  <div class="g2"><div><h2>CRM record</h2><table>${rows.map(([k,v])=>`<tr><td>${esc(k)}</td>${v?`<td dir="auto">${esc(v)}</td>`:'<td class="empty">waiting…</td>'}</tr>`).join("")}</table></div>
  <div><h2>Document checklist</h2><ul>${(s?s.checklist:[]).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div></div>
  ${st.done?`<h2>Reply draft</h2><pre dir="auto">${esc(st.draft)}</pre><div class="approve">Waiting for approval. Nothing is sent until a person checks it.</div><div class="remind">${esc(followUp())}</div>`:'<p class="idle">The reply draft appears once the client shares their contact details.</p>'}`;
}

document.querySelectorAll(".vt").forEach(b=>b.addEventListener("click",()=>{["chat","manager","connect"].forEach(v=>$("v-"+v).hidden=v!==b.dataset.v);document.querySelectorAll(".vt").forEach(x=>{x.classList.toggle("on",x===b);x.setAttribute("aria-selected",x===b);});}));

useProfile(SAMPLES[0],false);
if(location.protocol.startsWith("http")) fetch("api/status").then(r=>r.ok?r.json():{}).then(d=>{live=!!d.live;}).catch(()=>{});
