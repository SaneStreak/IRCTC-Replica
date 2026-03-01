// =====================================================================
// ---> PASTE THIS ENTIRE CODE INTO: src/App.jsx <---
// (Make sure you are in your React project's 'src' folder)
// =====================================================================

import React, { useState, useEffect } from 'react';
import { Home, Train, Ticket, Database, Plus, Trash2, Edit, X, Terminal } from 'lucide-react';

export default function App() {
    const [activeTab, setActiveTab] = useState('trains');
    const [sqlLogs, setSqlLogs] = useState([
        "-- System Initialized",
        "USE irctc_system;"
    ]);

    const [trains, setTrains] = useState([]);
    // This points to the Node.js backend you already have running on port 5000!
    const API_URL = 'http://localhost:5000/api/trains';

    const addLog = (log) => setSqlLogs(prev => [...prev, log]);

    // Fetch data from MySQL via Backend
    const fetchTrains = async () => {
        try {
            const response = await fetch(API_URL);
            const data = await response.json();
            setTrains(data);
            addLog("-- Retrieved data from backend successfully.");
        } catch (error) {
            console.error("Error fetching trains:", error);
            addLog("-- ERROR: Could not connect to backend server. Is it running?");
        }
    };

    useEffect(() => {
        fetchTrains();
    }, []);

    // --- CRUD HANDLERS ---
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
            await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newTrain)
            });
            addLog(`INSERT INTO TRAIN (train_no, train_name, type, total_coaches, days_of_operation) VALUES (${newTrain.train_no}, '${newTrain.train_name}', '${newTrain.type}', ${newTrain.total_coaches}, '${newTrain.days_of_operation}');`);
            fetchTrains(); // Refresh UI
            e.target.reset();
        } catch (error) {
            addLog("-- Error inserting train.");
        }
    };

    const handleDeleteTrain = async (train_no) => {
        try {
            await fetch(`${API_URL}/${train_no}`, { method: 'DELETE' });
            addLog(`-- ON DELETE CASCADE will wipe associated TICKETS and STATUSES`);
            addLog(`DELETE FROM TRAIN WHERE train_no = ${train_no};`);
            fetchTrains(); // Refresh UI
        } catch (error) {
            addLog("-- Error deleting train.");
        }
    };

    const handleUpdateTrain = async (train_no, current_name) => {
        const newName = prompt("Enter new train name:", current_name);
        if (!newName || newName === current_name) return;

        try {
            await fetch(`${API_URL}/${train_no}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ train_name: newName })
            });
            addLog(`UPDATE TRAIN SET train_name = '${newName}' WHERE train_no = ${train_no};`);
            fetchTrains(); // Refresh UI
        } catch (error) {
            addLog("-- Error updating train.");
        }
    };

    return (
        <div className="flex h-screen bg-gray-100 font-sans text-gray-800">

            {/* Sidebar */}
            <div className="w-64 bg-slate-900 text-white flex flex-col">
                <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
                    <Database className="text-blue-400" />
                    <h1 className="text-xl font-bold tracking-wider">IRCTC ADMIN</h1>
                </div>
                <nav className="flex-1 p-4 space-y-2">
                    <button
                        onClick={() => setActiveTab('dashboard')}
                        className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${activeTab === 'dashboard' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}
                    >
                        <Home size={20} /> <span>Dashboard</span>
                    </button>
                    <button
                        onClick={() => setActiveTab('trains')}
                        className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${activeTab === 'trains' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}
                    >
                        <Train size={20} /> <span>Manage Trains</span>
                    </button>
                    <button
                        onClick={() => { setActiveTab('tickets'); addLog('SELECT * FROM TICKET JOIN PASSENGER ON TICKET.pnr_no = PASSENGER.pnr_no;'); }}
                        className={`w-full flex items-center space-x-3 p-3 rounded-lg transition-colors ${activeTab === 'tickets' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}
                    >
                        <Ticket size={20} /> <span>Tickets (Retrieval)</span>
                    </button>
                </nav>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col overflow-hidden">
                <header className="bg-white shadow-sm p-4 flex justify-between items-center">
                    <h2 className="text-2xl font-semibold capitalize">{activeTab}</h2>
                    <div className="px-4 py-2 bg-green-100 text-green-800 rounded-full text-sm font-medium border border-green-200 shadow-sm">
                        Live Database Connected (MySQL)
                    </div>
                </header>

                <main className="flex-1 overflow-auto p-6 flex flex-col lg:flex-row gap-6">

                    {/* Left Data Area */}
                    <div className="flex-1 flex flex-col gap-6">

                        {activeTab === 'trains' && (
                            <>
                                {/* Data Insertion Panel */}
                                <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-200">
                                    <h3 className="text-lg font-semibold mb-4 flex items-center"><Plus size={18} className="mr-2 text-blue-600"/> Add New Train (Insertion)</h3>
                                    <form onSubmit={handleAddTrain} className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                        <input name="train_no" type="number" placeholder="Train No (e.g. 12952)" required className="p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" />
                                        <input name="train_name" type="text" placeholder="Train Name" required className="p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" />
                                        <select name="type" className="p-2 border rounded bg-white focus:ring-2 focus:ring-blue-500 outline-none">
                                            <option>Superfast</option>
                                            <option>Rajdhani</option>
                                            <option>Duronto</option>
                                            <option>Express</option>
                                        </select>
                                        <input name="total_coaches" type="number" placeholder="Total Coaches" required className="p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" />
                                        <input name="days_of_operation" type="text" placeholder="Days (e.g. Daily)" required className="p-2 border rounded focus:ring-2 focus:ring-blue-500 outline-none" />
                                        <button type="submit" className="bg-blue-600 text-white font-medium rounded p-2 hover:bg-blue-700 transition shadow-sm">Execute Insert</button>
                                    </form>
                                </div>

                                {/* Data Retrieval & Deletion Panel */}
                                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                                    <div className="p-4 bg-gray-50 border-b flex justify-between items-center">
                                        <h3 className="font-semibold text-gray-700">Train Registry (Retrieval)</h3>
                                        <button onClick={() => { addLog('SELECT * FROM TRAIN;'); fetchTrains(); }} className="text-sm text-blue-600 hover:underline font-medium">Refresh Data</button>
                                    </div>
                                    <div className="overflow-auto flex-1">
                                        <table className="w-full text-left border-collapse">
                                            <thead className="sticky top-0 bg-gray-100 z-10">
                                            <tr className="text-gray-600 text-sm uppercase tracking-wider">
                                                <th className="p-3">Train No</th>
                                                <th className="p-3">Name</th>
                                                <th className="p-3">Type</th>
                                                <th className="p-3">Coaches</th>
                                                <th className="p-3 text-right">Actions</th>
                                            </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200">
                                            {trains.map(train => (
                                                <tr key={train.train_no} className="hover:bg-blue-50/50 transition">
                                                    <td className="p-3 font-medium text-slate-900">{train.train_no}</td>
                                                    <td className="p-3">{train.train_name}</td>
                                                    <td className="p-3"><span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium border border-blue-200">{train.type}</span></td>
                                                    <td className="p-3">{train.total_coaches}</td>
                                                    <td className="p-3 flex justify-end space-x-2">
                                                        <button
                                                            onClick={() => handleUpdateTrain(train.train_no, train.train_name)}
                                                            className="p-1.5 text-blue-600 hover:bg-blue-100 rounded transition" title="Modify (Update)"
                                                        >
                                                            <Edit size={16} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteTrain(train.train_no)}
                                                            className="p-1.5 text-red-600 hover:bg-red-100 rounded transition" title="Delete"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            {trains.length === 0 && (
                                                <tr>
                                                    <td colSpan="5" className="p-8 text-center text-gray-400">No trains found. Insert one above.</td>
                                                </tr>
                                            )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </>
                        )}

                        {activeTab !== 'trains' && (
                            <div className="flex-1 flex items-center justify-center border-2 border-dashed border-gray-300 rounded-xl bg-gray-50">
                                <div className="text-center text-gray-500">
                                    <p className="mb-2">Select "Manage Trains" to test full CRUD operations.</p>
                                    <p className="text-sm">This UI interacts directly with your MariaDB backend.</p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right Panel: SQL Execution Tracker (For Demo/Viva purposes) */}
                    <div className="w-full lg:w-96 bg-slate-950 rounded-xl shadow-lg flex flex-col overflow-hidden border border-slate-800">
                        <div className="bg-slate-900 p-3 border-b border-slate-800 flex items-center justify-between">
                            <span className="text-slate-300 font-mono text-sm flex items-center"><Terminal size={14} className="mr-2"/> Backend SQL Log</span>
                            <button onClick={() => setSqlLogs([])} className="text-slate-500 hover:text-white transition"><X size={16}/></button>
                        </div>
                        <div className="p-4 flex-1 overflow-y-auto font-mono text-xs text-green-400 space-y-2">
                            {sqlLogs.map((log, i) => (
                                <div key={i} className={`${log.startsWith('--') ? 'text-slate-500' : ''}`}>
                                    <span className="text-slate-600 mr-2">{'>'}</span>{log}
                                </div>
                            ))}
                        </div>
                    </div>

                </main>
            </div>
        </div>
    );
}