# ULEAM Biométrico — Sistema de Gestión Biométrica Universitaria

Aplicación web para la gestión de accesos biométricos universitarios, sincronizada de forma bidireccional con `Biometrico.sql`.

## Características
- **Panel Principal:** Resumen de personas, equipos biométricos, puntos de acceso y últimas marcaciones.
- **Acceso exclusivo para Administradores de TI:** Login por usuario (`CIPERSONA`) y contraseña validados contra la tabla `USUARIO_TI` en `Biometrico.sql`.
- **Personas y Reconocimiento Facial:** Registro de personas, captura/subida de foto biométrica y verificación facial en vivo con cámara web (`DETALLESBIOMETRICO`).
- **Equipos, Accesos, Reportes y Catálogos:** Administración CRUD completa con exportación CSV de reportes mensuales.
- **Sincronización automática con `Biometrico.sql`:** Cualquier cambio de esquema o datos en `Biometrico.sql` se refleja en `web/biometrico.db` y viceversa.

## Ejecución local
```powershell
python web/server.py
```
Luego abre http://127.0.0.1:8080 en tu navegador.
