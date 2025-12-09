const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'CETECH Analytics API',
      version: '1.0.0',
      description: 'API de predicción de demanda escolar y análisis de cuellos de botella.',
      contact: {
        name: 'Tu Nombre',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Servidor de Desarrollo',
      },
      {
        url: 'https://tu-app-en-render.com',
        description: 'Servidor de Producción',
      },
    ],
  },
  // Aquí le decimos dónde buscar los comentarios (en las rutas)
  apis: ['./src/routes/*.js'],
};

const specs = swaggerJsdoc(options);
module.exports = specs;