<p align="center">
  <img src="docs/banner.png" alt="AulaViva" width="100%">
</p>

<h1 align="center">AulaViva</h1>

<p align="center">
  Plataforma de cursos virtuales con certificados verificables por código y QR.
</p>

<p align="center">
  <img alt="Astro" src="https://img.shields.io/badge/Astro-7-FF5D01?logo=astro&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="WCAG" src="https://img.shields.io/badge/WCAG-2.1%20AA-1B1750">
</p>

## Ejecutar

```bash
npm install
npm run db:setup   # crea la base local en MySQL 8 (copia .env.example a .env antes)
npm run dev
```

## Instalación con XAMPP

1. En el **XAMPP Control Panel**, pulsa **Start** en **Apache** y en **MySQL**.
2. Carga la base (crea `aulaviva` con todos los datos):

   ```bat
   C:\xampp\mysql\bin\mysql -u root < db\xampp\aulaviva_xampp.sql
   ```

3. Copia `.env.example` a `.env` con `DB_USER=root`, `DB_PASSWORD=` (vacío) y `DB_SSL=false`, y completa `SESSION_SECRET`.
4. `npm install` y `npm run dev`.

> Con XAMPP **no** se usa `npm run db:setup`: sus scripts usan funciones de MySQL 8 que MariaDB no tiene. El archivo `db/xampp/aulaviva_xampp.sql` ya está adaptado a MariaDB.

## Demo en línea

**https://aulaviva-7jtv.onrender.com**

> Está en el plan gratuito de Render: si nadie la abrió en un rato, el servidor se duerme y la primera carga puede tardar unos 30 a 60 segundos. Después responde normal.

Cuentas de prueba:

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Estudiante | gbarreto@correo.com | Aulaviva2026! |
| Administrador | admin@aulaviva.pe | Admin2026! |

## Equipo

Proyecto de **Interacción Humano-Computador** · UNAMBA

- Gonzalo Osmar Barreto Geri
- Noel Frank Chahuayo Juárez
