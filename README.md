<div align="center">

<img src="docs/carga.gif" width="360" alt="2600: los dos ceros son pistas de atletismo que se llenan de naranja">

**Tu plan de carrera, en el bolsillo.**<br>
Qué toca hoy, cuánto llevas y cómo vas.

`PWA` · `sin framework` · `sin compilación`

</div>

<table>
  <tr>
    <td align="center"><img src="docs/hoy.png" width="230" alt="Pantalla Hoy con el rodaje de 10 km"><br><b>Hoy</b><br>Lo que toca, sin buscar</td>
    <td align="center"><img src="docs/series.png" width="230" alt="Día de series con el perfil de ritmos"><br><b>Series</b><br>Cada tramo y su ritmo</td>
    <td align="center"><img src="docs/fuerza.png" width="230" alt="Día de fuerza completado"><br><b>Fuerza</b><br>Ejercicio por ejercicio</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/progreso.png" width="230" alt="Progreso con kilómetros por semana"><br><b>Progreso</b><br>Kilómetros, ritmo y carreras</td>
    <td align="center"><img src="docs/calendario.png" width="230" alt="Calendario del plan"><br><b>Calendario</b><br>El plan completo</td>
    <td align="center"><img src="docs/salud.png" width="230" alt="Sueño y recuperación"><br><b>Salud</b><br>Sueño y recuperación</td>
  </tr>
</table>

<div align="center">
<img src="docs/login.png" width="230" alt="Entrada con teclado numérico"><br>
<b>Entras con tu código, y ya.</b>

<sub>Los datos de los pantallazos son inventados.</sub>
</div>

## Correrla en tu computador

Necesitas Node 22 o más y una base MongoDB.

```bash
npm install
cp .env.example .env.local   # llena las variables
npm run dev                  # http://localhost:3210
```

## Por dentro

| Carpeta | Qué hay |
|---|---|
| `public/` | La app: HTML, CSS y JavaScript con Preact, instalable en el celular |
| `api/` y `lib/` | Funciones de servidor en Vercel, con MongoDB |
| `public/coach/` | Guía para armar tu propio coach |
