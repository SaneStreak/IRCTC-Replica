const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'password', // <-- CHECK YOUR DATAGRIP PASSWORD
    database: 'irctc_system',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// --- AUTHENTICATION ROUTES ---
app.post('/api/auth/login', async (req, res) => {
    const { user_id, password } = req.body;
    try {
        const [users] = await pool.query('SELECT * FROM USER WHERE user_id = ? AND password = ?', [user_id, password]);
        if (users.length > 0) res.json(users[0]);
        else res.status(401).json({ error: 'Invalid credentials' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/auth/signup', async (req, res) => {
    const { user_id, first_name, last_name, age, gender, email, phone, password } = req.body;
    try {
        await pool.query(
            `INSERT INTO USER (user_id, first_name, last_name, age, gender, email, phone, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [user_id, first_name, last_name, age, gender, email, phone, password]
        );
        res.json({ message: 'User created successfully' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- DROPDOWN DATA ROUTES ---
app.get('/api/stations', async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM STATION');
    res.json(rows);
});

app.post('/api/stations', async (req, res) => {
    const { station_code, station_name, city, zone } = req.body;
    try {
        await pool.query(`INSERT INTO STATION (station_code, station_name, city, zone) VALUES (?, ?, ?, ?)`,
            [station_code, station_name, city, zone]);
        res.json({ message: "Station added" });
    } catch(err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/meals', async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM MEAL');
    res.json(rows);
});

// --- STATION-TO-STATION SEARCH ---
app.get('/api/search', async (req, res) => {
    const { source, dest, date } = req.query;
    try {
        const query = `
            SELECT ts.train_no, t.train_name, ts.journey_date, ts.avail_seats, ts.fare_ac,
                   sf.departure_time, r.arrival_time
            FROM TRAIN_STATUS ts
                     JOIN TRAIN t ON ts.train_no = t.train_no
                     JOIN STARTS_FROM sf ON t.train_no = sf.train_no
                     JOIN REACHES r ON t.train_no = r.train_no
            WHERE sf.station_code = ? AND r.station_code = ? AND ts.journey_date = ? AND ts.avail_seats > 0
        `;
        const [rows] = await pool.query(query, [source, dest, date]);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- MY BOOKINGS (USER SPECIFIC) ---
app.get('/api/my-bookings/:uid', async (req, res) => {
    try {
        const [tickets] = await pool.query(`
            SELECT t.pnr_no, t.journey_date, t.status, t.total_amount, tr.train_name, pay.payment_id
            FROM TICKET t JOIN TRAIN tr ON t.train_no = tr.train_no LEFT JOIN PAYMENT pay ON t.pnr_no = pay.pnr_no
            WHERE t.user_id = ? ORDER BY t.booking_date DESC
        `, [req.params.uid]);

        for (let ticket of tickets) {
            const [passengers] = await pool.query(`
                SELECT p.name, p.age, p.coach_no, p.seat_no, p.berth_choice, m.meal_name
                FROM PASSENGER p LEFT JOIN ORDERS o ON p.passenger_id = o.passenger_id LEFT JOIN MEAL m ON o.meal_id = m.meal_id
                WHERE p.pnr_no = ?
            `, [ticket.pnr_no]);
            ticket.passengers = passengers;
        }
        res.json(tickets);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- ACID TRANSACTION BOOKING ---
app.post('/api/book', async (req, res) => {
    const { train_no, journey_date, passengers, total_amount, user_id } = req.body;
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();
        const pnr_no = 'PNR' + Math.floor(Math.random() * 900000 + 100000);
        const payment_id = 'PAY_' + Math.floor(Math.random() * 900000 + 100000);

        await connection.query(
            `INSERT INTO TICKET (pnr_no, journey_date, total_amount, status, no_of_passengers, user_id, train_no) VALUES (?, ?, ?, 'Confirmed', ?, ?, ?)`,
            [pnr_no, journey_date, total_amount, passengers.length, user_id, train_no]
        );

        for (let p of passengers) {
            const coach_no = ['A1', 'B2', 'S4', 'C1'][Math.floor(Math.random() * 4)];
            const seat_no = Math.floor(Math.random() * 72 + 1);

            const [result] = await connection.query(
                `INSERT INTO PASSENGER (pnr_no, name, age, gender, coach_no, seat_no, passenger_status, berth_choice) VALUES (?, ?, ?, ?, ?, ?, 'Confirmed', ?)`,
                [pnr_no, p.name, p.age, p.gender, coach_no, seat_no, p.berth_choice]
            );

            if (p.meal_id) {
                await connection.query(
                    `INSERT INTO ORDERS (passenger_id, meal_id, quantity) VALUES (?, ?, 1)`,
                    [result.insertId, p.meal_id]
                );
            }
        }

        await connection.query(
            `INSERT INTO PAYMENT (payment_id, payment_mode, payment_status, amount, pnr_no, user_id) VALUES (?, 'UPI', 'Success', ?, ?, ?)`,
            [payment_id, total_amount, pnr_no, user_id]
        );

        await connection.commit();
        res.json({ message: "Booking successful!", pnr: pnr_no });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ error: "Transaction Failed.", details: error.message });
    } finally {
        connection.release();
    }
});

// --- ADMIN ROUTES: TRAINS & ADVANCED LOGIC ---
app.get('/api/trains', async (req, res) => {
    const [rows] = await pool.query(`
        SELECT t.*, sf.station_code as source, sf.departure_time, r.station_code as dest, r.arrival_time
        FROM TRAIN t
                 LEFT JOIN STARTS_FROM sf ON t.train_no = sf.train_no
                 LEFT JOIN REACHES r ON t.train_no = r.train_no
    `);
    res.json(rows);
});

// Advanced Add Train (Handles 3 tables)
app.post('/api/trains', async (req, res) => {
    const { train_no, train_name, type, total_coaches, days_of_operation, source, dest, dep_time, arr_time } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query(`INSERT INTO TRAIN (train_no, train_name, type, total_coaches, days_of_operation) VALUES (?, ?, ?, ?, ?)`, [train_no, train_name, type, total_coaches, days_of_operation]);
        await connection.query(`INSERT INTO STARTS_FROM (train_no, station_code, departure_time) VALUES (?, ?, ?)`, [train_no, source, dep_time]);
        await connection.query(`INSERT INTO REACHES (train_no, station_code, arrival_time) VALUES (?, ?, ?)`, [train_no, dest, arr_time]);
        await connection.commit();
        res.json({ message: "Train and routes added successfully!" });
    } catch (err) {
        await connection.rollback();
        res.status(500).json({ error: err.message });
    } finally { connection.release(); }
});

app.delete('/api/trains/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM TRAIN WHERE train_no = ?', [req.params.id]);
        res.json({ message: "Deleted" });
    } catch(err) { res.status(500).json({error: err.message}) }
});

// The Crown Jewel: Schedule Generator
app.post('/api/admin/generate-schedule', async (req, res) => {
    try {
        const [trains] = await pool.query('SELECT train_no, days_of_operation, total_coaches FROM TRAIN');
        let insertedCount = 0;

        const daysMap = { 'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6 };

        for (let train of trains) {
            // Assume 72 seats per coach
            const totalSeats = train.total_coaches * 72;
            const isDaily = train.days_of_operation.toLowerCase().includes('daily');

            // Loop next 14 days
            for (let i = 0; i < 14; i++) {
                const targetDate = new Date();
                targetDate.setDate(targetDate.getDate() + i);
                const dayStr = targetDate.toLocaleDateString('en-US', { weekday: 'short' }); // e.g., 'Mon'

                if (isDaily || train.days_of_operation.includes(dayStr)) {
                    const formattedDate = `${targetDate.getFullYear()}-${String(targetDate.getMonth()+1).padStart(2,'0')}-${String(targetDate.getDate()).padStart(2,'0')}`;

                    // Insert Ignore to prevent duplicates if admin clicks twice
                    const [result] = await pool.query(`
                        INSERT IGNORE INTO TRAIN_STATUS (train_no, journey_date, total_seats, avail_seats, booked_seats, waiting_seats, fare_ac, fare_sl)
                        VALUES (?, ?, ?, ?, 0, 0, 1500.00, 600.00)
                    `, [train.train_no, formattedDate, totalSeats, totalSeats]);

                    if(result.affectedRows > 0) insertedCount++;
                }
            }
        }
        res.json({ message: `Successfully generated ${insertedCount} new schedules for the next 14 days!` });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/tickets', async (req, res) => {
    const [rows] = await pool.query(`
        SELECT t.pnr_no, t.journey_date, t.status, t.total_amount, u.first_name as booked_by, tr.train_name, COUNT(p.passenger_id) as passenger_count
        FROM TICKET t JOIN USER u ON t.user_id = u.user_id JOIN TRAIN tr ON t.train_no = tr.train_no LEFT JOIN PASSENGER p ON t.pnr_no = p.pnr_no
        GROUP BY t.pnr_no, t.journey_date, t.status, t.total_amount, u.first_name, tr.train_name ORDER BY t.journey_date DESC;
    `);
    res.json(rows);
});

app.put('/api/tickets/:pnr/cancel', async (req, res) => {
    await pool.query("UPDATE TICKET SET status = 'Cancelled' WHERE pnr_no = ?", [req.params.pnr]);
    res.json({ message: "Ticket cancelled" });
});

app.listen(5000, () => console.log(`Master Backend running on http://localhost:5000`));