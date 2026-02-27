require('dotenv').config();
const http = require('http');
const os = require('os');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');
const morgan = require('morgan');
const ordersRouter = require('./routes/orders');


// Importaciones locales
const connectDB = require('./config/db');
const { verificarToken, permitirRoles } = require('./middleware/auth.js');
const { initCronJobs } = require('./services/cron.service');
const WorkflowService = require('./services/workflow.service');

// Modelos y Lógica de Negocio
const Pedido = require('./models/Pedido');
const StockManager = require('./models/StockManager');

// --- 1. CONFIGURACIÓN INICIAL ---
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // Permitir conexiones de cualquier origen
  }
});

const PORT = process.env.PORT || 3000;

// Conectar a la Base de Datos
connectDB();

// Iniciar Cron Jobs
initCronJobs();

// --- 2. MIDDLEWARES GLOBALES ---
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}
app.use(cors());
// Desactivar CSP para desarrollo local
app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(express.json()); // Parsear bodies de JSON
app.use(express.urlencoded({ extended: true })); // Parsear bodies URL-encoded

// Servir archivos estáticos desde la carpeta 'public'
app.use(express.static(path.join(__dirname, 'public')));

// Middleware para adjuntar `io` a cada request, para que esté disponible en las rutas
app.use((req, res, next) => {
    req.io = io;
    next();
});

// --- 3. RUTAS MODULARES ---
app.use('/api', require('./routes/auth.js')); // Rutas de autenticación (/api/login)
app.use('/api/products', require('./routes/products.js'));
app.use('/api/orders', ordersRouter);
app.use('/api/pedido', ordersRouter); // COMPATIBILIDAD: Permite que el frontend siga usando /api/pedido
app.use('/api/inventory', require('./routes/inventory.js'));
app.use('/api/metrics', require('./routes/metrics.js'));
app.use('/api/admin/metrics', require('./routes/admin-metrics.js')); // Métricas avanzadas
app.use('/api/users', require('./routes/users.js'));
app.use('/api/promotions', require('./routes/promotions.js')); // Sistema de promociones 3x2

// --- 4. RUTAS ESPECIALES (Lógica de negocio principal) ---
// La lógica de creación y actualización de pedidos se ha movido a /api/orders

// 5. Listar Pedidos (PROTEGIDO: Solo Staff)
app.get('/api/pedidos', verificarToken, permitirRoles('admin', 'cashier', 'cook'), async (req, res) => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const pedidos = await Pedido.find({ 
      fecha: { $gte: hoy }, 
      status: { $ne: 'COMPLETED' } 
    }).sort({ fecha: -1 });
    res.json(pedidos);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener pedidos' });
  }
});

// 6. Verificar Estado (Público - Para sincronizar cliente)
app.get('/api/pedido/:id/status', async (req, res) => {
  try {
    const pedido = await Pedido.findOne({ numeroOrden: req.params.id });
    if (!pedido) return res.status(404).json({ error: 'No encontrado' });
    
    res.json({ 
      estado: pedido.status,
      estadoLegible: WorkflowService.ESTADOS_LEGIBLES[pedido.status],
      icono: WorkflowService.obtenerIconoEstado(pedido.status),
      color: WorkflowService.obtenerColorEstado(pedido.status),
      esFinal: WorkflowService.esFinal(pedido.status),
      numeroOrden: pedido.numeroOrden,
      cliente: pedido.cliente,
      total: pedido.total
    });
  } catch (error) { 
    res.status(500).json({ error: 'Error' }); 
  }
});

// La lógica para obtener transiciones se ha movido a /api/orders/:id/transiciones

// --- 5. SOCKET.IO y ARRANQUE DEL SERVIDOR ---
io.on('connection', (socket) => {
  console.log('🔌 Cliente conectado a Socket.io:', socket.id);
  socket.on('disconnect', () => {
    // console.log('❌ Cliente desconectado:', socket.id);
  });
});

// Fallback: para cualquier otra ruta, servir el index.html (ideal para SPAs)
app.get(/(.*)/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function getNetworkIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

server.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
  console.log(`🔗 LINK PARA EL PORTAL CAUTIVO: http://${getNetworkIp()}:${PORT}`);
});
