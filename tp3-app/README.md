# TechStore – Sistema de Ventas

Aplicación web full-stack para la gestión de ventas de una tienda de electrónica.  
Desarrollada con **Node.js + Express + SQLite** y un frontend en **HTML/CSS/JS vanilla**.

---

## Stack tecnológico

| Tecnología     | Uso                                      |
|----------------|------------------------------------------|
| Node.js v18+   | Entorno de ejecución del servidor        |
| Express 4.x    | Framework HTTP / routing                 |
| SQLite (better-sqlite3) | Base de datos relacional embebida |
| jsonwebtoken   | Autenticación con JWT                    |
| bcryptjs       | Hash de contraseñas                      |
| HTML + CSS + JS | Frontend SPA sin frameworks             |
| dotenv         | Variables de entorno                     |

---

## Instrucciones de instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/tu-usuario/tp3-techstore.git
cd tp3-techstore
```

### 2. Instalar dependencias

```bash
npm install
```

### 3. Configurar variables de entorno

```bash
cp .env.example .env
```

Editá el archivo `.env` si querés cambiar el puerto o el secreto JWT:

```env
PORT=3000
JWT_SECRET=cambiar_este_secreto_por_uno_seguro
JWT_EXPIRES_IN=8h
```

### 4. Iniciar el servidor

```bash
npm start
```

La aplicación estará disponible en **http://localhost:3000**

### 5. Credenciales de acceso (usuario admin por defecto)

| Campo | Valor |
|-------|-------|
| Email | admin@techstore.com |
| Contraseña | Admin1234! |

> El usuario admin se crea automáticamente la primera vez que se inicia el servidor.  
> La base de datos (`techstore.db`) también se crea y popula automáticamente con datos de ejemplo.

---

## Entidades del sistema

El sistema cuenta con **5 tablas** relacionadas entre sí:

- **categorias** — categorías de productos (Smartphones, Laptops, Audio, etc.)
- **productos** — catálogo con precio, stock y categoría
- **clientes** — base de clientes de la tienda
- **usuarios** — empleados/vendedores con autenticación
- **ventas** — cabecera de cada transacción de venta
- **detalle_ventas** — ítems individuales de cada venta (relación N:M entre ventas y productos)

---

## Procedimiento almacenado

En este proyecto el **procedimiento almacenado** está implementado como la función `realizarVenta()` en `controllers/controllers.js`, que encapsula toda la lógica de negocio de una venta:

1. Verifica que el cliente exista en la base de datos.
2. Crea el registro de cabecera en la tabla `ventas`.
3. Por cada producto del carrito, inserta una fila en `detalle_ventas` (lo que dispara el trigger de stock).
4. Calcula y actualiza el total de la venta.
5. Hace COMMIT si todo salió bien, o ROLLBACK automático ante cualquier error.

Esta lógica es equivalente a un Stored Procedure SQL que encapsula una operación compleja con múltiples pasos y verificaciones.

---

## Trigger

Se implementó un **trigger** en SQLite sobre la tabla `detalle_ventas`:

```sql
CREATE TRIGGER trg_descontar_stock
AFTER INSERT ON detalle_ventas
BEGIN
  -- Si no hay stock suficiente, lanza error y aborta la transacción
  SELECT CASE
    WHEN (SELECT stock FROM productos WHERE id = NEW.id_producto) < NEW.cantidad
    THEN RAISE(ABORT, 'Stock insuficiente para el producto solicitado')
  END;

  -- Descuenta el stock automáticamente
  UPDATE productos
  SET stock = stock - NEW.cantidad
  WHERE id = NEW.id_producto;
END;
```

**Cuándo se dispara:** cada vez que se inserta una fila en `detalle_ventas` (es decir, al agregar un producto a una venta).  
**Qué hace:** primero verifica que haya stock disponible; si no lo hay, lanza un error `ABORT` que provoca el rollback automático de toda la transacción. Si hay stock, lo descuenta.

---

## Transacción con ROLLBACK

La función `realizarVenta()` usa una **transacción explícita** de `better-sqlite3`:

```javascript
const realizarVenta = db.transaction(() => {
  // 1. BEGIN implícito
  // 2. INSERT en ventas
  // 3. INSERT en detalle_ventas (el trigger puede lanzar ABORT aquí)
  // 4. UPDATE del total
  // COMMIT si todo salió bien
});

try {
  const resultado = realizarVenta();
} catch (err) {
  // ROLLBACK automático – ningún cambio queda en la base de datos
  res.status(400).json({ error: err.message });
}
```

Si cualquier paso falla (stock insuficiente, producto inexistente, cliente inválido), **toda la transacción se revierte**: no queda ninguna venta a medias, ningún detalle huérfano ni ningún stock mal descontado.

También se implementó una segunda transacción en `anularVenta()` que repone el stock de todos los ítems y actualiza el estado de la venta de forma atómica.

---

## Endpoints de la API

| Método | Ruta | Descripción | Auth |
|--------|------|-------------|------|
| POST | /api/auth/register | Registro de usuario | No |
| POST | /api/auth/login | Login, devuelve JWT | No |
| GET | /api/productos | Listar productos | JWT |
| GET | /api/productos/:id | Obtener producto por ID | JWT |
| POST | /api/productos | Crear producto | JWT |
| PUT | /api/productos/:id | Actualizar producto | JWT |
| DELETE | /api/productos/:id | Eliminar producto | JWT |
| GET | /api/clientes | Listar clientes | JWT |
| GET | /api/clientes/:id | Obtener cliente por ID | JWT |
| POST | /api/clientes | Crear cliente | JWT |
| PUT | /api/clientes/:id | Actualizar cliente | JWT |
| DELETE | /api/clientes/:id | Eliminar cliente | JWT |
| GET | /api/ventas | Listar ventas | JWT |
| GET | /api/ventas/:id | Detalle de venta | JWT |
| POST | /api/ventas | Registrar venta | JWT |
| PUT | /api/ventas/:id/anular | Anular venta | JWT |
| GET | /api/categorias | Listar categorías | JWT |
| GET | /api/stats | Estadísticas del dashboard | JWT |

---

## Preguntas conceptuales

### 1. ¿Qué es un servidor web y cómo funciona el ciclo request-response?

Un servidor web es un programa que escucha conexiones entrantes en un puerto de red y responde a peticiones HTTP. El ciclo funciona así: el cliente (navegador) envía un **request** con un método (GET, POST, etc.), una URL y opcionalmente un body. El servidor recibe ese pedido, lo procesa (consulta la base de datos, aplica lógica de negocio) y devuelve una **response** con un código de estado (200, 404, 500) y un body (generalmente JSON o HTML). Este ciclo es sincrónico desde la perspectiva del cliente: espera la respuesta antes de continuar.

### 2. ¿Qué es Express y por qué lo usamos en lugar de usar solo Node.js?

Express es un framework minimalista que corre sobre Node.js y simplifica enormemente la creación de servidores HTTP. Con Node.js puro habría que parsear manualmente las URLs, los métodos, el body de cada request y gestionar las rutas con muchos `if/else`. Express provee un sistema de routing declarativo, middlewares encadenables, manejo simplificado del request y response, y convenciones que hacen el código más limpio, legible y mantenible.

### 3. ¿Qué es un JWT y cómo se diferencia de guardar la sesión en el servidor?

Un JWT (JSON Web Token) es un token firmado digitalmente que contiene datos del usuario (id, nombre, rol) codificados en Base64. El servidor lo genera al hacer login y lo envía al cliente; en cada pedido posterior el cliente lo incluye en el header. La diferencia con las sesiones tradicionales es que el servidor **no guarda estado**: toda la información está en el token y el servidor solo verifica la firma. Las sesiones tradicionales requieren almacenar el estado en memoria o en base de datos, lo que complica el escalado horizontal. Los JWT son stateless, portables y más simples de escalar.

### 4. ¿Qué ventaja tiene usar un procedimiento almacenado en lugar de escribir ese SQL desde Node.js?

Un procedimiento almacenado encapsula lógica compleja directamente en la base de datos, lo que reduce la cantidad de idas y vueltas entre la aplicación y la BD (menos latencia de red). Además, centraliza las reglas de negocio: si varios sistemas acceden a la misma BD, todos aplican la misma lógica sin duplicar código. También mejora la seguridad (el cliente llama al procedimiento sin ver el SQL interno) y el rendimiento, ya que la BD puede compilar y optimizar el plan de ejecución de antemano.

### 5. ¿Por qué es importante usar transacciones? Ejemplo de ROLLBACK.

Las transacciones garantizan que un conjunto de operaciones se ejecute de forma **atómica**: o todas tienen éxito o ninguna se aplica. Sin transacciones, si el servidor se cae a mitad de una venta, podrían quedar datos inconsistentes (una venta registrada pero sin detalles, o el stock descontado sin que exista la venta).  
**Ejemplo:** al registrar una venta con tres productos, si el segundo producto no tiene stock suficiente (el trigger lanza ABORT), el ROLLBACK revierte también el INSERT de la cabecera de venta y el descontar del primer producto. La base de datos queda exactamente igual que antes de intentar la operación, preservando la integridad total de los datos.

### 6. ¿Qué es un trigger? Describe el trigger implementado.

Un trigger es una acción automática que la base de datos ejecuta en respuesta a un evento (INSERT, UPDATE o DELETE) sobre una tabla, sin que la aplicación lo llame explícitamente.  
El trigger implementado es `trg_descontar_stock`: se dispara **después de cada INSERT en `detalle_ventas`**. Primero verifica si el stock del producto es suficiente para la cantidad pedida; si no lo es, ejecuta `RAISE(ABORT)` que cancela la operación y hace rollback automático de toda la transacción. Si hay stock, actualiza la tabla `productos` restando la cantidad vendida. Esto garantiza que el stock nunca quede negativo, sin importar desde dónde se inserten los datos.

---

## Notas

- El archivo `.env` **no debe subirse al repositorio** (está en `.gitignore`).
- La base de datos `techstore.db` se genera automáticamente al iniciar el servidor.
- Para probar la API con Postman/Thunder Client: hacer POST a `/api/auth/login`, copiar el token y enviarlo en el header `Authorization: Bearer <token>`.
