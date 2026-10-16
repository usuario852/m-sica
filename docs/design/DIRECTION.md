# musica: dirección visual

Estado: exploración de tres direcciones, pendiente de elección del propietario.
Brief **autoescrito a partir de las respuestas del propietario** (no hubo ronda de tres palabras ni de referencias propias salvo "fanzine de música").

## Brief

- **App.** Club privado de escucha semanal de cuatro amigos. Un álbum por semana, reseñas privadas, revelación simultánea.
- **Acción central (primeros diez segundos, cada día).** Abrir y escribir la reseña de la semana; el día de la revelación, ver las cuatro perspectivas.
- **Sensación.** "Bien diseñada". Referencia fuera de las apps: fanzine o revista de música.
- **Plataforma.** PWA. 60% Android, 40% iPhone (el propietario usa iPhone). No se usa Liquid Glass ni nada exclusivo de iOS; el diseño debe sentirse bien en Chrome Android y en Safari instalado.
- **Existe ya.** Nombre provisional "musica". Portadas de demostración ficticias (generadas). Sin logo.
- **Imágenes.** Solo las portadas de álbum (contenido del usuario). Sin generación de imágenes.

## La categoría que se rechaza

Las tres apps de música más conocidas comparten: ground casi negro, portada centrada con sombra, barra de reproducción, acento verde o rosa saturado, tarjetas redondeadas apiladas. Se rechaza: el verde eléctrico sobre negro, la tarjeta de portada centrada con sombra, y el saludo "Buenas noches, Nombre".
Trampa propia de la habilidad (slop.md §7): papel gris, tinta negra, un rojo, mono y filas rayadas. Solo la dirección 1 es una forma impresa, y lleva color y portadas con tratamiento.

## Las tres direcciones

| | 1. Fotocopia | 2. Cabina | 3. Mazo |
|---|---|---|---|
| Concepto | musica es un fanzine fotocopiado que el club saca cada semana | musica es una cabina de escucha de una tienda de discos | musica es un mazo de cuatro cartas, una por amigo |
| Familia | printed | place | play |
| Lectura del propietario | Fanzine | Pulida y sobria | Mezcla: color con significado |
| Fondo | light | dark | colour-field |
| Tipo | Archivo, ancho variable (expanded y condensed) | Schibsted Grotesk | Bricolage Grotesque |
| Acento | rosa riso | adaptado a cada portada (azul en Ocho Pisos) | el color del amigo (verde esta semana) |
| Riqueza | portada en fotocopia con capa de color desplazada | portada a sangre con degradado hacia el fondo | campo de color y cartas con sombra dura |

### Tokens

**1. Fotocopia**
- ground `#E6E8E5` (papel de periódico frío, no crema), raised: ninguno, ink `#111214`, ink-2 `#464A50`, rule `#111214` 1.5 px y `#B9BDB8`, accent relleno `#FF4F7B` (texto sobre él `#111214`), accent texto `#B8123F`.
- Tipos: masthead Archivo 125% ancho, peso 900. Títulos Archivo 62% condensado, 900, en mayúsculas. Cuerpo Archivo 100%, 400 y 700. Números con `tabular-nums`.
- Escala: 112 / 40 / 20 / 15 / 13.
- Margen lateral 20. Radios 0. Sin sombras: el desplazamiento de color de la portada es plano.
- Por qué Archivo: una sola familia con ejes de ancho; el contraste ancho/condensado es el lenguaje de un masthead de fanzine sin usar dos familias.

**2. Cabina**
- ground `#0C0D10`, raised `#16181D`, ink `#F3F4F6`, ink-2 `#B4B9C2`, rule `#2A2D34`, accent = portada aclarada (Ocho Pisos: `#6EA8FF`, sobre él `#06101F`).
- Tipo: Schibsted Grotesk 800 para títulos (tracking -3%), 500 para metadatos. Números tabulares.
- Escala: 44 / 28 / 20 / 16 / 13.
- Margen 20. Radios 20 para portada y botones, 14 para chips. Una sola capa de elevación (raised).
- Por qué Schibsted: grotesca de prensa con carácter, sobria, disponible en Google Fonts para el PWA.

**3. Mazo**
- Colores de amigo (cada uno posee un color): Ana `#3A5BFF` (tinta blanca), Beto `#F2542D` (tinta `#0B0D0C`), Caro `#17A864` (tinta `#0B0D0C`), Dani `#FFBE0B` (tinta `#0B0D0C`).
- El fondo de Inicio es el color de quien recomienda (esta semana Caro). En la revelación, cada carta lleva el color de su autor.
- Tipo: Bricolage Grotesque 800, ancho 75-100%. Escala: 96 / 44 / 22 / 16 / 13.
- Radios 28 en cartas, sombra dura desplazada 6 px (sin desenfoque).
- Por qué Bricolage: grotesca con rareza amable, da juguetón sin caer en una redondeada infantil.

### Firma (storyboard)

- **1. Fotocopia: "salir de la fotocopiadora".** Cada perspectiva entra como una hoja que se corta de la anterior; el número aparece en negro y la capa rosa se asienta 6 px desplazada en 240 ms (mala registración que se corrige). Háptica leve al asentarse. Con movimiento reducido: corte directo sin desplazamiento.
- **2. Cabina: "bajan las luces".** El fondo pasa de la tinta a la tinta teñida del color de la portada; el número sube desde abajo con desenfoque cero y se detiene. Con movimiento reducido: aparece en su sitio.
- **3. Mazo: "voltear la carta".** Las cuatro cartas boca abajo muestran solo el nombre y su color; al tocar una gira 180° (420 ms) y revela la nota. Háptica al caer plana. Con movimiento reducido: cambio instantáneo.

## Contenido (primero el texto, después el diseño)

Todo ficticio. Grupo "Club Demo (ficticio)". Quien mira la app es Dani (aún no entregó).

- **Inicio.** Álbum de la semana: *Ocho Pisos*, Tía Marlene (ficticio), 2018, cumbia y psicodelia, Perú. Recomienda Caro. Ciclo Nº 8, del sáb 17 al sáb 24 de octubre, objetivo sáb 24, 10:00 p. m. (Lima). Faltan 1 d 7 h 21 min. Entregaron Ana, Beto y Caro (3 de 4). Falta la tuya. Botón principal: "Escribir mi reseña". Secundario: "Abrir en YouTube Music".
- **Revelación (Ocho Pisos).** Ana 8: "La batería enorme sostiene todo el disco." Beto 6: "Me costó entrar, pero la segunda mitad lo vale." Caro 9: "Letras con humor y arreglos que no se acaban." Dani 7: "Demasiado largo, pero el cierre es de lo mejor del año." Media 7.5, mínimo 6, máximo 9, dispersión 1.1. Etiqueta: "Resumen estadístico, sin IA".
- **Archivo (7 álbumes, media del grupo 7.3).**
  - 07 Ruido Blanco, Cámara Seis, 2012, 7.0, recomendó Dani.
  - 06 Lunes en Ruinas, Pequeño Cosmos, 2003, 8.0, Caro.
  - 05 Static Bloom, Glass Harbour, 2009, 6.5, Beto.
  - 04 Ceniza y Oro, Valeria Montes Cuarteto, 1977, 8.0, Ana.
  - 03 夜の地図, 青いラジオ, 2021, 6.5, Dani.
  - 02 Casa de Sal, Los Faroles Rotos, 1994, 8.0, Caro.
  - 01 Mareas Largas, Neón Sur, 2016, 6.5, Beto.

## Lo que queda sin diseñar en esta etapa

Ficha de álbum, Elegir álbum, Escribir reseña, Miembros, Estadísticas, IA, Ajustes, icono de la app, estado vacío. Versión de escritorio: recortada por el propietario.

---

## Decisión (2026-10-16): D2 Cabina + ideas de D3 Mazo

Elegida por el propietario. Descartes: **D1 Fotocopia** (no gustó) y la tipografía **Bricolage Grotesque** de D3 (no gustó).

- Tipografía: **Schibsted Grotesk** (sans-serif) en toda la app.
- Base D2: fondo oscuro `#0c0d10`, superficie `#16181d`, texto `#f3f4f6`, texto secundario `#b4b9c2`, línea `#2a2d34`, acento azul `#6ea8ff` que en el escenario del álbum se adapta a la portada con contraste medido. Variante clara disponible por preferencia del usuario.
- Idea D3 en Archivo: mosaico donde el tamaño sigue a la nota media (≥8 → 3×3, ≥7 → 2×2, resto 1×1), borde con el color de quien recomendó y filtro por «Recomendó X».
- Idea D3 en la revelación: cada perspectiva es una carta que se voltea (420 ms); el fondo de pantalla es el color de la persona y la tinta es blanco o casi negro según contraste (≥4.5:1). Con «reducir movimiento» no hay volteo.
- Navegación móvil: 4 pestañas solo texto (Inicio, Archivo, Grupo, IA) con indicador superior. Estadísticas se abre desde Archivo y está en el menú lateral de escritorio.
- Android e iPhone: sin elementos exclusivos de iOS; objetivos táctiles ≥ 44 px verificados a 360×800.
- Pendiente de diseñar: Ficha, Elegir álbum, Reseña, Miembros, Estadísticas, IA, Ajustes, estado vacío, ícono.
