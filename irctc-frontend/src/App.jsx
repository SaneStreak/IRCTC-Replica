import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Train, Ticket, Search, Trash2, X, Terminal, FileText, UserCircle, Utensils, LogOut, ArrowRight, MapPin, CalendarClock, Map, ShieldCheck, CheckCircle2, Loader2, ChevronDown, Clock, History, Pencil, Save, PlusCircle, Settings } from 'lucide-react';

// ─── DESIGN TOKENS ────────────────────────────────────────────────────────────
const INPUT  = "w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 transition font-medium text-slate-800 text-sm";
const LABEL  = "block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5";
const BTN_PRIMARY = "bg-blue-950 text-white font-semibold px-5 py-3 rounded-xl hover:bg-blue-900 transition text-sm";
const BTN_ORANGE  = "bg-orange-500 text-white font-semibold px-5 py-3 rounded-xl hover:bg-orange-600 transition text-sm";
const CARD   = "bg-white rounded-3xl border border-slate-200 shadow-sm";

// ─── STATION SEARCH DROPDOWN ─────────────────────────────────────────────────
const StationSearch = ({ label, stations, value, onChange, placeholder }) => {
    const [search, setSearch] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);

    useEffect(() => {
        const h = (e) => { if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setIsOpen(false); };
        document.addEventListener("mousedown", h);
        return () => document.removeEventListener("mousedown", h);
    }, []);

    const filtered = useMemo(() => {
        if (!search) return stations;
        return stations.filter(s =>
            s.station_name?.toLowerCase().includes(search.toLowerCase()) ||
            s.station_code?.toLowerCase().includes(search.toLowerCase())
        );
    }, [stations, search]);

    const sel = stations.find(s => s.station_code === value);

    return (
        <div ref={wrapperRef} className="flex-1 min-w-[200px] relative">
            {label && <label className={LABEL}>{label}</label>}
            <div className="relative">
                <input type="text" className={INPUT} placeholder={placeholder}
                       value={isOpen ? search : (sel ? `${sel.station_name} (${sel.station_code})` : '')}
                       onChange={(e) => { setSearch(e.target.value); setIsOpen(true); onChange(""); }}
                       onFocus={() => setIsOpen(true)} />
                <ChevronDown size={16} className={`absolute right-3 top-3.5 text-slate-400 pointer-events-none transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </div>
            {isOpen && (
                <ul className="absolute z-50 w-full mt-1.5 max-h-60 overflow-auto bg-white border border-slate-200 rounded-2xl shadow-xl">
                    {filtered.map(s => (
                        <li key={s.station_code}
                            className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-none text-sm flex justify-between items-center"
                            onClick={() => { onChange(s.station_code); setSearch(""); setIsOpen(false); }}>
                            <span className="font-semibold text-slate-800">{s.station_name}</span>
                            <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">{s.station_code}</span>
                        </li>
                    ))}
                    {filtered.length === 0 && <li className="px-4 py-3 text-slate-400 text-sm text-center">No stations found</li>}
                </ul>
            )}
        </div>
    );
};

const StatusBadge = ({ status }) => {
    const map = { Confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200', WL: 'bg-amber-50 text-amber-700 border-amber-200', Cancelled: 'bg-red-50 text-red-600 border-red-200' };
    return <span className={`inline-flex px-3 py-1 rounded-lg text-xs font-semibold uppercase tracking-wide border ${map[status] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>{status}</span>;
};

// ─── STOP TYPE PILL ───────────────────────────────────────────────────────────
const StopTypeBadge = ({ type }) => {
    if (type === 'source') return <span className="text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-lg">ORIGIN</span>;
    if (type === 'dest')   return <span className="text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg">DEST</span>;
    return <span className="text-xs font-bold bg-orange-50 text-orange-600 border border-orange-100 px-2 py-0.5 rounded-lg">HALT</span>;
};

export default function App() {
    const [currentUser, setCurrentUser] = useState(null);
    const [activeTab, setActiveTab] = useState('search-trains');
    const [sqlLogs, setSqlLogs] = useState(["-- System Initialized", "USE irctc_system;"]);

    const [stations, setStations]         = useState([]);
    const [meals, setMeals]               = useState([]);
    const [searchResults, setSearchResults] = useState([]);
    const [myBookings, setMyBookings]     = useState([]);
    const [adminTickets, setAdminTickets] = useState([]);
    const [adminTrains, setAdminTrains]   = useState([]);

    // Modals
    const [routeModal, setRouteModal]         = useState(null); // full timetable rows
    const [routeModalTitle, setRouteModalTitle] = useState('');
    const [editTrainModal, setEditTrainModal] = useState(null); // train object to edit
    const [editStopModal, setEditStopModal]   = useState(null); // { train_no, stop }
    const [profileModal, setProfileModal]     = useState(false);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentProcessing, setPaymentProcessing] = useState(false);
    const [paymentMode, setPaymentMode]       = useState('Credit Card');

    const [sourceStation, setSourceStation] = useState('');
    const [destStation, setDestStation]     = useState('');
    const [travelDate, setTravelDate]       = useState('');
    const [bookingFilter, setBookingFilter] = useState('upcoming');

    const [selectedSchedule, setSelectedSchedule] = useState(null);
    const defaultPassenger = { name: '', age: '', gender: 'M', concession: 'General', berth_choice: 'None', meal_id: '', coach_class: '3A', coach_no: 'B1' };
    const [passengers, setPassengers] = useState([{ ...defaultPassenger }]);

    // Train days selector (add/edit shared)
    const [trainDays, setTrainDays]         = useState({ Sun:true, Mon:true, Tue:true, Wed:true, Thu:true, Fri:true, Sat:true });
    const [editTrainDays, setEditTrainDays] = useState({ Sun:true, Mon:true, Tue:true, Wed:true, Thu:true, Fri:true, Sat:true });

    // Profile edit state
    const [profileForm, setProfileForm] = useState({});

    const API_BASE = 'http://localhost:5000/api';
    const addLog = (log) => setSqlLogs(prev => [...prev, log]);
    const isAdmin = currentUser?.user_id?.toLowerCase() === 'admin';

    const filteredBookings = useMemo(() => {
        const today = new Date(); today.setHours(0,0,0,0);
        return myBookings
            .filter(t => { const d = new Date(t.journey_date); d.setHours(0,0,0,0); return bookingFilter === 'upcoming' ? d >= today : d < today; })
            .sort((a,b) => { const dA = new Date(a.journey_date), dB = new Date(b.journey_date); return bookingFilter === 'upcoming' ? dA-dB : dB-dA; });
    }, [myBookings, bookingFilter]);

    useEffect(() => {
        fetch(`${API_BASE}/stations`).then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setStations(d); }).catch(()=>{});
        fetch(`${API_BASE}/meals`).then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setMeals(d); }).catch(()=>{});
    }, []);

    useEffect(() => {
        if (!currentUser) return;
        if (activeTab === 'my-bookings') fetchMyBookings();
        if (activeTab === 'admin-reports' && isAdmin) {
            fetch(`${API_BASE}/tickets`).then(r=>r.json()).then(d=>{ setAdminTickets(Array.isArray(d) ? d : []); }).catch(()=>setAdminTickets([]));
        }
        if (activeTab === 'admin-network' && isAdmin) fetchAdminTrains();
    }, [activeTab, currentUser]);

    const fetchAdminTrains = async () => {
        try { const res = await fetch(`${API_BASE}/trains`); const data = await res.json(); setAdminTrains(Array.isArray(data) ? data : []); } catch(e) { setAdminTrains([]); }
    };

    const handleAuth = async (e, isLogin) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        addLog(`-- ${isLogin ? 'LOGIN' : 'SIGNUP'} attempt`);
        try {
            const res = await fetch(`${API_BASE}/auth/${isLogin ? 'login' : 'signup'}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
            const data = await res.json();
            if (res.ok) {
                if (isLogin) { setCurrentUser(data); setActiveTab(data?.user_id?.toLowerCase() === 'admin' ? 'admin-network' : 'search-trains'); }
                else { alert("Signup successful! Please login."); e.target.reset(); }
            } else alert(`Error: ${data.error}`);
        } catch(err) { alert("Server error"); }
    };

    const handleSearch = async (e) => {
        e.preventDefault();
        if (!sourceStation || !destStation) return alert("Please select both stations.");
        addLog(`SELECT trains WHERE src='${sourceStation}' AND dst='${destStation}' AND date='${travelDate}'`);
        try {
            const res = await fetch(`${API_BASE}/search?source=${sourceStation}&dest=${destStation}&date=${travelDate}`);
            const data = await res.json();
            if (res.ok && Array.isArray(data)) { setSearchResults(data); setSelectedSchedule(null); if(data.length===0) alert("No trains found."); }
            else { alert(`DB Error: ${data.error||'Unknown'}`); setSearchResults([]); }
        } catch(err) { alert(`Network error: ${err.message}`); setSearchResults([]); }
    };

    // Full timetable (source + stops + dest)
    const viewTimetable = async (train_no, train_name) => {
        addLog(`SELECT timetable FOR train_no = ${train_no}`);
        try {
            const res = await fetch(`${API_BASE}/timetable/${train_no}`);
            const data = await res.json();
            if (Array.isArray(data)) { setRouteModal({ rows: data, train_no }); setRouteModalTitle(train_name || `Train #${train_no}`); }
        } catch(e) { console.error(e); }
    };

    const handlePassengerChange = (index, field, value) => {
        const p = [...passengers]; p[index][field] = value;
        if (field === 'coach_class') {
            if (value==='1A') p[index].coach_no='H1';
            else if (value==='2A') p[index].coach_no='A'+(Math.floor(Math.random()*2)+1);
            else if (value==='3A') p[index].coach_no='B'+(Math.floor(Math.random()*5)+1);
            else if (value==='SL') p[index].coach_no='S'+(Math.floor(Math.random()*8)+1);
        }
        setPassengers(p);
    };
    const addPassenger = () => setPassengers([...passengers, { ...defaultPassenger }]);
    const removePassenger = (i) => setPassengers(passengers.filter((_,j)=>j!==i));

    const dynamicTotal = useMemo(() => {
        if (!selectedSchedule) return 0;
        let t = 0;
        passengers.forEach(p => {
            if (p.coach_class==='1A') t += Number(selectedSchedule.fare_ac)*2;
            else if (p.coach_class==='2A') t += Number(selectedSchedule.fare_ac)*1.5;
            else if (p.coach_class==='3A') t += Number(selectedSchedule.fare_ac);
            else if (p.coach_class==='SL') t += Number(selectedSchedule.fare_sl);
            if (p.meal_id) t += Number(meals.find(m=>m.meal_id==p.meal_id)?.price||0);
        });
        return t;
    }, [passengers, selectedSchedule, meals]);

    const triggerPaymentGateway = (e) => { e.preventDefault(); if (passengers.some(p=>p.name.trim()==='')) return alert("Fill all passenger names."); setShowPaymentModal(true); };

    const executeBookingTransaction = async () => {
        setPaymentProcessing(true);
        await new Promise(r=>setTimeout(r,1500));
        const d = new Date(selectedSchedule.journey_date);
        const safeDate = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const payload = { train_no: selectedSchedule.train_no, journey_date: safeDate, total_amount: dynamicTotal, user_id: currentUser.user_id, payment_mode: paymentMode, passengers, source: sourceStation, dest: destStation };
        addLog(`BEGIN; -- ACID Booking for ${currentUser.user_id}`);
        try {
            const res = await fetch(`${API_BASE}/book`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
            const data = await res.json();
            if (res.ok) { addLog(`COMMIT; -- PNR: ${data.pnr}`); alert(`Booked!\nPNR: ${data.pnr}\nStatus: ${data.final_status}`); setSearchResults([]); setSelectedSchedule(null); setActiveTab('my-bookings'); setPassengers([{...defaultPassenger}]); }
            else { addLog(`ROLLBACK; -- ${data.details}`); alert(`Booking Failed: ${data.details}`); }
        } catch(e) { alert("Server Error"); }
        setPaymentProcessing(false); setShowPaymentModal(false);
    };

    const toggleDay  = (d) => setTrainDays(p=>({...p,[d]:!p[d]}));
    const toggleEditDay = (d) => setEditTrainDays(p=>({...p,[d]:!p[d]}));

    const handleAddTrain = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        const selDays = Object.entries(trainDays).filter(([,v])=>v).map(([d])=>d);
        if (!selDays.length) return alert("Select at least one day!");
        payload.days_of_operation = selDays.length===7 ? 'Daily' : selDays.join(', ');
        payload.train_no = Number(payload.train_no); payload.total_coaches = Number(payload.total_coaches); payload.base_fare = Number(payload.base_fare); payload.journey_day = Number(payload.journey_day);
        await fetch(`${API_BASE}/trains`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        addLog(`BEGIN; INSERT INTO TRAIN... COMMIT;`);
        fetchAdminTrains(); e.target.reset();
    };

    const handleUpdateTrain = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        const selDays = Object.entries(editTrainDays).filter(([,v])=>v).map(([d])=>d);
        if (!selDays.length) return alert("Select at least one day!");
        payload.days_of_operation = selDays.length===7 ? 'Daily' : selDays.join(', ');
        payload.total_coaches = Number(payload.total_coaches); payload.base_fare = Number(payload.base_fare); payload.journey_day = Number(payload.journey_day);
        const res = await fetch(`${API_BASE}/trains/${editTrainModal.train_no}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        const data = await res.json();
        addLog(`UPDATE TRAIN SET ... WHERE train_no=${editTrainModal.train_no};`);
        if (res.ok) { alert(data.message); setEditTrainModal(null); fetchAdminTrains(); }
        else alert(`Error: ${data.error}`);
    };

    const openEditTrain = (train) => {
        setEditTrainModal(train);
        const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
        const isDaily = train.days_of_operation?.toLowerCase().includes('daily');
        const daysObj = {};
        days.forEach(d => daysObj[d] = isDaily || train.days_of_operation?.includes(d));
        setEditTrainDays(daysObj);
    };

    const handleUpdateStop = async (e) => {
        e.preventDefault();
        const form = Object.fromEntries(new FormData(e.target).entries());
        const { train_no, station_code } = editStopModal;
        const res = await fetch(`${API_BASE}/stops/${train_no}/${station_code}`, {
            method: 'PUT', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({ arrival_time: form.arrival_time, departure_time: form.departure_time })
        });
        const data = await res.json();
        addLog(`UPDATE STOPS_AT SET arrival_time=..., departure_time=... WHERE train_no=${train_no} AND station_code='${station_code}'`);
        if (res.ok) {
            alert(data.message);
            setEditStopModal(null);
            // Refresh the open timetable if applicable
            if (routeModal) viewTimetable(train_no, routeModalTitle);
        } else alert(`Error: ${data.error}`);
    };

    const handleDeleteStop = async (train_no, station_code, station_name) => {
        if (!window.confirm(`Remove stop at ${station_name}?`)) return;
        const res = await fetch(`${API_BASE}/stops/${train_no}/${station_code}`, { method:'DELETE' });
        const data = await res.json();
        addLog(`DELETE FROM STOPS_AT WHERE train_no=${train_no} AND station_code='${station_code}'`);
        if (res.ok) { alert(data.message); viewTimetable(train_no, routeModalTitle); }
        else alert(`Error: ${data.error}`);
    };

    const handleAddStation = async (e) => {
        e.preventDefault(); const payload = Object.fromEntries(new FormData(e.target).entries());
        await fetch(`${API_BASE}/stations`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        addLog(`INSERT INTO STATION...`);
        fetch(`${API_BASE}/stations`).then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setStations(d); });
        e.target.reset(); alert("Station Added!");
    };

    const handleAddMeal = async (e) => {
        e.preventDefault(); const payload = Object.fromEntries(new FormData(e.target).entries());
        await fetch(`${API_BASE}/meals`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        addLog(`INSERT INTO MEAL...`);
        fetch(`${API_BASE}/meals`).then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setMeals(d); });
        e.target.reset(); alert("Meal option added!");
    };

    const handleAddStop = async (e) => {
        e.preventDefault(); const payload = Object.fromEntries(new FormData(e.target).entries()); payload.train_no = Number(payload.train_no);
        const res = await fetch(`${API_BASE}/stops`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        const data = await res.json();
        addLog(`INSERT INTO STOPS_AT...`);
        alert(data.message || data.error); e.target.reset();
    };

    const handleGenerateSchedule = async () => {
        addLog(`-- Generating schedules...`);
        const res = await fetch(`${API_BASE}/admin/generate-schedule`, { method:'POST' });
        const data = await res.json();
        alert(data.message); addLog(data.message);
    };

    const fetchMyBookings = async () => {
        try { const res = await fetch(`${API_BASE}/my-bookings/${currentUser.user_id}`); const data = await res.json(); setMyBookings(Array.isArray(data) ? data : []); } catch(e) { setMyBookings([]); }
    };

    const handleCancelTicket = async (pnr_no) => {
        if (!window.confirm(`Cancel PNR ${pnr_no}?`)) return;
        await fetch(`${API_BASE}/tickets/${pnr_no}/cancel`, { method:'PUT' });
        addLog(`UPDATE TICKET SET status='Cancelled' WHERE pnr_no='${pnr_no}';`);
        if (activeTab==='my-bookings') fetchMyBookings();
        else fetch(`${API_BASE}/tickets`).then(r=>r.json()).then(d=>{ if(Array.isArray(d)) setAdminTickets(d); });
    };

    // ─── PROFILE UPDATE ───────────────────────────────────────────────────────
    const openProfile = () => {
        setProfileForm({
            new_user_id: currentUser.user_id,
            first_name: currentUser.first_name || '',
            last_name: currentUser.last_name || '',
            age: currentUser.age || '',
            gender: currentUser.gender || 'M',
            email: currentUser.email || '',
            phone: currentUser.phone || '',
            password: currentUser.password || '',
            security_ques: currentUser.security_ques || '',
            security_ans: currentUser.security_ans || '',
        });
        setProfileModal(true);
    };

    const handleProfileUpdate = async (e) => {
        e.preventDefault();
        const payload = { ...profileForm };
        addLog(`UPDATE USER SET ... WHERE user_id='${currentUser.user_id}';`);
        const res = await fetch(`${API_BASE}/user/${currentUser.user_id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
        const data = await res.json();
        if (res.ok) { setCurrentUser(data); setProfileModal(false); alert("Profile updated!"); }
        else alert(`Error: ${data.error}`);
    };

    // ─── AUTH SCREEN ─────────────────────────────────────────────────────────
    if (!currentUser) return (
        <div className="min-h-screen w-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] bg-indigo-600/20 rounded-full blur-[100px] animate-pulse"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] bg-orange-600/20 rounded-full blur-[100px] animate-pulse" style={{animationDelay:'2s'}}></div>
            <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl w-full max-w-5xl flex flex-col md:flex-row overflow-hidden relative z-10 text-white">
                <div className="w-full md:w-2/5 p-10 flex flex-col justify-center bg-gradient-to-br from-blue-950/80 to-indigo-950/80 border-r border-white/10">
                    <div className="bg-orange-500/20 w-14 h-14 rounded-2xl flex items-center justify-center mb-6 border border-orange-400/30"><Train size={28} className="text-orange-400" /></div>
                    <h1 className="text-3xl font-bold mb-2 tracking-tight">IRCTC <span className="text-orange-400">Connect</span></h1>
                    <p className="text-slate-400 text-sm mb-8 leading-relaxed">Book train tickets, manage journeys, and track bookings seamlessly.</p>
                    <div className="bg-white/5 p-4 rounded-2xl border border-white/10 text-sm text-slate-300">
                        <span className="text-orange-400 font-semibold">Admin:</span> Register with user ID <code className="bg-black/30 px-1.5 py-0.5 rounded-md font-mono text-indigo-300 text-xs">admin</code> to unlock the network dashboard.
                    </div>
                </div>
                <div className="w-full md:w-3/5 p-8 lg:p-10 overflow-y-auto max-h-[90vh] bg-slate-900/60 custom-scrollbar space-y-8">
                    <div>
                        <h2 className="text-lg font-bold mb-5 text-white">Sign In</h2>
                        <form onSubmit={(e)=>handleAuth(e,true)} className="space-y-4">
                            <div><label className={LABEL}>User ID</label><input name="user_id" placeholder="Enter your user ID" required className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:bg-white/10 focus:border-blue-400 outline-none text-white transition text-sm" /></div>
                            <div><label className={LABEL}>Password</label><input name="password" type="password" placeholder="Enter your password" required className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:bg-white/10 focus:border-blue-400 outline-none text-white transition text-sm" /></div>
                            <button className="w-full bg-blue-600 text-white font-semibold py-3 rounded-xl hover:bg-blue-500 transition text-sm">Sign In</button>
                        </form>
                    </div>
                    <div className="border-t border-white/10"></div>
                    <div>
                        <h2 className="text-lg font-bold mb-5 text-white">Create Account</h2>
                        <form onSubmit={(e)=>handleAuth(e,false)} className="grid grid-cols-2 gap-4 text-sm">
                            {[{name:'user_id',placeholder:'User ID'},{name:'password',type:'password',placeholder:'Password'},{name:'first_name',placeholder:'First Name'},{name:'last_name',placeholder:'Last Name'},{name:'age',type:'number',placeholder:'Age'}].map(f=>(
                                <div key={f.name}><input name={f.name} type={f.type||'text'} placeholder={f.placeholder} required className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:border-orange-400 outline-none text-white transition text-sm placeholder-white/30" /></div>
                            ))}
                            <div><select name="gender" className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-xl outline-none text-white text-sm focus:border-orange-400"><option value="M">Male</option><option value="F">Female</option></select></div>
                            <div className="col-span-2"><input name="email" type="email" placeholder="Email Address" required className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:border-orange-400 outline-none text-white transition text-sm placeholder-white/30" /></div>
                            <div className="col-span-2"><input name="phone" placeholder="Phone Number" className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:border-orange-400 outline-none text-white transition text-sm placeholder-white/30" /></div>
                            <div className="col-span-2">
                                <select name="security_ques" required className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-xl outline-none text-white text-sm focus:border-orange-400">
                                    <option value="">Select security question...</option>
                                    <option>What is your pet's name?</option><option>What is your mother's maiden name?</option><option>What city were you born in?</option>
                                </select>
                            </div>
                            <div className="col-span-2"><input name="security_ans" placeholder="Security Answer" required className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:border-orange-400 outline-none text-white transition text-sm placeholder-white/30" /></div>
                            <div className="col-span-2"><button className="w-full bg-orange-500 text-white font-semibold py-3 rounded-xl hover:bg-orange-600 transition text-sm">Create Account</button></div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );

    const navItems = [
        { id:'search-trains', label:'Search & Book', icon:<Search size={16}/> },
        { id:'my-bookings',   label:'My Bookings',  icon:<Ticket size={16}/> },
        ...(isAdmin ? [
            { id:'admin-network', label:'Manage Network', icon:<MapPin size={16}/>, section:'Admin' },
            { id:'admin-reports', label:'Master Records',  icon:<FileText size={16}/> },
        ] : []),
    ];
    const TAB_TITLE = { 'search-trains':'Search & Book', 'my-bookings':'My Bookings', 'admin-network':'Manage Network', 'admin-reports':'Master Records' };

    return (
        <div className="flex h-screen w-screen overflow-hidden bg-slate-100 font-sans text-slate-800">

            {/* ── PAYMENT MODAL ─────────────────────────────────────────────── */}
            {showPaymentModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
                    <div className={`${CARD} w-full max-w-sm overflow-hidden`}>
                        <div className="bg-blue-950 p-7 text-white text-center relative">
                            <ShieldCheck size={40} className="mx-auto mb-3 text-emerald-400" />
                            <h2 className="text-lg font-bold">SecurePay</h2>
                            <p className="text-blue-300 text-xs mt-1">Encrypted Transaction</p>
                            <button onClick={()=>!paymentProcessing&&setShowPaymentModal(false)} className="absolute top-4 right-4 text-white/50 hover:text-white"><X size={20}/></button>
                        </div>
                        <div className="p-6 space-y-5">
                            <div className="flex justify-between items-center bg-slate-50 px-5 py-4 rounded-2xl border border-slate-200">
                                <span className={LABEL+" mb-0"}>Total Payable</span>
                                <span className="text-2xl font-bold text-orange-500">₹{dynamicTotal.toFixed(2)}</span>
                            </div>
                            <div><label className={LABEL}>Payment Method</label>
                                <select value={paymentMode} onChange={e=>setPaymentMode(e.target.value)} className={INPUT}>
                                    <option value="Credit Card">Credit / Debit Card</option>
                                    <option value="UPI">UPI / BHIM</option>
                                    <option value="Net Banking">Net Banking</option>
                                </select>
                            </div>
                            <button onClick={executeBookingTransaction} disabled={paymentProcessing}
                                    className="w-full bg-emerald-600 text-white font-semibold py-3 rounded-xl hover:bg-emerald-700 transition text-sm flex justify-center items-center gap-2 disabled:opacity-60">
                                {paymentProcessing ? <><Loader2 className="animate-spin" size={16}/>Processing...</> : <><CheckCircle2 size={16}/>Confirm Payment</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── FULL TIMETABLE MODAL ─────────────────────────────────────── */}
            {routeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm" onClick={()=>setRouteModal(null)}>
                    <div className={`${CARD} w-full max-w-2xl overflow-hidden`} onClick={e=>e.stopPropagation()}>
                        <div className="bg-blue-950 px-6 py-4 text-white flex justify-between items-center">
                            <div>
                                <h3 className="font-semibold text-sm flex items-center gap-2"><Map size={16} className="opacity-70"/>Full Timetable</h3>
                                <p className="text-blue-300 text-xs mt-0.5">{routeModalTitle}</p>
                            </div>
                            <button onClick={()=>setRouteModal(null)} className="hover:bg-white/10 p-1.5 rounded-lg transition"><X size={18}/></button>
                        </div>
                        <div className="max-h-[65vh] overflow-y-auto custom-scrollbar">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-50 sticky top-0">
                                <tr>{['#','Station','Type','Arrives','Departs','Halt', ...(isAdmin ? ['Actions'] : [])].map(h=>(
                                    <th key={h} className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">{h}</th>
                                ))}</tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                {routeModal.rows.length===0
                                    ? <tr><td colSpan="6" className="px-5 py-8 text-center text-slate-400">No stops configured.</td></tr>
                                    : routeModal.rows.map((r,i)=>(
                                        <tr key={i} className={`transition ${r.stop_type==='source'?'bg-blue-50/60':r.stop_type==='dest'?'bg-emerald-50/60':'hover:bg-slate-50'}`}>
                                            <td className="px-4 py-3.5 text-slate-400 text-xs font-mono">{i+1}</td>
                                            <td className="px-4 py-3.5">
                                                <p className="font-semibold text-slate-800">{r.station_name}</p>
                                                <p className="text-xs text-slate-400 font-mono">{r.station_code}</p>
                                            </td>
                                            <td className="px-4 py-3.5"><StopTypeBadge type={r.stop_type}/></td>
                                            <td className="px-4 py-3.5 text-slate-600">{r.arrival_time || '—'}</td>
                                            <td className="px-4 py-3.5 text-slate-600">{r.departure_time || '—'}</td>
                                            <td className="px-4 py-3.5">
                                                {r.stop_type==='stop'
                                                    ? <span className="text-xs font-semibold text-orange-600 bg-orange-50 px-2 py-1 rounded-lg border border-orange-100">{r.halt_duration}m</span>
                                                    : <span className="text-slate-300 text-xs">—</span>}
                                            </td>
                                            {isAdmin && (
                                                <td className="px-4 py-3.5">
                                                    {r.stop_type==='stop' && (
                                                        <div className="flex gap-1">
                                                            <button onClick={()=>setEditStopModal({train_no: routeModal.train_no, station_code: r.station_code, station_name: r.station_name, arrival_time: r.arrival_time, departure_time: r.departure_time})}
                                                                    className="p-1.5 rounded-lg border border-slate-200 text-blue-500 hover:bg-blue-50 hover:border-blue-300 transition">
                                                                <Pencil size={13}/>
                                                            </button>
                                                            <button onClick={()=>handleDeleteStop(routeModal.train_no, r.station_code, r.station_name)}
                                                                    className="p-1.5 rounded-lg border border-slate-200 text-red-400 hover:bg-red-50 hover:border-red-300 transition">
                                                                <Trash2 size={13}/>
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))
                                }
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ── EDIT STOP MODAL ─────────────────────────────────────────── */}
            {editStopModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
                    <div className={`${CARD} w-full max-w-sm overflow-hidden`}>
                        <div className="bg-blue-950 px-6 py-4 text-white flex justify-between items-center">
                            <h3 className="font-semibold text-sm flex items-center gap-2"><Pencil size={15}/>Edit Stop</h3>
                            <button onClick={()=>setEditStopModal(null)} className="hover:bg-white/10 p-1.5 rounded-lg"><X size={18}/></button>
                        </div>
                        <form onSubmit={handleUpdateStop} className="p-6 space-y-4">
                            <div className="bg-slate-50 px-4 py-3 rounded-xl border border-slate-200 mb-2">
                                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Station</p>
                                <p className="font-bold text-slate-800">{editStopModal.station_name} <span className="text-slate-400 font-mono text-xs">({editStopModal.station_code})</span></p>
                            </div>
                            <div><label className={LABEL}>Arrival Time</label>
                                <input name="arrival_time" type="time" defaultValue={editStopModal.arrival_time} required className={INPUT}/>
                            </div>
                            <div><label className={LABEL}>Departure Time</label>
                                <input name="departure_time" type="time" defaultValue={editStopModal.departure_time} required className={INPUT}/>
                            </div>
                            <p className="text-xs text-slate-400">Halt duration will be auto-calculated.</p>
                            <button type="submit" className={BTN_PRIMARY+" w-full flex items-center justify-center gap-2"}><Save size={14}/>Update Stop</button>
                        </form>
                    </div>
                </div>
            )}

            {/* ── EDIT TRAIN MODAL ─────────────────────────────────────────── */}
            {editTrainModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
                    <div className={`${CARD} w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col`}>
                        <div className="bg-blue-950 px-6 py-4 text-white flex justify-between items-center shrink-0">
                            <div>
                                <h3 className="font-semibold text-sm flex items-center gap-2"><Pencil size={15}/>Edit Train</h3>
                                <p className="text-blue-300 text-xs">#{editTrainModal.train_no} · {editTrainModal.train_name}</p>
                            </div>
                            <button onClick={()=>setEditTrainModal(null)} className="hover:bg-white/10 p-1.5 rounded-lg"><X size={18}/></button>
                        </div>
                        <form onSubmit={handleUpdateTrain} className="p-6 grid grid-cols-4 gap-4 overflow-y-auto custom-scrollbar">
                            <div className="col-span-2">
                                <label className={LABEL}>Train Name</label>
                                <input name="train_name" defaultValue={editTrainModal.train_name} required className={INPUT}/>
                            </div>
                            <div>
                                <label className={LABEL}>Type</label>
                                <select name="type" defaultValue={editTrainModal.type} className={INPUT}>
                                    <option>Superfast</option><option>Express</option><option>Rajdhani</option>
                                </select>
                            </div>
                            <div>
                                <label className={LABEL}>Coaches</label>
                                <input name="total_coaches" type="number" defaultValue={editTrainModal.total_coaches} required className={INPUT}/>
                            </div>
                            <div className="col-span-2">
                                <label className={LABEL}>Base Fare (₹)</label>
                                <input name="base_fare" type="number" defaultValue={editTrainModal.base_fare} required className={INPUT}/>
                            </div>
                            <div className="col-span-4">
                                <label className={LABEL}>Operating Days</label>
                                <div className="flex flex-wrap gap-2 mt-1">
                                    {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>(
                                        <label key={day} className={`flex items-center cursor-pointer select-none text-xs font-semibold px-4 py-2 rounded-lg border transition ${editTrainDays[day]?'bg-orange-500 border-orange-500 text-white':'bg-white border-slate-200 text-slate-500 hover:border-slate-300'}`}>
                                            <input type="checkbox" checked={editTrainDays[day]} onChange={()=>toggleEditDay(day)} className="hidden"/>{day}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="col-span-2">
                                <label className={LABEL}>Origin Station</label>
                                <select name="source" defaultValue={editTrainModal.source} required className={INPUT}>
                                    <option value="">Select...</option>
                                    {stations.map(s=><option key={s.station_code} value={s.station_code}>{s.station_code} – {s.station_name}</option>)}
                                </select>
                            </div>
                            <div className="col-span-2">
                                <label className={LABEL}>Departure Time</label>
                                <input name="dep_time" type="time" defaultValue={editTrainModal.departure_time} required className={INPUT}/>
                            </div>
                            <div className="col-span-2">
                                <label className={LABEL}>Destination Station</label>
                                <select name="dest" defaultValue={editTrainModal.dest} required className={INPUT}>
                                    <option value="">Select...</option>
                                    {stations.map(s=><option key={s.station_code} value={s.station_code}>{s.station_code} – {s.station_name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className={LABEL}>Arrival Time</label>
                                <input name="arr_time" type="time" defaultValue={editTrainModal.arrival_time} required className={INPUT}/>
                            </div>
                            <div>
                                <label className={LABEL}>Arrival Day</label>
                                <select name="journey_day" defaultValue={editTrainModal.journey_day||1} className={INPUT}>
                                    <option value="1">Day 1</option><option value="2">Day 2</option>
                                </select>
                            </div>
                            <div className="col-span-4 pt-2">
                                <button type="submit" className={BTN_PRIMARY+" w-full flex items-center justify-center gap-2"}><Save size={14}/>Save Changes</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── PROFILE MODAL ─────────────────────────────────────────────── */}
            {profileModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm">
                    <div className={`${CARD} w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col`}>
                        <div className="bg-blue-950 px-6 py-4 text-white flex justify-between items-center shrink-0">
                            <div>
                                <h3 className="font-semibold text-sm flex items-center gap-2"><Settings size={15}/>Edit Profile</h3>
                                <p className="text-blue-300 text-xs">{currentUser.user_id}</p>
                            </div>
                            <button onClick={()=>setProfileModal(false)} className="hover:bg-white/10 p-1.5 rounded-lg"><X size={18}/></button>
                        </div>
                        <form onSubmit={handleProfileUpdate} className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-700 font-medium">
                                ⚠ Changing your User ID will update all linked bookings. You'll be signed out automatically.
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="col-span-2">
                                    <label className={LABEL}>User ID</label>
                                    <input value={profileForm.new_user_id||''} onChange={e=>setProfileForm(f=>({...f,new_user_id:e.target.value}))} required className={INPUT}/>
                                </div>
                                <div>
                                    <label className={LABEL}>First Name</label>
                                    <input value={profileForm.first_name||''} onChange={e=>setProfileForm(f=>({...f,first_name:e.target.value}))} required className={INPUT}/>
                                </div>
                                <div>
                                    <label className={LABEL}>Last Name</label>
                                    <input value={profileForm.last_name||''} onChange={e=>setProfileForm(f=>({...f,last_name:e.target.value}))} required className={INPUT}/>
                                </div>
                                <div>
                                    <label className={LABEL}>Age</label>
                                    <input type="number" value={profileForm.age||''} onChange={e=>setProfileForm(f=>({...f,age:e.target.value}))} required className={INPUT}/>
                                </div>
                                <div>
                                    <label className={LABEL}>Gender</label>
                                    <select value={profileForm.gender||'M'} onChange={e=>setProfileForm(f=>({...f,gender:e.target.value}))} className={INPUT}>
                                        <option value="M">Male</option><option value="F">Female</option>
                                    </select>
                                </div>
                                <div className="col-span-2">
                                    <label className={LABEL}>Email</label>
                                    <input type="email" value={profileForm.email||''} onChange={e=>setProfileForm(f=>({...f,email:e.target.value}))} required className={INPUT}/>
                                </div>
                                <div className="col-span-2">
                                    <label className={LABEL}>Phone</label>
                                    <input value={profileForm.phone||''} onChange={e=>setProfileForm(f=>({...f,phone:e.target.value}))} className={INPUT}/>
                                </div>
                                <div className="col-span-2">
                                    <label className={LABEL}>Password</label>
                                    <input type="password" value={profileForm.password||''} onChange={e=>setProfileForm(f=>({...f,password:e.target.value}))} required className={INPUT}/>
                                </div>
                                <div className="col-span-2">
                                    <label className={LABEL}>Security Question</label>
                                    <select value={profileForm.security_ques||''} onChange={e=>setProfileForm(f=>({...f,security_ques:e.target.value}))} required className={INPUT}>
                                        <option value="">Select...</option>
                                        <option>What is your pet's name?</option>
                                        <option>What is your mother's maiden name?</option>
                                        <option>What city were you born in?</option>
                                    </select>
                                </div>
                                <div className="col-span-2">
                                    <label className={LABEL}>Security Answer</label>
                                    <input value={profileForm.security_ans||''} onChange={e=>setProfileForm(f=>({...f,security_ans:e.target.value}))} required className={INPUT}/>
                                </div>
                            </div>
                            <button type="submit" className={BTN_PRIMARY+" w-full flex items-center justify-center gap-2 mt-2"}><Save size={14}/>Save Profile</button>
                        </form>
                    </div>
                </div>
            )}

            {/* ── SIDEBAR ───────────────────────────────────────────────────── */}
            <aside className="w-64 shrink-0 bg-blue-950 text-white flex flex-col shadow-xl z-20">
                <div className="px-6 py-5 border-b border-white/10 flex items-center gap-3">
                    <div className="bg-orange-500 w-9 h-9 rounded-xl flex items-center justify-center shrink-0"><Train size={18} className="text-white"/></div>
                    <span className="font-bold text-lg tracking-tight">IRCTC</span>
                </div>
                <nav className="flex-1 p-4 space-y-1 overflow-y-auto custom-scrollbar">
                    <p className="text-xs font-semibold text-blue-300/60 uppercase tracking-wider px-3 pt-2 pb-2">Menu</p>
                    {navItems.map((item,i)=>{
                        const isFirst = i>0 && item.section;
                        return (
                            <React.Fragment key={item.id}>
                                {isFirst && <p className="text-xs font-semibold text-blue-300/60 uppercase tracking-wider px-3 pt-4 pb-2">Admin</p>}
                                <button onClick={()=>setActiveTab(item.id)}
                                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition text-sm font-medium ${activeTab===item.id?'bg-white/15 text-white':'text-blue-200 hover:bg-white/8 hover:text-white'}`}>
                                    <span className="opacity-70">{item.icon}</span>{item.label}
                                </button>
                            </React.Fragment>
                        );
                    })}
                </nav>
                <div className="px-4 py-4 border-t border-white/10">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <UserCircle size={20} className={isAdmin?'text-red-400 shrink-0':'text-orange-400 shrink-0'}/>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{currentUser.first_name}</p>
                                <p className="text-xs text-blue-300/60">{isAdmin?'Administrator':'Passenger'}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-1">
                            <button onClick={openProfile} title="Edit Profile" className="text-blue-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition shrink-0"><Settings size={15}/></button>
                            <button onClick={()=>setCurrentUser(null)} title="Sign Out" className="text-blue-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition shrink-0"><LogOut size={15}/></button>
                        </div>
                    </div>
                </div>
            </aside>

            {/* ── MAIN CONTENT ──────────────────────────────────────────────── */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center shrink-0">
                    <h2 className="text-base font-semibold text-slate-800">{TAB_TITLE[activeTab]}</h2>
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>DB Connected
                    </div>
                </header>

                <main className="flex-1 overflow-auto custom-scrollbar">
                    <div className="p-6 flex flex-col xl:flex-row gap-6 h-full">
                        <div className="flex-1 min-w-0 flex flex-col gap-6">

                            {/* SEARCH & BOOK */}
                            {activeTab==='search-trains' && (
                                <div className="flex flex-col gap-6">
                                    <div className={`${CARD} p-6`}>
                                        <form onSubmit={handleSearch} className="flex flex-wrap gap-4 items-end">
                                            <StationSearch label="Origin Station" stations={stations} value={sourceStation} onChange={setSourceStation} placeholder="Search origin..."/>
                                            <div className="hidden md:flex h-10 w-8 items-center justify-center text-slate-300 mt-5"><ArrowRight size={18}/></div>
                                            <StationSearch label="Destination Station" stations={stations} value={destStation} onChange={setDestStation} placeholder="Search destination..."/>
                                            <div className="flex-1 min-w-[150px]">
                                                <label className={LABEL}>Journey Date</label>
                                                <input required type="date" value={travelDate} onChange={e=>setTravelDate(e.target.value)} className={INPUT}/>
                                            </div>
                                            <button type="submit" className={BTN_ORANGE+" whitespace-nowrap"}>Search Trains</button>
                                        </form>
                                    </div>

                                    <div className="grid grid-cols-1 2xl:grid-cols-12 gap-6">
                                        <div className="2xl:col-span-5 space-y-4">
                                            {searchResults.length===0
                                                ? <div className="p-10 text-center text-slate-400 bg-white border border-dashed border-slate-300 rounded-3xl text-sm">Search for a route to see available trains.</div>
                                                : searchResults.map(s=>(
                                                    <div key={s.train_no} onClick={()=>setSelectedSchedule(s)}
                                                         className={`${CARD} p-5 cursor-pointer transition-all ${selectedSchedule?.train_no===s.train_no?'border-orange-400 ring-2 ring-orange-400/20 shadow-md':'hover:border-slate-300 hover:shadow-md'}`}>
                                                        <div className="flex justify-between items-start mb-3">
                                                            <div><p className="font-bold text-slate-800 text-base">{s.train_name}</p><p className="text-xs text-slate-400 font-medium">#{s.train_no}</p></div>
                                                            <div className="text-right"><p className="text-orange-500 font-bold text-lg">₹{s.fare_ac}</p><p className="text-xs text-slate-400">AC Fare</p></div>
                                                        </div>
                                                        <div className="flex justify-between items-center text-sm bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-100 mb-3">
                                                            <div><p className="font-semibold text-slate-800">{s.departure_time}</p><p className="text-xs text-slate-400">Departs</p></div>
                                                            <div className="flex-1 px-4 flex items-center"><div className="h-px w-full bg-slate-200"></div></div>
                                                            <div className="text-right"><p className="font-semibold text-slate-800">{s.arrival_time}</p><p className="text-xs text-slate-400">{s.journey_day>1?`Day ${s.journey_day}`:'Arrives'}</p></div>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex gap-2">
                                                                <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${s.avail_seats>0?'bg-emerald-50 text-emerald-700 border-emerald-200':'bg-red-50 text-red-600 border-red-200'}`}>AVL {s.avail_seats}</span>
                                                                {s.waiting_seats>0 && <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">WL {s.waiting_seats}</span>}
                                                            </div>
                                                            <button onClick={e=>{e.stopPropagation(); viewTimetable(s.train_no, s.train_name);}} className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"><Map size={12}/>View Route</button>
                                                        </div>
                                                    </div>
                                                ))
                                            }
                                        </div>

                                        <div className="2xl:col-span-7">
                                            <div className={`${CARD} overflow-hidden`}>
                                                <div className="bg-blue-950 px-6 py-4 text-white flex items-center justify-between">
                                                    <h3 className="font-semibold text-sm">Passenger Details</h3>
                                                    <span className="bg-orange-500 text-white text-xs font-semibold px-3 py-1 rounded-lg">{passengers.length} Passenger{passengers.length>1?'s':''}</span>
                                                </div>
                                                <form onSubmit={triggerPaymentGateway} className="p-6 space-y-5">
                                                    {!selectedSchedule && <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400 text-sm">Select a train to continue</div>}
                                                    <div className={`space-y-5 ${!selectedSchedule?'opacity-30 pointer-events-none':''}`}>
                                                        {passengers.map((p,idx)=>(
                                                            <div key={idx} className="p-5 border border-slate-200 rounded-2xl bg-slate-50/50 relative">
                                                                {passengers.length>1 && <button type="button" onClick={()=>removePassenger(idx)} className="absolute top-4 right-4 text-red-400 hover:bg-red-50 p-1.5 rounded-lg transition"><Trash2 size={15}/></button>}
                                                                <p className="text-xs font-semibold text-orange-600 uppercase tracking-wider mb-4 pb-3 border-b border-slate-200">Passenger {idx+1}</p>
                                                                <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                                                                    <div className="col-span-2"><label className={LABEL}>Name</label><input placeholder="Full name" type="text" value={p.name} onChange={e=>handlePassengerChange(idx,'name',e.target.value)} required className={INPUT}/></div>
                                                                    <div><label className={LABEL}>Age</label><input type="number" value={p.age} onChange={e=>handlePassengerChange(idx,'age',e.target.value)} required className={INPUT}/></div>
                                                                    <div><label className={LABEL}>Gender</label><select value={p.gender} onChange={e=>handlePassengerChange(idx,'gender',e.target.value)} className={INPUT}><option value="M">Male</option><option value="F">Female</option></select></div>
                                                                    <div className="col-span-2"><label className={LABEL}>Quota</label><select value={p.concession} onChange={e=>handlePassengerChange(idx,'concession',e.target.value)} className={INPUT}><option value="General">General</option><option value="Senior Citizen">Senior Citizen</option><option value="Ladies">Ladies</option></select></div>
                                                                    <div className="col-span-2"><label className={LABEL}>Class</label><select value={p.coach_class} onChange={e=>handlePassengerChange(idx,'coach_class',e.target.value)} className={INPUT}><option value="1A">First AC</option><option value="2A">Second AC</option><option value="3A">Third AC</option><option value="SL">Sleeper</option></select></div>
                                                                    <div className="col-span-2"><label className={LABEL}>Coach</label><input value={p.coach_no} readOnly className={INPUT+" bg-slate-100 cursor-not-allowed text-slate-500"}/></div>
                                                                    <div className="col-span-2"><label className={LABEL}>Berth Preference</label><select value={p.berth_choice} onChange={e=>handlePassengerChange(idx,'berth_choice',e.target.value)} className={INPUT}><option value="None">No Preference</option><option value="LB">Lower</option><option value="MB">Middle</option><option value="UB">Upper</option><option value="SL">Side Lower</option><option value="SU">Side Upper</option></select></div>
                                                                    <div className="col-span-6"><label className={LABEL}>Meal Order</label><select value={p.meal_id} onChange={e=>handlePassengerChange(idx,'meal_id',e.target.value)} className={INPUT}><option value="">No Meal</option>{meals.map(m=><option key={m.meal_id} value={m.meal_id}>{m.meal_name} (+₹{m.price})</option>)}</select></div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                        <button type="button" onClick={addPassenger} className="w-full py-3 border-2 border-dashed border-slate-300 bg-white text-slate-500 hover:text-orange-600 hover:border-orange-300 hover:bg-orange-50/50 font-semibold rounded-2xl transition text-sm">+ Add Passenger</button>
                                                    </div>
                                                    <div className="pt-4 border-t border-slate-200">
                                                        <button type="submit" disabled={!selectedSchedule} className="w-full bg-blue-950 text-white font-semibold rounded-2xl py-4 hover:bg-blue-900 disabled:opacity-40 transition flex justify-between items-center px-6 text-sm">
                                                            <span>Book Tickets</span>
                                                            <span className="bg-white/10 px-4 py-1.5 rounded-xl font-bold">₹{dynamicTotal.toFixed(2)}</span>
                                                        </button>
                                                    </div>
                                                </form>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* MY BOOKINGS */}
                            {activeTab==='my-bookings' && (
                                <div className="space-y-6 max-w-5xl mx-auto w-full">
                                    <div className={`${CARD} p-6`}>
                                        <div className="flex justify-between items-center mb-6 pb-5 border-b border-slate-100">
                                            <h3 className="font-bold text-slate-800">Booking History</h3>
                                            <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                                                {[{id:'upcoming',label:'Upcoming',icon:<Clock size={13}/>},{id:'past',label:'Past',icon:<History size={13}/>}].map(f=>(
                                                    <button key={f.id} onClick={()=>setBookingFilter(f.id)}
                                                            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wide transition ${bookingFilter===f.id?'bg-white text-slate-800 shadow-sm':'text-slate-500 hover:text-slate-700'}`}>
                                                        {f.icon}{f.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="space-y-5">
                                            {filteredBookings.length===0
                                                ? <div className="text-center py-16 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-400 text-sm">No bookings found.</div>
                                                : filteredBookings.map(t=>(
                                                    <div key={t.pnr_no} className="border border-slate-200 rounded-2xl overflow-hidden">
                                                        <div className="bg-blue-950 px-6 py-4 flex justify-between items-center">
                                                            <div><p className="text-xs text-blue-300 font-medium mb-0.5">PNR Number</p><p className="font-bold text-orange-400 text-lg font-mono">{t.pnr_no}</p></div>
                                                            <div className="flex items-center gap-3">
                                                                <StatusBadge status={t.status}/>
                                                                {t.status!=='Cancelled' && <button onClick={()=>handleCancelTicket(t.pnr_no)} className="text-xs text-red-400 hover:text-red-300 font-semibold underline">Cancel</button>}
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 px-6 py-4 bg-slate-50 border-b border-slate-100">
                                                            <div className="md:col-span-2">
                                                                <p className={LABEL}>Train</p>
                                                                <p className="font-bold text-slate-800">{t.train_name} <span className="text-orange-500 font-medium text-xs">#{t.train_no}</span></p>
                                                                <button onClick={()=>viewTimetable(t.train_no, t.train_name)} className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-0.5"><Map size={11}/>{t.source_station} → {t.dest_station}</button>
                                                            </div>
                                                            <div><p className={LABEL}>Journey Date</p><p className="font-semibold text-slate-800 text-sm">{new Date(t.journey_date).toLocaleDateString()}</p></div>
                                                            <div><p className={LABEL}>Booked On</p><p className="font-semibold text-slate-800 text-sm">{new Date(t.booking_date).toLocaleDateString()}</p></div>
                                                        </div>
                                                        <div className="px-6 py-4 bg-white">
                                                            <p className="text-xs font-semibold text-orange-600 uppercase tracking-wider mb-3">Passengers</p>
                                                            <div className="space-y-3">
                                                                {t.passengers?.map((p,i)=>(
                                                                    <div key={i} className={`grid grid-cols-1 sm:grid-cols-6 gap-4 text-sm border-l-2 pl-5 py-3 bg-slate-50 rounded-r-xl ${p.passenger_status==='WL'?'border-amber-400':'border-indigo-400'}`}>
                                                                        <div className="col-span-2"><p className="font-semibold text-slate-800">{p.name}</p><p className="text-xs text-slate-400">{p.age} · {p.gender} · {p.concession}</p></div>
                                                                        <div><p className={LABEL}>Coach</p><p className="font-bold text-slate-800">{p.coach_no}</p></div>
                                                                        <div><p className={LABEL}>Seat</p><p className="font-bold text-slate-800">{p.seat_no===0?'WL':p.seat_no}</p></div>
                                                                        <div className="col-span-2 flex items-center justify-end">
                                                                            {p.meal_name
                                                                                ? <span className="text-xs font-semibold text-orange-600 bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-100 flex items-center gap-1.5"><Utensils size={12}/>{p.meal_name}</span>
                                                                                : <span className="text-xs text-slate-300">No meal</span>}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))
                                            }
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ADMIN NETWORK */}
                            {activeTab==='admin-network' && isAdmin && (
                                <div className="space-y-6">
                                    <div className={`${CARD} p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4`}>
                                        <div>
                                            <div className="flex items-center gap-2 mb-1"><CalendarClock size={18} className="text-orange-500"/><h3 className="font-bold text-slate-800">Generate Train Schedules</h3></div>
                                            <p className="text-sm text-slate-500">Populates TRAIN_STATUS for next 14 days based on days of operation.</p>
                                        </div>
                                        <button onClick={handleGenerateSchedule} className={`${BTN_ORANGE} shrink-0`}>Generate Schedules</button>
                                    </div>

                                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                                        <div className="space-y-6">
                                            <div className={`${CARD} p-6`}>
                                                <h3 className="text-sm font-bold text-slate-800 mb-5 pb-4 border-b border-slate-100">Add Station</h3>
                                                <form onSubmit={handleAddStation} className="space-y-4">
                                                    <div><label className={LABEL}>Station Code</label><input name="station_code" placeholder="e.g. NDLS" required className={INPUT}/></div>
                                                    <div><label className={LABEL}>Station Name</label><input name="station_name" placeholder="e.g. New Delhi" required className={INPUT}/></div>
                                                    <div><label className={LABEL}>City</label><input name="city" placeholder="City" required className={INPUT}/></div>
                                                    <div><label className={LABEL}>Zone</label><input name="zone" placeholder="e.g. NR" required className={INPUT}/></div>
                                                    <button className={BTN_PRIMARY+" w-full"}>Add Station</button>
                                                </form>
                                            </div>
                                            <div className={`${CARD} p-6`}>
                                                <h3 className="text-sm font-bold text-slate-800 mb-5 pb-4 border-b border-slate-100">Add Meal Option</h3>
                                                <form onSubmit={handleAddMeal} className="space-y-4">
                                                    <div><label className={LABEL}>Meal Name</label><input name="meal_name" placeholder="e.g. Veg Thali" required className={INPUT}/></div>
                                                    <div className="grid grid-cols-2 gap-4">
                                                        <div><label className={LABEL}>Type</label><select name="type_of_meal" className={INPUT}><option>Veg</option><option>Non-Veg</option><option>Vegan</option></select></div>
                                                        <div><label className={LABEL}>Price (₹)</label><input name="price" type="number" placeholder="0" required className={INPUT}/></div>
                                                    </div>
                                                    <button className={BTN_PRIMARY+" w-full"}>Add Meal</button>
                                                </form>
                                            </div>
                                        </div>

                                        <div className="xl:col-span-2 space-y-6">
                                            <div className={`${CARD} p-6`}>
                                                <h3 className="text-sm font-bold text-slate-800 mb-5 pb-4 border-b border-slate-100">Add Train</h3>
                                                <form onSubmit={handleAddTrain} className="grid grid-cols-4 gap-4">
                                                    <div className="col-span-1"><label className={LABEL}>Train No.</label><input name="train_no" type="number" placeholder="12345" required className={INPUT}/></div>
                                                    <div className="col-span-2"><label className={LABEL}>Train Name</label><input name="train_name" placeholder="e.g. Rajdhani Express" required className={INPUT}/></div>
                                                    <div><label className={LABEL}>Type</label><select name="type" className={INPUT}><option>Superfast</option><option>Express</option><option>Rajdhani</option></select></div>
                                                    <div className="col-span-2"><label className={LABEL}>Total Coaches</label><input name="total_coaches" type="number" placeholder="20" required className={INPUT}/></div>
                                                    <div className="col-span-2"><label className={LABEL}>Base Fare (₹)</label><input name="base_fare" type="number" placeholder="500" required className={INPUT}/></div>
                                                    <div className="col-span-4">
                                                        <label className={LABEL}>Operating Days</label>
                                                        <div className="flex flex-wrap gap-2 mt-1">
                                                            {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>(
                                                                <label key={day} className={`flex items-center cursor-pointer select-none text-xs font-semibold px-4 py-2 rounded-lg border transition ${trainDays[day]?'bg-orange-500 border-orange-500 text-white':'bg-white border-slate-200 text-slate-500 hover:border-slate-300'}`}>
                                                                    <input type="checkbox" checked={trainDays[day]} onChange={()=>toggleDay(day)} className="hidden"/>{day}
                                                                </label>
                                                            ))}
                                                        </div>
                                                    </div>
                                                    <div className="col-span-2"><label className={LABEL}>Origin Station</label><select name="source" required className={INPUT}><option value="">Select...</option>{stations.map(s=><option key={s.station_code} value={s.station_code}>{s.station_code} – {s.station_name}</option>)}</select></div>
                                                    <div className="col-span-2"><label className={LABEL}>Departure Time</label><input name="dep_time" type="time" required className={INPUT}/></div>
                                                    <div className="col-span-2"><label className={LABEL}>Destination Station</label><select name="dest" required className={INPUT}><option value="">Select...</option>{stations.map(s=><option key={s.station_code} value={s.station_code}>{s.station_code} – {s.station_name}</option>)}</select></div>
                                                    <div><label className={LABEL}>Arrival Time</label><input name="arr_time" type="time" required className={INPUT}/></div>
                                                    <div><label className={LABEL}>Arrival Day</label><select name="journey_day" className={INPUT}><option value="1">Day 1</option><option value="2">Day 2</option></select></div>
                                                    <div className="col-span-4"><button className={BTN_PRIMARY+" w-full"}>Add Train</button></div>
                                                </form>
                                            </div>

                                            <div className={`${CARD} p-6`}>
                                                <h3 className="text-sm font-bold text-slate-800 mb-5 pb-4 border-b border-slate-100">Add Intermediate Stop</h3>
                                                <form onSubmit={handleAddStop} className="grid grid-cols-5 gap-4">
                                                    <div className="col-span-2"><label className={LABEL}>Train</label><select name="train_no" required className={INPUT}><option value="">Select train...</option>{adminTrains.map(t=><option key={t.train_no} value={t.train_no}>{t.train_name} ({t.train_no})</option>)}</select></div>
                                                    <div className="col-span-3"><label className={LABEL}>Halt Station</label><select name="station_code" required className={INPUT}><option value="">Select station...</option>{stations.map(s=><option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}</select></div>
                                                    <div className="col-span-2"><label className={LABEL}>Arrival Time</label><input name="arrival_time" type="time" required className={INPUT}/></div>
                                                    <div className="col-span-2"><label className={LABEL}>Departure Time</label><input name="departure_time" type="time" required className={INPUT}/></div>
                                                    <div className="col-span-1 flex items-end"><button className={BTN_PRIMARY+" w-full"}>Add</button></div>
                                                </form>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Active trains table */}
                                    <div className={`${CARD} overflow-hidden`}>
                                        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                                            <h3 className="text-sm font-bold text-slate-800">Active Trains</h3>
                                            <span className="text-xs text-slate-400">{adminTrains.length} records</span>
                                        </div>
                                        <div className="overflow-auto max-h-72 custom-scrollbar">
                                            <table className="w-full text-left text-sm">
                                                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                                                <tr>{['Train No','Name','Type','Route',''].map(h=>(
                                                    <th key={h} className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                                                ))}</tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                {adminTrains.map(t=>(
                                                    <tr key={t.train_no} className="hover:bg-slate-50 transition">
                                                        <td className="px-5 py-3.5 font-mono font-semibold text-blue-900">{t.train_no}</td>
                                                        <td className="px-5 py-3.5 font-medium text-slate-700">{t.train_name}</td>
                                                        <td className="px-5 py-3.5"><span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">{t.type}</span></td>
                                                        <td className="px-5 py-3.5 text-slate-600 text-sm">
                                                            <span className="font-mono">{t.source} → {t.dest}</span>
                                                            <span className="text-xs text-orange-600 font-medium ml-2">(Day {t.journey_day})</span>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            <div className="flex justify-end gap-1.5">
                                                                <button onClick={()=>viewTimetable(t.train_no, t.train_name)} title="View Timetable"
                                                                        className="text-blue-500 hover:text-white hover:bg-blue-500 p-1.5 rounded-lg transition border border-slate-200 hover:border-blue-500">
                                                                    <Map size={14}/>
                                                                </button>
                                                                <button onClick={()=>openEditTrain(t)} title="Edit Train"
                                                                        className="text-amber-500 hover:text-white hover:bg-amber-500 p-1.5 rounded-lg transition border border-slate-200 hover:border-amber-500">
                                                                    <Pencil size={14}/>
                                                                </button>
                                                                <button onClick={()=>{ if(window.confirm(`Delete train ${t.train_no}?`)) { fetch(`${API_BASE}/trains/${t.train_no}`,{method:'DELETE'}); fetchAdminTrains(); }}}
                                                                        title="Delete" className="text-red-400 hover:text-white hover:bg-red-500 p-1.5 rounded-lg transition border border-slate-200 hover:border-red-500">
                                                                    <Trash2 size={14}/>
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ADMIN REPORTS */}
                            {activeTab==='admin-reports' && isAdmin && (
                                <div className={`${CARD} overflow-hidden flex flex-col flex-1`}>
                                    <div className="bg-blue-950 px-6 py-4 text-white flex justify-between items-center">
                                        <h3 className="font-semibold text-sm">Master Ticket Records</h3>
                                        <span className="text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1 rounded-lg">Root Access</span>
                                    </div>
                                    <div className="overflow-auto flex-1 custom-scrollbar">
                                        <table className="w-full text-left text-sm">
                                            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                                            <tr>{['PNR','Booked By','Train','Route','Status',''].map(h=>(
                                                <th key={h} className="px-5 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                                            ))}</tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                            {adminTickets.map(t=>(
                                                <tr key={t.pnr_no} className="hover:bg-slate-50 transition group">
                                                    <td className="px-5 py-4 font-mono font-bold text-blue-900">{t.pnr_no}</td>
                                                    <td className="px-5 py-4 text-slate-600 font-medium">{t.booked_by}</td>
                                                    <td className="px-5 py-4"><p className="font-semibold text-slate-800">{t.train_name}</p><p className="text-xs text-orange-500 font-medium">#{t.train_no}</p></td>
                                                    <td className="px-5 py-4 text-xs font-mono text-slate-500">{t.source_station} → {t.dest_station}</td>
                                                    <td className="px-5 py-4"><StatusBadge status={t.status}/></td>
                                                    <td className="px-5 py-4 text-right">
                                                        {t.status!=='Cancelled'
                                                            ? <button onClick={()=>handleCancelTicket(t.pnr_no)} className="text-xs font-semibold text-red-500 hover:text-white hover:bg-red-500 px-3 py-1.5 rounded-lg border border-red-200 hover:border-red-500 transition opacity-0 group-hover:opacity-100">Cancel</button>
                                                            : <span className="text-xs text-slate-300">—</span>}
                                                    </td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* SQL LOG PANEL */}
                        <div className="w-full xl:w-96 shrink-0 bg-slate-900 rounded-3xl flex flex-col overflow-hidden border border-white/8 max-h-[calc(100vh-8rem)]">
                            <div className="px-5 py-3.5 border-b border-white/8 flex justify-between items-center">
                                <span className="text-slate-400 font-mono text-xs font-semibold flex items-center gap-2"><Terminal size={14} className="text-orange-500"/>DB Engine</span>
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/70"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500/70"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/70 animate-pulse"></div>
                                </div>
                            </div>
                            <div className="p-5 flex-1 overflow-y-auto font-mono text-xs text-emerald-400/90 space-y-3 leading-relaxed custom-scrollbar">
                                {sqlLogs.map((log,i)=>(
                                    <div key={i} className={`border-b border-white/5 pb-3 ${log.startsWith('--')?'text-slate-500':''}`}>
                                        <span className="text-slate-600 mr-2 text-[10px]">[{new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}]</span>{log}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </main>
            </div>

            <style dangerouslySetInnerHTML={{ __html: `
                #root { width: 100% !important; min-height: 100vh !important; display: flex !important; }
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(100,116,139,0.2); border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(100,116,139,0.35); }
            `}} />
        </div>
    );
}