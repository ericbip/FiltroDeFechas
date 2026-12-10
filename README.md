# Filtro de Fechas para Power BI

Visual personalizado de Power BI para filtrar datos por un intervalo de fechas y mediante accesos rápidos.

## Funcionalidades

- Tiene dos selectores de fecha, "Desde" y "Hasta", limitados al rango de fechas que hay en tus datos.
- Incluye atajos: Hoy, Últimos 7 días, Últimos 30 días, Mes actual, Mes anterior, Trimestre actual, Año actual y Todo. El atajo activo se resalta, y se activa solo si el rango manual coincide con uno de ellos.
- Puedes elegir qué atajos se muestran desde la sección "Atajos" del panel de formato, con un interruptor por cada uno. Si desactivas todos, la fila de atajos desaparece.
- Filtra el resto de visuales de la página como cualquier segmentación. Incluye el día final completo aunque la columna tenga hora.
- Recuerda el rango al cambiar de página o recargar el informe.

## Cómo instalarlo
- En Power BI Desktop, abre el menú de visualizaciones, pulsa los tres puntos y elige "Importar un objeto visual desde un archivo".
- Selecciona FiltroDeFechas.pbiviz.
- Añade el visual al informe y arrastra tu campo de fecha al campo "Fecha".
