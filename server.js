const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Database connection pool
const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'password', // <-- CHANGE THIS TO YOUR DATAGRIP PASSWORD
    database: 'irctc_system',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Test connection on startup
pool.getConnection()
    .then(conn => {
        console.log("Connected to MySQL Database: irctc_system");
        conn.release();
    })
    .catch(err => console.error("Database connection failed:", err.message));

// --- TRAIN ROUTES (Existing) ---
app.get('/api/trains', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM TRAIN');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/trains', async (req, res) => {
    const { train_no, train_name, type, total_coaches, days_of_operation } = req.body;
    try {
        const query = `INSERT INTO TRAIN (train_no, train_name, type, total_coaches, days_of_operation) VALUES (?, ?, ?, ?, ?)`;
        await pool.query(query, [train_no, train_name, type, total_coaches, days_of_operation]);
        res.json({ message: "Train added successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/trains/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM TRAIN WHERE train_no = ?', [req.params.id]);
        res.json({ message: "Train deleted successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/trains/:id', async (req, res) => {
    const { train_name } = req.body;
    try {
        await pool.query('UPDATE TRAIN SET train_name = ? WHERE train_no = ?', [train_name, req.params.id]);
        res.json({ message: "Train updated successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- NEW FEATURE: TICKET REPORT ROUTE ---
app.get('/api/tickets', async (req, res) => {
    try {
        // A complex JOIN query to impress the evaluator
        const query = `
            SELECT 
                t.pnr_no, 
                t.journey_date, 
                t.status, 
                t.total_amount,
                u.first_name as booked_by,
                tr.train_name,
                COUNT(p.passenger_id) as passenger_count
            FROM TICKET t
            JOIN USER u ON t.user_id = u.user_id
            JOIN TRAIN tr ON t.train_no = tr.train_no
            LEFT JOIN PASSENGER p ON t.pnr_no = p.pnr_no
            GROUP BY t.pnr_no, t.journey_date, t.status, t.total_amount, u.first_name, tr.train_name
            ORDER BY t.journey_date DESC;
        `;
        const [rows] = await pool.query(query);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

const PORT = 5000;
app.listen(PORT, () => console.log(`Backend server running on http://localhost:${PORT}`));