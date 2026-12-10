# Instrucciones para Claude

## Al elaborar exámenes (archivos GIFT)

- Estas reglas se aplican a los exámenes que redacta Claude. Si el profesor trae sus propias preguntas, se respetan tal como las ha escrito: no se cambian sus opciones ni sus longitudes.
- **La respuesta correcta no debe ser la más larga.** En las preguntas tipo test, la opción correcta tiende a salir más larga y detallada que las incorrectas, y eso la delata. Iguala las longitudes: acorta la correcta o alarga los distractores (con detalles plausibles pero falsos), de modo que en el conjunto del examen la correcta no sea casi nunca la opción más larga. Compruébalo midiendo las longitudes de las opciones antes de entregar el examen.
- Los archivos GIFT llevan las soluciones: nunca se guardan en el repositorio (es público). Se entregan como archivo aparte.
- Antes de entregar un examen, pásalo por `parseGift` (`js/gift.js`) para comprobar que no tiene errores y que los puntos suman lo previsto.
- **Alumnos con necesidades educativas especiales.** Si el profesor dice que el examen es para un alumno con necesidades especiales (NEE, ACNEE, adaptación curricular…), resalta lo importante con las marcas que entiende la aplicación: `**negrita**` y `__subrayado__` (pegadas a la palabra; se pueden combinar: `**__así__**`). Negrita para las negaciones y palabras que cambian el sentido (**NO**, **NUNCA**, **EXCEPTO**, **INCORRECTA**); subrayado para el dato o concepto clave. Pocas palabras por pregunta (1-3), nunca frases enteras, y nunca resaltes algo que delate la respuesta correcta (en las opciones, o se resalta lo mismo en todas o en ninguna). Usa además enunciados cortos, una idea por pregunta y vocabulario sencillo. Sin esa indicación del profesor, no uses estas marcas.
