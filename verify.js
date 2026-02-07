const http = require('http');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

const API_PORT = 3000;
const API_HOST = 'localhost';

function request(path, method, body) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: API_HOST,
            port: API_PORT,
            path: `/api/database${path}`,
            method: method,
            headers: {
                'Content-Type': 'application/json',
            },
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
        });

        req.on('error', (e) => reject(e));
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function runTests() {
    const db1 = 'test_db_' + Date.now();
    const db2 = db1 + '_migrated';

    console.log(`Starting verification for DBs: ${db1}, ${db2}`);

    try {
        // 1. Create DB1
        console.log(`Test 1: Creating database ${db1}...`);
        let res = await request('/create', 'POST', { dbName: db1 });
        if (res.statusCode !== 201) throw new Error(`Create failed: ${res.statusCode} ${res.body}`);
        console.log('PASS: Database created.');

        // 2. Check DB1
        console.log(`Test 2: Checking database ${db1}...`);
        res = await request('/check', 'POST', { dbName: db1 });
        if (res.statusCode !== 200) throw new Error(`Check failed: ${res.statusCode} ${res.body}`);
        console.log('PASS: Database exists.');

        // 3. Migrate DB1 to DB2
        console.log(`Test 3: Migrating ${db1} to ${db2}...`);
        res = await request('/migrate', 'POST', { sourceDb: db1, targetDb: db2 });
        if (res.statusCode !== 200) throw new Error(`Migrate failed: ${res.statusCode} ${res.body}`);
        console.log('PASS: Database migrated.');

        // 4. Check DB2
        console.log(`Test 4: Checking database ${db2}...`);
        res = await request('/check', 'POST', { dbName: db2 });
        if (res.statusCode !== 200) throw new Error(`Check migrated DB failed: ${res.statusCode} ${res.body}`);
        console.log('PASS: Migrated database exists.');

    } catch (error) {
        console.error('FAILED:', error.message);
        process.exit(1);
    } finally {
        // Cleanup
        console.log('Cleaning up...');
        try {
            await pool.query(`DROP DATABASE IF EXISTS "${db1}"`);
            await pool.query(`DROP DATABASE IF EXISTS "${db2}"`);
            console.log('Cleanup successful.');
        } catch (e) {
            console.error('Cleanup failed:', e.message);
        }
        await pool.end();
    }
}

runTests();
