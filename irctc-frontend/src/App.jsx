// =====================================================================
// ---> PASTE THIS ENTIRE CODE INTO: src/App.jsx <---
// =====================================================================

import React, { useState, useEffect } from 'react';
import { Home, Train, Ticket, Database, Plus, Trash2, Edit, X, Terminal, FileText } from 'lucide-react';

export default function App() {
    const [activeTab, setActiveTab] = useState('trains');
    const [sqlLogs, setSqlLogs] = useState([
        "-- System Initialized",
        "USE irctc_system;"
    ]);

    const [trains, setTrains] = useState([]);
    const [tickets, setTickets] = useState([]); // State for our new feature

    const API_URL_TRAINS = 'http://localhost:5000/api/trains';
    const API_URL_TICKETS = 'http://localhost:5000/api/tickets';

    const addLog = (log) => setSqlLogs(prev => [...prev, log]);

    // Fetch Trains
    const fetchTrains = async () => {
        try {
            const response = await fetch(API_URL_TRAINS);
            const data = await response.json();
            setTrains(data);
        } catch (error) {
            console.error("Error fetching trains:", error);
        }
    };

    // Fetch Tickets (New Feature)
    const fetchTickets = async () => {
        try {
            const response = await fetch(API_URL_TICKETS);
            const data = await response.json();
            setTickets(data);
            addLog("-- Executed Complex JOIN Report");
            addLog("SELECT t.pnr_no, t.journey_date, u.first_name, tr.train_name, COUNT(p.passenger_id) FROM TICKET t JOIN USER u... LEFT JOIN PASSENGER p...");
        } catch (error) {
            console.error("Error fetching tickets:", error);
        }
    };

    // --- NEW FEATURE: CANCEL TICKET ---
    const handleCancelTicket = async (pnr_no) => {
        try {
            await fetch(`${API_URL_TICKETS}/${pnr_no}/cancel`, { method: 'PUT' });
            addLog(`-- Invoking DB Trigger via UPDATE`);
            addLog(`UPDATE TICKET SET status = 'Cancelled' WHERE pnr_no = '${pnr_no}';`);
            fetchTickets(); // Refresh report
        } catch (error) {
            addLog("-- Error cancelling ticket.");
        }
    };

    useEffect(() => {
        fetchTrains();
        fetchTickets();
    }, []);

    // --- TRAIN CRUD HANDLERS ---
    const handleAddTrain = async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const newTrain = {
            train_no: Number(formData.get('train_no')),
            train_name: formData.get('train_name'),
            type: formData.get('type'),
            total_coaches: Number(formData.get('total_coaches')),
            days_of_operation: formData.get('days_of_operation')
        };

        try {
            await fetch(API_URL_TRAINS, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newTrain)
            });
            addLog(`INSERT INTO TRAIN (train_no, train_name, type, total_coaches, days_of_operation) VALUES (${newTrain.train_no}, '${newTrain.train_name}', '${newTrain.type}', ${newTrain.total_coaches}, '${newTrain.days_of_operation}');`);
            fetchTrains();
            e.target.reset();
        } catch (error) {
            addLog("-- Error inserting train.");
        }
    };

    const handleDeleteTrain = async (train_no) => {
        try {
            await fetch(`${API_URL_TRAINS}/${train_no}`, { method: 'DELETE' });
            addLog(`DELETE FROM TRAIN WHERE train_no = ${train_no};`);
            fetchTrains();
        } catch (error) {
            addLog("-- Error deleting train.");
        }
    };

    const handleUpdateTrain = async (train_no, current_name) => {
        const newName = prompt("Enter new train name:", current_name);
        if (!newName || newName === current_name) return;

        try {
            await fetch(`${API_URL_TRAINS}/${train_no}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ train_name: newName })
            });
            addLog(`UPDATE TRAIN SET train_name = '${newName}' WHERE train_no = ${train_no};`);
            fetchTrains();
        } catch (error) {
            addLog("-- Error updating train.");
        }
    };

    return (
        <div className="flex h-screen bg-gray-100 font-sans text-gray-800">

            {/* Sidebar */}
            <div className="w-64 bg-slate-900 text-white flex flex-col shadow-xl z-20">
                <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
                    <Database className="text-blue-400" />
                    <h1 className="text-xl font-bold tracking-wider">IRCTC ADMIN</h1>
                </div>
                <nav className="flex-1 p-4 space-y-2">
                    <button
                        onClick={() => setActiveTab('trains')}
                        className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'trains' ? 'bg-blue-600 shadow-md' : 'hover:bg-slate-800 text-slate-300'}`}
                    >
                        <Train size={20} /> <span>Manage Trains</span>
                    </button>
                    <button
                        onClick={() => { setActiveTab('tickets'); fetchTickets(); }}
                        className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-all ${activeTab === 'tickets' ? 'bg-blue-600 shadow-md' : 'hover:bg-slate-800 text-slate-300'}`}
                    >
                        <FileText size={20} /> <span>Booking Reports</span>
                    </button>
                </nav>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col overflow-hidden">
                <header className="bg-white shadow-sm p-4 flex justify-between items-center z-10">
                    <h2 className="text-2xl font-semibold capitalize text-slate-800">{activeTab === 'tickets' ? 'Booking Reports (JOIN Queries)' : 'Manage Trains (CRUD)'}</h2>
                    <div className="px-4 py-2 bg-emerald-100 text-emerald-800 rounded-full text-sm font-bold border border-emerald-200 shadow-sm flex items-center">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2 animate-pulse"></span>
                        Live DB Connected
                    </div>
                </header>

                <main className="flex-1 overflow-auto p-6 flex flex-col lg:flex-row gap-6">

                    {/* Left Data Area */}
                    <div className="flex-1 flex flex-col gap-6 min-w-0">

                        {/* ---------------- TRAINS TAB ---------------- */}
                        {activeTab === 'trains' && (
                            <>
                                <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
                                    <h3 className="text-lg font-bold mb-4 flex items-center text-slate-800"><Plus size={18} className="mr-2 text-blue-600"/> Add New Train (Insertion)</h3>
                                    <form onSubmit={handleAddTrain} className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                        <input name="train_no" type="number" placeholder="Train No (e.g. 12952)" required className="p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition" />
                                        <input name="train_name" type="text" placeholder="Train Name" required className="p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition" />
                                        <select name="type" className="p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition">
                                            <option>Superfast</option>
                                            <option>Rajdhani</option>
                                            <option>Duronto</option>
                                            <option>Express</option>
                                        </select>
                                        <input name="total_coaches" type="number" placeholder="Total Coaches" required className="p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition" />
                                        <input name="days_of_operation" type="text" placeholder="Days (e.g. Daily)" required className="p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition" />
                                        <button type="submit" className="bg-blue-600 text-white font-bold rounded-lg p-2.5 hover:bg-blue-700 transition shadow-md active:transform active:scale-95">Execute Insert</button>
                                    </form>
                                </div>

                                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                                    <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
                                        <h3 className="font-bold text-slate-800">Train Registry (Retrieval)</h3>
                                        <button onClick={() => { addLog('SELECT * FROM TRAIN;'); fetchTrains(); }} className="text-sm text-blue-600 hover:text-blue-800 font-bold transition">Refresh Data</button>
                                    </div>
                                    <div className="overflow-auto flex-1">
                                        <table className="w-full text-left border-collapse">
                                            <thead className="sticky top-0 bg-white shadow-sm z-10">
                                            <tr className="text-slate-500 text-xs font-bold uppercase tracking-wider">
                                                <th className="p-4 border-b">Train No</th>
                                                <th className="p-4 border-b">Name</th>
                                                <th className="p-4 border-b">Type</th>
                                                <th className="p-4 border-b">Coaches</th>
                                                <th className="p-4 border-b text-right">Actions</th>
                                            </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                            {trains.map(train => (
                                                <tr key={train.train_no} className="hover:bg-blue-50/50 transition group">
                                                    <td className="p-4 font-bold text-slate-800">{train.train_no}</td>
                                                    <td className="p-4 text-slate-600">{train.train_name}</td>
                                                    <td className="p-4"><span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">{train.type}</span></td>
                                                    <td className="p-4 text-slate-600">{train.total_coaches}</td>
                                                    <td className="p-4 flex justify-end space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button onClick={() => handleUpdateTrain(train.train_no, train.train_name)} className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition" title="Modify">
                                                            <Edit size={16} />
                                                        </button>
                                                        <button onClick={() => handleDeleteTrain(train.train_no)} className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition" title="Delete">
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* ---------------- TICKETS TAB (NEW FEATURE) ---------------- */}
                        {activeTab === 'tickets' && (
                            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                                <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
                                    <div>
                                        <h3 className="font-bold text-slate-800">Master Booking Report</h3>
                                        <p className="text-xs text-slate-500 mt-1">Generated via JOIN across TICKET, USER, TRAIN, and PASSENGER tables.</p>
                                    </div>
                                    <button onClick={fetchTickets} className="text-sm text-blue-600 hover:text-blue-800 font-bold transition">Refresh Report</button>
                                </div>
                                <div className="overflow-auto flex-1">
                                    <table className="w-full text-left border-collapse">
                                        <thead className="sticky top-0 bg-white shadow-sm z-10">
                                        <tr className="text-slate-500 text-xs font-bold uppercase tracking-wider">
                                            <th className="p-4 border-b">PNR</th>
                                            <th className="p-4 border-b">Journey Date</th>
                                            <th className="p-4 border-b">Booked By</th>
                                            <th className="p-4 border-b">Train Name</th>
                                            <th className="p-4 border-b">Passengers</th>
                                            <th className="p-4 border-b">Status</th>
                                            <th className="p-4 border-b text-right">Revenue</th>
                                            <th className="p-4 border-b text-right">Action</th>
                                        </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                        {tickets.map(ticket => (
                                            <tr key={ticket.pnr_no} className="hover:bg-emerald-50/50 transition">
                                                <td className="p-4 font-bold text-slate-800">{ticket.pnr_no}</td>
                                                <td className="p-4 text-slate-600">{new Date(ticket.journey_date).toLocaleDateString()}</td>
                                                <td className="p-4 text-slate-600">{ticket.booked_by}</td>
                                                <td className="p-4 font-medium text-slate-700">{ticket.train_name}</td>
                                                <td className="p-4 text-center"><span className="px-2 py-1 bg-slate-100 rounded-md font-mono text-sm">{ticket.passenger_count}</span></td>
                                                <td className="p-4">
                              <span className={`px-3 py-1 rounded-full text-xs font-bold ${ticket.status === 'Confirmed' ? 'bg-emerald-100 text-emerald-800' : ticket.status === 'Cancelled' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                                {ticket.status}
                              </span>
                                                </td>
                                                <td className="p-4 text-right font-mono font-bold text-emerald-600">₹{ticket.total_amount}</td>
                                                <td className="p-4 text-right">
                                                    {ticket.status !== 'Cancelled' && (
                                                        <button onClick={() => handleCancelTicket(ticket.pnr_no)} className="text-xs bg-red-50 text-red-600 hover:bg-red-100 px-2 py-1 rounded border border-red-200 font-bold transition">
                                                            Cancel
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {tickets.length === 0 && (
                                            <tr><td colSpan="8" className="p-8 text-center text-slate-400">No booking records found. Did you run your INSERT statements?</td></tr>
                                        )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right Panel: SQL Execution Tracker */}
                    <div className="w-full lg:w-96 bg-slate-900 rounded-xl shadow-lg flex flex-col overflow-hidden border border-slate-800 relative z-10">
                        <div className="bg-slate-950 p-4 border-b border-slate-800 flex items-center justify-between">
                            <span className="text-slate-300 font-mono text-sm font-bold flex items-center"><Terminal size={16} className="mr-2 text-emerald-400"/> SQL Execution Log</span>
                            <button onClick={() => setSqlLogs([])} className="text-slate-500 hover:text-white transition"><X size={18}/></button>
                        </div>
                        <div className="p-5 flex-1 overflow-y-auto font-mono text-xs text-emerald-400 space-y-3 leading-relaxed">
                            {sqlLogs.map((log, i) => (
                                <div key={i} className={`border-b border-slate-800/50 pb-2 ${log.startsWith('--') ? 'text-slate-400 font-semibold' : ''}`}>
                                    <span className="text-slate-600 mr-2 opacity-50">{'>'}</span>{log}
                                </div>
                            ))}
                        </div>
                    </div>

                </main>
            </div>
        </div>
    );
}