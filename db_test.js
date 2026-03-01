const mysql = require('mysql2');

// Database Configuration - Matches your irctc_system DB
const connection = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'password', // Replace with your DataGrip password
    database: 'irctc_system'
});

// Attempt the connection [cite: 34]
connection.connect((err) => {
    if (err) {
        console.error('❌ Connection Failed: ' + err.stack);
        return;
    }
    console.log('✅ Connected to irctc_system as id ' + connection.threadId);

    // Quick Retrieval Test: Fetching a train [cite: 38]
    connection.query('SELECT train_name FROM TRAIN LIMIT 1', (error, results) => {
        if (error) throw error;
        if (results.length > 0) {
            console.log('🚀 Data Fetch Success! Found Train: ' + results[0].train_name);
        } else {
            console.log('⚠️ Connected, but the TRAIN table is empty.');
        }
        connection.end(); // Close connection after test
    });
});