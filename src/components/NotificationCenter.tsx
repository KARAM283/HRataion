import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Bell, CheckCheck, Send, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type Notice = { id:string; title:string; body:string; notification_type:string; read_at:string|null; created_at:string };
type Recipient = { user_id:string; label:string };

export default function NotificationCenter({lang, isAdmin=false}:{lang:"ar"|"en";isAdmin?:boolean}) {
  const ar = lang === "ar";
  const [open,setOpen] = useState(false);
  const [items,setItems] = useState<Notice[]>([]);
  const [unread,setUnread] = useState(0);
  const [compose,setCompose] = useState(false);
  const [recipients,setRecipients] = useState<Recipient[]>([]);
  const [target,setTarget] = useState("all");
  const [title,setTitle] = useState("");
  const [body,setBody] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const {data,error} = await supabase.from("hrration_notifications").select("id,title,body,notification_type,read_at,created_at").order("created_at",{ascending:false}).limit(40);
    if (!error) {
      const rows = (data || []) as Notice[];
      setItems(rows);
      setUnread(rows.filter(x=>!x.read_at).length);
    }
  },[]);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const channel = supabase.channel("hrration-notifications")
      .on("postgres_changes",{event:"*",schema:"public",table:"hrration_notifications"},()=>{void load();})
      .subscribe();
    const refreshTimer = window.setInterval(() => { void load(); }, 20000);
    return () => { window.clearInterval(refreshTimer); void supabase?.removeChannel(channel); };
  },[load]);

  useEffect(() => {
    if (!open || !isAdmin || !supabase) return;
    (async()=>{
      const {data:profiles} = await supabase!.from("user_profiles").select("user_id,employee_id").eq("role","employee").eq("is_active",true);
      const employeeIds = (profiles||[]).map((p:any)=>p.employee_id).filter(Boolean);
      const {data:employees} = employeeIds.length ? await supabase!.from("employees").select("id,full_name").in("id",employeeIds) : {data:[] as any[]};
      const names = new Map((employees||[]).map((e:any)=>[e.id,e.full_name]));
      setRecipients((profiles||[]).filter((p:any)=>p.employee_id).map((p:any)=>({user_id:p.user_id,label:String(names.get(p.employee_id)||"Employee")})));
    })();
  },[open,isAdmin]);

  async function markRead(id:string) {
    if (!supabase) return;
    const {error} = await supabase.from("hrration_notifications").update({read_at:new Date().toISOString()}).eq("id",id);
    if (!error) await load();
  }
  async function markAll() {
    if (!supabase) return;
    const ids = items.filter(x=>!x.read_at).map(x=>x.id);
    if (!ids.length) return;
    const {data:userData} = await supabase.auth.getUser();
    if (!userData.user) return;
    const {error} = await supabase.from("hrration_notifications").update({read_at:new Date().toISOString()}).eq("user_id",userData.user.id).is("read_at",null);
    if (!error) await load();
  }
  async function sendNotice(e:FormEvent) {
    e.preventDefault();
    if (!supabase || !title.trim() || !body.trim()) return;
    setBusy(true); setMessage("");
    const {data:userData} = await supabase.auth.getUser();
    if (!userData.user) {setMessage(ar?"انتهت جلسة الدخول.":"Your session expired.");setBusy(false);return;}
    const targets = target==="all" ? recipients : recipients.filter(x=>x.user_id===target);
    if (!targets.length) {setMessage(ar?"لا يوجد موظفون نشطون.":"No active employees found.");setBusy(false);return;}
    const rows = targets.map(x=>({user_id:x.user_id,title:title.trim(),body:body.trim(),notification_type:"admin_announcement",route:"/",created_by:userData.user!.id}));
    const {error} = await supabase.from("hrration_notifications").insert(rows);
    if (error) setMessage(error.message);
    else {setTitle("");setBody("");setCompose(false);setMessage(ar?"تم إرسال الإشعار.":"Notification sent.");}
    setBusy(false);
    await load();
  }

  return <div className="notification-center">
    <button className="icon-button notification-bell" title={ar?"الإشعارات":"Notifications"} aria-label={ar?"الإشعارات":"Notifications"} onClick={()=>setOpen(v=>!v)}>
      <Bell size={18}/>{unread>0&&<span className="notification-count">{unread>99?"99+":unread}</span>}
    </button>
    {open&&<div className="notification-popover" dir={ar?"rtl":"ltr"}>
      <div className="notification-head"><div><strong>{ar?"الإشعارات":"Notifications"}</strong><small>{unread} {ar?"غير مقروء":"unread"}</small></div><div className="notification-head-actions">{unread>0&&<button className="notification-text-button" onClick={markAll}><CheckCheck size={14}/>{ar?"قراءة الكل":"Mark all read"}</button>}<button className="icon-button" onClick={()=>setOpen(false)}><X size={16}/></button></div></div>
      {isAdmin&&<button className="notification-compose-trigger" onClick={()=>setCompose(v=>!v)}><Send size={15}/>{ar?"إرسال تعميم للموظفين":"Send staff announcement"}</button>}
      {compose&&isAdmin&&<form className="notification-compose" onSubmit={sendNotice}>
        <select value={target} onChange={e=>setTarget(e.target.value)}><option value="all">{ar?"جميع الموظفين":"All employees"}</option>{recipients.map(r=><option key={r.user_id} value={r.user_id}>{r.label}</option>)}</select>
        <input value={title} onChange={e=>setTitle(e.target.value)} placeholder={ar?"عنوان الإشعار":"Notification title"} required maxLength={120}/>
        <textarea value={body} onChange={e=>setBody(e.target.value)} placeholder={ar?"نص الإشعار":"Message"} required rows={3} maxLength={1000}/>
        <button className="primary-button" disabled={busy}><Send size={14}/>{busy?(ar?"جارٍ الإرسال...":"Sending..."):(ar?"إرسال":"Send")}</button>
        {message&&<small role="status">{message}</small>}
      </form>}
      <div className="notification-list">
        {items.length===0?<div className="notification-empty">{ar?"لا توجد إشعارات حالياً":"No notifications yet."}</div>:items.map(n=><button key={n.id} className={n.read_at?"notification-item":"notification-item unread"} onClick={()=>{if(!n.read_at)void markRead(n.id);}}>
          <span className="notification-dot"/><span className="notification-copy"><strong>{n.title}</strong><span>{n.body}</span><small>{new Date(n.created_at).toLocaleString(ar?"ar-IQ":"en-GB",{dateStyle:"medium",timeStyle:"short"})}</small></span>
        </button>)}
      </div>
    </div>}
  </div>;
}
