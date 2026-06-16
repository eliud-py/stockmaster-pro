require('dotenv').config();
const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit    = require('express-rate-limit');
const { connectDB } = require('./config/database');
const path = require('path');

const app = express();

// 
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://127.0.0.1:5500,http://localhost:5500').split(',');
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) callback(null, true);
        else callback(new Error('No permitido por CORS'));
    },
    credentials: true

}));// Servir el frontend 
app.use(express.static(path.join(__dirname, 'public')));



app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc:     ["'self'"],
            scriptSrc:      ["'self'", "https://cdnjs.cloudflare.com"],
            styleSrc:       ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
            fontSrc:        ["'self'", "https://cdnjs.cloudflare.com"],
            imgSrc:         ["'self'", "data:"],
            connectSrc:     ["'self'"],
            objectSrc:      ["'none'"],
            frameAncestors: ["'none'"],
        }
    },
    crossOriginEmbedderPolicy: false
}));

// ─── Rate limiting global ────────────────────────────────────────────────────
const globalLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Demasiadas peticiones. Intenta en un momento.' }
});
app.use('/api/', globalLimit);

// ─── Parsers ──────────────────────────────────────────────────────────────────
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));
app.use(cookieParser());

// ─── Log de auditoría ─────────────────────────────────────────────────────────
app.use((req, res, next) => {
    console.log(`[AUDITORIA] ${new Date().toISOString()} ${req.method} ${req.url}`);
    next();
});

// ─── Rutas ────────────────────────────────────────────────────────────────────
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
app.use('/api/alerts',     require('./routes/alerts'));
app.use('/api',            require('./src/routes/acceso.routes'));

// ─── 404 ──────────────────────────────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ message: 'Recurso no encontrado' });
});

// ─── Error global ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    if (process.env.NODE_ENV === 'production') {
        console.error('[ERROR]', err.message);
    } else {
        console.error('[ERROR GLOBAL]', err);
    }
    res.status(500).json({ message: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;

async function startServer() {
    await connectDB();
    app.listen(PORT, () => {
        console.log('Servidor corriendo en http://localhost:' + PORT);
    });
}

startServer();