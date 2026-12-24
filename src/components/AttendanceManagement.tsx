import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Printer, RefreshCw, Check, LogOut, Palmtree, StickyNote, Undo2 } from "lucide-react";
import { supabase } from "../lib/supabase";

type AttendanceRow = { id: string; employee_id: string; attendance_date: string; check_in: string | null; check_out: string | null; status: string | null };
type EmployeeNoteRow = {id:string;employee_id:string;note_date:string;note_text:string};
type HourlyLeaveRow = { id:string; employee_id:string; leave_month:string; leave_date:string; left_at:string; returned_at:string|null; status:"out"|"returned"; created_at?:string };
type EmployeeRow = { id: string; full_name: string; employee_code: string | null; status?: string | null };
type ProfileRow = { employee_id: string | null; login_email: string | null; is_active: boolean };
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
const todayBaghdad = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const nowBaghdad = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baghdad", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
const timeText = (v: string | null) => v ? new Date(v).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Baghdad"}) : "—";
const stamp = (date: string,time: string) => new Date(`${date}T${time}:00+03:00`).toISOString();
const isFriday = (date: string) => new Date(`${date}T12:00:00+03:00`).getDay() === 5;

export default function AttendanceManagement({ lang }: { lang: "en" | "ar" }) {
  const ar = lang === "ar";
  const [selectedDate,setSelectedDate] = useState(todayBaghdad());
  const [employees,setEmployees] = useState<EmployeeRow[]>([]);
  const [profiles,setProfiles] = useState<ProfileRow[]>([]);
  const [records,setRecords] = useState<AttendanceRow[]>([]);
  const [hourlyLeaves,setHourlyLeaves] = useState<HourlyLeaveRow[]>([]);
  const [employeeNotes,setEmployeeNotes] = useState<EmployeeNoteRow[]>([]);
  const [noteDialog,setNoteDialog] = useState<EmployeeRow|null>(null);
  const [noteText,setNoteText] = useState("");
  const [hourlyDialog,setHourlyDialog] = useState<{employee:EmployeeRow;record:HourlyLeaveRow|null}|null>(null);
  const [hourlyUndoConfirm,setHourlyUndoConfirm] = useState<{employee:EmployeeRow;record:HourlyLeaveRow}|null>(null);
  const [leaveStart,setLeaveStart] = useState(nowBaghdad());
  const [leaveEnd,setLeaveEnd] = useState("");
  const [selectedEmployee,setSelectedEmployee] = useState("all");
  const [timeDialog,setTimeDialog] = useState<{employee:EmployeeRow;kind:"check_in"|"check_out"}|null>(null);
  const [time,setTime] = useState(nowBaghdad());
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [calendarMonth,setCalendarMonth] = useState(monthKey(new Date()));

  const monthDays = useMemo(() => {
    const [y,m] = calendarMonth.split("-").map(Number);
    const first = new Date(y,m-1,1);
    const count = new Date(y,m,0).getDate();
    const offset = first.getDay();
    return { offset, days: Array.from({length:count},(_,i)=>`${calendarMonth}-${String(i+1).padStart(2,"0")}`) };
  },[calendarMonth]);
  const recordMap = useMemo(()=>new Map(records.map(r=>[`${r.employee_id}|${r.attendance_date}`,r])),[records]);
  const profileMap = useMemo(()=>new Map(profiles.map(p=>[p.employee_id,p])),[profiles]);
  const activeEmployees = employees.filter(e=>e.status !== "inactive");
  const rows = selectedEmployee === "all" ? activeEmployees : activeEmployees.filter(e=>e.id===selectedEmployee);
  const dayOffDates = useMemo(()=>new Set(records.filter(r=>["day_off","day-off","leave"].includes(r.status??"")).map(r=>r.attendance_date)),[records]);
  const dayRecords = rows.map(employee=>({employee,record:recordMap.get(`${employee.id}|${selectedDate}`)??null}));
  const presentCount = dayRecords.filter(x=>x.record?.check_in || x.record?.status==="present").length;
  const offCount = dayRecords.filter(x=>isFriday(selectedDate)||["day_off","day-off","leave"].includes(x.record?.status??"")).length;
  const absentCount = dayRecords.filter(x=>!isFriday(selectedDate)&&!x.record).length;

  async function load() {
    if(!supabase) return;
    setLoading(true); setError("");
    const start = calendarMonth+"-01";
    const [e,a,p,h,n] = await Promise.all([
      supabase.from("employees").select("id,full_name,employee_code,status").order("full_name"),
      supabase.from("attendance").select("id,employee_id,attendance_date,check_in,check_out,status").gte("attendance_date",start).lte("attendance_date",calendarMonth+"-"+String(new Date(Number(calendarMonth.slice(0,4)),Number(calendarMonth.slice(5,7)),0).getDate()).padStart(2,"0")),
      supabase.from("user_profiles").select("employee_id,login_email,is_active"),
      supabase.from("hourly_leaves").select("id,employee_id,leave_month,leave_date,left_at,returned_at,status,created_at").gte("leave_month",start).lte("leave_month",calendarMonth+"-31").order("created_at",{ascending:true}),
      supabase.from("employee_daily_notes").select("id,employee_id,note_date,note_text").gte("note_date",start).lte("note_date",calendarMonth+"-31").order("created_at",{ascending:true})
    ]);
    if(e.error) setError(e.error.message); else setEmployees((e.data??[]) as EmployeeRow[]);
    if(a.error) setError(a.error.message); else setRecords((a.data??[]) as AttendanceRow[]);
    if(p.error) setError(p.error.message); else setProfiles((p.data??[]) as ProfileRow[]);
    if(h.error) setError(h.error.message); else setHourlyLeaves((h.data??[]) as HourlyLeaveRow[]);
    if(n.error) setError(n.error.message); else setEmployeeNotes((n.data??[]) as EmployeeNoteRow[]);
    setLoading(false);
  }
  useEffect(()=>{void load();},[calendarMonth]);
  function shiftMonth(delta:number) {
    const [y,m]=calendarMonth.split("-").map(Number);
    setCalendarMonth(monthKey(new Date(y,m-1+delta,1)));
  }
  function openTime(employee:EmployeeRow,kind:"check_in"|"check_out") {
    setError("");setNotice("");setTime(nowBaghdad());setTimeDialog({employee,kind});
  }
  async function saveTime() {
    if(!supabase||!timeDialog||isFriday(selectedDate))return;
    setBusy(true);setError("");setNotice("");
    const old=recordMap.get(`${timeDialog.employee.id}|${selectedDate}`);
    const value=stamp(selectedDate,time);
    const result=timeDialog.kind==="check_in"
      ? old ? await supabase.from("attendance").update({check_in:value,status:"present"}).eq("id",old.id) : await supabase.from("attendance").insert({employee_id:timeDialog.employee.id,attendance_date:selectedDate,check_in:value,status:"present"})
      : old ? await supabase.from("attendance").update({check_out:value,status:"present"}).eq("id",old.id) : await supabase.from("attendance").insert({employee_id:timeDialog.employee.id,attendance_date:selectedDate,check_out:value,status:"present"});
    if(result.error)setError(result.error.message);else{setTimeDialog(null);setNotice(ar?"تم حفظ وقت الدوام.":"Time record saved.");await load();}
    setBusy(false);
  }
  const [hourlyConfirm,setHourlyConfirm] = useState<{employee:EmployeeRow;record:HourlyLeaveRow|null;kind:"complete"|"return"|"overLimit"}|null>(null);
  const [hourlyPeriodDialog,setHourlyPeriodDialog] = useState<{employee:EmployeeRow;record:HourlyLeaveRow|null;leftAt:string;returnedAt:string}|null>(null);
  const [hourlyPeriod,setHourlyPeriod] = useState<"start"|"end">("start");
  const [adjustedTime,setAdjustedTime] = useState(nowBaghdad());
  const [hourlyOverLimitApproved,setHourlyOverLimitApproved] = useState(false);
  const [hourlyStage,setHourlyStage] = useState<"complete"|"departure"|"return">("complete");
  function openHourlyLeave(employee:EmployeeRow) {
    setError("");setNotice("");setHourlyOverLimitApproved(false);
    const month=selectedDate.slice(0,7)+"-01";
    const employeeLeaves=hourlyLeaves.filter(x=>x.employee_id===employee.id&&x.leave_month===month);
    const active=employeeLeaves.find(x=>x.status==="out");
    if(active){setHourlyConfirm({employee,record:active,kind:"return"});return;}
    const used=employeeLeaves.reduce((sum,x)=>sum+(x.returned_at?Math.max(0,Math.round((new Date(x.returned_at).getTime()-new Date(x.left_at).getTime())/60000)):0),0);
    setHourlyStage("complete");setLeaveStart(nowBaghdad());setLeaveEnd(nowBaghdad());
    setHourlyConfirm(used>=120?{employee,record:null,kind:"overLimit"}:{employee,record:null,kind:"complete"});
  }
  async function undoHourlyLeave() {
    if(!supabase||!hourlyUndoConfirm)return;
    setBusy(true);setError("");setNotice("");
    const {record}=hourlyUndoConfirm;
    const result=record.status==="returned"
      ? await supabase.from("hourly_leaves").update({returned_at:null,status:"out"}).eq("id",record.id)
      : await supabase.from("hourly_leaves").delete().eq("id",record.id);
    if(result.error)setError(result.error.message);
    else{
      setHourlyUndoConfirm(null);
      setNotice(record.status==="returned"
        ? label("Return entry undone. Employee is marked as still out.","تم التراجع عن تسجيل العودة، والموظف محسوب كمغادر.")
        : label("Hourly leave entry undone.","تم إلغاء تسجيل الزمنية."));
      await load();
    }
    setBusy(false);
  }
  function confirmHourlyLeave() {
    if(!hourlyConfirm)return;
    if(hourlyConfirm.kind==="overLimit"){
      setHourlyOverLimitApproved(true);
      if(hourlyConfirm.record){
        setHourlyStage("return");
        setLeaveStart(timeText(hourlyConfirm.record.left_at));
        setLeaveEnd(nowBaghdad());
        setHourlyDialog({employee:hourlyConfirm.employee,record:hourlyConfirm.record});
      }else{
        setHourlyStage("complete");
        setLeaveStart(nowBaghdad());setLeaveEnd(nowBaghdad());
        setHourlyDialog({employee:hourlyConfirm.employee,record:null});
      }
      setHourlyConfirm(null);
      return;
    }
    setHourlyStage(hourlyConfirm.kind==="complete"?"complete":"return");
    setLeaveStart(hourlyConfirm.kind==="complete"?nowBaghdad():timeText(hourlyConfirm.record?.left_at??null));
    setLeaveEnd(nowBaghdad());
    setHourlyDialog({employee:hourlyConfirm.employee,record:hourlyConfirm.record});
    setHourlyConfirm(null);
  }
  async function saveHourlyLeave() {
    if(!supabase||!hourlyDialog||isFriday(selectedDate))return;
    setBusy(true);setError("");setNotice("");
    const month=selectedDate.slice(0,7)+"-01";
    const record=hourlyDialog.record;
    const value=stamp(hourlyStage==="departure"?selectedDate:(record?.leave_date??selectedDate),hourlyStage==="departure"?leaveStart:leaveEnd);
    if(hourlyStage==="return"&&record&&new Date(value)<new Date(record.left_at)){
      setError(label("Return time must be after departure time.","وقت العودة يجب أن يكون بعد وقت المغادرة."));
      setBusy(false);return;
    }
    const leftAt=hourlyStage==="complete"?stamp(selectedDate,leaveStart):(record?.left_at??"");
    const returnedAt=hourlyStage==="complete"?stamp(selectedDate,leaveEnd):value;
    if(hourlyStage==="complete"&&new Date(returnedAt)<=new Date(leftAt)){
      setError(label("Return time must be after departure time.","وقت العودة يجب أن يكون بعد وقت المغادرة."));
      setBusy(false);return;
    }
    const usedBefore=hourlyLeaves.filter(x=>x.employee_id===hourlyDialog.employee.id&&x.leave_month===month&&x.id!==record?.id&&x.returned_at).reduce((sum,x)=>sum+Math.max(0,Math.round((new Date(x.returned_at!).getTime()-new Date(x.left_at).getTime())/60000)),0);
    const currentDuration=Math.max(0,Math.round((new Date(returnedAt).getTime()-new Date(leftAt).getTime())/60000));
    if(usedBefore+currentDuration>120&&!hourlyOverLimitApproved){
      setHourlyConfirm({employee:hourlyDialog.employee,record,kind:"overLimit"});
      setBusy(false);return;
    }
    setHourlyPeriodDialog({employee:hourlyDialog.employee,record,leftAt,returnedAt});
    setHourlyPeriod("start");setAdjustedTime(hourlyStage==="complete"?leaveEnd:timeText(returnedAt));
    setHourlyDialog(null);setBusy(false);
  }
  async function saveHourlyPeriod() {
    if(!supabase||!hourlyPeriodDialog||isFriday(selectedDate))return;
    setBusy(true);setError("");setNotice("");
    const {employee,record,leftAt,returnedAt}=hourlyPeriodDialog;
    const adjustedStamp=stamp(selectedDate,adjustedTime);
    const old=recordMap.get(`${employee.id}|${selectedDate}`);
    const attendancePayload=hourlyPeriod==="start"?{check_in:adjustedStamp,status:"present"}:{check_out:adjustedStamp,status:"present"};
    const attendanceResult=old
      ? await supabase.from("attendance").update(attendancePayload).eq("id",old.id)
      : await supabase.from("attendance").insert({employee_id:employee.id,attendance_date:selectedDate,...attendancePayload});
    if(attendanceResult.error){setError(attendanceResult.error.message);setBusy(false);return;}
    const leavePayload={returned_at:returnedAt,status:"returned",leave_period:hourlyPeriod};
    const leaveResult=record
      ? await supabase.from("hourly_leaves").update(leavePayload).eq("id",record.id)
      : await supabase.from("hourly_leaves").insert({employee_id:employee.id,leave_month:selectedDate.slice(0,7)+"-01",leave_date:selectedDate,left_at:leftAt,...leavePayload});
    if(leaveResult.error){setError(leaveResult.error.message);setBusy(false);return;}
    setHourlyPeriodDialog(null);setHourlyOverLimitApproved(false);
    setNotice(hourlyPeriod==="start"
      ? label("Hourly leave saved and adjusted check-in time updated.","تم حفظ الزمنية وتحديث وقت تسجيل الدخول.")
      : label("Hourly leave saved and adjusted check-out time updated.","تم حفظ الزمنية وتحديث وقت تسجيل الخروج."));
    await load();setBusy(false);
  }
  function openEmployeeNotes(employee:EmployeeRow) {
    setNoteDialog(employee);
    setNoteText(employeeNotes.filter(n=>n.employee_id===employee.id&&n.note_date===selectedDate).map(n=>n.note_text).join("\n\n"));
  }
  async function saveEmployeeNotes() {
    if(!supabase||!noteDialog)return;
    setBusy(true);setError("");setNotice("");
    const existing=employeeNotes.filter(n=>n.employee_id===noteDialog.id&&n.note_date===selectedDate);
    const texts=noteText.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
    const del=existing.length?await supabase.from("employee_daily_notes").delete().in("id",existing.map(n=>n.id)):{error:null};
    if(del.error){setError(del.error.message);setBusy(false);return;}
    const ins=texts.length?await supabase.from("employee_daily_notes").insert(texts.map(note_text=>({employee_id:noteDialog.id,note_date:selectedDate,note_text}))):{error:null};
    if(ins.error)setError(ins.error.message);
    else{setNoteDialog(null);setNotice(label("Daily notes saved.","تم حفظ ملاحظات الموظف اليومية."));await load();}
    setBusy(false);
  }
  async function dayOff(employee:EmployeeRow) {
    if(!supabase||isFriday(selectedDate))return;
    setBusy(true);setError("");setNotice("");
    const old=recordMap.get(`${employee.id}|${selectedDate}`);
    const payload={check_in:null,check_out:null,status:"day_off"};
    const result=old?await supabase.from("attendance").update(payload).eq("id",old.id):await supabase.from("attendance").insert({employee_id:employee.id,attendance_date:selectedDate,...payload});
    if(result.error)setError(result.error.message);else{setNotice(ar?"تم تسجيل يوم الإجازة.":"Day off recorded.");await load();}
    setBusy(false);
  }
  const monthTitle = new Date(Number(calendarMonth.slice(0,4)),Number(calendarMonth.slice(5,7))-1,1).toLocaleDateString(ar?"ar-IQ":"en-US",{month:"long",year:"numeric"});
  const weekdayNames = ar ? ["ح","ن","ث","ر","خ","ج","س"] : ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const label = (en:string,arabic:string)=>ar?arabic:en;

  return <section className="att-screen" dir={ar?"rtl":"ltr"}>
    <style>{`
      .att-screen{color:#26364b}.att-head{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;padding:22px 24px;border:1px solid #e3eaf2;border-radius:14px;background:linear-gradient(120deg,#ffffff,#f2f7fd);margin-bottom:14px}.att-head h2{margin:4px 0 6px;font-size:24px;color:#1d2d43}.att-head p{margin:0;color:#78889d;font-size:14px}.att-kicker{font-size:11px;letter-spacing:1.3px;color:#5682b5;font-weight:800}.att-refresh,.att-nav,.att-action{border:1px solid #dce5ef;background:#fff;color:#40536b;border-radius:8px;padding:9px 12px;display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer}.att-refresh:hover,.att-nav:hover{background:#f0f5fb}.att-panel{border:1px solid #e3eaf2;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 15px #26354a08}.att-panel-title{padding:17px 20px;border-bottom:1px solid #edf1f6}.att-panel-title h3{margin:0 0 5px;font-size:16px;color:#26364b}.att-panel-title p{margin:0;color:#8290a2;font-size:13px}.att-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;padding:0 15px 15px}.att-main{min-width:0}.att-datebar{padding:12px 0 10px;display:flex;align-items:center;justify-content:space-between;gap:10px}.att-datebar strong{font-size:15px;color:#34465e}.att-datebar span{font-size:12px;color:#7f8da0}.att-datebar input,.att-calendar select{background:#fff;color:#34465e;border:1px solid #dce5ef;border-radius:7px;padding:8px}.att-table-wrap{overflow:auto;border:1px solid #e8edf3;border-radius:8px}.att-table{width:100%;border-collapse:collapse;min-width:680px}.att-table th{background:#f5f8fc;color:#718198;text-transform:uppercase;font-size:11px;letter-spacing:.5px;text-align:left;padding:14px 12px;border-bottom:1px solid #e8edf3}.att-table td{padding:13px 12px;border-bottom:1px solid #edf1f5;font-size:13px;color:#52647b}.att-table tr:last-child td{border-bottom:0}.att-person{font-weight:700;color:#2b3d55}.att-sub{display:block;color:#8997a9;font-size:11px;margin-top:4px}.att-time{font-variant-numeric:tabular-nums;color:#4a5d75}.att-pill{display:inline-flex;padding:6px 10px;border-radius:20px;font-size:11px;font-weight:700}.att-pill.present{background:#e5f6ed;color:#27845c}.att-pill.off{background:#fff4d6;color:#a77919}.att-pill.absent{background:#f1f3f6;color:#7e8b9c}.att-actions{display:flex;gap:5px}.att-action{font-size:11px;padding:8px 9px;white-space:nowrap}.att-action.in{background:#e8f7ef;color:#27845c;border-color:#ccebd9}.att-action.out{background:#eaf2ff;color:#356fc1;border-color:#d4e3fb}.att-action.off{background:#fff5dc;color:#9a741e;border-color:#f2e2b7}.att-action.notes{background:#eef6f8;color:#276b78;border-color:#d1e8ec}.att-action.hourly{background:#f1edff;color:#6b52a3;border-color:#ded5fb}.att-calendar{border:1px solid #e3eaf2;border-radius:10px;background:#f8fafd;padding:12px;align-self:start;margin-top:0}.att-calendar label{display:block;color:#64758c;font-size:12px;margin-bottom:6px}.att-calendar select{width:100%;font-size:13px;margin-bottom:9px}.att-cal-nav{display:flex;justify-content:space-between;align-items:center;margin:0 0 12px}.att-cal-nav strong{font-size:13px;color:#34465e}.att-week,.att-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center}.att-week span{font-size:10px;color:#8190a3;padding:6px 0}.att-day{aspect-ratio:1;border:1px solid transparent;border-radius:6px;background:transparent;color:#52647b;font-size:11px;cursor:pointer}.att-day:hover{background:#eaf1f9}.att-day.selected{background:#dceaff;border-color:#9cbce9;color:#245b9f}.att-day.off{background:#fff1c7;color:#986f18;border-color:#f0d98e}.att-day.hourly{background:#2563eb!important;color:#fff!important;border-color:#1d4ed8!important}.att-day.today{box-shadow:inset 0 0 0 1px #76a5dc}.att-legend{display:flex;gap:7px;align-items:center;margin-top:12px;color:#78889d;font-size:10px}.att-legend i{width:8px;height:8px;border-radius:2px;background:#f0cc68;display:inline-block}.att-summary{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}.att-chip{font-size:11px;color:#60738c;background:#f4f7fb;border:1px solid #e5ebf2;border-radius:7px;padding:7px 10px}.att-empty{padding:28px;text-align:center;color:#8291a4;font-size:13px}.att-alert{margin:10px 15px;padding:10px 12px;border-radius:8px;background:#e8f7ef;color:#27845c;font-size:13px}.att-error{background:#fff0f0;color:#b94c55}.att-modal-bg{position:fixed;inset:0;background:#1b2b4080;display:grid;place-items:center;z-index:1000;padding:16px}.att-modal{width:min(390px,100%);background:#fff;border:1px solid #e3eaf2;border-radius:13px;padding:22px;box-shadow:0 20px 60px #18283d30}.att-modal h3{margin:0 0 5px;color:#293c55}.att-modal p{color:#7c8ca1;font-size:13px;margin:0 0 16px}.att-modal label{display:block;font-size:13px;color:#52647b}.att-modal input{display:block;width:100%;margin-top:7px;padding:11px;background:#fff;border:1px solid #dce5ef;border-radius:7px;color:#293c55}.att-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.att-modal-actions button{border-radius:7px;padding:10px 14px;cursor:pointer}.att-save{background:#347fc4;color:white;border:0}.att-cancel{background:#f3f6fa;color:#52647b;border:1px solid #dce5ef}@media(max-width:900px){.att-layout{grid-template-columns:1fr}.att-calendar{grid-row:1}.att-head{padding:18px}.att-table{min-width:700px}}@media print{.att-head button,.att-calendar,.att-actions,.att-datebar input{display:none!important}.att-screen,.att-panel{background:white!important;color:#111!important}.att-table td,.att-table th{color:#111!important;background:white!important}}

      /* Attendance-only dark theme: keep light mode untouched. */
      .theme-dark .att-screen{color:#F2F5F3;color-scheme:dark}
      .theme-dark .att-screen .att-head{background:linear-gradient(120deg,#172321,#1C2B28);border-color:#30423E}
      .theme-dark .att-screen .att-head h2,.theme-dark .att-screen .att-panel-title h3{color:#F2F5F3}
      .theme-dark .att-screen .att-head p,.theme-dark .att-screen .att-panel-title p,.theme-dark .att-screen .att-kicker{color:#A7B7B1}
      .theme-dark .att-screen .att-refresh,.theme-dark .att-screen .att-nav,.theme-dark .att-screen .att-action{background:#1C2B28;color:#F2F5F3;border-color:#30423E}
      .theme-dark .att-screen .att-refresh:hover,.theme-dark .att-screen .att-nav:hover{background:#263A35}
      .theme-dark .att-screen .att-panel{background:#172321;border-color:#30423E;box-shadow:0 4px 15px #00000020}
      .theme-dark .att-screen .att-panel-title{border-bottom-color:#30423E}
      .theme-dark .att-screen .att-datebar strong,.theme-dark .att-screen .att-cal-nav strong{color:#F2F5F3}
      .theme-dark .att-screen .att-datebar span,.theme-dark .att-screen .att-calendar label,.theme-dark .att-screen .att-calendar .att-legend{color:#A7B7B1}
      .theme-dark .att-screen .att-datebar input,.theme-dark .att-screen .att-calendar select,.theme-dark .att-screen .att-modal input{background:#101918;color:#F2F5F3;border-color:#30423E;color-scheme:dark}
      .theme-dark .att-screen .att-table-wrap{border-color:#30423E}
      .theme-dark .att-screen .att-table th{background:#1C2B28;color:#A7B7B1;border-bottom-color:#30423E}
      .theme-dark .att-screen .att-table td{background:#172321;color:#C7D2CD;border-bottom-color:#30423E}
      .theme-dark .att-screen .att-table tr:hover td{background:#1D302B}
      .theme-dark .att-screen .att-person{color:#F2F5F3}
      .theme-dark .att-screen .att-sub,.theme-dark .att-screen .att-empty{color:#A7B7B1}
      .theme-dark .att-screen .att-time{color:#C7D2CD}
      .theme-dark .att-screen .att-calendar{background:#172321;border-color:#30423E}
      .theme-dark .att-screen .att-day{color:#C7D2CD}
      .theme-dark .att-screen .att-day:hover{background:#263A35}
      .theme-dark .att-screen .att-day.selected{background:#244C46;border-color:#2DB5AB;color:#F2F5F3}
      .theme-dark .att-screen .att-day.off{background:#514322;color:#F3D78A;border-color:#806A32}
      .theme-dark .att-screen .att-day.today{box-shadow:inset 0 0 0 1px #2DB5AB}
      .theme-dark .att-screen .att-chip{background:#1C2B28;color:#C7D2CD;border-color:#30423E}
      .theme-dark .att-screen .att-pill.absent{background:#293431;color:#C0CBC5}
      .theme-dark .att-screen .att-pill.present{background:#173D31;color:#8FE0B6}
      .theme-dark .att-screen .att-pill.off{background:#514322;color:#F3D78A}
      .theme-dark .att-screen .att-action.in{background:#173D31;color:#8FE0B6;border-color:#285A45}
      .theme-dark .att-screen .att-action.out{background:#1D3452;color:#A9CBFF;border-color:#304D73}
      .theme-dark .att-screen .att-action.off{background:#514322;color:#F3D78A;border-color:#806A32}.theme-dark .att-screen .att-action.notes{background:#20383d;color:#a6e4eb;border-color:#36545b}.theme-dark .att-screen .att-action.hourly{background:#382e55;color:#d7c7ff;border-color:#5b4b80}
      .theme-dark .att-screen .att-alert{background:#173D31;color:#8FE0B6}
      .theme-dark .att-screen .att-alert.att-error{background:#48282B;color:#FFB5B5}
      .theme-dark .att-screen .att-modal{background:#172321;border-color:#30423E;box-shadow:0 20px 60px #00000060}
      .theme-dark .att-screen .att-modal h3{color:#F2F5F3}
      .theme-dark .att-screen .att-modal p,.theme-dark .att-screen .att-modal label{color:#A7B7B1}
      .theme-dark .att-screen .att-cancel{background:#263A35;color:#F2F5F3;border-color:#40554E}
      .theme-dark .att-screen .att-save{background:#005A55;color:#FFFFFF}
      @media print{.theme-dark .att-screen,.theme-dark .att-screen .att-panel,.theme-dark .att-screen .att-table td,.theme-dark .att-screen .att-table th{background:white!important;color:#111!important}}
    `}</style>
    <div className="att-head"><div><span className="att-kicker">PEOPLE OPERATIONS</span><h2>{label("Attendance","الحضور والانصراف")}</h2><p>{label("Select a date, enter the times if needed, and record check-in, check-out, or a day off for each active employee.","اختر التاريخ وسجّل وقت الدخول أو الخروج أو يوم الإجازة لكل موظف.")}</p></div><button className="att-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>{label("Refresh","تحديث")}</button></div>
    <div className="att-panel">
      <div className="att-panel-title"><h3>{label("Attendance for","سجلات الحضور ليوم")} {selectedDate}</h3><p>{label("Times can be entered manually for any date.","يمكن إدخال الأوقات يدوياً لأي تاريخ.")}</p></div>
      {error&&<div className="att-alert att-error">{error}</div>}{notice&&<div className="att-alert">{notice}</div>}
      <div className="att-layout">
        <div className="att-main">
          <div className="att-datebar"><div><strong>{label("Daily attendance","الحضور اليومي")}</strong><div className="att-summary"><span className="att-chip">{label("Present","حاضر")}: {presentCount}</span><span className="att-chip">{label("Day off","إجازة")}: {offCount}</span><span className="att-chip">{label("No record","بدون تسجيل")}: {absentCount}</span></div></div><span>{selectedDate}</span></div>
          <div className="att-table-wrap"><table className="att-table"><thead><tr><th>{label("Employee","الموظف")}</th><th>{label("Application user","حساب التطبيق")}</th><th>{label("Department","القسم")}</th><th>{label("Time record","أوقات الدوام")}</th><th>{label("Status","الحالة")}</th><th>{label("Actions","الإجراءات")}</th></tr></thead>
          <tbody>{loading?<tr><td colSpan={6} className="att-empty">{label("Loading employees...","جارٍ تحميل الموظفين...")}</td></tr>:rows.length===0?<tr><td colSpan={6} className="att-empty">{label("No active employees to mark.","لا يوجد موظفون نشطون لتسجيل حضورهم.")}</td></tr>:dayRecords.map(({employee,record})=>{const off=isFriday(selectedDate)||["day_off","day-off","leave"].includes(record?.status??"");const present=Boolean(record?.check_in)||record?.status==="present";const profile=profileMap.get(employee.id);return <tr key={employee.id}><td><span className="att-person">{employee.full_name}</span><span className="att-sub">{employee.employee_code??"—"}</span></td><td>{profile?.is_active?profile.login_email??"—":label("Not linked","غير مرتبط")}</td><td>—</td><td><span className="att-time">{timeText(record?.check_in??null)} / {timeText(record?.check_out??null)}</span></td><td><span className={`att-pill ${off?"off":present?"present":"absent"}`}>{isFriday(selectedDate)?label("Weekly off","عطلة أسبوعية"):off?label("Day off","إجازة"):present?label("Present","حاضر"):label("Not marked","غير مسجل")}</span></td><td><div className="att-actions"><button className="att-action in" disabled={busy||isFriday(selectedDate)} onClick={()=>openTime(employee,"check_in")}><Check size={12}/>{label("IN","دخول")}</button><button className="att-action out" disabled={busy||isFriday(selectedDate)} onClick={()=>openTime(employee,"check_out")}><LogOut size={12}/>{label("OUT","خروج")}</button><button className="att-action notes" disabled={busy||isFriday(selectedDate)} onClick={()=>openEmployeeNotes(employee)}><StickyNote size={12}/>{label("Notes","ملاحظات")}</button><button className="att-action hourly" disabled={busy||isFriday(selectedDate)} onClick={()=>openHourlyLeave(employee)} title={hourlyLeaves.some(x=>x.employee_id===employee.id&&x.leave_month===selectedDate.slice(0,7)+"-01")?label("Open/edit monthly hourly leave","عرض/تعديل الزمنية الشهرية"):label("Record hourly leave","تسجيل زمنية")}>{label("Hourly Leave","زمنية")}</button>{hourlyLeaves.filter(x=>x.employee_id===employee.id&&x.leave_month===selectedDate.slice(0,7)+"-01").slice(-1)[0]&&<button className="att-action" style={{background:"#fff0f0",color:"#b94c55",borderColor:"#f1cccc"}} disabled={busy||isFriday(selectedDate)} onClick={()=>{const item=hourlyLeaves.filter(x=>x.employee_id===employee.id&&x.leave_month===selectedDate.slice(0,7)+"-01").slice(-1)[0];if(item)setHourlyUndoConfirm({employee,record:item});}} title={label("Undo last hourly leave step","التراجع عن آخر خطوة للزمنية")}><Undo2 size={12}/>{label("UNDO","تراجع")}</button>}<button className="att-action off" disabled={busy||isFriday(selectedDate)} onClick={()=>void dayOff(employee)}><Palmtree size={12}/>{label("OFF","إجازة")}</button></div></td></tr>})}</tbody></table></div>
          <div style={{display:"flex",justifyContent:"flex-end",marginTop:12}}><button className="att-refresh" onClick={()=>window.print()}><Printer size={14}/>{label("Print attendance","طباعة الحضور")}</button></div>
        </div>
        <aside className="att-calendar"><label>{label("Employee calendar","تقويم الموظف")}</label><select value={selectedEmployee} onChange={e=>setSelectedEmployee(e.target.value)}><option value="all">{label("All employees","كل الموظفين")}</option>{activeEmployees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select>
          <div className="att-cal-nav"><button className="att-nav" onClick={()=>shiftMonth(-1)}><ChevronLeft size={15}/></button><strong>{monthTitle}</strong><button className="att-nav" onClick={()=>shiftMonth(1)}><ChevronRight size={15}/></button></div>
          <div className="att-week">{weekdayNames.map((d,i)=><span key={i}>{d}</span>)}</div>
          <div className="att-days">{Array.from({length:monthDays.offset},(_,i)=><span key={"blank"+i}/>)}{monthDays.days.map(date=><button key={date} className={`att-day ${selectedDate===date?"selected":""} ${(dayOffDates.has(date)||isFriday(date))?"off":""} ${hourlyLeaves.some(x=>x.leave_date===date&&(selectedEmployee==="all"||x.employee_id===selectedEmployee))?"hourly":""} ${todayBaghdad()===date?"today":""}`} onClick={()=>setSelectedDate(date)} title={isFriday(date)?label("Weekly off for all employees","عطلة أسبوعية لجميع الموظفين"):dayOffDates.has(date)?label("At least one employee is off","موظف واحد على الأقل في إجازة"):date}>{Number(date.slice(-2))}</button>)}</div>
          <div className="att-legend"><i/> {label("Yellow: day off · Blue: hourly leave.","الأصفر: إجازة · الأزرق: زمنية.")}</div>
        </aside>
      </div>
    </div>
    {noteDialog&&<div className="att-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)setNoteDialog(null)}}><div className="att-modal" role="dialog" aria-modal="true"><h3>{label("Daily notes","ملاحظات يومية")} · {noteDialog.full_name}</h3><p>{selectedDate} · {label("Write one or more notes. Separate notes with a blank line.","اكتب ملاحظة أو أكثر وافصل بينها بسطر فارغ.")}</p><textarea rows={7} value={noteText} onChange={e=>setNoteText(e.target.value)} style={{width:"100%",resize:"vertical",padding:11,border:"1px solid #dce5ef",borderRadius:7,color:"#293c55",background:"#fff"}} placeholder={label("Enter daily notes...","اكتب الملاحظات اليومية...")}/><div className="att-modal-actions"><button className="att-cancel" onClick={()=>setNoteDialog(null)}>{label("Cancel","إلغاء")}</button><button className="att-save" disabled={busy} onClick={()=>void saveEmployeeNotes()}>{busy?label("Saving...","جارٍ الحفظ..."):label("Save notes","حفظ الملاحظات")}</button></div></div></div>}
    {hourlyUndoConfirm&&<div className="att-modal-bg"><div className="att-modal" role="dialog" aria-modal="true"><h3>{label("Undo hourly leave?","التراجع عن الزمنية؟")}</h3><p>{hourlyUndoConfirm.employee.full_name} · {hourlyUndoConfirm.record.leave_date}<br/>{hourlyUndoConfirm.record.status==="returned"?label("This will undo the return time only. The departure will remain recorded, and you can undo it separately.","سيتم التراجع عن وقت العودة فقط، ويبقى وقت المغادرة مسجلاً ويمكن إلغاؤه بشكل منفصل."):label("This will permanently remove this hourly leave entry and restore the monthly allowance.","سيتم حذف تسجيل الزمنية واسترجاع رصيد الشهر.")}</p><div className="att-modal-actions"><button className="att-cancel" disabled={busy} onClick={()=>setHourlyUndoConfirm(null)}>{label("Cancel","إلغاء")}</button><button className="att-save" style={{background:"#b94c55"}} disabled={busy} onClick={()=>void undoHourlyLeave()}>{busy?label("Undoing...","جارٍ التراجع..."):label("Confirm UNDO","تأكيد التراجع")}</button></div></div></div>}{hourlyConfirm&&<div className="att-modal-bg"><div className="att-modal" role="dialog" aria-modal="true"><h3>{label("Confirm hourly leave","تأكيد الزمنية")}</h3><p>{hourlyConfirm.employee.full_name} · {selectedDate}<br/>{label("Each employee has a two-hour monthly allowance.","لكل موظف رصيد ساعتين زمنية بالشهر.")}<br/>{hourlyConfirm.kind==="departure"?label("Confirm recording departure?","هل أنت متأكد من تسجيل مغادرة الموظف؟"):hourlyConfirm.kind==="return"?label("Confirm recording the employee's return?","هل تؤكد تسجيل عودة الموظف؟"):label("The employee has used the monthly two-hour allowance. Are you sure you want to continue with another hourly leave?","الموظف استهلك رصيد الساعتين لهذا الشهر. هل أنت متأكد من منحه زمنية إضافية؟")}</p><div className="att-modal-actions"><button className="att-cancel" onClick={()=>setHourlyConfirm(null)}>{label("Cancel","إلغاء")}</button><button className="att-save" onClick={confirmHourlyLeave}>{label("Yes, continue","نعم، متابعة")}</button></div></div></div>}
    {hourlyDialog&&<div className="att-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)setHourlyDialog(null)}}><div className="att-modal" role="dialog" aria-modal="true"><h3>{label("Hourly leave times","أوقات الزمنية")} · {hourlyDialog.employee.full_name}</h3><p>{selectedDate} · {label("Monthly allowance: 2 hours","الرصيد الشهري: ساعتان")}</p>{hourlyStage==="complete"?<><label>{label("Departure time","وقت المغادرة")}<input type="time" value={leaveStart} onChange={e=>setLeaveStart(e.target.value)}/></label><label style={{marginTop:12}}>{label("Return time","وقت العودة")}<input type="time" value={leaveEnd} onChange={e=>setLeaveEnd(e.target.value)}/></label></>:<label>{label("Return time","وقت العودة")}<input type="time" value={leaveEnd} onChange={e=>setLeaveEnd(e.target.value)}/></label>}<div className="att-modal-actions"><button className="att-cancel" onClick={()=>setHourlyDialog(null)}>{label("Cancel","إلغاء")}</button><button className="att-save" disabled={busy} onClick={()=>void saveHourlyLeave()}>{busy?label("Saving...","جارٍ الحفظ..."):label("Continue","متابعة")}</button></div></div></div>}
    {hourlyPeriodDialog&&<div className="att-modal-bg"><div className="att-modal" role="dialog" aria-modal="true"><h3>{label("When was the hourly leave?","متى كانت الزمنية؟")} · {hourlyPeriodDialog.employee.full_name}</h3><p>{label("Choose whether it was at the beginning or end of the shift.","حدد هل كانت الزمنية ببداية الدوام أو نهايته.")}</p><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14}}><button className={hourlyPeriod==="start"?"att-save":"att-cancel"} onClick={()=>{setHourlyPeriod("start");setAdjustedTime(timeText(hourlyPeriodDialog.returnedAt));}}>{label("Start of shift","بداية الدوام")}</button><button className={hourlyPeriod==="end"?"att-save":"att-cancel"} onClick={()=>{setHourlyPeriod("end");setAdjustedTime(timeText(hourlyPeriodDialog.returnedAt));}}>{label("End of shift","نهاية الدوام")}</button></div><label>{hourlyPeriod==="start"?label("New check-in time","وقت الدخول الجديد"):label("New check-out time","وقت الخروج الجديد")}<input type="time" value={adjustedTime} onChange={e=>setAdjustedTime(e.target.value)}/></label><div className="att-modal-actions"><button className="att-cancel" disabled={busy} onClick={()=>setHourlyPeriodDialog(null)}>{label("Cancel","إلغاء")}</button><button className="att-save" disabled={busy} onClick={()=>void saveHourlyPeriod()}>{busy?label("Saving...","جارٍ الحفظ..."):label("Save and update attendance","حفظ وتحديث الحضور")}</button></div></div></div>}
    {timeDialog&&<div className="att-modal-bg" onMouseDown={e=>{if(e.target===e.currentTarget)setTimeDialog(null)}}><div className="att-modal" role="dialog" aria-modal="true"><h3>{timeDialog.kind==="check_in"?label("Check-in time","وقت تسجيل الدخول"):label("Check-out time","وقت تسجيل الخروج")}</h3><p>{timeDialog.employee.full_name} · {selectedDate}</p><label>{label("Choose time","حدد الوقت")}<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label><div className="att-modal-actions"><button className="att-cancel" onClick={()=>setTimeDialog(null)}>{label("Cancel","إلغاء")}</button><button className="att-save" disabled={busy} onClick={()=>void saveTime()}>{busy?label("Saving...","جارٍ الحفظ..."):label("Save time","حفظ الوقت")}</button></div></div></div>}
  </section>;
}
