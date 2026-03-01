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

// --- ROUTES ---

// 1. GET all trains
app.get('/api/trains', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM TRAIN');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. POST a new train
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

// 3. DELETE a train
app.delete('/api/trains/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM TRAIN WHERE train_no = ?', [req.params.id]);
        res.json({ message: "Train deleted successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 4. PUT (Update) a train name
app.put('/api/trains/:id', async (req, res) => {
    const { train_name } = req.body;
    try {
        await pool.query('UPDATE TRAIN SET train_name = ? WHERE train_no = ?', [train_name, req.params.id]);
        res.json({ message: "Train updated successfully!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

const PORT = 5000;
app.listen(PORT, () => console.log(`Backend server running on http://localhost:${PORT}`));