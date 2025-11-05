// ============================================
// TODO API con MySQL
// Patrón de Diseño: MVC (Model-View-Controller)
// Arquitectura: REST API
// ============================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const mysql = require('mysql2/promise');

// ========== Configuración ==========
const app = express();
const PORT = process.env.PORT || 3000;

// Configuración del pool de conexiones de MySQL
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  port: process.env.DB_PORT,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Verificar conexión a la base de datos
pool.getConnection()
  .then(connection => {
    console.log('✅ Conectado a MySQL exitosamente');
    connection.release();
  })
  .catch(err => {
    console.error('❌ Error al conectar a MySQL:', err.message);
  });

// ========== Middleware ==========
app.use(cors()); // Permitir peticiones desde cualquier origen
app.use(bodyParser.json()); // Parsear JSON en el body

// Logging middleware (para desarrollo)
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ========== CONTROLADORES (CRUD) ==========

/**
 * CREATE - Crear nueva tarea
 * @route POST /tasks
 * @param {string} req.body.title - Título de la tarea
 * @param {boolean} req.body.isCompleted - Estado de completado (opcional)
 * @returns {Object} Tarea creada
 */
app.post('/tasks', async (req, res) => {
  try {
    const { title, isCompleted } = req.body;

    // Validación de entrada
    if (!title || title.trim() === '') {
      return res.status(400).json({ 
        success: false,
        message: 'El título es requerido y no puede estar vacío' 
      });
    }

    // Insertar en la base de datos
    const query = 'INSERT INTO tasks (title, is_completed) VALUES (?, ?)';
    const values = [title.trim(), isCompleted || false];
    const [result] = await pool.execute(query, values);

    // Obtener la tarea recién creada
    const [rows] = await pool.execute('SELECT * FROM tasks WHERE id = ?', [result.insertId]);

    // Respuesta exitosa
    res.status(201).json({
      success: true,
      message: 'Tarea creada exitosamente',
      data: rows[0]
    });

  } catch (error) {
    console.error('❌ Error al crear tarea:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al crear tarea', 
      error: error.message 
    });
  }
});

/**
 * READ - Obtener todas las tareas
 * @route GET /tasks
 * @returns {Array} Lista de todas las tareas
 */
app.get('/tasks', async (req, res) => {
  try {
    const query = 'SELECT * FROM tasks ORDER BY created_at DESC';
    const [rows] = await pool.execute(query);

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });

  } catch (error) {
    console.error('❌ Error al obtener tareas:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al obtener tareas', 
      error: error.message 
    });
  }
});

/**
 * READ - Obtener una tarea por ID
 * @route GET /tasks/:id
 * @param {number} req.params.id - ID de la tarea
 * @returns {Object} Tarea encontrada
 */
app.get('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Validar que el ID sea un número
    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        message: 'El ID debe ser un número válido' 
      });
    }

    const query = 'SELECT * FROM tasks WHERE id = ?';
    const [rows] = await pool.execute(query, [id]);

    // Verificar si se encontró la tarea
    if (rows.length === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Tarea no encontrada' 
      });
    }

    res.json({
      success: true,
      data: rows[0]
    });

  } catch (error) {
    console.error('❌ Error al obtener tarea:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al obtener tarea', 
      error: error.message 
    });
  }
});

/**
 * UPDATE - Actualizar tarea
 * @route PUT /tasks/:id
 * @param {number} req.params.id - ID de la tarea
 * @param {string} req.body.title - Nuevo título (opcional)
 * @param {boolean} req.body.isCompleted - Nuevo estado (opcional)
 * @returns {Object} Tarea actualizada
 */
app.put('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, isCompleted } = req.body;

    // Validar que el ID sea un número
    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        message: 'El ID debe ser un número válido' 
      });
    }

    // Construir la consulta SQL dinámicamente según los campos proporcionados
    const updates = [];
    const values = [];

    if (title !== undefined && title.trim() !== '') {
      updates.push('title = ?');
      values.push(title.trim());
    }

    if (isCompleted !== undefined) {
      updates.push('is_completed = ?');
      values.push(isCompleted);
    }

    // Validar que haya al menos un campo para actualizar
    if (updates.length === 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Debes proporcionar al menos un campo para actualizar (title o isCompleted)' 
      });
    }

    // Agregar el ID al final de los valores
    values.push(id);

    const query = `UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`;
    const [result] = await pool.execute(query, values);

    // Verificar si se encontró la tarea
    if (result.affectedRows === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Tarea no encontrada' 
      });
    }

    // Obtener la tarea actualizada
    const [rows] = await pool.execute('SELECT * FROM tasks WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Tarea actualizada exitosamente',
      data: rows[0]
    });

  } catch (error) {
    console.error('❌ Error al actualizar tarea:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al actualizar tarea', 
      error: error.message 
    });
  }
});

/**
 * DELETE - Eliminar tarea
 * @route DELETE /tasks/:id
 * @param {number} req.params.id - ID de la tarea
 * @returns {Object} Confirmación de eliminación
 */
app.delete('/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Validar que el ID sea un número
    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        message: 'El ID debe ser un número válido' 
      });
    }

    // Obtener la tarea antes de eliminarla (para devolverla en la respuesta)
    const [taskRows] = await pool.execute('SELECT * FROM tasks WHERE id = ?', [id]);

    if (taskRows.length === 0) {
      return res.status(404).json({ 
        success: false,
        message: 'Tarea no encontrada' 
      });
    }

    // Eliminar la tarea
    const query = 'DELETE FROM tasks WHERE id = ?';
    await pool.execute(query, [id]);

    res.json({ 
      success: true,
      message: 'Tarea eliminada correctamente',
      data: taskRows[0]
    });

  } catch (error) {
    console.error('❌ Error al eliminar tarea:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al eliminar tarea', 
      error: error.message 
    });
  }
});

// ========== Ruta de Bienvenida/Documentación ==========
app.get('/', (req, res) => {
  res.json({ 
    success: true,
    message: '🚀 Todo API con MySQL',
    version: '1.0.0',
    author: 'Tu Nombre',
    database: 'MySQL',
    architecture: 'REST API',
    pattern: 'MVC (Model-View-Controller)',
    endpoints: {
      tasks: {
        getAll: 'GET /tasks',
        getOne: 'GET /tasks/:id',
        create: 'POST /tasks',
        update: 'PUT /tasks/:id',
        delete: 'DELETE /tasks/:id'
      }
    }
  });
});

// ========== Manejo de Rutas No Encontradas ==========
app.use((req, res) => {
  res.status(404).json({ 
    success: false,
    message: 'Ruta no encontrada',
    availableRoutes: {
      root: 'GET /',
      tasks: 'GET /tasks',
      taskById: 'GET /tasks/:id',
      createTask: 'POST /tasks',
      updateTask: 'PUT /tasks/:id',
      deleteTask: 'DELETE /tasks/:id'
    }
  });
});

// ========== Manejo de Cierre Graceful ==========
process.on('SIGINT', async () => {
  console.log('\n🛑 Cerrando servidor...');
  await pool.end();
  console.log('✅ Conexiones cerradas');
  process.exit(0);
});

// ========== Iniciar Servidor ==========
app.listen(PORT, () => {
  console.log('═══════════════════════════════════════');
  console.log('🚀 Servidor corriendo exitosamente');
  console.log(`📍 URL: http://localhost:${PORT}`);
  console.log(`📊 Base de datos: MySQL`);
  console.log(`🏗️  Patrón: MVC + REST Architecture`);
  console.log('═══════════════════════════════════════');
});
