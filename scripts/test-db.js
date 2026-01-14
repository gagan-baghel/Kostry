const mongoose = require('mongoose');
require('dotenv').config({ path: '.env.local' }); // Try local first
require('dotenv').config(); // Fallback to .env

const uri = process.env.MONGODB_URI;
console.log('Testing connection to:', uri ? uri.replace(/:([^:@]+)@/, ':****@') : 'undefined');

if (!uri) {
    console.error('No MONGODB_URI found');
    process.exit(1);
}

mongoose.connect(uri)
    .then(() => {
        console.log('✅ Connection Successful!');
        process.exit(0);
    })
    .catch(err => {
        console.error('❌ Connection Failed:', err.message);
        if (err.cause) console.error('Cause:', err.cause);
        process.exit(1);
    });
