/* Japan PhD Funding Hub
 * Browser-only frontend. Supabase anon/publishable key is public by design.
 * Database protection is enforced by PostgreSQL Row Level Security (RLS).
 */
(() => {
  const $ = (s) => document.querySelector(s);
  const config = window.APP_CONFIG || {};
  const validConfig = config.SUPABASE_URL && !config.SUPABASE_URL.includes("YOUR-PROJECT")
    && config.SUPABASE_ANON_KEY && !config.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
  let client = null;
  let currentUser = null;
  let items = [];
  let tasks = [];
  let deadlines = [];
  let discoveries = [];
  let toastTimer;

  const esc = (v="") => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtDate = (d) => d ? new Date(d + "T00:00:00").toLocaleDateString("zh-CN") : "未设置";
  const statusClass = (s="") => s.includes("开放") ? "green" : s.includes("截止") || s.includes("排除") ? "red" : s.includes("待公布") ? "blue" : "amber";
  const toast = (msg) => {
    const el=$("#toast"); el.textContent=msg; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),3000);
  };
  const show = (id) => { $("#loading").classList.add("hidden"); $("#auth-view").classList.add("hidden"); $("#app-view").classList.add("hidden"); $(id).classList.remove("hidden"); };
  const showAuthMessage = (msg) => { $("#auth-message").textContent=msg; };

  if (!validConfig || !window.supabase) {
    show("#auth-view");
    showAuthMessage("尚未配置Supabase。请先按README创建项目、执行数据库脚本并填写config.js。");
    $("#login-form").addEventListener("submit", e => {e.preventDefault();showAuthMessage("请先完成Supabase配置。");});
    return;
  }

  client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    auth: { persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
  });

  async function loadData() {
    const [a,b,c,d] = await Promise.all([
      client.from("funding_items").select("*").eq("is_archived",false).order("created_at",{ascending:false}),
      client.from("application_tasks").select("*").order("created_at",{ascending:false}),
      client.from("deadline_items").select("*").order("deadline_date",{ascending:true}),
      client.from("discovered_notices").select("*").order("discovered_at",{ascending:false})
    ]);
    if (a.error || b.error || c.error || d.error) {
      console.error(a.error||b.error||c.error||d.error);
      toast("读取数据库失败，请检查SQL及RLS设置。");
      return;
    }
    items=a.data||[]; tasks=b.data||[]; deadlines=c.data||[]; discoveries=d.data||[];
    renderAll();
  }

  function renderAll() {
    $("#metric-living").textContent=items.filter(x=>x.category==="生活费奖学金").length;
    $("#metric-research").textContent=items.filter(x=>["科研经费","会议差旅","海外访学","RA/TA"].includes(x.category)).length;
    const today=new Date(); today.setHours(0,0,0,0);
    const after=new Date(today); after.setDate(after.getDate()+14);
    $("#metric-deadlines").textContent=deadlines.filter(x=>{const d=new Date(x.deadline_date+"T00:00:00");return d>=today&&d<=after&&x.status!=="已完成";}).length;
    $("#metric-review").textContent=items.filter(x=>["待确认","待公布"].includes(x.status)).length;
    renderRecent(); renderDeadlines(); renderFunding(); renderTasks(); renderReview(); renderHistory();
  }

  function renderRecent() {
    const arr=items.slice(0,6);
    $("#recent-items").classList.toggle("empty-state",!arr.length);
    $("#recent-items").innerHTML=arr.length?arr.map(x=>`<div class="entry"><div><strong>${esc(x.title)}</strong><p>${esc(x.category)} · ${esc(x.application_route||"申请方式待确认")}</p><span class="status-pill ${statusClass(x.status)}">${esc(x.status)}</span></div><div class="entry-right"><b>${esc(x.amount_text||"金额待确认")}</b><p class="tiny">${x.last_verified?"核查："+fmtDate(x.last_verified):"未记录核查日期"}</p></div></div>`).join(""):"数据库尚无项目。进入“全部资助项目”添加或导入数据。";
  }

  function renderDeadlines() {
    const arr=deadlines.filter(x=>x.status!=="已完成").slice(0,8);
    $("#upcoming-deadlines").classList.toggle("empty-state",!arr.length);
    $("#upcoming-deadlines").innerHTML=arr.length?arr.map(x=>`<div class="deadline-row"><div class="date-box"><small>${esc(x.deadline_date.slice(5,7))}月</small><b>${esc(x.deadline_date.slice(8,10))}</b></div><div><strong>${esc(x.title)}</strong><p>${esc(x.deadline_kind)} · ${esc(x.deadline_time||"时间未注明")} ${esc(x.timezone||"JST")}</p></div><span class="status-pill ${statusClass(x.status)}">${esc(x.status)}</span></div>`).join(""):"暂无截止日期记录。";
    $("#deadline-table").innerHTML=arr.length?`<table><thead><tr><th>项目</th><th>日期</th><th>时间及时区</th><th>类型</th><th>状态</th><th>来源</th></tr></thead><tbody>${deadlines.map(x=>`<tr><td><strong>${esc(x.title)}</strong></td><td>${fmtDate(x.deadline_date)}</td><td>${esc(x.deadline_time||"未注明")} ${esc(x.timezone||"JST")}</td><td>${esc(x.deadline_kind)}</td><td><span class="status-pill ${statusClass(x.status)}">${esc(x.status)}</span></td><td>${x.source_url?`<a href="${esc(x.source_url)}" target="_blank" rel="noopener">官方来源 ↗</a>`:"未提供"}</td></tr>`).join("")}</tbody></table>`:"<div class='empty-state'>暂无截止日期记录。</div>";
  }

  function renderFunding() {
    const q=($("#funding-search")?.value||"").toLowerCase();
    const cat=$("#funding-category")?.value||"";
    const st=$("#funding-status")?.value||"";
    const arr=items.filter(x=>(!cat||x.category===cat)&&(!st||x.status===st)&&(`${x.title} ${x.eligibility||""} ${x.notes||""}`).toLowerCase().includes(q));
    $("#funding-table").innerHTML=arr.length?`<table><thead><tr><th>项目</th><th>类别</th><th>金额</th><th>申请方式</th><th>截止日期</th><th>状态</th><th>官方来源</th><th>操作</th></tr></thead><tbody>${arr.map(x=>`<tr><td><strong>${esc(x.title)}</strong><small>${esc(x.eligibility||"资格待补充")}</small></td><td>${esc(x.category)}</td><td>${esc(x.amount_text||"待确认")}</td><td>${esc(x.application_route||"待确认")}</td><td>外部：${fmtDate(x.deadline_external)}<small>校内：${fmtDate(x.deadline_internal)}</small></td><td><span class="status-pill ${statusClass(x.status)}">${esc(x.status)}</span></td><td>${x.source_url?`<a href="${esc(x.source_url)}" target="_blank" rel="noopener">官方链接 ↗</a>`:"未提供"}</td><td><button class="btn" data-archive="${x.id}">归档</button></td></tr>`).join("")}</tbody></table>`:"<div class='empty-state'>没有匹配项目。可添加项目或导入JSON数据。</div>";
  }

  function renderTasks() {
    $("#task-list").classList.toggle("empty-state",!tasks.length);
    $("#task-list").innerHTML=tasks.length?tasks.map(t=>`<div class="task-row"><input type="checkbox" data-task="${t.id}" ${t.status==="已完成"?"checked":""}><div><strong>${esc(t.title)}</strong><small>截止：${fmtDate(t.due_date)} · ${esc(t.status)}</small></div></div>`).join(""):"暂无任务。";
  }

  function renderReview() {
    const pending=discoveries.filter(x=>x.review_status==="待审核");
    const others=discoveries.filter(x=>x.review_status!=="待审核");
    $("#pending-count").textContent=`待审核 ${pending.length}`;
    const rows=[...pending,...others];
    $("#review-list").classList.toggle("empty-state",!rows.length);
    $("#review-list").innerHTML=rows.length?rows.map(x=>`<div class="entry"><div style="min-width:0"><strong>${esc(x.title)}</strong><p>${esc(x.source_domain||"")} · ${esc(x.language||"")} · 发现于 ${fmtDate((x.discovered_at||"").slice(0,10))}</p><p>${esc(x.snippet||"")}</p><p class="tiny">检索词：${esc(x.search_query||"")}</p><a href="${esc(x.source_url)}" target="_blank" rel="noopener">打开原始网页 ↗</a></div><div class="entry-right"><span class="status-pill ${x.review_status==="已发布"?"green":x.review_status==="已排除"?"red":x.review_status==="已核实"?"blue":"amber"}">${esc(x.review_status)}</span><div style="display:grid;gap:6px;margin-top:9px">${x.review_status==="待审核"?`<button class="btn" data-review-verify="${x.id}">标记已核实</button><button class="btn primary" data-review-publish="${x.id}">核实并发布</button><button class="btn" data-review-reject="${x.id}">排除</button>`:""}</div></div></div>`).join(""):"尚无待审核公告。每日自动工作流运行后，候选公告将显示在这里。";
  }

  async function reviewNotice(id,status) {
    const notice=discoveries.find(x=>x.id===id); if(!notice)return;
    if(status==="已发布"){
      const {error:insertError}=await client.from("funding_items").insert({
        title:notice.title,
        category:"科研经费",
        funding_type:"待人工分类",
        amount_text:"待核实",
        status:"待确认",
        application_route:"待确认",
        eligibility:"待人工核实；不得仅依据搜索摘要判断资格。",
        source_url:notice.source_url,
        official_reference:notice.source_domain||null,
        last_verified:null,
        notes:`自动发现候选。原始摘要：${notice.snippet||""}\n检索词：${notice.search_query||""}\n请补充公告年度、金额、资格、并给及校内/外部截止。`
      });
      if(insertError){toast("发布失败："+insertError.message);return;}
    }
    const {error}=await client.from("discovered_notices").update({review_status:status}).eq("id",id);
    if(error){toast(error.message);return;}
    await addChange(null,status==="已发布"?"公告发布":status,`${status}：${notice.title}`,notice.source_url);
    await loadData();
    toast(status==="已发布"?"已加入正式资助数据库，状态仍为待确认。":`已更新为${status}。`);
  }

  async function renderHistory() {
    const {data,error}=await client.from("change_log").select("*").order("change_date",{ascending:false}).limit(30);
    if(error){$("#history-list").textContent="尚无更新记录。";return;}
    $("#history-list").classList.toggle("empty-state",!data?.length);
    $("#history-list").innerHTML=data?.length?data.map(x=>`<div class="entry"><div><strong>${esc(x.summary)}</strong><p>${fmtDate(x.change_date)} · ${esc(x.change_type)}</p>${x.source_url?`<a href="${esc(x.source_url)}" target="_blank" rel="noopener">官方来源 ↗</a>`:""}</div></div>`).join(""):"尚无更新记录。";
  }

  async function addChange(itemId,type,summary,url) {
    const {error}=await client.from("change_log").insert({funding_item_id:itemId,change_type:type,summary,source_url:url||null});
    if(error) console.warn("change log",error.message);
  }

  $("#login-form").addEventListener("submit",async e=>{
    e.preventDefault(); showAuthMessage("正在登录…");
    const {error}=await client.auth.signInWithPassword({email:$("#email").value.trim(),password:$("#password").value});
    showAuthMessage(error?error.message:"登录成功，正在加载…");
  });
  $("#forgot-password").addEventListener("click",async()=>{
    const email=$("#email").value.trim(); if(!email){showAuthMessage("请先填写邮箱地址。");return;}
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
    showAuthMessage(error?error.message:"已发送密码重置邮件，请检查邮箱。");
  });
  $("#sign-out").addEventListener("click",async()=>{await client.auth.signOut();});
  client.auth.onAuthStateChange(async(event,session)=>{
    if(session?.user){currentUser=session.user;$("#user-email").textContent=session.user.email||"";show("#app-view");await loadData();}
    else{currentUser=null;show("#auth-view");}
  });

  $("#main-nav").addEventListener("click",e=>{
    const b=e.target.closest("[data-page]");if(!b)return;
    document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x===b));
    document.querySelectorAll(".page").forEach(x=>x.classList.toggle("active",x.id==="page-"+b.dataset.page));
    const names={dashboard:"每日情报总览",funding:"全部资助项目",deadlines:"申请截止日历",jsps:"JSPS DC1 / DC2",tateisi:"立石财团专项",tasks:"申请准备清单",review:"公告审核",history:"日报与变更记录"};
    $("#page-title").textContent=names[b.dataset.page]||"工作台";
  });
  document.addEventListener("click",e=>{
    const go=e.target.closest("[data-go]");if(go){document.querySelector(`[data-page="${go.dataset.go}"]`)?.click();}
    const close=e.target.closest("[data-close]");if(close)$("#"+close.dataset.close).close();
    const arc=e.target.closest("[data-archive]");if(arc)archiveItem(arc.dataset.archive);
    const verify=e.target.closest("[data-review-verify]");if(verify)reviewNotice(verify.dataset.reviewVerify,"已核实");
    const publish=e.target.closest("[data-review-publish]");if(publish)reviewNotice(publish.dataset.reviewPublish,"已发布");
    const reject=e.target.closest("[data-review-reject]");if(reject)reviewNotice(reject.dataset.reviewReject,"已排除");
  });
  $("#quick-add").addEventListener("click",()=>$("#item-dialog").showModal());
  $("#add-item").addEventListener("click",()=>$("#item-dialog").showModal());
  $("#add-task").addEventListener("click",()=>$("#task-dialog").showModal());
  $("#funding-search").addEventListener("input",renderFunding);
  $("#funding-category").addEventListener("change",renderFunding);
  $("#funding-status").addEventListener("change",renderFunding);

  $("#item-form").addEventListener("submit",async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);const obj=Object.fromEntries(f.entries());
    ["deadline_external","deadline_internal","last_verified"].forEach(k=>{if(!obj[k])obj[k]=null;});
    const {data,error}=await client.from("funding_items").insert(obj).select().single();
    if(error){toast(error.message);return;}
    await addChange(data.id,"新增","新增资助项目："+data.title,data.source_url);
    $("#item-dialog").close();e.currentTarget.reset();await loadData();toast("项目已保存到私人数据库。");
  });
  $("#task-form").addEventListener("submit",async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    const {error}=await client.from("application_tasks").insert({title:f.get("title"),due_date:f.get("due_date")||null,notes:f.get("funding_title")?("关联项目："+f.get("funding_title")):""});
    if(error){toast(error.message);return;}
    $("#task-dialog").close();e.currentTarget.reset();await loadData();toast("任务已保存。");
  });
  async function archiveItem(id){
    const {error}=await client.from("funding_items").update({is_archived:true,status:"已归档"}).eq("id",id);
    if(error){toast(error.message);return;}await loadData();toast("项目已归档。");
  }
  $("#task-list").addEventListener("change",async e=>{
    const id=e.target.dataset.task;if(!id)return;
    const status=e.target.checked?"已完成":"待完成";
    const {error}=await client.from("application_tasks").update({status,completed_at:e.target.checked?new Date().toISOString():null}).eq("id",id);
    if(error){toast(error.message);return;}await loadData();
  });
  $("#export-json").addEventListener("click",async()=>{
    const payload={exported_at:new Date().toISOString(),funding_items:items,deadlines,tasks};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="phd-funding-backup.json";a.click();URL.revokeObjectURL(a.href);
  });
  $("#import-json").addEventListener("click",()=>$("#import-file").click());
  $("#import-file").addEventListener("change",async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      const rows=Array.isArray(data)?data:(data.funding_items||[]);
      if(!rows.length)throw new Error("JSON中没有funding_items数组。");
      const clean=rows.map(({id,owner_id,created_at,updated_at,...r})=>r);
      const {error}=await client.from("funding_items").insert(clean);
      if(error)throw error;
      await loadData();toast(`成功导入${clean.length}条项目。`);
    }catch(err){toast("导入失败："+err.message);}
    e.target.value="";
  });

  // Supabase emits INITIAL_SESSION after registration of the listener.
})();
