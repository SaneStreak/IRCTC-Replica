import React, { useState, useEffect } from 'react';
import { Home, Train, Ticket, Database, Search, Trash2, X, Terminal, FileText, UserCircle, CreditCard, Utensils, Armchair, LogOut, ArrowRight, Plus, MapPin, CalendarClock } from 'lucide-react';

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

    // Search State
    const [sourceStation, setSourceStation] = useState('');
    const [destStation, setDestStation] = useState('');
    const [travelDate, setTravelDate] = useState('');

    // Advanced Booking Form State (Array of Passengers)
    const [selectedSchedule, setSelectedSchedule] = useState(null);
    const [passengers, setPassengers] = useState([
        { name: '', age: '', gender: 'M', berth_choice: 'None', meal_id: '' }
    ]);

    const API_BASE = 'http://localhost:5000/api';
    const addLog = (log) => setSqlLogs(prev => [...prev, log]);

    // --- INITIAL DATA FETCH ---
    const fetchBaseData = async () => {
        fetch(`${API_BASE}/stations`).then(r => r.json()).then(setStations);
        fetch(`${API_BASE}/meals`).then(r => r.json()).then(setMeals);
    }

    useEffect(() => { fetchBaseData(); }, []);

    // --- TAB DATA FETCHING ---
    useEffect(() => {
        if (!currentUser) return;
        if (activeTab === 'my-bookings') fetchMyBookings();
        if (activeTab === 'admin-reports') fetchAdminTickets();
        if (activeTab === 'admin-network') fetchAdminTrains();
    }, [activeTab, currentUser]);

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
                if (isLogin) setCurrentUser(data);
                else { alert("Signup Success! Please Login."); e.target.reset(); }
            } else alert(`Error: ${data.error}`);
        } catch (err) { alert("Server error"); }
    };

    // --- SEARCH ---
    const handleSearch = async (e) => {
        e.preventDefault();
        addLog(`SELECT * FROM TRAIN_STATUS ts JOIN STARTS_FROM sf JOIN REACHES r WHERE sf.station_code='${sourceStation}' AND r.station_code='${destStation}' AND ts.journey_date='${travelDate}'`);
        const res = await fetch(`${API_BASE}/search?source=${sourceStation}&dest=${destStation}&date=${travelDate}`);
        const data = await res.json();
        setSearchResults(data);
        setSelectedSchedule(null);
        if(data.length === 0) alert("No trains found for this route and date!");
    };

    // --- DYNAMIC PASSENGER HANDLERS ---
    const handlePassengerChange = (index, field, value) => {
        const newPass = [...passengers];
        newPass[index][field] = value;
        setPassengers(newPass);
    };
    const addPassenger = () => setPassengers([...passengers, { name: '', age: '', gender: 'M', berth_choice: 'None', meal_id: '' }]);
    const removePassenger = (idx) => setPassengers(passengers.filter((_, i) => i !== idx));

    // --- BOOKING LOGIC ---
    const handleBookTicket = async (e) => {
        e.preventDefault();

        // Validate empty names
        if(passengers.some(p => p.name.trim() === '')) return alert("Please fill all passenger names.");

        let baseFare = Number(selectedSchedule.fare_ac) * passengers.length;
        let mealTotal = passengers.reduce((sum, p) => sum + (p.meal_id ? Number(meals.find(m => m.meal_id == p.meal_id)?.price || 0) : 0), 0);

        const d = new Date(selectedSchedule.journey_date);
        const safeDate = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

        const payload = {
            train_no: selectedSchedule.train_no,
            journey_date: safeDate,
            total_amount: baseFare + mealTotal,
            user_id: currentUser.user_id,
            passengers: passengers
        };

        addLog(`BEGIN; -- ACID Transaction for User ${currentUser.user_id} (${passengers.length} pax)`);
        const res = await fetch(`${API_BASE}/book`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const data = await res.json();

        if(res.ok) {
            addLog(`COMMIT; -- Success`);
            alert(`Ticket Booked! PNR: ${data.pnr}`);
            setSearchResults([]); setSelectedSchedule(null); setActiveTab('my-bookings');
            setPassengers([{ name: '', age: '', gender: 'M', berth_choice: 'None', meal_id: '' }]); // reset form
        } else {
            addLog(`ROLLBACK; -- Error: ${data.details}`);
            alert(`Booking Failed: ${data.details}`);
        }
    };

    // --- FETCHERS & ADMIN LOGIC ---
    const fetchMyBookings = async () => {
        const res = await fetch(`${API_BASE}/my-bookings/${currentUser.user_id}`);
        setMyBookings(await res.json());
    };

    const fetchAdminTickets = async () => {
        const res = await fetch(`${API_BASE}/tickets`);
        setAdminTickets(await res.json());
    };

    const handleCancelTicket = async (pnr_no) => {
        if(!window.confirm(`Are you sure you want to cancel PNR ${pnr_no}?`)) return;
        await fetch(`${API_BASE}/tickets/${pnr_no}/cancel`, { method: 'PUT' });
        addLog(`UPDATE TICKET SET status = 'Cancelled' WHERE pnr_no = '${pnr_no}';`);
        if(activeTab === 'my-bookings') fetchMyBookings();
        else fetchAdminTickets();
    };

    const handleGenerateSchedule = async () => {
        addLog(`-- Generating schedules dynamically based on days_of_operation`);
        const res = await fetch(`${API_BASE}/admin/generate-schedule`, { method: 'POST' });
        const data = await res.json();
        alert(data.message);
        addLog(data.message);
    };

    const handleAddTrain = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.train_no = Number(payload.train_no);
        payload.total_coaches = Number(payload.total_coaches);

        await fetch(`${API_BASE}/trains`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`BEGIN; INSERT INTO TRAIN... INSERT INTO STARTS_FROM... INSERT INTO REACHES... COMMIT;`);
        fetchAdminTrains(); e.target.reset();
    };

    const handleAddStation = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        await fetch(`${API_BASE}/stations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`INSERT INTO STATION...`);
        fetchBaseData(); e.target.reset();
        alert("Station Added!");
    };

    // ==========================================
    // RENDER AUTH SCREEN IF NOT LOGGED IN
    // ==========================================
    if (!currentUser) {
        return (
            <div className="h-screen bg-slate-100 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl flex overflow-hidden text-slate-900 border border-slate-200">
                    <div className="w-1/2 bg-blue-950 p-12 text-white flex flex-col justify-center relative overflow-hidden">
                        {/* Subtle IRCTC Orange Accent */}
                        <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500 rounded-bl-full opacity-90 transform translate-x-10 -translate-y-10"></div>

                        <Train size={64} className="mb-6 text-orange-500" />
                        <h1 className="text-4xl font-bold mb-4">IRCTC Connect</h1>
                        <p className="text-blue-200 mb-8">Full-stack Database Application. Sign in to search and book transactional train tickets instantly.</p>
                    </div>
                    <div className="w-1/2 p-12 overflow-y-auto max-h-[80vh] bg-white text-slate-900">
                        <h2 className="text-2xl font-bold text-blue-950 mb-6">Login</h2>
                        <form onSubmit={(e) => handleAuth(e, true)} className="space-y-4 mb-12">
                            <input name="user_id" placeholder="User ID" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                            <input name="password" type="password" placeholder="Password" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                            <button className="w-full bg-orange-500 text-white font-bold p-3 rounded-lg hover:bg-orange-600 transition shadow-md">Login to Portal</button>
                        </form>

                        <h2 className="text-2xl font-bold text-blue-950 mb-6 border-t pt-8">Create Account</h2>
                        <form onSubmit={(e) => handleAuth(e, false)} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <input name="user_id" placeholder="Desired User ID" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white" />
                                <input name="password" type="password" placeholder="Password" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white" />
                                <input name="first_name" placeholder="First Name" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white" />
                                <input name="last_name" placeholder="Last Name" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white" />
                                <input name="age" type="number" placeholder="Age (18+)" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white" />
                                <select name="gender" className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white">
                                    <option value="M">Male</option><option value="F">Female</option>
                                </select>
                            </div>
                            <input name="email" type="email" placeholder="Email" required className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-white" />
                            <button className="w-full bg-blue-950 text-white font-bold p-3 rounded-lg hover:bg-blue-900 transition shadow-md">Sign Up</button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }

    // ==========================================
    // MAIN APP DASHBOARD
    // ==========================================
    return (
        <div className="flex h-screen w-full max-w-full overflow-hidden bg-slate-50 font-sans text-slate-800">

            {/* SIDEBAR (IRCTC Dark Blue) */}
            <div className="w-64 shrink-0 bg-blue-950 text-white flex flex-col shadow-2xl z-20">
                <div className="p-6 border-b border-blue-900 flex items-center space-x-3">
                    <Train className="text-orange-500" size={28} />
                    <h1 className="text-xl font-bold tracking-widest text-white">IRCTC</h1>
                </div>
                <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
                    <div className="text-xs font-bold text-blue-300 uppercase mb-2 mt-2 tracking-wider">My Account</div>
                    <button onClick={() => setActiveTab('search-trains')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'search-trains' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                        <Search size={20} /> <span>Search & Book</span>
                    </button>
                    <button onClick={() => setActiveTab('my-bookings')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'my-bookings' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                        <Ticket size={20} /> <span>My Bookings</span>
                    </button>

                    <div className="pt-6 pb-2 text-xs font-bold text-blue-300 uppercase tracking-wider">Admin Logs</div>
                    <button onClick={() => setActiveTab('admin-network')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'admin-network' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                        <MapPin size={20} /> <span>Manage Network</span>
                    </button>
                    <button onClick={() => setActiveTab('admin-reports')} className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'admin-reports' ? 'bg-orange-500 shadow-md text-white' : 'hover:bg-blue-900 text-blue-100'}`}>
                        <FileText size={20} /> <span>Master Records</span>
                    </button>
                </nav>
                <div className="p-4 border-t border-blue-900 bg-blue-950 flex items-center justify-between shrink-0 shadow-inner">
                    <div className="flex items-center space-x-2">
                        <UserCircle className="text-orange-400" />
                        <span className="text-sm font-bold truncate max-w-[120px]">{currentUser.first_name}</span>
                    </div>
                    <button onClick={() => setCurrentUser(null)} className="text-blue-300 hover:text-orange-400 transition"><LogOut size={18}/></button>
                </div>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col min-w-0 bg-slate-50">
                <header className="bg-white shadow-sm p-4 flex justify-between items-center z-10 shrink-0 border-b border-slate-200">
                    <h2 className="text-2xl font-bold capitalize text-blue-950">
                        {activeTab.replace('-', ' ')}
                    </h2>
                </header>

                <main className="flex-1 overflow-auto p-4 lg:p-6 flex flex-col lg:flex-row gap-6">
                    <div className="flex-[2] flex flex-col gap-6 min-w-0">

                        {/* --- TAB: SEARCH & BOOK --- */}
                        {activeTab === 'search-trains' && (
                            <div className="flex flex-col gap-6">

                                {/* 1. SEARCH BAR */}
                                <div className="bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                    <form onSubmit={handleSearch} className="flex flex-wrap gap-4 items-end">
                                        <div className="flex-1 min-w-[200px]">
                                            <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Source Station</label>
                                            <select required value={sourceStation} onChange={e=>setSourceStation(e.target.value)} className="w-full p-3 bg-white border border-slate-300 text-slate-900 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none">
                                                <option value="">Select From...</option>
                                                {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                            </select>
                                        </div>
                                        <ArrowRight className="text-slate-300 mb-4 hidden md:block" />
                                        <div className="flex-1 min-w-[200px]">
                                            <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Destination</label>
                                            <select required value={destStation} onChange={e=>setDestStation(e.target.value)} className="w-full p-3 bg-white border border-slate-300 text-slate-900 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none">
                                                <option value="">Select To...</option>
                                                {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                            </select>
                                        </div>
                                        <div className="flex-1 min-w-[150px]">
                                            <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Journey Date</label>
                                            <input required type="date" value={travelDate} onChange={e=>setTravelDate(e.target.value)} className="w-full p-3 bg-white border border-slate-300 text-slate-900 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none" />
                                        </div>
                                        <button type="submit" className="bg-orange-500 text-white font-bold px-8 py-3 rounded-lg hover:bg-orange-600 shadow-md transition transform active:scale-95">Search</button>
                                    </form>
                                </div>

                                {/* 2. RESULTS & BOOKING */}
                                <div className="flex flex-col xl:flex-row gap-6">
                                    {/* Results Column */}
                                    <div className="flex-1 space-y-4">
                                        <h3 className="font-bold text-blue-950 text-lg">Available Trains</h3>
                                        {searchResults.length === 0 ? (
                                            <div className="p-8 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300">Run a search to find available trains.</div>
                                        ) : searchResults.map(s => (
                                            <div key={s.train_no} onClick={() => setSelectedSchedule(s)} className={`p-5 bg-white border rounded-xl cursor-pointer transition-all shadow-sm ${selectedSchedule?.train_no === s.train_no ? 'border-orange-500 ring-2 ring-orange-200' : 'hover:border-orange-300'}`}>
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="font-bold text-lg text-blue-950">{s.train_name} <span className="text-slate-400 text-sm">({s.train_no})</span></span>
                                                    <span className="text-orange-600 font-bold text-xl">₹{s.fare_ac}</span>
                                                </div>
                                                <div className="flex justify-between text-sm text-slate-600 mb-3 bg-slate-50 p-2 rounded border border-slate-200">
                                                    <div><span className="font-bold text-blue-950">{s.departure_time}</span> Departs</div>
                                                    <div><span className="font-bold text-blue-950">{s.arrival_time}</span> Arrives</div>
                                                </div>
                                                <div className="font-mono bg-emerald-50 text-emerald-800 px-3 py-1 rounded inline-block text-sm font-bold border border-emerald-200 shadow-sm">
                                                    Available Seats: {s.avail_seats}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Checkout Column */}
                                    <div className="flex-[1.5] bg-white rounded-xl shadow-md border border-slate-200 flex flex-col h-fit overflow-hidden">
                                        <div className="p-4 bg-blue-950 text-white border-b flex justify-between items-center">
                                            <h3 className="font-bold">Passenger Details</h3>
                                            <span className="text-sm font-bold bg-orange-500 px-2 py-1 rounded text-white">{passengers.length} Pax</span>
                                        </div>

                                        <form onSubmit={handleBookTicket} className="p-6 space-y-4">
                                            {!selectedSchedule && <div className="text-sm text-blue-800 bg-blue-50 p-3 rounded border border-blue-200 font-medium">Select a train to unlock checkout.</div>}

                                            <div className={`space-y-6 ${!selectedSchedule ? 'opacity-50 pointer-events-none' : ''}`}>
                                                {passengers.map((p, idx) => (
                                                    <div key={idx} className="p-4 border border-slate-200 rounded-lg bg-slate-50 relative shadow-sm">
                                                        {passengers.length > 1 && (
                                                            <button type="button" onClick={() => removePassenger(idx)} className="absolute top-2 right-2 text-red-500 hover:text-red-700 bg-red-50 p-1 rounded transition"><Trash2 size={16}/></button>
                                                        )}
                                                        <div className="font-bold text-orange-600 text-sm mb-3 border-b border-slate-200 pb-2">Passenger {idx + 1}</div>

                                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                                            <div className="col-span-2 md:col-span-2">
                                                                <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Name</label>
                                                                <input type="text" value={p.name} onChange={e=>handlePassengerChange(idx, 'name', e.target.value)} required className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500" />
                                                            </div>
                                                            <div>
                                                                <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Age</label>
                                                                <input type="number" value={p.age} onChange={e=>handlePassengerChange(idx, 'age', e.target.value)} required className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500" />
                                                            </div>
                                                            <div>
                                                                <label className="block text-xs font-bold text-blue-950 uppercase mb-1">Gender</label>
                                                                <select value={p.gender} onChange={e=>handlePassengerChange(idx, 'gender', e.target.value)} className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500">
                                                                    <option value="M">M</option><option value="F">F</option>
                                                                </select>
                                                            </div>
                                                            <div className="col-span-2">
                                                                <label className="block text-xs font-bold text-blue-950 uppercase mb-1 flex items-center"><Armchair size={12} className="mr-1"/> Berth Pref</label>
                                                                <select value={p.berth_choice} onChange={e=>handlePassengerChange(idx, 'berth_choice', e.target.value)} className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500">
                                                                    <option value="None">No Pref</option><option value="LB">Lower</option><option value="MB">Middle</option><option value="UB">Upper</option>
                                                                </select>
                                                            </div>
                                                            <div className="col-span-2">
                                                                <label className="block text-xs font-bold text-blue-950 uppercase mb-1 flex items-center"><Utensils size={12} className="mr-1"/> Meal</label>
                                                                <select value={p.meal_id} onChange={e=>handlePassengerChange(idx, 'meal_id', e.target.value)} className="w-full p-2 bg-white border border-slate-300 text-slate-900 rounded outline-none focus:ring-1 focus:ring-orange-500">
                                                                    <option value="">No Meal</option>
                                                                    {meals.map(m => <option key={m.meal_id} value={m.meal_id}>{m.meal_name} (+₹{m.price})</option>)}
                                                                </select>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}

                                                <button type="button" onClick={addPassenger} className="w-full py-2 border-2 border-dashed border-orange-300 text-orange-600 font-bold rounded-lg hover:bg-orange-50 flex justify-center items-center transition">
                                                    <Plus size={18} className="mr-1"/> Add Passenger
                                                </button>
                                            </div>

                                            <button type="submit" disabled={!selectedSchedule} className="w-full bg-orange-500 text-white font-bold rounded-lg p-4 hover:bg-orange-600 disabled:opacity-50 mt-4 shadow-lg text-lg transition transform active:scale-95">
                                                <CreditCard className="inline mr-2" size={20}/> Secure Checkout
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
                                        {/* Header */}
                                        <div className="bg-blue-950 p-4 flex justify-between items-center text-white">
                                            <div>
                                                <span className="text-xs font-bold text-blue-300 uppercase">PNR Number</span>
                                                <div className="font-bold text-xl text-orange-400 tracking-wider">{t.pnr_no}</div>
                                            </div>
                                            <div className="text-right">
                                                <span className={`px-4 py-1.5 rounded-full text-xs font-bold shadow-sm border ${t.status === 'Confirmed' ? 'bg-emerald-500 border-emerald-600 text-white' : 'bg-red-500 border-red-600 text-white'}`}>{t.status}</span>
                                                {t.status !== 'Cancelled' && <button onClick={() => handleCancelTicket(t.pnr_no)} className="block mt-2 text-xs text-red-300 hover:text-red-100 underline decoration-red-300 transition">Cancel Ticket</button>}
                                            </div>
                                        </div>
                                        {/* Booking Meta */}
                                        <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-100 bg-slate-50">
                                            <div><span className="block text-xs font-bold text-slate-500 uppercase mb-1">Train</span><span className="font-bold text-blue-950 text-base">{t.train_name}</span></div>
                                            <div><span className="block text-xs font-bold text-slate-500 uppercase mb-1">Journey Date</span><span className="font-bold text-slate-800 text-base">{new Date(t.journey_date).toLocaleDateString()}</span></div>
                                            <div><span className="block text-xs font-bold text-slate-500 uppercase mb-1">Payment Ref</span><span className="font-mono text-sm text-slate-600 font-bold">{t.payment_id} <span className="text-emerald-600">(₹{t.total_amount})</span></span></div>
                                        </div>
                                        {/* Passenger Grid */}
                                        <div className="bg-white p-5">
                                            <h4 className="text-xs font-bold text-orange-600 uppercase mb-3 border-b border-slate-100 pb-2">Passenger Details</h4>
                                            <div className="space-y-3">
                                                {t.passengers?.map((p, i) => (
                                                    <div key={i} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-sm border-l-4 border-orange-500 pl-4 py-1 bg-slate-50 rounded-r-lg">
                                                        <div className="font-bold text-slate-800 text-base">{p.name} <span className="text-slate-500 text-xs font-normal">({p.age}{p.gender})</span></div>
                                                        <div className="text-slate-600 font-medium">Coach: <b className="text-blue-900 text-base">{p.coach_no}</b></div>
                                                        <div className="text-slate-600 font-medium">Seat: <b className="text-blue-900 text-base">{p.seat_no}</b> <span className="text-xs">({p.berth_choice})</span></div>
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
                        {activeTab === 'admin-network' && (
                            <div className="flex flex-col gap-6">

                                {/* Schedule Generator */}
                                <div className="bg-gradient-to-r from-blue-950 to-blue-900 p-6 rounded-xl shadow-lg text-white flex justify-between items-center border border-blue-800">
                                    <div>
                                        <h3 className="text-xl font-bold flex items-center text-orange-400"><CalendarClock className="mr-2"/> Automated Schedule Generator</h3>
                                        <p className="text-blue-200 text-sm mt-2 max-w-lg">Reads the <code>days_of_operation</code> parameter from all trains and automatically generates active <code>TRAIN_STATUS</code> records for the next 14 calendar days.</p>
                                    </div>
                                    <button onClick={handleGenerateSchedule} className="bg-orange-500 text-white font-bold px-6 py-3 rounded-lg hover:bg-orange-600 shadow-lg whitespace-nowrap transition transform active:scale-95">
                                        Generate 14-Day Status
                                    </button>
                                </div>

                                <div className="flex flex-col xl:flex-row gap-6">
                                    {/* Add Station */}
                                    <div className="flex-1 bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                        <h3 className="font-bold text-blue-950 mb-4 border-b pb-2 text-lg">Add New Station</h3>
                                        <form onSubmit={handleAddStation} className="space-y-3">
                                            <input name="station_code" placeholder="Code (e.g. BRC)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono uppercase" />
                                            <input name="station_name" placeholder="Name (e.g. Vadodara)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                            <input name="city" placeholder="City" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                            <input name="zone" placeholder="Zone (e.g. WR)" required className="w-full p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 uppercase" />
                                            <button className="w-full bg-blue-950 text-white font-bold p-3 rounded hover:bg-blue-900 mt-2 transition shadow">Add Station</button>
                                        </form>
                                    </div>

                                    {/* Add Train */}
                                    <div className="flex-[2] bg-white p-6 rounded-xl shadow-md border border-slate-200">
                                        <h3 className="font-bold text-blue-950 mb-4 border-b pb-2 text-lg">Add New Train & Route (Transaction)</h3>
                                        <form onSubmit={handleAddTrain} className="grid grid-cols-2 gap-4">
                                            <input name="train_no" type="number" placeholder="Train No" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                            <input name="train_name" placeholder="Train Name" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                            <select name="type" className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900"><option>Superfast</option><option>Express</option><option>Rajdhani</option><option>Duronto</option></select>
                                            <input name="total_coaches" type="number" placeholder="Coaches" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900" />
                                            <input name="days_of_operation" placeholder="Days (e.g. Daily or Mon, Wed)" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 col-span-2" />

                                            <div className="col-span-2 mt-2 pt-4 border-t border-slate-200 font-bold text-sm text-orange-600 uppercase">Route Configuration (STARTS_FROM & REACHES)</div>

                                            <select name="source" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono font-bold">
                                                <option value="">Source Station...</option>
                                                {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_code} - {s.station_name}</option>)}
                                            </select>
                                            <input name="dep_time" type="time" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono" title="Departure Time"/>

                                            <select name="dest" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono font-bold">
                                                <option value="">Dest Station...</option>
                                                {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_code} - {s.station_name}</option>)}
                                            </select>
                                            <input name="arr_time" type="time" required className="p-2.5 border border-slate-300 rounded focus:ring-2 focus:ring-orange-500 outline-none bg-white text-slate-900 font-mono" title="Arrival Time"/>

                                            <button className="col-span-2 bg-orange-500 text-white font-bold p-3 rounded hover:bg-orange-600 mt-4 transition shadow-md">Insert Train Record</button>
                                        </form>
                                    </div>
                                </div>

                                <div className="bg-white rounded-xl shadow-md border border-slate-200 p-4">
                                    <h3 className="font-bold text-blue-950 mb-3 text-lg">Current Trains Database</h3>
                                    <div className="overflow-auto max-h-64 rounded-lg border border-slate-200">
                                        <table className="w-full text-left text-sm">
                                            <thead className="bg-slate-100 sticky top-0"><tr className="text-slate-600 uppercase font-bold text-xs"><th className="p-3 border-b">No</th><th className="p-3 border-b">Name</th><th className="p-3 border-b">Type</th><th className="p-3 border-b">Route</th><th className="p-3 border-b text-center">Actions</th></tr></thead>
                                            <tbody className="divide-y divide-slate-100">
                                            {adminTrains.map(t => (
                                                <tr key={t.train_no} className="hover:bg-slate-50">
                                                    <td className="p-3 font-bold text-blue-900">{t.train_no}</td>
                                                    <td className="p-3 font-medium text-slate-800">{t.train_name}</td>
                                                    <td className="p-3"><span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-xs font-bold">{t.type}</span></td>
                                                    <td className="p-3 font-mono text-slate-600 bg-slate-50">{t.source} &rarr; {t.dest}</td>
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
                        {activeTab === 'admin-reports' && (
                            <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden flex-1 flex flex-col">
                                <div className="p-4 bg-blue-950 text-white flex justify-between items-center border-b border-blue-900">
                                    <h3 className="font-bold text-lg">Master Ticket Log</h3>
                                    <div className="text-xs font-mono bg-blue-900 px-3 py-1 rounded border border-blue-800">Admin Privileges Active</div>
                                </div>
                                <div className="overflow-auto flex-1 p-0">
                                    <table className="w-full text-left border-collapse text-sm">
                                        <thead className="bg-slate-50 sticky top-0 shadow-sm">
                                        <tr className="text-slate-600 text-xs uppercase font-bold">
                                            <th className="p-4 border-b border-slate-200">PNR</th>
                                            <th className="p-4 border-b border-slate-200">User</th>
                                            <th className="p-4 border-b border-slate-200">Train</th>
                                            <th className="p-4 border-b border-slate-200 text-center">Status</th>
                                            <th className="p-4 border-b border-slate-200 text-right">Admin Action</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                        {adminTickets.map(t => (
                                            <tr key={t.pnr_no} className="hover:bg-orange-50 transition text-slate-800 group">
                                                <td className="p-4 font-mono font-bold text-blue-900">{t.pnr_no}</td>
                                                <td className="p-4 font-medium">{t.booked_by}</td>
                                                <td className="p-4">{t.train_name}</td>
                                                <td className="p-4 text-center">
                                                    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${t.status === 'Cancelled' ? 'bg-red-50 text-red-600 border-red-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200'}`}>{t.status}</span>
                                                </td>
                                                <td className="p-4 text-right">
                                                    {t.status !== 'Cancelled' ? (
                                                        <button onClick={() => handleCancelTicket(t.pnr_no)} className="text-xs bg-white text-red-600 px-3 py-1.5 rounded border border-red-300 hover:bg-red-50 hover:border-red-500 font-bold transition shadow-sm opacity-0 group-hover:opacity-100 focus:opacity-100">Cancel Booking</button>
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