require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/database');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Rutas
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/stores',     require('./routes/stores'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/products',   require('./routes/products'));
app.use('/api/suppliers',  require('./routes/suppliers'));
app.use('/api/purchases',  require('./routes/purchases'));
app.use('/api/sales',      require('./routes/sales'));
app.use('/api/expenses',   require('./routes/expenses'));
app.use('/api/users',      require('./routes/users'));
app.use('/api/logs',       require('./routes/logs'));
app.use('/api/stock',      require('./routes/stock'));

const PORT = process.env.PORT || 3000;

async function startServer() {
    await connectDB();
    app.listen(PORT, () => {
        console.log('Servidor corriendo en http://localhost:' + PORT);
    });
}

startServer();
