import React, { useState, useEffect, useMemo } from 'react';
import { Home, Train, Ticket, Database, Search, Trash2, X, Terminal, FileText, UserCircle, CreditCard, Utensils, Armchair, LogOut, ArrowRight, Plus, MapPin, CalendarClock, Save, Download, Map, ShieldCheck, CheckCircle2, Loader2, Route } from 'lucide-react';

export default function App() {
    const [currentUser, setCurrentUser] = useState(null);
    const [activeTab, setActiveTab] = useState('search-trains');
    const [sqlLogs, setSqlLogs] = useState(["-- System Initialized", "USE irctc_system;"]);

    const [stations, setStations] = useState([]);
    const [meals, setMeals] = useState([]);
    const [searchResults, setSearchResults] = useState([]);
    const [myBookings, setMyBookings] = useState([]);
    const [adminTickets, setAdminTickets] = useState([]);
    const [adminTrains, setAdminTrains] = useState([]);

    // Modals & Overlays
    const [routeModal, setRouteModal] = useState(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentProcessing, setPaymentProcessing] = useState(false);
    const [paymentMode, setPaymentMode] = useState('Credit Card');

    // Search State
    const [sourceStation, setSourceStation] = useState('');
    const [destStation, setDestStation] = useState('');
    const [travelDate, setTravelDate] = useState('');

    // Booking Form State
    const [selectedSchedule, setSelectedSchedule] = useState(null);
    const defaultPassenger = { name: '', age: '', gender: 'M', concession: 'General', berth_choice: 'None', meal_id: '', coach_class: '3A', coach_no: 'B1' };
    const [passengers, setPassengers] = useState([{ ...defaultPassenger }]);

    const API_BASE = 'http://localhost:5000/api';
    const addLog = (log) => setSqlLogs(prev => [...prev, log]);
    const isAdmin = currentUser?.user_id?.toLowerCase() === 'admin';

    useEffect(() => {
        fetch(`${API_BASE}/stations`).then(r => r.json()).then(setStations);
        fetch(`${API_BASE}/meals`).then(r => r.json()).then(setMeals);
    }, []);

    useEffect(() => {
        if (!currentUser) return;
        if (activeTab === 'my-bookings') fetchMyBookings();
        if (activeTab === 'admin-reports' && isAdmin) fetch(`${API_BASE}/tickets`).then(r=>r.json()).then(setAdminTickets);
        if (activeTab === 'admin-network' && isAdmin) fetchAdminTrains();
    }, [activeTab, currentUser, isAdmin]);

    const fetchAdminTrains = () => fetch(`${API_BASE}/trains`).then(r=>r.json()).then(setAdminTrains);

    // --- AUTHENTICATION ---
    const handleAuth = async (e, isLogin) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        addLog(`-- INITIATING ${isLogin ? 'LOGIN' : 'SIGNUP'}`);
        try {
            const res = await fetch(`${API_BASE}/auth/${isLogin ? 'login' : 'signup'}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (res.ok) {
                if (isLogin) {
                    setCurrentUser(data);
                    // Auto-route Admin to the Admin Network Dashboard
                    setActiveTab(data.user_id.toLowerCase() === 'admin' ? 'admin-network' : 'search-trains');
                } else {
                    alert("Signup Success! Please Login."); e.target.reset();
                }
            } else alert(`Error: ${data.error}`);
        } catch (err) { alert("Server error"); }
    };

    // --- SEARCH & ROUTES ---
    const handleSearch = async (e) => {
        e.preventDefault();
        addLog(`SELECT * FROM TRAIN_STATUS ts JOIN STARTS_FROM sf JOIN REACHES r WHERE sf.station_code='${sourceStation}' AND r.station_code='${destStation}' AND ts.journey_date='${travelDate}'`);
        const res = await fetch(`${API_BASE}/search?source=${sourceStation}&dest=${destStation}&date=${travelDate}`);
        const data = await res.json();
        setSearchResults(data);
        setSelectedSchedule(null);
        if(data.length === 0) alert("No trains found for this route and date!");
    };

    const viewRouteStops = async (train_no) => {
        addLog(`SELECT * FROM STOPS_AT WHERE train_no = ${train_no}`);
        const res = await fetch(`${API_BASE}/route/${train_no}`);
        setRouteModal(await res.json());
    };

    // --- PASSENGER LOGIC ---
    const handlePassengerChange = (index, field, value) => {
        const newPass = [...passengers];
        newPass[index][field] = value;
        if(field === 'coach_class') {
            if(value === '1A') newPass[index].coach_no = 'H1';
            else if(value === '2A') newPass[index].coach_no = 'A' + (Math.floor(Math.random()*2)+1);
            else if(value === '3A') newPass[index].coach_no = 'B' + (Math.floor(Math.random()*5)+1);
            else if(value === 'SL') newPass[index].coach_no = 'S' + (Math.floor(Math.random()*8)+1);
        }
        setPassengers(newPass);
    };
    const addPassenger = () => setPassengers([...passengers, { ...defaultPassenger }]);
    const removePassenger = (idx) => setPassengers(passengers.filter((_, i) => i !== idx));

    // --- PRICING ---
    const dynamicTotal = useMemo(() => {
        if (!selectedSchedule) return 0;
        let total = 0;
        passengers.forEach(p => {
            if (p.coach_class === '1A') total += Number(selectedSchedule.fare_ac) * 2;
            else if (p.coach_class === '2A') total += Number(selectedSchedule.fare_ac) * 1.5;
            else if (p.coach_class === '3A') total += Number(selectedSchedule.fare_ac);
            else if (p.coach_class === 'SL') total += Number(selectedSchedule.fare_sl);
            if (p.meal_id) total += Number(meals.find(m => m.meal_id == p.meal_id)?.price || 0);
        });
        return total;
    }, [passengers, selectedSchedule, meals]);

    // --- MOCK PAYMENT & FINAL BOOKING ---
    const triggerPaymentGateway = (e) => {
        e.preventDefault();
        if(passengers.some(p => p.name.trim() === '')) return alert("Fill all passenger names.");
        setShowPaymentModal(true);
    };

    const executeBookingTransaction = async () => {
        setPaymentProcessing(true);
        await new Promise(resolve => setTimeout(resolve, 1500));

        const d = new Date(selectedSchedule.journey_date);
        const safeDate = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

        const payload = {
            train_no: selectedSchedule.train_no,
            journey_date: safeDate,
            total_amount: dynamicTotal,
            user_id: currentUser.user_id,
            payment_mode: paymentMode,
            passengers: passengers
        };

        addLog(`BEGIN; -- ACID Transaction for User ${currentUser.user_id}`);
        try {
            const res = await fetch(`${API_BASE}/book`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            const data = await res.json();

            if(res.ok) {
                addLog(`COMMIT; -- Success`);
                alert(`Ticket Booked! PNR: ${data.pnr}\nStatus: ${data.final_status}`);
                setSearchResults([]); setSelectedSchedule(null); setActiveTab('my-bookings');
                setPassengers([{ ...defaultPassenger }]);
            } else {
                addLog(`ROLLBACK; -- Error: ${data.details}`);
                alert(`Booking Failed: ${data.details}`);
            }
        } catch (e) {
            alert("Server Error");
        }
        setPaymentProcessing(false);
        setShowPaymentModal(false);
    };

    // --- ADMIN NETWORK LOGIC ---
    const [trainDays, setTrainDays] = useState({ Sun: true, Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: true });
    const toggleDay = (day) => setTrainDays(prev => ({...prev, [day]: !prev[day]}));

    const handleAddTrain = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());

        const selectedDays = Object.entries(trainDays).filter(([d, v]) => v).map(([d]) => d);
        if(selectedDays.length === 0) return alert("Select at least one day of operation!");
        payload.days_of_operation = selectedDays.length === 7 ? 'Daily' : selectedDays.join(', ');

        payload.train_no = Number(payload.train_no);
        payload.total_coaches = Number(payload.total_coaches);
        payload.base_fare = Number(payload.base_fare);
        payload.journey_day = Number(payload.journey_day);

        await fetch(`${API_BASE}/trains`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`BEGIN; INSERT INTO TRAIN (..., base_fare)... INSERT INTO STARTS_FROM... INSERT INTO REACHES... COMMIT;`);
        fetchAdminTrains(); e.target.reset();
    };

    const handleAddStation = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        await fetch(`${API_BASE}/stations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`INSERT INTO STATION...`);
        fetch(`${API_BASE}/stations`).then(r => r.json()).then(setStations); e.target.reset();
        alert("Station Added!");
    };

    const handleAddMeal = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        await fetch(`${API_BASE}/meals`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`INSERT INTO MEAL...`);
        fetch(`${API_BASE}/meals`).then(r => r.json()).then(setMeals); e.target.reset();
        alert("New Meal Option Added!");
    };

    const handleAddStop = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.train_no = Number(payload.train_no);

        // We removed payload.halt_duration here because the backend handles it mathematically now
        await fetch(`${API_BASE}/stops`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`INSERT INTO STOPS_AT (train_no, station_code, arrival_time, departure_time, halt_duration) [Halt Auto-Calculated]...`);
        e.target.reset();
        alert("Intermediate Stop Added Successfully!");
    };

    const handleGenerateSchedule = async () => {
        addLog(`-- Generating schedules dynamically based on days_of_operation`);
        const res = await fetch(`${API_BASE}/admin/generate-schedule`, { method: 'POST' });
        const data = await res.json();
        alert(data.message);
        addLog(data.message);
    };

    const fetchMyBookings = async () => setMyBookings(await (await fetch(`${API_BASE}/my-bookings/${currentUser.user_id}`)).json());

    const handleCancelTicket = async (pnr_no) => {
        if(!window.confirm(`Are you sure you want to cancel PNR ${pnr_no}?`)) return;
        await fetch(`${API_BASE}/tickets/${pnr_no}/cancel`, { method: 'PUT' });
        addLog(`UPDATE TICKET SET status = 'Cancelled' WHERE pnr_no = '${pnr_no}';`);
        if(activeTab === 'my-bookings') fetchMyBookings();
        else fetch(`${API_BASE}/tickets`).then(r=>r.json()).then(setAdminTickets);
    };

    // ==========================================
    // RENDER AUTH SCREEN
    // ==========================================
    if (!currentUser) {
        return (
            <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl flex overflow-hidden text-slate-900 border border-slate-200">
                    <div className="w-1/2 bg-blue-950 p-12 text-white flex flex-col justify-center relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500 rounded-bl-full opacity-90 transform translate-x-10 -translate-y-10"></div>
                        <Train size={64} className="mb-6 text-orange-500" />
                        <h1 className="text-4xl font-bold mb-4">IRCTC Connect</h1>
                        <p className="text-blue-200 mb-8">Full-stack Database Application. ACID Transactions & Role-Based Access Control.</p>
                        <div className="bg-blue-900/50 p-4 rounded-lg border border-blue-800 text-sm mt-4">
                            <strong>Admin Access:</strong> Create an account with the User ID <code>admin</code> to unlock Network Management tools.
                        </div>
                    </div>
                    <div className="w-1/2 p-12 overflow-y-auto max-h-[90vh] bg-white">
                        <h2 className="text-xl font-bold text-blue-950 mb-4">Login</h2>
                        <form onSubmit={(e) => handleAuth(e, true)} className="space-y-4 mb-8 border-b pb-8">
                            <input name="user_id" placeholder="User ID" required className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none" />
                            <input name="password" type="password" placeholder="Password" required className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none" />
                            <button className="w-full bg-orange-500 text-white font-bold p-2.5 rounded hover:bg-orange-600 transition shadow-md">Secure Login</button>
                        </form>

                        <h2 className="text-xl font-bold text-blue-950 mb-4">Create Account</h2>
                        <form onSubmit={(e) => handleAuth(e, false)} className="grid grid-cols-2 gap-3 text-sm">
                            <input name="user_id" placeholder="User ID" required className="p-2 border rounded outline-none" />
                            <input name="password" type="password" placeholder="Password" required className="p-2 border rounded outline-none" />
                            <input name="first_name" placeholder="First Name" required className="p-2 border rounded outline-none" />
                            <input name="last_name" placeholder="Last Name" required className="p-2 border rounded outline-none" />
                            <input name="age" type="number" placeholder="Age" required className="p-2 border rounded outline-none" />
                            <select name="gender" className="p-2 border rounded outline-none"><option value="M">Male</option><option value="F">Female</option></select>
                            <input name="email" type="email" placeholder="Email" required className="col-span-2 p-2 border rounded outline-none" />

                            <select name="security_ques" required className="col-span-2 p-2 border border-slate-300 rounded outline-none bg-slate-50 font-medium text-blue-900">
                                <option value="">Select Security Question...</option>
                                <option value="What is your pet's name?">What is your pet's name?</option>
                                <option value="What is your mother's maiden name?">What is your mother's maiden name?</option>
                                <option value="What city were you born in?">What city were you born in?</option>
                            </select>
                            <input name="security_ans" placeholder="Security Answer" required className="col-span-2 p-2 border rounded outline-none bg-slate-50" />

                            <button className="col-span-2 bg-blue-950 text-white font-bold p-2.5 rounded hover:bg-blue-900 transition shadow-md mt-2">Register Account</button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }

    // ==========================================
    // MAIN DASHBOARD UI
    // ==========================================
    return (
        <div className="flex h-screen w-full max-w-full overflow-hidden bg-slate-50 font-sans text-slate-800">

            {/* OVERLAY: Mock Payment Gateway */}
            {showPaymentModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="bg-blue-950 p-6 text-white text-center relative">
                            <ShieldCheck size={48} className="mx-auto mb-3 text-emerald-400" />
                            <h2 className="text-2xl font-bold tracking-wider">IRCTC SecurePay</h2>
                            <p className="text-blue-200 text-sm">Do not refresh this page</p>
                            <button onClick={() => !paymentProcessing && setShowPaymentModal(false)} className="absolute top-4 right-4 text-blue-300 hover:text-white"><X/></button>
                        </div>
                        <div className="p-8">
                            <div className="flex justify-between items-center bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6">
                                <span className="font-bold text-slate-600">Total Payable Amount:</span>
                                <span className="text-2xl font-black text-orange-600">₹{dynamicTotal.toFixed(2)}</span>
                            </div>

                            <label className="block text-sm font-bold text-slate-700 mb-2">Payment Method</label>
                            <select value={paymentMode} onChange={(e)=>setPaymentMode(e.target.value)} className="w-full p-3 border rounded-lg mb-4 outline-none focus:ring-2 focus:ring-blue-500 font-bold text-blue-950">
                                <option value="Credit Card">Credit / Debit Card</option>
                                <option value="UPI">UPI / BHIM</option>
                                <option value="Net Banking">Net Banking</option>
                            </select>

                            {paymentMode === 'Credit Card' && (
                                <div className="space-y-3 mb-6">
                                    <input placeholder="Card Number (Mock)" className="w-full p-3 border rounded outline-none bg-slate-50 font-mono tracking-widest" maxLength="16" defaultValue="4111222233334444"/>
                                    <div className="flex gap-3">
                                        <input placeholder="MM/YY" className="w-1/2 p-3 border rounded outline-none bg-slate-50" defaultValue="12/28"/>
                                        <input placeholder="CVV" type="password" className="w-1/2 p-3 border rounded outline-none bg-slate-50" defaultValue="123" maxLength="3"/>
                                    </div>
                                </div>
                            )}
                            {paymentMode === 'UPI' && (
                                <input placeholder="Enter UPI ID (e.g. user@okhdfc)" className="w-full p-3 border rounded outline-none bg-slate-50 mb-6 font-mono" defaultValue="irctc_demo@upi"/>
                            )}

                            <button onClick={executeBookingTransaction} disabled={paymentProcessing} className="w-full bg-emerald-600 text-white font-bold p-4 rounded-xl hover:bg-emerald-700 transition shadow-lg flex justify-center items-center text-lg disabled:opacity-70 disabled:cursor-not-allowed">
                                {paymentProcessing ? <><Loader2 className="animate-spin mr-2"/> Authenticating Bank...</> : <><CheckCircle2 className="mr-2"/> Pay ₹{dynamicTotal.toFixed(2)}</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* OVERLAY: Route Viewer */}
            {routeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70" onClick={() => setRouteModal(null)}>
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden" onClick={e => e.stopPropagation()}>
                        <div className="bg-blue-950 p-4 text-white flex justify-between">
                            <h3 className="font-bold flex items-center"><Map className="mr-2"/> Intermediate Route Stops</h3>
                            <button onClick={() => setRouteModal(null)}><X/></button>
                        </div>
                        <div className="p-0 max-h-[60vh] overflow-y-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-100 sticky top-0"><tr className="text-slate-600"><th className="p-3 border-b">Station</th><th className="p-3 border-b">Arrives</th><th className="p-3 border-b">Departs</th><th className="p-3 border-b">Halt</th></tr></thead>
                                <tbody className="divide-y">
                                {routeModal.length === 0 ? <tr><td colSpan="4" className="p-4 text-center">No intermediate stops configured for this train yet.</td></tr> : routeModal.map((r,i) => (
                                    <tr key={i} className="hover:bg-slate-50">
                                        <td className="p-3 font-bold text-blue-900">{r.station_name}</td>
                                        <td className="p-3">{r.arrival_time}</td><td className="p-3">{r.departure_time}</td>
                                        <td className="p-3 font-mono">{r.halt_duration} min</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* SIDEBAR (Role-Based Rendering) */}
            <div className="w-64 shrink-0 bg-blue-950 text-white flex flex-col shadow-2xl z-20">
                <div className="p-6 border-b border-blue-900 flex items-center space-x-3">
                    <Train className="text-orange-500" size={28} />
                    <h1 className="text-xl font-bold tracking-widest">IRCTC</h1>
                </div>
                <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
                    <div className="text-xs font-bold text-blue-300 uppercase mb-2 mt-2">User Portal</div>
                    <button onClick={() => setActiveTab('search-trains')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'search-trains' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                        <Search size={20} /> <span>Search & Book</span>
                    </button>
                    <button onClick={() => setActiveTab('my-bookings')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'my-bookings' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                        <Ticket size={20} /> <span>My Bookings</span>
                    </button>

                    {/* Admin Tools ONLY visible to 'admin' */}
                    {isAdmin && (
                        <>
                            <div className="pt-6 pb-2 text-xs font-bold text-blue-300 uppercase">Admin Logs</div>
                            <button onClick={() => setActiveTab('admin-network')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'admin-network' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                                <MapPin size={20} /> <span>Manage Network</span>
                            </button>
                            <button onClick={() => setActiveTab('admin-reports')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'admin-reports' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                                <FileText size={20} /> <span>Master Records</span>
                            </button>
                        </>
                    )}
                </nav>
                <div className="p-4 border-t border-blue-900 bg-blue-950 flex items-center justify-between shrink-0 shadow-inner">
                    <div className="flex items-center space-x-2">
                        <UserCircle className={isAdmin ? "text-red-400" : "text-orange-400"} />
                        <span className="text-sm font-bold truncate max-w-[120px]">
              {currentUser.first_name} {isAdmin && <span className="text-[10px] bg-red-500 text-white px-1 rounded ml-1">ADMIN</span>}
            </span>
                    </div>
                    <button onClick={() => setCurrentUser(null)} className="text-blue-300 hover:text-orange-400 transition"><LogOut size={18}/></button>
                </div>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col min-w-0 bg-slate-50">
                <header className="bg-white shadow-sm p-4 flex justify-between items-center z-10 shrink-0 border-b border-slate-200">
                    <h2 className="text-2xl font-bold capitalize text-blue-950">{activeTab.replace('-', ' ')}</h2>
                </header>

                <main className="flex-1 overflow-auto p-4 lg:p-6 flex flex-col xl:flex-row gap-6">
                    <div className="flex-[2] flex flex-col gap-6 min-w-0">

                        {/* --- TAB: SEARCH & BOOK --- */}
                        {activeTab === 'search-trains' && (
                            <div className="flex flex-col gap-6">
                                <div className="bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                    <form onSubmit={handleSearch} className="flex flex-wrap gap-4 items-end">
                                        <div className="flex-1 min-w-[200px]">
                                            <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Source</label>
                                            <select required value={sourceStation} onChange={e=>setSourceStation(e.target.value)} className="w-full p-3 bg-white border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none">
                                                <option value="">Select From...</option>{stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                            </select>
                                        </div>
                                        <ArrowRight className="text-slate-300 mb-4 hidden md:block" />
                                        <div className="flex-1 min-w-[200px]">
                                            <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Destination</label>
                                            <select required value={destStation} onChange={e=>setDestStation(e.target.value)} className="w-full p-3 bg-white border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none">
                                                <option value="">Select To...</option>{stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                            </select>
                                        </div>
                                        <div className="flex-1 min-w-[150px]">
                                            <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Date</label>
                                            <input required type="date" value={travelDate} onChange={e=>setTravelDate(e.target.value)} className="w-full p-3 bg-white border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none" />
                                        </div>
                                        <button type="submit" className="bg-orange-500 text-white font-bold px-8 py-3 rounded hover:bg-orange-600 shadow-md transition transform active:scale-95">Search</button>
                                    </form>
                                </div>

                                <div className="flex flex-col 2xl:flex-row gap-6">
                                    {/* Results Column */}
                                    <div className="flex-1 space-y-4">
                                        <h3 className="font-bold text-blue-950 text-lg">Available Trains</h3>
                                        {searchResults.length === 0 ? (
                                            <div className="p-8 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300">Run a search to find trains.</div>
                                        ) : searchResults.map(s => (
                                            <div key={s.train_no} className={`p-5 bg-white border rounded-xl transition-all shadow-sm ${selectedSchedule?.train_no === s.train_no ? 'border-orange-500 ring-2 ring-orange-200' : 'hover:border-orange-300'}`}>
                                                <div className="flex justify-between items-start mb-2 cursor-pointer" onClick={() => setSelectedSchedule(s)}>
                                                    <div>
                                                        <span className="font-bold text-lg text-blue-950 block leading-tight">{s.train_name} <span className="text-slate-400 text-sm">({s.train_no})</span></span>
                                                        <button onClick={(e) => { e.stopPropagation(); viewRouteStops(s.train_no); }} className="text-xs font-bold text-blue-600 hover:underline mt-1 flex items-center"><Route size={14} className="mr-1"/> View Full Route</button>
                                                    </div>
                                                    <span className="text-orange-600 font-bold text-xl">₹{s.fare_ac} <span className="text-xs text-slate-400 font-normal">Base</span></span>
                                                </div>
                                                <div className="flex justify-between text-sm text-slate-600 mb-3 bg-slate-50 p-2 rounded border border-slate-200 cursor-pointer" onClick={() => setSelectedSchedule(s)}>
                                                    <div><span className="font-bold text-blue-950">{s.departure_time}</span> Departs</div>
                                                    <div><span className="font-bold text-blue-950">{s.arrival_time}</span> {s.journey_day > 1 ? <span className="text-xs text-orange-600 font-bold">(Day {s.journey_day})</span> : 'Arrives'}</div>
                                                </div>
                                                <div className="flex space-x-2">
                                                    <div className={`font-mono px-3 py-1 rounded inline-block text-sm font-bold border shadow-sm ${s.avail_seats > 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'}`}>
                                                        Avail: {s.avail_seats}
                                                    </div>
                                                    {s.waiting_seats > 0 && (
                                                        <div className="font-mono bg-amber-50 text-amber-800 px-3 py-1 rounded inline-block text-sm font-bold border border-amber-200 shadow-sm">
                                                            WL: {s.waiting_seats}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Checkout Column */}
                                    <div className="flex-[1.8] bg-white rounded-xl shadow-md border border-slate-200 flex flex-col h-fit overflow-hidden">
                                        <div className="p-4 bg-blue-950 text-white border-b flex justify-between items-center">
                                            <h3 className="font-bold flex items-center">Passenger Details <span className="ml-2 text-xs font-bold bg-orange-500 px-2 py-0.5 rounded text-white">{passengers.length} Pax</span></h3>
                                            <div className="space-x-2">
                                                <button onClick={()=>{localStorage.setItem('irctc_saved_pax', JSON.stringify(passengers)); alert("Saved!");}} className="text-xs font-bold bg-blue-800 hover:bg-blue-700 px-3 py-1.5 rounded transition inline-flex items-center"><Save size={14} className="mr-1"/> Save</button>
                                                <button onClick={()=>{const s = localStorage.getItem('irctc_saved_pax'); if(s) setPassengers(JSON.parse(s));}} className="text-xs font-bold bg-blue-800 hover:bg-blue-700 px-3 py-1.5 rounded transition inline-flex items-center"><Download size={14} className="mr-1"/> Load</button>
                                            </div>
                                        </div>

                                        <form onSubmit={triggerPaymentGateway} className="p-6 space-y-4">
                                            {!selectedSchedule && <div className="text-sm text-blue-800 bg-blue-50 p-3 rounded border border-blue-200 font-medium">Select a train to unlock checkout.</div>}
                                            {selectedSchedule && selectedSchedule.avail_seats < passengers.length && <div className="text-sm text-red-800 bg-red-50 p-3 rounded border border-red-200 font-bold animate-pulse">Warning: Insufficient availability. This ticket will be Waitlisted (WL).</div>}

                                            <div className={`space-y-6 ${!selectedSchedule ? 'opacity-50 pointer-events-none' : ''}`}>
                                                {passengers.map((p, idx) => (
                                                    <div key={idx} className="p-4 border border-slate-200 rounded-lg bg-slate-50 relative shadow-sm">
                                                        {passengers.length > 1 && <button type="button" onClick={() => removePassenger(idx)} className="absolute top-2 right-2 text-red-500 hover:text-red-700 bg-red-50 p-1 rounded transition"><Trash2 size={16}/></button>}
                                                        <div className="font-bold text-orange-600 text-sm mb-3 border-b border-slate-200 pb-2">Passenger {idx + 1}</div>

                                                        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                                                            <div className="col-span-2"><input placeholder="Name" type="text" value={p.name} onChange={e=>handlePassengerChange(idx, 'name', e.target.value)} required className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500" /></div>
                                                            <div className="col-span-1"><input placeholder="Age" type="number" value={p.age} onChange={e=>handlePassengerChange(idx, 'age', e.target.value)} required className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500" /></div>
                                                            <div className="col-span-1"><select value={p.gender} onChange={e=>handlePassengerChange(idx, 'gender', e.target.value)} className="w-full p-2 bg-white border border-slate-300 rounded outline-none"><option value="M">M</option><option value="F">F</option></select></div>

                                                            <div className="col-span-2">
                                                                <select value={p.concession} onChange={e=>handlePassengerChange(idx, 'concession', e.target.value)} className="w-full p-2 bg-white border border-slate-300 font-bold text-blue-950 rounded outline-none focus:ring-1 focus:ring-orange-500">
                                                                    <option value="General">General Quota</option><option value="Senior Citizen">Senior Citizen</option><option value="Ladies">Ladies Quota</option><option value="Tatkal">Tatkal</option>
                                                                </select>
                                                            </div>

                                                            <div className="col-span-2"><select value={p.coach_class} onChange={e=>handlePassengerChange(idx, 'coach_class', e.target.value)} className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none font-bold"><option value="1A">First AC (1A)</option><option value="2A">Second AC (2A)</option><option value="3A">Third AC (3A)</option><option value="SL">Sleeper (SL)</option></select></div>
                                                            <div className="col-span-2"><input placeholder="Coach No" type="text" value={p.coach_no} readOnly className="w-full p-2 bg-slate-200 border border-slate-300 text-slate-600 rounded outline-none font-mono" title="Auto-assigned based on class"/></div>

                                                            <div className="col-span-2"><select value={p.berth_choice} onChange={e=>handlePassengerChange(idx, 'berth_choice', e.target.value)} className="w-full p-2 bg-white border border-slate-300 rounded outline-none"><option value="None">No Pref</option><option value="LB">Lower</option><option value="MB">Middle</option><option value="UB">Upper</option><option value="SL">Side Lower</option><option value="SU">Side Upper</option></select></div>
                                                            <div className="col-span-4"><select value={p.meal_id} onChange={e=>handlePassengerChange(idx, 'meal_id', e.target.value)} className="w-full p-2 bg-white border border-slate-300 rounded outline-none"><option value="">No Meal Selected</option>{meals.map(m => <option key={m.meal_id} value={m.meal_id}>{m.meal_name} (+₹{m.price})</option>)}</select></div>
                                                        </div>
                                                    </div>
                                                ))}
                                                <button type="button" onClick={addPassenger} className="w-full py-2 border-2 border-dashed border-orange-300 text-orange-600 font-bold rounded-lg hover:bg-orange-50 flex justify-center items-center transition"><Plus size={18} className="mr-1"/> Add Passenger</button>
                                            </div>

                                            <button type="submit" disabled={!selectedSchedule} className="w-full bg-orange-500 text-white font-bold rounded-xl p-4 hover:bg-orange-600 disabled:opacity-50 mt-4 shadow-lg text-lg transition flex justify-between items-center px-6">
                                                <span className="flex items-center"><CreditCard className="inline mr-2" size={20}/> Secure Checkout</span>
                                                <span>₹{dynamicTotal.toFixed(2)}</span>
                                            </button>
                                        </form>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* --- TAB: MY BOOKINGS --- */}
                        {activeTab === 'my-bookings' && (
                            <div className="space-y-6">
                                <h3 className="text-xl font-bold text-blue-950">Booking History for {currentUser.first_name}</h3>
                                {myBookings.length === 0 ? <p className="text-slate-500">No bookings found.</p> : myBookings.map(t => (
                                    <div key={t.pnr_no} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-md">
                                        <div className="bg-blue-950 p-4 flex justify-between items-center text-white">
                                            <div>
                                                <span className="text-xs font-bold text-blue-300 uppercase">PNR Number</span>
                                                <div className="font-bold text-xl text-orange-400 tracking-wider">{t.pnr_no}</div>
                                            </div>
                                            <div className="text-right">
                                                <span className={`px-4 py-1.5 rounded-full text-xs font-bold shadow-sm border ${t.status === 'Confirmed' ? 'bg-emerald-500 border-emerald-600' : t.status === 'WL' ? 'bg-amber-500 border-amber-600 text-white' : 'bg-red-500 border-red-600'}`}>{t.status === 'WL' ? 'WAITLISTED (WL)' : t.status}</span>
                                                {t.status !== 'Cancelled' && <button onClick={() => handleCancelTicket(t.pnr_no)} className="block mt-2 text-xs text-red-300 hover:text-red-100 underline transition ml-auto">Cancel Ticket</button>}
                                            </div>
                                        </div>
                                        <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-4 border-b border-slate-100 bg-slate-50">
                                            <div className="col-span-2"><span className="block text-xs font-bold text-slate-500 uppercase mb-1">Train Info</span><span className="font-bold text-blue-950 text-base">{t.train_name} <span className="text-orange-600">({t.train_no})</span></span></div>
                                            <div><span className="block text-xs font-bold text-slate-500 uppercase mb-1">Journey Date</span><span className="font-bold text-slate-800">{new Date(t.journey_date).toLocaleDateString()}</span></div>
                                            <div><span className="block text-xs font-bold text-slate-500 uppercase mb-1">Booking Date</span><span className="font-bold text-slate-800">{new Date(t.booking_date).toLocaleDateString()}</span></div>
                                        </div>
                                        <div className="bg-white p-5">
                                            <h4 className="text-xs font-bold text-orange-600 uppercase mb-3 border-b border-slate-100 pb-2">Passenger Details</h4>
                                            <div className="space-y-3">
                                                {t.passengers?.map((p, i) => (
                                                    <div key={i} className={`grid grid-cols-1 sm:grid-cols-5 gap-2 text-sm border-l-4 pl-4 py-1 bg-slate-50 rounded-r-lg ${p.passenger_status === 'WL' ? 'border-amber-500' : 'border-orange-500'}`}>
                                                        <div className="font-bold text-slate-800 text-base col-span-2">{p.name} <span className="text-slate-500 text-xs font-normal">({p.age}{p.gender} - {p.concession})</span></div>
                                                        <div className="text-slate-600 font-medium">Coach: <b className={`text-base ${p.passenger_status === 'WL' ? 'text-amber-600' : 'text-blue-900'}`}>{p.coach_no}</b></div>
                                                        <div className="text-slate-600 font-medium">Seat: <b className={`text-base ${p.passenger_status === 'WL' ? 'text-amber-600' : 'text-blue-900'}`}>{p.seat_no === 0 ? 'Waitlist' : p.seat_no}</b> <span className="text-xs">({p.berth_choice})</span></div>
                                                        {p.meal_name ? <div className="text-orange-600 font-bold"><Utensils size={14} className="inline mr-1"/>{p.meal_name}</div> : <div className="text-slate-400 italic text-xs">No Meal</div>}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* --- TAB: ADMIN NETWORK --- */}
                        {activeTab === 'admin-network' && isAdmin && (
                            <div className="flex flex-col gap-6">
                                {/* Schedule Generator */}
                                <div className="bg-gradient-to-r from-blue-950 to-blue-900 p-6 rounded-xl shadow-lg text-white flex justify-between items-center border border-blue-800">
                                    <div>
                                        <h3 className="text-xl font-bold flex items-center text-orange-400"><CalendarClock className="mr-2"/> Automated Schedule Generator</h3>
                                        <p className="text-blue-200 text-sm mt-2 max-w-lg">Reads checkboxes & base prices, then inserts dynamic <code>TRAIN_STATUS</code> records for 14 days.</p>
                                    </div>
                                    <button onClick={handleGenerateSchedule} className="bg-orange-500 text-white font-bold px-6 py-3 rounded-lg hover:bg-orange-600 shadow-lg whitespace-nowrap transition transform active:scale-95">
                                        Generate 14-Day Status
                                    </button>
                                </div>

                                {/* Form Grid */}
                                <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                                    {/* Left Column (Stations & Meals) */}
                                    <div className="space-y-6">
                                        {/* Add Station */}
                                        <div className="bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                            <h3 className="font-bold text-blue-950 mb-4 border-b pb-2 text-lg">Add New Station</h3>
                                            <form onSubmit={handleAddStation} className="space-y-3">
                                                <input name="station_code" placeholder="Code (e.g. BRC)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono uppercase" />
                                                <input name="station_name" placeholder="Name (e.g. Vadodara)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                                <input name="city" placeholder="City" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                                <input name="zone" placeholder="Zone (e.g. WR)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 uppercase" />
                                                <button className="w-full bg-blue-950 text-white font-bold p-3 rounded hover:bg-blue-900 mt-2 transition shadow">Add Station</button>
                                            </form>
                                        </div>

                                        {/* Add Meal */}
                                        <div className="bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                            <h3 className="font-bold text-blue-950 mb-4 border-b pb-2 text-lg">Add Catering Option</h3>
                                            <form onSubmit={handleAddMeal} className="space-y-3">
                                                <input name="meal_name" placeholder="Meal Name (e.g. Dosa)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                                <select name="type_of_meal" className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900">
                                                    <option>Veg</option><option>Non-Veg</option><option>Vegan</option>
                                                </select>
                                                <input name="price" type="number" placeholder="Price (₹)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                                <button className="w-full bg-blue-950 text-white font-bold p-3 rounded hover:bg-blue-900 mt-2 transition shadow">Add Food</button>
                                            </form>
                                        </div>
                                    </div>

                                    {/* Right Column (Trains & Routing) */}
                                    <div className="xl:col-span-2 space-y-6">
                                        <div className="bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                            <h3 className="font-bold text-blue-950 mb-4 border-b pb-2 text-lg">Add Train & Advanced Route Rules</h3>
                                            <form onSubmit={handleAddTrain} className="grid grid-cols-4 gap-4">
                                                <div className="col-span-1"><input name="train_no" type="number" placeholder="Train No" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" /></div>
                                                <div className="col-span-2"><input name="train_name" placeholder="Train Name" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" /></div>
                                                <div className="col-span-1"><select name="type" className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900"><option>Superfast</option><option>Express</option><option>Rajdhani</option></select></div>

                                                <div className="col-span-2"><input name="total_coaches" type="number" placeholder="Total Coaches" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" /></div>
                                                <div className="col-span-2"><input name="base_fare" type="number" placeholder="Base Fare (₹)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-bold text-emerald-700" title="Used to dynamically calculate AC/Sleeper fares"/></div>

                                                <div className="col-span-4 bg-slate-50 p-3 rounded border border-slate-200">
                                                    <label className="block text-xs font-bold text-blue-950 uppercase mb-2">Days of Operation</label>
                                                    <div className="flex flex-wrap gap-3">
                                                        {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => (
                                                            <label key={day} className="flex items-center space-x-1 cursor-pointer select-none text-sm font-medium text-slate-700">
                                                                <input type="checkbox" checked={trainDays[day]} onChange={() => toggleDay(day)} className="w-4 h-4 text-orange-500 rounded border-gray-300 focus:ring-orange-500" />
                                                                <span>{day}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div className="col-span-4 mt-2 pt-4 border-t border-slate-200 font-bold text-sm text-orange-600 uppercase">Start & End Terminals</div>

                                                <select name="source" required className="col-span-2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono font-bold">
                                                    <option value="">Source Station...</option>
                                                    {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_code} - {s.station_name}</option>)}
                                                </select>
                                                <input name="dep_time" type="time" required className="col-span-2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono" />

                                                <select name="dest" required className="col-span-2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono font-bold">
                                                    <option value="">Dest Station...</option>
                                                    {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_code} - {s.station_name}</option>)}
                                                </select>
                                                <div className="col-span-2 flex space-x-2">
                                                    <input name="arr_time" type="time" required className="w-1/2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono" />
                                                    <select name="journey_day" required className="w-1/2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-slate-100 text-slate-900 font-bold text-sm">
                                                        <option value="1">Reaches Day 1</option><option value="2">Reaches Day 2</option><option value="3">Reaches Day 3</option>
                                                    </select>
                                                </div>

                                                <button className="col-span-4 bg-orange-500 text-white font-bold p-3 rounded hover:bg-orange-600 mt-4 transition shadow-md text-lg">Save Master Train Profile</button>
                                            </form>
                                        </div>

                                        {/* NEW: Add Intermediate Stops */}
                                        <div className="bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                            <h3 className="font-bold text-blue-950 mb-4 border-b pb-2 text-lg">Add Intermediate Station Halt (STOPS_AT)</h3>
                                            <form onSubmit={handleAddStop} className="grid grid-cols-5 gap-3">
                                                <select name="train_no" required className="col-span-2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 text-sm">
                                                    <option value="">Select Train...</option>
                                                    {adminTrains.map(t => <option key={t.train_no} value={t.train_no}>{t.train_name} ({t.train_no})</option>)}
                                                </select>
                                                <select name="station_code" required className="col-span-3 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 text-sm">
                                                    <option value="">Intermediate Station...</option>
                                                    {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                                </select>
                                                <input name="arrival_time" type="time" required className="col-span-2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono text-sm" title="Arrival Time" />
                                                <input name="departure_time" type="time" required className="col-span-2 p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono text-sm" title="Departure Time" />

                                                {/* We completely removed the manual halt_duration input field! */}
                                                <button className="col-span-1 bg-blue-950 text-white font-bold p-2.5 rounded hover:bg-blue-900 transition shadow text-xs uppercase tracking-wider">Add Halt</button>
                                            </form>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white rounded-xl shadow-md border border-slate-200 p-4">
                                    <h3 className="font-bold text-blue-950 mb-3 text-lg">Current Trains Database</h3>
                                    <div className="overflow-auto max-h-64 rounded-lg border border-slate-200">
                                        <table className="w-full text-left text-sm">
                                            <thead className="bg-slate-100 sticky top-0"><tr className="text-slate-600 uppercase font-bold text-xs"><th className="p-3 border-b">No</th><th className="p-3 border-b">Name</th><th className="p-3 border-b">Type</th><th className="p-3 border-b">Route (Day)</th><th className="p-3 border-b text-center">Actions</th></tr></thead>
                                            <tbody className="divide-y divide-slate-100">
                                            {adminTrains.map(t => (
                                                <tr key={t.train_no} className="hover:bg-slate-50">
                                                    <td className="p-3 font-bold text-blue-900">{t.train_no}</td>
                                                    <td className="p-3 font-medium text-slate-800">{t.train_name}</td>
                                                    <td className="p-3"><span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-xs font-bold">{t.type}</span></td>
                                                    <td className="p-3 font-mono text-slate-600 bg-slate-50">{t.source} &rarr; {t.dest} <span className="text-orange-600 font-bold ml-1">(D{t.journey_day})</span></td>
                                                    <td className="p-3 text-center"><button onClick={() => { if(window.confirm(`Delete train ${t.train_no}?`)) { fetch(`${API_BASE}/trains/${t.train_no}`, {method:'DELETE'}); fetchAdminTrains(); } }} className="text-red-500 hover:text-red-700 bg-red-50 p-1.5 rounded transition"><Trash2 size={16}/></button></td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* --- TAB: ADMIN REPORTS --- */}
                        {activeTab === 'admin-reports' && isAdmin && (
                            <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden flex-1 flex flex-col">
                                <div className="p-4 bg-blue-950 text-white flex justify-between items-center border-b border-blue-900">
                                    <h3 className="font-bold text-lg">Master Ticket Log</h3>
                                    <div className="text-xs font-mono bg-blue-900 px-3 py-1 rounded border border-blue-800 text-emerald-400 font-bold">Admin Privileges Active</div>
                                </div>
                                <div className="overflow-auto flex-1 p-0">
                                    <table className="w-full text-left border-collapse text-sm">
                                        <thead className="bg-slate-50 sticky top-0 shadow-sm">
                                        <tr className="text-slate-600 text-xs uppercase font-bold">
                                            <th className="p-4 border-b border-slate-200">PNR</th>
                                            <th className="p-4 border-b border-slate-200">User</th>
                                            <th className="p-4 border-b border-slate-200">Train Info</th>
                                            <th className="p-4 border-b border-slate-200 text-center">Status</th>
                                            <th className="p-4 border-b border-slate-200 text-right">Admin Action</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                        {adminTickets.map(t => (
                                            <tr key={t.pnr_no} className="hover:bg-orange-50 transition text-slate-800 group">
                                                <td className="p-4 font-mono font-bold text-blue-900">{t.pnr_no}</td>
                                                <td className="p-4 font-medium">{t.booked_by}</td>
                                                <td className="p-4 font-bold">{t.train_name} <span className="text-xs text-orange-600">({t.train_no})</span></td>
                                                <td className="p-4 text-center">
                                                    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${t.status === 'Cancelled' ? 'bg-red-50 text-red-600 border-red-200' : t.status === 'WL' ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200'}`}>{t.status}</span>
                                                </td>
                                                <td className="p-4 text-right">
                                                    {t.status !== 'Cancelled' ? (
                                                        <button onClick={() => handleCancelTicket(t.pnr_no)} className="text-xs bg-white text-red-600 px-3 py-1.5 rounded border border-red-300 hover:bg-red-50 font-bold transition shadow-sm opacity-0 group-hover:opacity-100 focus:opacity-100">Cancel Booking</button>
                                                    ) : (
                                                        <span className="text-xs text-slate-400 italic">Voided</span>
                                                    )}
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
                    <div className="w-full lg:w-96 shrink-0 bg-slate-950 rounded-xl shadow-2xl flex flex-col overflow-hidden border border-slate-800 relative z-10 max-h-full">
                        <div className="bg-slate-900 p-4 border-b border-slate-800 flex justify-between items-center shadow-md">
              <span className="text-slate-300 font-mono text-sm font-bold flex items-center">
                <Terminal size={16} className="mr-2 text-orange-500"/> SQL Execution Log
              </span>
                            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                        </div>
                        <div className="p-5 flex-1 overflow-y-auto font-mono text-[11px] text-emerald-400 space-y-3 leading-relaxed">
                            {sqlLogs.map((log, i) => (
                                <div key={i} className={`border-b border-slate-800/50 pb-2 ${log.startsWith('--') ? 'text-slate-400 font-bold' : 'break-all'}`}>
                                    <span className="opacity-50 mr-2 select-none">{'>'}</span>{log}
                                </div>
                            ))}
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}