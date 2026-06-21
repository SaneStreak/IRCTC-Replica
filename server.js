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
    const { user_id, first_name, last_name, age, gender, email, phone, password, security_ques, security_ans } = req.body;
    try {
        await pool.query(
            `INSERT INTO USER (user_id, first_name, last_name, age, gender, email, phone, password, security_ques, security_ans)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [user_id, first_name, last_name, age, gender, email, phone, password, security_ques, security_ans]
        );
        res.json({ message: 'User created successfully' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- USER PROFILE UPDATE ---
app.put('/api/user/:uid', async (req, res) => {
    const { first_name, last_name, age, gender, email, phone, password, security_ques, security_ans, new_user_id } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        if (new_user_id && new_user_id !== req.params.uid) {
            const [existing] = await connection.query('SELECT user_id FROM USER WHERE user_id = ?', [new_user_id]);
            if (existing.length > 0) {
                await connection.rollback();
                return res.status(409).json({ error: 'That User ID is already taken.' });
            }
            // Get current user data
            const [cur] = await connection.query('SELECT * FROM USER WHERE user_id = ?', [req.params.uid]);
            if (cur.length === 0) { await connection.rollback(); return res.status(404).json({ error: 'User not found' }); }
            const u = cur[0];
            // Insert with new ID
            await connection.query(
                `INSERT INTO USER (user_id, first_name, last_name, age, gender, email, phone, password, security_ques, security_ans)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [new_user_id, first_name ?? u.first_name, last_name ?? u.last_name, age ?? u.age, gender ?? u.gender,
                    email ?? u.email, phone ?? u.phone, password ?? u.password, security_ques ?? u.security_ques, security_ans ?? u.security_ans]
            );
            // Migrate FKs
            await connection.query('UPDATE TICKET SET user_id = ? WHERE user_id = ?', [new_user_id, req.params.uid]);
            await connection.query('UPDATE PAYMENT SET user_id = ? WHERE user_id = ?', [new_user_id, req.params.uid]);
            await connection.query('DELETE FROM USER WHERE user_id = ?', [req.params.uid]);
            await connection.commit();
            const [rows] = await pool.query('SELECT * FROM USER WHERE user_id = ?', [new_user_id]);
            return res.json(rows[0]);
        } else {
            await connection.query(
                `UPDATE USER SET first_name=?, last_name=?, age=?, gender=?, email=?, phone=?, password=?, security_ques=?, security_ans=? WHERE user_id=?`,
                [first_name, last_name, age, gender, email, phone, password, security_ques, security_ans, req.params.uid]
            );
            await connection.commit();
            const [rows] = await pool.query('SELECT * FROM USER WHERE user_id = ?', [req.params.uid]);
            return res.json(rows[0]);
        }
    } catch (err) {
        await connection.rollback();
        res.status(500).json({ error: err.message });
    } finally { connection.release(); }
});

// --- STATIONS & MEALS ---
app.get('/api/stations', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM STATION ORDER BY station_name');
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/stations', async (req, res) => {
    const { station_code, station_name, city, zone } = req.body;
    try {
        await pool.query(`INSERT INTO STATION (station_code, station_name, city, zone) VALUES (?, ?, ?, ?)`, [station_code, station_name, city, zone]);
        res.json({ message: "Station added" });
    } catch(err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/meals', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM MEAL');
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/meals', async (req, res) => {
    const { meal_name, type_of_meal, price } = req.body;
    try {
        await pool.query(`INSERT INTO MEAL (meal_name, type_of_meal, price) VALUES (?, ?, ?)`, [meal_name, type_of_meal, price]);
        res.json({ message: "Meal added" });
    } catch(err) { res.status(500).json({ error: err.message }); }
});

// --- FULL TIMETABLE (source + intermediate + dest) ---
app.get('/api/timetable/:train_no', async (req, res) => {
    try {
        const [srcRows] = await pool.query(`
            SELECT s.station_name, s.station_code, sf.departure_time, NULL as arrival_time, 0 as halt_duration, 'source' as stop_type, 1 as journey_day
            FROM STARTS_FROM sf JOIN STATION s ON sf.station_code = s.station_code
            WHERE sf.train_no = ?
        `, [req.params.train_no]);

        const [midRows] = await pool.query(`
            SELECT s.station_name, s.station_code, sa.departure_time, sa.arrival_time, sa.halt_duration, 'stop' as stop_type, 1 as journey_day
            FROM STOPS_AT sa JOIN STATION s ON sa.station_code = s.station_code
            WHERE sa.train_no = ? ORDER BY sa.arrival_time
        `, [req.params.train_no]);

        const [dstRows] = await pool.query(`
            SELECT s.station_name, s.station_code, NULL as departure_time, r.arrival_time, 0 as halt_duration, 'dest' as stop_type, r.journey_day
            FROM REACHES r JOIN STATION s ON r.station_code = s.station_code
            WHERE r.train_no = ?
        `, [req.params.train_no]);

        res.json([...srcRows, ...midRows, ...dstRows]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- ROUTE STOPS (intermediate only, backward compat) ---
app.get('/api/route/:train_no', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT s.station_name, s.station_code, sa.arrival_time, sa.departure_time, sa.halt_duration
            FROM STOPS_AT sa JOIN STATION s ON sa.station_code = s.station_code
            WHERE sa.train_no = ? ORDER BY sa.arrival_time
        `, [req.params.train_no]);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/stops', async (req, res) => {
    const { train_no, station_code, arrival_time, departure_time } = req.body;
    try {
        const parseTime = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
        let halt_duration = parseTime(departure_time) - parseTime(arrival_time);
        if (halt_duration < 0) halt_duration += 1440;
        await pool.query(
            `INSERT INTO STOPS_AT (train_no, station_code, arrival_time, departure_time, halt_duration) VALUES (?, ?, ?, ?, ?)`,
            [train_no, station_code, arrival_time, departure_time, halt_duration]
        );
        res.json({ message: `Stop added with halt of ${halt_duration} mins!` });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// UPDATE intermediate stop
app.put('/api/stops/:train_no/:station_code', async (req, res) => {
    const { arrival_time, departure_time } = req.body;
    try {
        const parseTime = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
        let halt_duration = parseTime(departure_time) - parseTime(arrival_time);
        if (halt_duration < 0) halt_duration += 1440;
        await pool.query(
            `UPDATE STOPS_AT SET arrival_time=?, departure_time=?, halt_duration=? WHERE train_no=? AND station_code=?`,
            [arrival_time, departure_time, halt_duration, req.params.train_no, req.params.station_code]
        );
        res.json({ message: `Stop updated. New halt: ${halt_duration} mins` });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE intermediate stop
app.delete('/api/stops/:train_no/:station_code', async (req, res) => {
    try {
        await pool.query(`DELETE FROM STOPS_AT WHERE train_no=? AND station_code=?`, [req.params.train_no, req.params.station_code]);
        res.json({ message: 'Stop removed' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- STATION-TO-STATION SEARCH ---
app.get('/api/search', async (req, res) => {
    const { source, dest, date } = req.query;
    try {
        const query = `
            WITH Route AS (
                SELECT train_no, station_code, departure_time as dep_time, departure_time as arr_time, 1 AS type_seq FROM STARTS_FROM
                UNION ALL
                SELECT train_no, station_code, departure_time as dep_time, arrival_time as arr_time, 2 AS type_seq FROM STOPS_AT
                UNION ALL
                SELECT train_no, station_code, arrival_time as dep_time, arrival_time as arr_time, 3 AS type_seq FROM REACHES
            )
            SELECT ts.train_no, t.train_name, ts.journey_date, ts.avail_seats, ts.waiting_seats, ts.fare_ac, ts.fare_sl,
                   src.dep_time as departure_time, dst.arr_time as arrival_time,
                   COALESCE((SELECT journey_day FROM REACHES r WHERE r.train_no = t.train_no AND r.station_code = dst.station_code LIMIT 1), 1) as journey_day
            FROM TRAIN_STATUS ts
                     JOIN TRAIN t ON ts.train_no = t.train_no
                     JOIN Route src ON t.train_no = src.train_no
                     JOIN Route dst ON t.train_no = dst.train_no
            WHERE src.station_code = ? AND dst.station_code = ? AND ts.journey_date = ?
              AND (src.type_seq < dst.type_seq OR (src.type_seq = dst.type_seq AND src.dep_time < dst.arr_time))
        `;
        const [rows] = await pool.query(query, [source, dest, date]);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- MY BOOKINGS ---
app.get('/api/my-bookings/:uid', async (req, res) => {
    try {
        const [tickets] = await pool.query(`
            SELECT t.pnr_no, t.journey_date, t.booking_date, t.status, t.total_amount, tr.train_name, tr.train_no, pay.payment_id, t.source_station, t.dest_station
            FROM TICKET t JOIN TRAIN tr ON t.train_no = tr.train_no LEFT JOIN PAYMENT pay ON t.pnr_no = pay.pnr_no
            WHERE t.user_id = ? ORDER BY t.booking_date DESC, t.pnr_no DESC
        `, [req.params.uid]);

        for (let ticket of tickets) {
            const [passengers] = await pool.query(`
                SELECT p.name, p.age, p.coach_no, p.seat_no, p.berth_choice, p.concession, p.passenger_status, m.meal_name
                FROM PASSENGER p LEFT JOIN ORDERS o ON p.passenger_id = o.passenger_id LEFT JOIN MEAL m ON o.meal_id = m.meal_id
                WHERE p.pnr_no = ?
            `, [ticket.pnr_no]);
            ticket.passengers = passengers;
        }
        res.json(tickets);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- BOOKING TRANSACTION ---
app.post('/api/book', async (req, res) => {
    const { train_no, journey_date, passengers, total_amount, user_id, payment_mode, source, dest } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [statusRows] = await connection.query(`SELECT avail_seats FROM TRAIN_STATUS WHERE train_no=? AND journey_date=? FOR UPDATE`, [train_no, journey_date]);
        const avail = statusRows[0]?.avail_seats || 0;
        const ticketStatus = avail >= passengers.length ? 'Confirmed' : 'WL';
        const pnr_no = 'PNR' + Math.floor(Math.random() * 900000 + 100000);
        const payment_id = 'PAY_' + Math.floor(Math.random() * 900000 + 100000);

        await connection.query(
            `INSERT INTO TICKET (pnr_no, journey_date, total_amount, status, no_of_passengers, user_id, train_no, source_station, dest_station) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [pnr_no, journey_date, total_amount, ticketStatus, passengers.length, user_id, train_no, source, dest]
        );

        for (let p of passengers) {
            const coach_no = ticketStatus === 'WL' ? 'WL' : (p.coach_no || 'S1');
            const seat_no = ticketStatus === 'WL' ? 0 : Math.floor(Math.random() * 72 + 1);
            const [result] = await connection.query(
                `INSERT INTO PASSENGER (pnr_no, name, age, gender, coach_no, seat_no, passenger_status, berth_choice, concession) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [pnr_no, p.name, p.age, p.gender, coach_no, seat_no, ticketStatus, p.berth_choice, p.concession || 'General']
            );
            if (p.meal_id) {
                await connection.query(`INSERT INTO ORDERS (passenger_id, meal_id, quantity) VALUES (?, ?, 1)`, [result.insertId, p.meal_id]);
            }
        }

        await connection.query(
            `INSERT INTO PAYMENT (payment_id, payment_mode, payment_status, amount, pnr_no, user_id) VALUES (?, ?, 'Success', ?, ?, ?)`,
            [payment_id, payment_mode || 'UPI', total_amount, pnr_no, user_id]
        );
        await connection.commit();
        res.json({ message: "Booking successful!", pnr: pnr_no, final_status: ticketStatus });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ error: "Transaction Failed.", details: error.message });
    } finally { connection.release(); }
});

// --- ADMIN ROUTES: TRAINS ---
app.get('/api/trains', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT t.*, sf.station_code as source, sf.departure_time, r.station_code as dest, r.arrival_time, r.journey_day
            FROM TRAIN t LEFT JOIN STARTS_FROM sf ON t.train_no = sf.train_no LEFT JOIN REACHES r ON t.train_no = r.train_no
        `);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/trains', async (req, res) => {
    const { train_no, train_name, type, total_coaches, days_of_operation, source, dest, dep_time, arr_time, base_fare, journey_day } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query(`INSERT INTO TRAIN (train_no, train_name, type, total_coaches, days_of_operation, base_fare) VALUES (?, ?, ?, ?, ?, ?)`, [train_no, train_name, type, total_coaches, days_of_operation, base_fare || 500.00]);
        await connection.query(`INSERT INTO STARTS_FROM (train_no, station_code, departure_time) VALUES (?, ?, ?)`, [train_no, source, dep_time]);
        await connection.query(`INSERT INTO REACHES (train_no, station_code, arrival_time, journey_day) VALUES (?, ?, ?, ?)`, [train_no, dest, arr_time, journey_day || 1]);
        await connection.commit();
        res.json({ message: "Train added!" });
    } catch (err) { await connection.rollback(); res.status(500).json({ error: err.message }); } finally { connection.release(); }
});

// UPDATE train details (name, type, coaches, days, fare, source/dest/times)
app.put('/api/trains/:train_no', async (req, res) => {
    const { train_name, type, total_coaches, days_of_operation, base_fare, source, dep_time, dest, arr_time, journey_day } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query(
            `UPDATE TRAIN SET train_name=?, type=?, total_coaches=?, days_of_operation=?, base_fare=? WHERE train_no=?`,
            [train_name, type, total_coaches, days_of_operation, base_fare, req.params.train_no]
        );
        if (source && dep_time) {
            await connection.query(`UPDATE STARTS_FROM SET station_code=?, departure_time=? WHERE train_no=?`, [source, dep_time, req.params.train_no]);
        }
        if (dest && arr_time) {
            await connection.query(`UPDATE REACHES SET station_code=?, arrival_time=?, journey_day=? WHERE train_no=?`, [dest, arr_time, journey_day || 1, req.params.train_no]);
        }
        await connection.commit();
        res.json({ message: 'Train updated!' });
    } catch (err) { await connection.rollback(); res.status(500).json({ error: err.message }); }
    finally { connection.release(); }
});

app.delete('/api/trains/:id', async (req, res) => {
    try { await pool.query('DELETE FROM TRAIN WHERE train_no = ?', [req.params.id]); res.json({ message: "Deleted" }); }
    catch(err) { res.status(500).json({error: err.message}) }
});

app.post('/api/admin/generate-schedule', async (req, res) => {
    try {
        const [trains] = await pool.query('SELECT train_no, days_of_operation, total_coaches, base_fare FROM TRAIN');
        let insertedCount = 0;
        for (let train of trains) {
            const totalSeats = train.total_coaches * 72;
            const isDaily = train.days_of_operation.toLowerCase().includes('daily');
            const basePrice = train.base_fare || 500.00;
            const fareAc = basePrice * 2.5;
            const fareSl = basePrice;
            for (let i = 0; i < 14; i++) {
                const targetDate = new Date();
                targetDate.setDate(targetDate.getDate() + i);
                const dayStr = targetDate.toLocaleDateString('en-US', { weekday: 'short' });
                if (isDaily || train.days_of_operation.includes(dayStr)) {
                    const formattedDate = `${targetDate.getFullYear()}-${String(targetDate.getMonth()+1).padStart(2,'0')}-${String(targetDate.getDate()).padStart(2,'0')}`;
                    const [result] = await pool.query(`INSERT IGNORE INTO TRAIN_STATUS (train_no, journey_date, total_seats, avail_seats, booked_seats, waiting_seats, fare_ac, fare_sl) VALUES (?, ?, ?, ?, 0, 0, ?, ?)`, [train.train_no, formattedDate, totalSeats, totalSeats, fareAc, fareSl]);
                    if(result.affectedRows > 0) insertedCount++;
                }
            }
        }
        res.json({ message: `Generated ${insertedCount} new schedules!` });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// --- ADMIN REPORTS ---
app.get('/api/tickets', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT t.pnr_no, t.journey_date, t.status, t.total_amount, u.first_name as booked_by, tr.train_name, tr.train_no, t.source_station, t.dest_station, COUNT(p.passenger_id) as passenger_count
            FROM TICKET t JOIN USER u ON t.user_id = u.user_id JOIN TRAIN tr ON t.train_no = tr.train_no LEFT JOIN PASSENGER p ON t.pnr_no = p.pnr_no
            GROUP BY t.pnr_no, t.journey_date, t.status, t.total_amount, u.first_name, tr.train_name, tr.train_no, t.source_station, t.dest_station ORDER BY t.journey_date DESC;
        `);
        res.json(rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/tickets/:pnr/cancel', async (req, res) => {
    try {
        await pool.query("UPDATE TICKET SET status = 'Cancelled' WHERE pnr_no = ?", [req.params.pnr]);
        res.json({ message: "Ticket cancelled" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.listen(5000, () => console.log(`Master Backend running on http://localhost:5000`));