const express = require('express');
const cors = require('cors');
const apiRoutes = require('./src/routes/api.routes');
const authRoutes = require('./src/routes/auth.routes');
const verifyToken = require('./src/middlewares/auth.middleware');

const swaggerUi = require('swagger-ui-express');
const swaggerSpecs = require('./src/config/swagger');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/auth', authRoutes);

// Rutas base
app.use('/api', verifyToken, apiRoutes);
//Rutas de doc

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpecs));

module.exports = app;