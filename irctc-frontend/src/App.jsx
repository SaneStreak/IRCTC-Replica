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

    // Defensive Fetching for Initial Data
    useEffect(() => {
        fetch(`${API_BASE}/stations`)
            .then(r => r.json())
            .then(d => { if (Array.isArray(d)) setStations(d); })
            .catch(e => console.error("Stations fetch error:", e));

        fetch(`${API_BASE}/meals`)
            .then(r => r.json())
            .then(d => { if (Array.isArray(d)) setMeals(d); })
            .catch(e => console.error("Meals fetch error:", e));
    }, []);

    useEffect(() => {
        if (!currentUser) return;
        if (activeTab === 'my-bookings') fetchMyBookings();
        if (activeTab === 'admin-reports' && isAdmin) {
            fetch(`${API_BASE}/tickets`)
                .then(r => r.json())
                .then(d => { if (Array.isArray(d)) setAdminTickets(d); else setAdminTickets([]); })
                .catch(e => setAdminTickets([]));
        }
        if (activeTab === 'admin-network' && isAdmin) fetchAdminTrains();
    }, [activeTab, currentUser, isAdmin]);

    // Defensive Fetching for Admin Trains
    const fetchAdminTrains = async () => {
        try {
            const res = await fetch(`${API_BASE}/trains`);
            const data = await res.json();
            if (Array.isArray(data)) setAdminTrains(data);
            else setAdminTrains([]);
        } catch (e) {
            setAdminTrains([]);
        }
    };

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
                    setActiveTab(data.user_id.toLowerCase() === 'admin' ? 'admin-network' : 'search-trains');
                } else {
                    alert("Signup Success! Please Login."); e.target.reset();
                }
            } else alert(`Error: ${data.error}`);
        } catch (err) { alert("Server error"); }
    };

    // --- SEARCH & ROUTES (WITH FATAL ERROR PREVENTION) ---
    const handleSearch = async (e) => {
        e.preventDefault();
        addLog(`SELECT * FROM TRAIN_STATUS ts JOIN STARTS_FROM sf JOIN REACHES r WHERE sf.station_code='${sourceStation}' AND r.station_code='${destStation}' AND ts.journey_date='${travelDate}'`);
        try {
            const res = await fetch(`${API_BASE}/search?source=${sourceStation}&dest=${destStation}&date=${travelDate}`);
            const data = await res.json();

            // If the backend returns a 200 OK and an array, render the results.
            if (res.ok && Array.isArray(data)) {
                setSearchResults(data);
                setSelectedSchedule(null);
                if(data.length === 0) alert("No trains found for this route and date!");
            } else {
                // If the backend throws a 500 error (e.g. duplicate data causing SQL failure), catch it gracefully!
                addLog(`-- DB CRASH AVERTED: ${data.error || 'Unknown Error'}`);
                alert(`Database Error: ${data.error || 'Failed to search trains'}. Please check your Node.js console.`);
                setSearchResults([]); // Ensure it stays an array so .map() doesn't crash the UI
            }
        } catch (err) {
            alert(`Network error: ${err.message}`);
            setSearchResults([]);
        }
    };

    const viewRouteStops = async (train_no) => {
        addLog(`SELECT * FROM STOPS_AT WHERE train_no = ${train_no}`);
        try {
            const res = await fetch(`${API_BASE}/route/${train_no}`);
            const data = await res.json();
            if (Array.isArray(data)) setRouteModal(data);
        } catch(e) { console.error(e); }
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
        fetch(`${API_BASE}/stations`).then(r => r.json()).then(d => { if(Array.isArray(d)) setStations(d); });
        e.target.reset();
        alert("Station Added!");
    };

    const handleAddMeal = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        await fetch(`${API_BASE}/meals`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`INSERT INTO MEAL...`);
        fetch(`${API_BASE}/meals`).then(r => r.json()).then(d => { if(Array.isArray(d)) setMeals(d); });
        e.target.reset();
        alert("New Meal Option Added!");
    };

    const handleAddStop = async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.train_no = Number(payload.train_no);

        await fetch(`${API_BASE}/stops`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        addLog(`INSERT INTO STOPS_AT (train_no, station_code, arrival_time, departure_time) [Halt Auto-Calculated]...`);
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

    const fetchMyBookings = async () => {
        try {
            const res = await fetch(`${API_BASE}/my-bookings/${currentUser.user_id}`);
            const data = await res.json();
            if (Array.isArray(data)) setMyBookings(data);
            else setMyBookings([]);
        } catch(e) { setMyBookings([]); }
    };

    const handleCancelTicket = async (pnr_no) => {
        if(!window.confirm(`Are you sure you want to cancel PNR ${pnr_no}?`)) return;
        await fetch(`${API_BASE}/tickets/${pnr_no}/cancel`, { method: 'PUT' });
        addLog(`UPDATE TICKET SET status = 'Cancelled' WHERE pnr_no = '${pnr_no}';`);
        if(activeTab === 'my-bookings') fetchMyBookings();
        else fetch(`${API_BASE}/tickets`).then(r=>r.json()).then(d => { if (Array.isArray(d)) setAdminTickets(d); });
    };

    // ==========================================
    // RENDER AUTH SCREEN (MODERNIZED)
    // ==========================================
    if (!currentUser) {
        return (
            <div className="min-h-screen w-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
                {/* Ambient Blurred Background Orbs */}
                <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] bg-indigo-600/30 rounded-full mix-blend-screen filter blur-[100px] animate-pulse"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] bg-orange-600/30 rounded-full mix-blend-screen filter blur-[100px] animate-pulse" style={{ animationDelay: '2s' }}></div>

                <div className="bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.3)] w-full max-w-5xl flex flex-col md:flex-row overflow-hidden relative z-10 text-white">
                    <div className="w-full md:w-1/2 p-12 flex flex-col justify-center relative overflow-hidden bg-gradient-to-br from-blue-950/80 to-indigo-950/80">
                        <Train size={64} className="mb-6 text-orange-400 drop-shadow-[0_0_15px_rgba(251,146,60,0.5)]" />
                        <h1 className="text-4xl lg:text-5xl font-extrabold mb-4 tracking-tight">IRCTC <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-red-500">Connect</span></h1>
                        <p className="text-indigo-200 text-lg mb-8 font-light leading-relaxed">The next generation of rail travel. Powered by ACID transactions and real-time concurrency control.</p>
                        <div className="bg-white/5 backdrop-blur-md p-4 rounded-xl border border-white/10 text-sm">
                            <strong className="text-orange-400">Admin Access:</strong> Register with User ID <code className="bg-black/30 px-2 py-0.5 rounded font-mono text-indigo-300">admin</code> to unlock the Network Dashboard.
                        </div>
                    </div>

                    <div className="w-full md:w-1/2 p-8 lg:p-12 overflow-y-auto max-h-[85vh] bg-slate-900/60 custom-scrollbar">
                        <h2 className="text-2xl font-bold mb-6 flex items-center"><UserCircle className="mr-2 text-indigo-400"/> Login to Portal</h2>
                        <form onSubmit={(e) => handleAuth(e, true)} className="space-y-4 mb-8 pb-8 border-b border-white/10">
                            <input name="user_id" placeholder="User ID" required className="w-full p-3 bg-white/5 border border-white/10 rounded-xl focus:bg-white/10 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 outline-none text-white placeholder-slate-400 transition-all" />
                            <input name="password" type="password" placeholder="Password" required className="w-full p-3 bg-white/5 border border-white/10 rounded-xl focus:bg-white/10 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 outline-none text-white placeholder-slate-400 transition-all" />
                            <button className="w-full bg-gradient-to-r from-indigo-500 to-blue-600 text-white font-bold p-3 rounded-xl hover:from-indigo-400 hover:to-blue-500 shadow-lg shadow-indigo-500/25 transition-all transform hover:-translate-y-0.5">Secure Login</button>
                        </form>

                        <h2 className="text-xl font-bold mb-6 text-indigo-200">Create New Account</h2>
                        <form onSubmit={(e) => handleAuth(e, false)} className="grid grid-cols-2 gap-4 text-sm">
                            <input name="user_id" placeholder="User ID" required className="p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />
                            <input name="password" type="password" placeholder="Password" required className="p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />
                            <input name="first_name" placeholder="First Name" required className="p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />
                            <input name="last_name" placeholder="Last Name" required className="p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />
                            <input name="age" type="number" placeholder="Age" required className="p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />
                            <select name="gender" className="p-3 bg-slate-800 border border-white/10 rounded-xl outline-none focus:border-orange-400 text-white transition-colors"><option value="M">Male</option><option value="F">Female</option></select>
                            <input name="email" type="email" placeholder="Email Address" required className="col-span-2 p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />

                            <select name="security_ques" required className="col-span-2 p-3 bg-slate-800 border border-white/10 rounded-xl outline-none focus:border-orange-400 text-white transition-colors">
                                <option value="">Select Security Question...</option>
                                <option value="What is your pet's name?">What is your pet's name?</option>
                                <option value="What is your mother's maiden name?">What is your mother's maiden name?</option>
                                <option value="What city were you born in?">What city were you born in?</option>
                            </select>
                            <input name="security_ans" placeholder="Security Answer" required className="col-span-2 p-3 bg-white/5 border border-white/10 rounded-xl outline-none focus:border-orange-400 transition-colors" />

                            <button className="col-span-2 bg-gradient-to-r from-orange-500 to-red-500 text-white font-bold p-3 rounded-xl hover:from-orange-400 hover:to-red-400 shadow-lg shadow-orange-500/25 transition-all mt-2 transform hover:-translate-y-0.5">Register Account</button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }

    // ==========================================
    // MAIN DASHBOARD UI (MODERNIZED)
    // ==========================================
    return (
        <div className="flex h-screen w-screen overflow-hidden bg-slate-100 font-sans text-slate-800 relative">
            {/* App Ambient Background Mesh */}
            <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] bg-blue-400/10 rounded-full mix-blend-multiply filter blur-[120px]"></div>
                <div className="absolute bottom-[-20%] right-[-10%] w-[40vw] h-[40vw] bg-orange-400/10 rounded-full mix-blend-multiply filter blur-[120px]"></div>
            </div>

            {/* OVERLAY: Mock Payment Gateway (Glassmorphic) */}
            {showPaymentModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md">
                    <div className="bg-white/90 backdrop-blur-2xl rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.2)] border border-white/40 w-full max-w-md overflow-hidden transform transition-all scale-100">
                        <div className="bg-gradient-to-br from-blue-950 to-indigo-900 p-8 text-white text-center relative">
                            <ShieldCheck size={56} className="mx-auto mb-4 text-emerald-400 drop-shadow-md" />
                            <h2 className="text-2xl font-bold tracking-widest uppercase">SecurePay</h2>
                            <p className="text-blue-200 text-sm mt-1 opacity-80">Encrypted Transaction</p>
                            <button onClick={() => !paymentProcessing && setShowPaymentModal(false)} className="absolute top-4 right-4 text-white/50 hover:text-white transition-colors"><X size={24}/></button>
                        </div>
                        <div className="p-8">
                            <div className="flex justify-between items-center bg-slate-100/80 p-5 rounded-2xl border border-slate-200 mb-6 shadow-inner">
                                <span className="font-bold text-slate-500 uppercase tracking-wider text-xs">Total Amount</span>
                                <span className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-red-600">₹{dynamicTotal.toFixed(2)}</span>
                            </div>

                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Payment Method</label>
                            <select value={paymentMode} onChange={(e)=>setPaymentMode(e.target.value)} className="w-full p-4 border border-slate-200 rounded-xl mb-5 outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-bold text-blue-950 transition-all">
                                <option value="Credit Card">Credit / Debit Card</option>
                                <option value="UPI">UPI / BHIM</option>
                                <option value="Net Banking">Net Banking</option>
                            </select>

                            {paymentMode === 'Credit Card' && (
                                <div className="space-y-4 mb-8">
                                    <input placeholder="Card Number" className="w-full p-4 border border-slate-200 rounded-xl outline-none bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 font-mono tracking-widest transition-all" maxLength="16" defaultValue="4111 2222 3333 4444"/>
                                    <div className="flex gap-4">
                                        <input placeholder="MM/YY" className="w-1/2 p-4 border border-slate-200 rounded-xl outline-none bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all text-center" defaultValue="12/28"/>
                                        <input placeholder="CVV" type="password" className="w-1/2 p-4 border border-slate-200 rounded-xl outline-none bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all text-center" defaultValue="123" maxLength="3"/>
                                    </div>
                                </div>
                            )}
                            {paymentMode === 'UPI' && (
                                <input placeholder="Enter UPI ID (e.g. user@okhdfc)" className="w-full p-4 border border-slate-200 rounded-xl outline-none bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 mb-8 font-mono transition-all" defaultValue="irctc_demo@upi"/>
                            )}

                            <button onClick={executeBookingTransaction} disabled={paymentProcessing} className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-bold p-4 rounded-xl hover:from-emerald-400 hover:to-emerald-500 transition-all shadow-lg shadow-emerald-500/30 flex justify-center items-center text-lg disabled:opacity-70 disabled:cursor-not-allowed transform hover:-translate-y-0.5">
                                {paymentProcessing ? <><Loader2 className="animate-spin mr-3"/> Authenticating...</> : <><CheckCircle2 className="mr-2"/> Authorize Payment</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* OVERLAY: Route Viewer */}
            {routeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm" onClick={() => setRouteModal(null)}>
                    <div className="bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/20 w-full max-w-lg overflow-hidden" onClick={e => e.stopPropagation()}>
                        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 p-5 text-white flex justify-between items-center shadow-md">
                            <h3 className="font-bold flex items-center tracking-wide"><Map className="mr-3 opacity-80"/> Train Route Schedule</h3>
                            <button onClick={() => setRouteModal(null)} className="hover:bg-white/20 p-1.5 rounded-full transition-colors"><X size={20}/></button>
                        </div>
                        <div className="p-0 max-h-[60vh] overflow-y-auto custom-scrollbar">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-100/80 backdrop-blur-md sticky top-0 shadow-sm z-10"><tr className="text-slate-500 uppercase text-xs tracking-wider"><th className="p-4 border-b">Station</th><th className="p-4 border-b">Arrives</th><th className="p-4 border-b">Departs</th><th className="p-4 border-b">Halt</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                {routeModal.length === 0 ? <tr><td colSpan="4" className="p-8 text-center text-slate-400 italic">No intermediate stops configured.</td></tr> : routeModal.map((r,i) => (
                                    <tr key={i} className="hover:bg-blue-50/50 transition-colors">
                                        <td className="p-4 font-bold text-blue-950 flex items-center"><div className="w-2 h-2 rounded-full bg-orange-400 mr-3"></div>{r.station_name}</td>
                                        <td className="p-4 font-medium">{r.arrival_time}</td><td className="p-4 font-medium">{r.departure_time}</td>
                                        <td className="p-4 font-mono text-xs text-slate-500 bg-slate-50 rounded-lg inline-block mt-2 ml-2">{r.halt_duration}m</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* SIDEBAR (Glassmorphic Dark) */}
            <div className="w-72 shrink-0 bg-blue-950/95 backdrop-blur-2xl text-white flex flex-col shadow-[4px_0_24px_rgba(0,0,0,0.1)] border-r border-white/10 z-20">
                <div className="p-6 border-b border-white/10 flex items-center space-x-4 bg-gradient-to-b from-white/5 to-transparent">
                    <div className="bg-gradient-to-br from-orange-400 to-red-500 p-2.5 rounded-xl shadow-lg shadow-orange-500/30">
                        <Train className="text-white" size={24} />
                    </div>
                    <h1 className="text-2xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-white to-blue-200">IRCTC</h1>
                </div>
                <nav className="flex-1 p-5 space-y-2 overflow-y-auto custom-scrollbar">
                    <div className="text-[10px] font-black text-blue-300/70 uppercase mb-3 mt-2 tracking-widest">My Account</div>
                    <button onClick={() => setActiveTab('search-trains')} className={`w-full flex items-center space-x-3 p-3.5 rounded-xl transition-all ${activeTab === 'search-trains' ? 'bg-gradient-to-r from-orange-500 to-red-500 shadow-lg shadow-orange-500/30 text-white font-bold' : 'hover:bg-white/10 text-blue-100 hover:text-white font-medium'}`}>
                        <Search size={18} /> <span>Search & Book</span>
                    </button>
                    <button onClick={() => setActiveTab('my-bookings')} className={`w-full flex items-center space-x-3 p-3.5 rounded-xl transition-all ${activeTab === 'my-bookings' ? 'bg-gradient-to-r from-orange-500 to-red-500 shadow-lg shadow-orange-500/30 text-white font-bold' : 'hover:bg-white/10 text-blue-100 hover:text-white font-medium'}`}>
                        <Ticket size={18} /> <span>My Bookings</span>
                    </button>

                    {isAdmin && (
                        <>
                            <div className="pt-8 pb-3 text-[10px] font-black text-blue-300/70 uppercase tracking-widest">Admin Workspace</div>
                            <button onClick={() => setActiveTab('admin-network')} className={`w-full flex items-center space-x-3 p-3.5 rounded-xl transition-all ${activeTab === 'admin-network' ? 'bg-white/15 shadow-inner border border-white/10 text-white font-bold' : 'hover:bg-white/10 text-blue-100 hover:text-white font-medium'}`}>
                                <MapPin size={18} /> <span>Manage Network</span>
                            </button>
                            <button onClick={() => setActiveTab('admin-reports')} className={`w-full flex items-center space-x-3 p-3.5 rounded-xl transition-all ${activeTab === 'admin-reports' ? 'bg-white/15 shadow-inner border border-white/10 text-white font-bold' : 'hover:bg-white/10 text-blue-100 hover:text-white font-medium'}`}>
                                <FileText size={18} /> <span>Master Records</span>
                            </button>
                        </>
                    )}
                </nav>
                <div className="p-5 border-t border-white/10 bg-black/20 flex items-center justify-between shrink-0 backdrop-blur-md">
                    <div className="flex items-center space-x-3">
                        <div className={`p-2 rounded-full ${isAdmin ? 'bg-red-500/20 text-red-400' : 'bg-blue-500/20 text-blue-400'}`}>
                            <UserCircle size={20} />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-sm font-bold truncate max-w-[100px] leading-tight">{currentUser.first_name}</span>
                            {isAdmin && <span className="text-[9px] text-red-400 font-bold uppercase tracking-widest mt-0.5">Administrator</span>}
                        </div>
                    </div>
                    <button onClick={() => setCurrentUser(null)} className="text-blue-300 hover:text-white bg-white/5 p-2 rounded-lg hover:bg-white/10 transition-colors"><LogOut size={16}/></button>
                </div>
            </div>

            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col min-w-0 z-10 relative">
                <header className="bg-white/60 backdrop-blur-xl shadow-sm p-5 flex justify-between items-center shrink-0 border-b border-white/50 relative z-10">
                    <h2 className="text-2xl font-black tracking-tight text-blue-950 drop-shadow-sm">{activeTab.replace('-', ' ')}</h2>
                    <div className="flex items-center space-x-2 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full text-xs font-bold border border-emerald-200/50 shadow-sm backdrop-blur-md">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                        <span>System Online</span>
                    </div>
                </header>

                <main className="flex-1 overflow-auto p-6 lg:p-8 flex flex-col xl:flex-row gap-8 w-full custom-scrollbar">

                    {/* Main Workspace Column */}
                    <div className="flex-1 w-full flex flex-col gap-8 min-w-0">

                        {/* --- TAB: SEARCH & BOOK --- */}
                        {activeTab === 'search-trains' && (
                            <div className="flex flex-col gap-8 w-full">
                                {/* Search Bar Container */}
                                <div className="bg-white/80 backdrop-blur-xl p-7 rounded-2xl shadow-xl shadow-blue-900/5 border border-white/60 w-full relative overflow-hidden">
                                    <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-orange-100 to-transparent rounded-full filter blur-3xl opacity-50 pointer-events-none"></div>
                                    <form onSubmit={handleSearch} className="flex flex-wrap gap-5 items-end relative z-10">
                                        <div className="flex-1 min-w-[200px]">
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Origin</label>
                                            <select required value={sourceStation} onChange={e=>setSourceStation(e.target.value)} className="w-full p-3.5 bg-white/70 backdrop-blur-md border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-400 outline-none transition-all shadow-inner font-medium text-blue-950">
                                                <option value="">Select Station...</option>{stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                            </select>
                                        </div>
                                        <div className="hidden md:flex h-12 w-10 items-center justify-center text-slate-300">
                                            <ArrowRight size={20}/>
                                        </div>
                                        <div className="flex-1 min-w-[200px]">
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Destination</label>
                                            <select required value={destStation} onChange={e=>setDestStation(e.target.value)} className="w-full p-3.5 bg-white/70 backdrop-blur-md border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-400 outline-none transition-all shadow-inner font-medium text-blue-950">
                                                <option value="">Select Station...</option>{stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                            </select>
                                        </div>
                                        <div className="flex-1 min-w-[160px]">
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Departure Date</label>
                                            <input required type="date" value={travelDate} onChange={e=>setTravelDate(e.target.value)} className="w-full p-3.5 bg-white/70 backdrop-blur-md border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-orange-400 outline-none transition-all shadow-inner font-medium text-blue-950" />
                                        </div>
                                        <button type="submit" className="bg-gradient-to-r from-orange-500 to-red-500 text-white font-bold px-10 py-3.5 rounded-xl hover:from-orange-400 hover:to-red-400 shadow-lg shadow-orange-500/30 transition-all transform hover:-translate-y-0.5 min-w-[140px]">Find Trains</button>
                                    </form>
                                </div>

                                <div className="grid grid-cols-1 2xl:grid-cols-12 gap-8 w-full">
                                    {/* Results Column */}
                                    <div className="2xl:col-span-5 space-y-5">
                                        <h3 className="font-bold text-slate-500 uppercase tracking-widest text-xs ml-1">Available Routes</h3>
                                        {searchResults.length === 0 ? (
                                            <div className="p-10 text-center text-slate-400 bg-white/50 backdrop-blur-md rounded-2xl border border-dashed border-slate-300">Enter a route above to search.</div>
                                        ) : searchResults.map(s => (
                                            <div key={s.train_no} onClick={() => setSelectedSchedule(s)} className={`p-6 bg-white/80 backdrop-blur-xl border rounded-2xl cursor-pointer transition-all duration-300 transform ${selectedSchedule?.train_no === s.train_no ? 'border-orange-400 ring-4 ring-orange-400/20 shadow-xl scale-[1.02] bg-white' : 'border-white/60 shadow-lg shadow-blue-900/5 hover:border-orange-300 hover:-translate-y-1 hover:shadow-xl'}`}>
                                                <div className="flex justify-between items-start mb-4">
                                                    <div>
                                                        <span className="font-black text-xl text-blue-950 block tracking-tight">{s.train_name}</span>
                                                        <span className="text-slate-400 text-xs font-bold tracking-widest uppercase">#{s.train_no}</span>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="text-orange-500 font-black text-2xl drop-shadow-sm block leading-none">₹{s.fare_ac}</span>
                                                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Base Fare</span>
                                                    </div>
                                                </div>

                                                <div className="flex justify-between items-center text-sm mb-5 bg-slate-50/80 p-3 rounded-xl border border-slate-100">
                                                    <div className="text-center"><span className="block font-black text-lg text-blue-950">{s.departure_time}</span><span className="text-[10px] uppercase font-bold text-slate-400">Departs</span></div>
                                                    <div className="flex-1 px-4 flex items-center justify-center">
                                                        <div className="h-[2px] w-full bg-gradient-to-r from-slate-200 via-orange-300 to-slate-200 rounded"></div>
                                                    </div>
                                                    <div className="text-center"><span className="block font-black text-lg text-blue-950">{s.arrival_time}</span><span className="text-[10px] uppercase font-bold text-slate-400">{s.journey_day > 1 ? `Day ${s.journey_day}` : 'Arrives'}</span></div>
                                                </div>

                                                <div className="flex items-center justify-between mt-2">
                                                    <div className="flex space-x-2">
                                                        <div className={`px-3 py-1.5 rounded-lg text-xs font-black shadow-sm ${s.avail_seats > 0 ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                                                            AVL: {s.avail_seats}
                                                        </div>
                                                        {s.waiting_seats > 0 && (
                                                            <div className="bg-amber-100 text-amber-700 px-3 py-1.5 rounded-lg text-xs font-black border border-amber-200 shadow-sm">
                                                                WL: {s.waiting_seats}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <button onClick={(e) => { e.stopPropagation(); viewRouteStops(s.train_no); }} className="text-[11px] font-bold text-blue-500 hover:text-blue-700 transition-colors uppercase tracking-wider flex items-center bg-blue-50 px-2 py-1 rounded-md"><Route size={12} className="mr-1"/> Route</button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Checkout Column */}
                                    <div className="2xl:col-span-7 bg-white/85 backdrop-blur-2xl rounded-2xl shadow-xl shadow-blue-900/5 border border-white/60 flex flex-col h-fit overflow-hidden relative">
                                        <div className="p-5 bg-gradient-to-r from-blue-950 to-indigo-900 text-white flex justify-between items-center shadow-md z-10 relative">
                                            <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMiIgY3k9IjIiIHI9IjEiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4xKSIvPjwvc3ZnPg==')] opacity-30"></div>
                                            <h3 className="font-bold flex items-center text-lg relative z-10">Passenger Manifest <span className="ml-3 text-xs font-black bg-orange-500 px-2.5 py-1 rounded-lg text-white shadow-inner">{passengers.length} Pax</span></h3>
                                            <div className="space-x-2 relative z-10">
                                                <button onClick={()=>{localStorage.setItem('irctc_saved_pax', JSON.stringify(passengers)); alert("Saved to Local Storage!");}} className="text-xs font-bold bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/10 px-3 py-2 rounded-lg transition-all inline-flex items-center"><Save size={14} className="mr-1.5"/> Save List</button>
                                                <button onClick={()=>{const s = localStorage.getItem('irctc_saved_pax'); if(s) setPassengers(JSON.parse(s));}} className="text-xs font-bold bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/10 px-3 py-2 rounded-lg transition-all inline-flex items-center"><Download size={14} className="mr-1.5"/> Load</button>
                                            </div>
                                        </div>

                                        <form onSubmit={triggerPaymentGateway} className="p-7 space-y-6">
                                            {!selectedSchedule && <div className="text-sm text-blue-700 bg-blue-50/80 backdrop-blur p-4 rounded-xl border border-blue-200 font-medium text-center">Select a train route from the left to unlock checkout.</div>}
                                            {selectedSchedule && selectedSchedule.avail_seats < passengers.length && <div className="text-sm text-red-800 bg-red-50 p-4 rounded-xl border border-red-200 font-bold animate-pulse shadow-sm flex items-center justify-center"><Terminal size={16} className="mr-2"/> Warning: Insufficient availability. Tickets will be Waitlisted (WL).</div>}

                                            <div className={`space-y-6 ${!selectedSchedule ? 'opacity-40 pointer-events-none grayscale-[0.5] transition-all duration-500' : 'transition-all duration-500'}`}>
                                                {passengers.map((p, idx) => (
                                                    <div key={idx} className="p-5 border border-slate-200/60 rounded-2xl bg-white/50 backdrop-blur-sm relative shadow-sm hover:shadow-md transition-shadow">
                                                        {passengers.length > 1 && <button type="button" onClick={() => removePassenger(idx)} className="absolute top-4 right-4 text-red-400 hover:text-white hover:bg-red-500 bg-white shadow-sm border border-slate-100 p-1.5 rounded-lg transition-all"><Trash2 size={16}/></button>}
                                                        <div className="font-black text-blue-900 text-xs uppercase tracking-widest mb-4 border-b border-slate-200/60 pb-3 flex items-center">
                                                            <div className="w-6 h-6 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center mr-2 text-[10px]">{idx + 1}</div>
                                                            Passenger Detail
                                                        </div>

                                                        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                                                            <div className="col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Full Name</label><input type="text" value={p.name} onChange={e=>handlePassengerChange(idx, 'name', e.target.value)} required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 transition-all font-medium text-slate-800" placeholder="e.g. John Doe"/></div>
                                                            <div className="col-span-1"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Age</label><input type="number" value={p.age} onChange={e=>handlePassengerChange(idx, 'age', e.target.value)} required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 transition-all font-medium text-slate-800" /></div>
                                                            <div className="col-span-1"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Gender</label><select value={p.gender} onChange={e=>handlePassengerChange(idx, 'gender', e.target.value)} className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 transition-all font-medium text-slate-800"><option value="M">M</option><option value="F">F</option></select></div>

                                                            <div className="col-span-2">
                                                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Quota / Concession</label>
                                                                <select value={p.concession} onChange={e=>handlePassengerChange(idx, 'concession', e.target.value)} className="w-full p-3 bg-white/80 border border-slate-200 font-bold text-blue-900 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 transition-all">
                                                                    <option value="General">General Quota</option><option value="Senior Citizen">Senior Citizen</option><option value="Ladies">Ladies Quota</option><option value="Tatkal">Tatkal</option>
                                                                </select>
                                                            </div>

                                                            <div className="col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1 flex items-center"><Armchair size={12} className="mr-1"/> Coach Class</label><select value={p.coach_class} onChange={e=>handlePassengerChange(idx, 'coach_class', e.target.value)} className="w-full p-3 bg-indigo-50/50 border border-indigo-100 text-indigo-900 rounded-xl outline-none font-bold focus:ring-2 focus:ring-indigo-400 transition-all"><option value="1A">First AC (1A)</option><option value="2A">Second AC (2A)</option><option value="3A">Third AC (3A)</option><option value="SL">Sleeper (SL)</option></select></div>
                                                            <div className="col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Auto-Assign Coach</label><input type="text" value={p.coach_no} readOnly className="w-full p-3 bg-slate-100/50 border border-slate-200 text-slate-500 rounded-xl outline-none font-mono font-bold" /></div>

                                                            <div className="col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Berth Pref</label><select value={p.berth_choice} onChange={e=>handlePassengerChange(idx, 'berth_choice', e.target.value)} className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 transition-all font-medium text-slate-800"><option value="None">No Pref</option><option value="LB">Lower</option><option value="MB">Middle</option><option value="UB">Upper</option><option value="SL">Side Lower</option><option value="SU">Side Upper</option></select></div>
                                                            <div className="col-span-6"><label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1 flex items-center"><Utensils size={12} className="mr-1"/> Add Catering</label><select value={p.meal_id} onChange={e=>handlePassengerChange(idx, 'meal_id', e.target.value)} className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-orange-400 transition-all font-medium text-slate-800"><option value="">No Meal Selected</option>{meals.map(m => <option key={m.meal_id} value={m.meal_id}>{m.meal_name} (+₹{m.price})</option>)}</select></div>
                                                        </div>
                                                    </div>
                                                ))}
                                                <button type="button" onClick={addPassenger} className="w-full py-4 border-2 border-dashed border-orange-300 bg-orange-50/50 text-orange-600 font-bold rounded-2xl hover:bg-orange-100 hover:border-orange-400 flex justify-center items-center transition-all duration-300"><Plus size={18} className="mr-2"/> Add Another Passenger</button>
                                            </div>

                                            <div className="pt-6 mt-6 border-t border-slate-200">
                                                <button type="submit" disabled={!selectedSchedule} className="w-full bg-gradient-to-r from-orange-500 to-red-500 text-white font-black rounded-2xl p-5 hover:from-orange-400 hover:to-red-400 disabled:opacity-50 shadow-xl shadow-orange-500/30 text-xl transition-all transform hover:-translate-y-1 flex justify-between items-center px-8">
                                                    <span className="flex items-center tracking-wide"><CreditCard className="mr-3" size={24}/> Initialize Payment</span>
                                                    <span className="bg-black/20 px-4 py-1.5 rounded-xl border border-white/10">₹{dynamicTotal.toFixed(2)}</span>
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* --- TAB: MY BOOKINGS --- */}
                        {activeTab === 'my-bookings' && (
                            <div className="space-y-8 w-full max-w-5xl mx-auto">
                                <div className="bg-white/80 backdrop-blur-xl p-8 rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60">
                                    <h3 className="text-2xl font-black text-blue-950 mb-2">Passenger Itinerary</h3>
                                    <p className="text-slate-500 text-sm mb-8 font-medium">Historical records for user: <span className="font-bold text-slate-800">{currentUser.first_name}</span></p>

                                    <div className="space-y-6">
                                        {myBookings.length === 0 ? <div className="text-center p-12 bg-slate-50/50 rounded-2xl border border-dashed border-slate-300 text-slate-500 font-medium">No booking history located.</div> : myBookings.map(t => (
                                            <div key={t.pnr_no} className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-lg shadow-slate-200/50 transition-all hover:shadow-xl">
                                                <div className="bg-gradient-to-r from-blue-950 to-indigo-900 p-5 flex justify-between items-center text-white relative overflow-hidden">
                                                    <div className="absolute right-0 top-0 w-32 h-full bg-white/5 skew-x-12 transform translate-x-10"></div>
                                                    <div className="relative z-10">
                                                        <span className="text-[10px] font-black text-blue-300/80 uppercase tracking-widest block mb-0.5">PNR Identifier</span>
                                                        <div className="font-black text-2xl text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-orange-200 tracking-widest">{t.pnr_no}</div>
                                                    </div>
                                                    <div className="text-right relative z-10">
                                                        <span className={`px-4 py-2 rounded-xl text-xs font-black shadow-inner border inline-block ${t.status === 'Confirmed' ? 'bg-emerald-500/20 border-emerald-400/30 text-emerald-300' : t.status === 'WL' ? 'bg-amber-500/20 border-amber-400/30 text-amber-300' : 'bg-red-500/20 border-red-400/30 text-red-300'}`}>{t.status === 'WL' ? 'WAITLIST (WL)' : t.status}</span>
                                                        {t.status !== 'Cancelled' && <button onClick={() => handleCancelTicket(t.pnr_no)} className="block mt-3 text-[11px] font-bold text-red-400 hover:text-red-300 uppercase tracking-wider transition-colors ml-auto flex items-center"><X size={12} className="mr-1"/> Revoke</button>}
                                                    </div>
                                                </div>
                                                <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-6 border-b border-slate-100 bg-slate-50/50 backdrop-blur-sm">
                                                    <div className="col-span-2"><span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Locomotive</span><span className="font-black text-blue-950 text-lg leading-none block">{t.train_name} <span className="text-orange-500 text-sm opacity-80">#{t.train_no}</span></span></div>
                                                    <div><span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Date of Travel</span><span className="font-bold text-slate-800 bg-white px-3 py-1.5 rounded-lg border border-slate-200 inline-block shadow-sm">{new Date(t.journey_date).toLocaleDateString()}</span></div>
                                                    <div><span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Transaction Ref</span><span className="font-mono text-xs text-slate-600 font-bold block">{t.payment_id}</span><span className="text-emerald-600 font-black text-sm block mt-0.5">₹{t.total_amount}</span></div>
                                                </div>
                                                <div className="bg-white p-6">
                                                    <h4 className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-4 border-b border-slate-100 pb-2">Manifest Details</h4>
                                                    <div className="space-y-3">
                                                        {t.passengers?.map((p, i) => (
                                                            <div key={i} className={`grid grid-cols-1 sm:grid-cols-6 gap-4 text-sm border-l-[3px] pl-5 py-3 rounded-r-xl transition-colors ${p.passenger_status === 'WL' ? 'border-amber-400 bg-amber-50/30' : 'border-indigo-400 bg-indigo-50/30'}`}>
                                                                <div className="col-span-2 flex flex-col justify-center">
                                                                    <span className="font-black text-blue-950 text-base">{p.name}</span>
                                                                    <span className="text-slate-500 text-[11px] font-bold uppercase tracking-wider">{p.age} YRS • {p.gender} • {p.concession}</span>
                                                                </div>
                                                                <div className="flex flex-col justify-center"><span className="text-[10px] uppercase font-bold text-slate-400">Class/Coach</span><b className={`text-lg font-black ${p.passenger_status === 'WL' ? 'text-amber-600' : 'text-indigo-600'}`}>{p.coach_no}</b></div>
                                                                <div className="flex flex-col justify-center"><span className="text-[10px] uppercase font-bold text-slate-400">Seat / Berth</span><div className="flex items-baseline"><b className={`text-lg font-black mr-1 ${p.passenger_status === 'WL' ? 'text-amber-600' : 'text-indigo-600'}`}>{p.seat_no === 0 ? 'WL' : p.seat_no}</b> <span className="text-xs font-bold text-slate-500">({p.berth_choice})</span></div></div>
                                                                <div className="col-span-2 flex items-center text-right justify-end pr-2">
                                                                    {p.meal_name ? <div className="text-orange-600 font-bold flex items-center bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-100"><Utensils size={14} className="mr-2"/>{p.meal_name}</div> : <div className="text-slate-400 text-xs font-bold uppercase tracking-wider px-3 py-1.5 bg-slate-50 rounded-lg border border-slate-100">No Catering</div>}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* --- TAB: ADMIN NETWORK (GLASSMORPHIC) --- */}
                        {activeTab === 'admin-network' && isAdmin && (
                            <div className="flex flex-col gap-8 w-full">

                                {/* Schedule Generator */}
                                <div className="bg-gradient-to-r from-blue-950 via-indigo-900 to-blue-900 p-8 rounded-3xl shadow-xl border border-white/10 text-white flex flex-col md:flex-row justify-between items-center relative overflow-hidden w-full">
                                    <div className="absolute right-0 top-0 w-64 h-64 bg-orange-500/20 rounded-full filter blur-3xl pointer-events-none"></div>
                                    <div className="relative z-10 mb-6 md:mb-0">
                                        <h3 className="text-2xl font-black flex items-center text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-orange-200 tracking-tight"><CalendarClock className="mr-3 text-orange-400" size={28}/> Autopilot Schedule Engine</h3>
                                        <p className="text-blue-200/80 text-sm mt-2 max-w-xl font-medium leading-relaxed">Reads matrix checkboxes & base pricing rules, then synthesizes exact chronological <code>TRAIN_STATUS</code> inventory locks for the next 14 calendar days.</p>
                                    </div>
                                    <button onClick={handleGenerateSchedule} className="relative z-10 bg-gradient-to-r from-orange-500 to-red-500 text-white font-black px-8 py-4 rounded-2xl hover:from-orange-400 hover:to-red-400 shadow-lg shadow-orange-500/30 whitespace-nowrap transition-all transform hover:-translate-y-1 hover:scale-105 text-lg">
                                        Execute Engine
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 w-full">
                                    {/* Left Column */}
                                    <div className="space-y-8">
                                        <div className="bg-white/80 backdrop-blur-xl p-7 rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60">
                                            <h3 className="font-black text-blue-950 mb-5 border-b border-slate-200 pb-3 text-lg flex items-center"><MapPin size={20} className="mr-2 text-orange-500"/> Station Registry</h3>
                                            <form onSubmit={handleAddStation} className="space-y-4">
                                                <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Station Code</label><input name="station_code" required className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-mono uppercase text-blue-950 font-bold" /></div>
                                                <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Full Name</label><input name="station_name" required className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-medium" /></div>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">City</label><input name="city" required className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-medium" /></div>
                                                    <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Zone</label><input name="zone" required className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none uppercase font-bold text-slate-600" /></div>
                                                </div>
                                                <button className="w-full bg-blue-950 text-white font-bold p-3.5 rounded-xl hover:bg-blue-900 mt-2 transition-all shadow-md transform hover:-translate-y-0.5">Commit Station</button>
                                            </form>
                                        </div>

                                        <div className="bg-white/80 backdrop-blur-xl p-7 rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60">
                                            <h3 className="font-black text-blue-950 mb-5 border-b border-slate-200 pb-3 text-lg flex items-center"><Utensils size={20} className="mr-2 text-orange-500"/> Catering Inventory</h3>
                                            <form onSubmit={handleAddMeal} className="space-y-4">
                                                <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Meal Title</label><input name="meal_name" required className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-medium" /></div>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Diet Type</label><select name="type_of_meal" className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-medium"><option>Veg</option><option>Non-Veg</option><option>Vegan</option></select></div>
                                                    <div><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Price (₹)</label><input name="price" type="number" required className="w-full p-3 bg-white/70 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-black text-emerald-600" /></div>
                                                </div>
                                                <button className="w-full bg-blue-950 text-white font-bold p-3.5 rounded-xl hover:bg-blue-900 mt-2 transition-all shadow-md transform hover:-translate-y-0.5">Save Option</button>
                                            </form>
                                        </div>
                                    </div>

                                    {/* Right Column */}
                                    <div className="xl:col-span-2 space-y-8 w-full">
                                        <div className="bg-white/80 backdrop-blur-xl p-8 rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60 relative overflow-hidden">
                                            <h3 className="font-black text-blue-950 mb-6 border-b border-slate-200 pb-3 text-xl flex items-center"><Train size={24} className="mr-2 text-orange-500"/> Train Routing & Economics</h3>
                                            <form onSubmit={handleAddTrain} className="grid grid-cols-4 gap-5 relative z-10">
                                                <div className="col-span-1"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Loco No</label><input name="train_no" type="number" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-black text-blue-950" /></div>
                                                <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Designation</label><input name="train_name" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-bold" /></div>
                                                <div className="col-span-1"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Class</label><select name="type" className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-medium"><option>Superfast</option><option>Express</option><option>Rajdhani</option></select></div>

                                                <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Total Coaches</label><input name="total_coaches" type="number" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-medium" /></div>
                                                <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Base Sleeper Fare (₹)</label><input name="base_fare" type="number" required className="w-full p-3 bg-emerald-50/50 border border-emerald-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-black text-emerald-700" /></div>

                                                <div className="col-span-4 bg-slate-50/50 p-5 rounded-2xl border border-slate-200 shadow-inner">
                                                    <label className="block text-[11px] font-black text-blue-950 uppercase tracking-widest mb-3">Operating Matrix</label>
                                                    <div className="flex flex-wrap gap-3">
                                                        {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => (
                                                            <label key={day} className={`flex items-center space-x-2 cursor-pointer select-none text-sm font-bold px-4 py-2 rounded-lg border transition-all ${trainDays[day] ? 'bg-orange-50 border-orange-400 text-orange-700 shadow-sm' : 'bg-white border-slate-200 text-slate-400'}`}>
                                                                <input type="checkbox" checked={trainDays[day]} onChange={() => toggleDay(day)} className="hidden" />
                                                                <span>{day}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div className="col-span-4 mt-3 pt-5 border-t border-slate-200">
                                                    <label className="block text-[11px] font-black text-orange-600 uppercase tracking-widest mb-4">Terminal Definitions</label>
                                                </div>

                                                <select name="source" required className="col-span-2 p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-bold text-blue-950">
                                                    <option value="">Origin Station...</option>
                                                    {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_code} - {s.station_name}</option>)}
                                                </select>
                                                <input name="dep_time" type="time" required className="col-span-2 p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-mono font-bold" />

                                                <select name="dest" required className="col-span-2 p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-bold text-blue-950">
                                                    <option value="">Destination Station...</option>
                                                    {stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_code} - {s.station_name}</option>)}
                                                </select>
                                                <div className="col-span-2 flex space-x-3">
                                                    <input name="arr_time" type="time" required className="w-1/2 p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-mono font-bold" />
                                                    <select name="journey_day" required className="w-1/2 p-3 bg-indigo-50 border border-indigo-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-bold text-indigo-900 text-sm">
                                                        <option value="1">Reaches Day 1</option><option value="2">Reaches Day 2</option><option value="3">Reaches Day 3</option>
                                                    </select>
                                                </div>

                                                <button className="col-span-4 bg-gradient-to-r from-blue-900 to-indigo-900 text-white font-black p-4 rounded-xl hover:from-blue-800 hover:to-indigo-800 mt-4 transition-all shadow-lg transform hover:-translate-y-0.5 text-lg border border-blue-700">Write Master Train Profile</button>
                                            </form>
                                        </div>

                                        <div className="bg-white/80 backdrop-blur-xl p-7 rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60">
                                            <h3 className="font-black text-blue-950 mb-5 border-b border-slate-200 pb-3 text-lg flex items-center"><Map className="mr-2 text-orange-500"/> Splice Intermediate Halt (STOPS_AT)</h3>
                                            <form onSubmit={handleAddStop} className="grid grid-cols-5 gap-4">
                                                <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Target Train</label><select name="train_no" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-bold text-blue-950 text-sm">
                                                    <option value="">Select...</option>{adminTrains.map(t => <option key={t.train_no} value={t.train_no}>{t.train_name} ({t.train_no})</option>)}
                                                </select></div>
                                                <div className="col-span-3"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Halt Station</label><select name="station_code" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-bold text-blue-950 text-sm">
                                                    <option value="">Select...</option>{stations.map(s => <option key={s.station_code} value={s.station_code}>{s.station_name} ({s.station_code})</option>)}
                                                </select></div>
                                                <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Arrival Time</label><input name="arrival_time" type="time" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-mono font-bold text-sm" /></div>
                                                <div className="col-span-2"><label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 block mb-1">Departure Time</label><input name="departure_time" type="time" required className="w-full p-3 bg-white/80 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 outline-none font-mono font-bold text-sm" /></div>
                                                <div className="col-span-1 flex items-end"><button className="w-full bg-slate-800 text-white font-bold p-3 rounded-xl hover:bg-slate-700 transition shadow-md text-xs uppercase tracking-wider h-[46px]">Splice</button></div>
                                            </form>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white/90 backdrop-blur-2xl rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60 p-6 w-full mt-4">
                                    <h3 className="font-black text-blue-950 mb-4 text-xl tracking-tight">Active Train Ledger</h3>
                                    <div className="overflow-auto max-h-80 rounded-2xl border border-slate-200 shadow-inner bg-white custom-scrollbar">
                                        <table className="w-full text-left text-sm">
                                            <thead className="bg-slate-100/90 backdrop-blur-md sticky top-0 z-10 shadow-sm"><tr className="text-slate-500 uppercase font-black text-[10px] tracking-widest"><th className="p-4 border-b">Loco No</th><th className="p-4 border-b">Designation</th><th className="p-4 border-b">Class</th><th className="p-4 border-b">Routing Config</th><th className="p-4 border-b text-center">Action</th></tr></thead>
                                            <tbody className="divide-y divide-slate-100">
                                            {adminTrains.map(t => (
                                                <tr key={t.train_no} className="hover:bg-blue-50/50 transition-colors">
                                                    <td className="p-4 font-black text-blue-900">{t.train_no}</td>
                                                    <td className="p-4 font-bold text-slate-700">{t.train_name}</td>
                                                    <td className="p-4"><span className="bg-indigo-100/80 border border-indigo-200 text-indigo-800 px-3 py-1 rounded-lg text-xs font-black tracking-wider uppercase">{t.type}</span></td>
                                                    <td className="p-4 font-mono text-slate-600 bg-slate-50/50">{t.source} &rarr; {t.dest} <span className="text-orange-600 font-bold ml-2 bg-orange-50 px-2 py-0.5 rounded border border-orange-100">(D{t.journey_day})</span></td>
                                                    <td className="p-4 text-center"><button onClick={() => { if(window.confirm(`Delete train ${t.train_no} and ALL associated inventory?`)) { fetch(`${API_BASE}/trains/${t.train_no}`, {method:'DELETE'}); fetchAdminTrains(); } }} className="text-red-400 hover:text-white hover:bg-red-500 bg-red-50 p-2 rounded-lg transition-all border border-red-100 shadow-sm"><Trash2 size={16}/></button></td>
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
                            <div className="bg-white/85 backdrop-blur-xl rounded-3xl shadow-xl shadow-blue-900/5 border border-white/60 overflow-hidden flex-1 flex flex-col w-full">
                                <div className="p-6 bg-gradient-to-r from-blue-950 to-indigo-900 text-white flex justify-between items-center relative overflow-hidden">
                                    <div className="absolute right-0 bottom-0 w-48 h-48 bg-orange-500/20 rounded-full filter blur-2xl transform translate-y-10"></div>
                                    <h3 className="font-black text-2xl tracking-tight relative z-10 flex items-center"><Database className="mr-3 text-orange-400"/> Master Audit Log</h3>
                                    <div className="text-[10px] font-black tracking-widest uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-4 py-1.5 rounded-xl shadow-inner relative z-10 flex items-center">
                                        <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full mr-2 animate-pulse"></div> Root Privileges Active
                                    </div>
                                </div>
                                <div className="overflow-auto flex-1 p-0 custom-scrollbar">
                                    <table className="w-full text-left border-collapse text-sm w-full">
                                        <thead className="bg-slate-100/90 backdrop-blur-md sticky top-0 shadow-sm z-10">
                                        <tr className="text-slate-500 text-[10px] uppercase font-black tracking-widest">
                                            <th className="p-5 border-b border-slate-200">PNR Reference</th>
                                            <th className="p-5 border-b border-slate-200">Account ID</th>
                                            <th className="p-5 border-b border-slate-200">Locomotive Info</th>
                                            <th className="p-5 border-b border-slate-200 text-center">Status Lock</th>
                                            <th className="p-5 border-b border-slate-200 text-right">Root Action</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                        {adminTickets.map(t => (
                                            <tr key={t.pnr_no} className="hover:bg-blue-50/40 transition-colors text-slate-800 group">
                                                <td className="p-5 font-mono font-black text-blue-900 text-base">{t.pnr_no}</td>
                                                <td className="p-5 font-bold text-slate-600">{t.booked_by}</td>
                                                <td className="p-5 font-bold text-slate-700">{t.train_name} <span className="text-[10px] font-black tracking-widest uppercase text-orange-500 ml-1">#{t.train_no}</span></td>
                                                <td className="p-5 text-center">
                                                    <span className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border shadow-sm ${t.status === 'Cancelled' ? 'bg-red-50 text-red-600 border-red-200' : t.status === 'WL' ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200'}`}>{t.status}</span>
                                                </td>
                                                <td className="p-5 text-right">
                                                    {t.status !== 'Cancelled' ? (
                                                        <button onClick={() => handleCancelTicket(t.pnr_no)} className="text-[11px] uppercase tracking-wider bg-white text-red-500 px-4 py-2 rounded-lg border border-red-200 hover:bg-red-500 hover:text-white font-black transition-all shadow-sm opacity-50 group-hover:opacity-100">Force Void</button>
                                                    ) : (
                                                        <span className="text-[10px] uppercase tracking-widest font-black text-slate-300">Voided</span>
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

                    {/* SQL LOG PANEL (Hacker Glass Theme) */}
                    <div className="w-full xl:w-[400px] shrink-0 bg-slate-900/90 backdrop-blur-2xl rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-white/10 relative z-20 max-h-[calc(100vh-8rem)]">
                        <div className="bg-black/40 p-5 border-b border-white/10 flex justify-between items-center backdrop-blur-md">
              <span className="text-slate-300 font-mono text-xs font-black uppercase tracking-widest flex items-center">
                <Terminal size={16} className="mr-3 text-emerald-400"/> Database Stream
              </span>
                            <div className="flex space-x-1.5">
                                <div className="w-2.5 h-2.5 rounded-full bg-red-500/80"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 animate-pulse"></div>
                            </div>
                        </div>
                        <div className="p-6 flex-1 overflow-y-auto font-mono text-[11px] text-emerald-400 space-y-3.5 leading-relaxed custom-scrollbar">
                            {sqlLogs.map((log, i) => (
                                <div key={i} className={`border-b border-white/5 pb-3 ${log.startsWith('--') ? 'text-slate-400 font-bold opacity-80' : 'break-all drop-shadow-[0_0_2px_rgba(52,211,153,0.3)]'}`}>
                                    <span className="opacity-40 mr-3 select-none">{'>'}</span>{log}
                                </div>
                            ))}
                        </div>
                    </div>
                </main>
            </div>

            <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.3); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(148, 163, 184, 0.5); }
      `}} />
        </div>
    );
}