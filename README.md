# 🌱 Jardín Quiz (Juego de Jardinería tipo Kahoot)

Juego interactivo en tiempo real con **Node.js + Express + Socket.IO** pensado para clase: los alumnos entran escaneando el **código QR** o escribiendo el **código de sala** desde su móvil (incluso con **datos móviles**).

## Características principales

- **Inicio con QR + código de sala**: Los alumnos eligen su nombre, tipo de planta (Tomatera, Fresal, Girasol, Limonero, Pimiento o Arándano) y color de maceta.
- **14 macetas siempre visibles**: En la pantalla del profe (`/profe`) caben las 14 macetas en una misma línea base y nunca desaparecen en ninguna fase; todas empiezan como **semilla**.
- **Preguntas Test y Verdadero/Falso**: Sin corte automático forzoso; el profe pulsa **"Cerrar pregunta"** cuando quiera.
- **Animación al cerrar pregunta**:
  1. **Regadera dorada** (1.º más rápido que acierte), **plateada** (2.º) y **bronce** (3.º).
  2. **Lluvia general** sobre todo el jardín.
  3. Las plantas que acertaron **crecen según sus puntos** pasando por **Semilla → Brote → Plántula → Planta grande con frutos** (los fallos no crecen; la altura marca quién va ganando).
- **Sustitución fácil de preguntas**: Carga archivos **Excel (`.xlsx`)**, **CSV (`.csv`)** o **JSON (`.json`)** directamente desde la pantalla del profe, con botones para descargar **plantillas de ejemplo**.

---

## Ejecutar en local

```bash
npm install
npm start
```

Abre en el navegador del ordenador/proyector:
- `http://localhost:3000/profe` (Pantalla del profe)
- `http://localhost:3000/jugar` (Pantalla de alumno)

---

## Desplegar GRATIS en internet (para usar con datos móviles)

### Opción 1: Render (recomendada, gratis con HTTPS y WebSockets)
1. Sube esta carpeta a un repositorio en **GitHub**.
2. Crea una cuenta gratuita en [render.com](https://render.com).
3. Pulsa **New → Web Service** (o **Blueprint** si usas el archivo `render.yaml` incluido) y conecta tu repositorio.
4. Configuración si lo haces manual:
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Plan**: `Free`
5. Al terminar el despliegue tendrás una URL `https://tu-app.onrender.com`.
6. Abre `https://tu-app.onrender.com/profe` en clase: el código QR apuntará automáticamente a esa URL HTTPS pública para que los alumnos entren con sus **datos móviles**.

> **Nota sobre plan gratuito de Render**: Si el servicio lleva 15 minutos sin uso se "duerme" y la primera carga tarda ~30-50 segundos. Ábrelo 1 minuto antes de empezar la clase y durante la partida se mantendrá despierto.

### Opción 2: Koyeb / Railway
- También funcionan directamente con `npm install` y `npm start`, escuchando en `process.env.PORT` y `0.0.0.0`, con `trust proxy` ya activado en `server.js`.

---

## Formato de preguntas (Excel / CSV / JSON)

Descarga las plantillas directamente desde el modal **"Preguntas"** en la pantalla del profe o en la carpeta `templates/`.

Columnas para Excel (`.xlsx`) y `.csv`:

| Columna | Descripción |
| --- | --- |
| `tipo` | `test` (opción múltiple) o `vf` (Verdadero / Falso) |
| `pregunta` | Enunciado de la pregunta |
| `opcion_a` .. `opcion_d` | Respuestas (en `vf` puedes dejarlas vacías o poner Verdadero / Falso) |
| `correcta` | En `test`: `A`, `B`, `C` o `D` (o `1..4`). En `vf`: `Verdadero` o `Falso` (o `V` / `F`) |
| `explicacion` | *(Opcional)* Dato curioso que se muestra al cerrar la pregunta |
