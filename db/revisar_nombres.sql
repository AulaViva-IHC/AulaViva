-- AulaViva · revisar_nombres.sql (SOLO LECTURA: no cambia nada; no está en db:setup).
-- Lista cuentas cuyo nombre parece sin sentido u ofensivo, para revisarlas a mano. No se corrige ni se borra nada
-- automáticamente: un nombre raro puede ser real. Ejecútala en la consola SQL de TiDB Cloud o con un cliente MySQL.
-- Las reglas son las mismas que valida hoy el registro (src/lib/validacion.ts → validarNombre), más una lista corta de
-- palabras ofensivas o de prueba. Compatible con MySQL 8 y TiDB: el motor de TiDB (RE2) no admite referencias hacia
-- atrás, así que las letras repetidas van como lista explícita (aaa|bbb|…); y su [:alpha:] solo reconoce letras sin
-- tilde, así que «letra» es \p{L} (cualquier letra Unicode: á, ñ, ü…).
USE aulaviva;

SELECT id, nombre, rol, activo, creado_en,
       CONCAT_WS(', ',
         IF(REGEXP_LIKE(nombre, '[^\\p{L} ''’-]'), 'caracteres que no son letras', NULL),
         IF(CHAR_LENGTH(TRIM(nombre)) < 5 OR NOT REGEXP_LIKE(TRIM(nombre), ' '), 'muy corto o sin apellido', NULL),
         IF(REGEXP_LIKE(LOWER(nombre), '(aaa|bbb|ccc|ddd|eee|fff|ggg|hhh|iii|jjj|kkk|lll|mmm|nnn|ñññ|ooo|ppp|qqq|rrr|sss|ttt|uuu|vvv|www|xxx|yyy|zzz|ááá|ééé|ííí|óóó|úúú)'), 'letra repetida 3 veces', NULL),
         IF(REGEXP_LIKE(LOWER(nombre), '[bcdfghjklmnñpqrstvwxyz]{5,}'), 'demasiadas consonantes seguidas', NULL),
         IF(NOT REGEXP_LIKE(LOWER(nombre), '[aeiouáéíóúü]'), 'sin vocales', NULL),
         IF(REGEXP_LIKE(LOWER(nombre), '(^|[^a-z])(asdf|qwerty|test|prueba|xxx|aaa|nombre|usuario|admin|null|undefined)([^a-z]|$)'), 'parece de prueba', NULL),
         IF(REGEXP_LIKE(LOWER(nombre), '(^|[^a-z])(puta|puto|mierda|carajo|cojud|huev[oó]n|pendej|imb[eé]cil|idiota|est[uú]pid|maric|cabr[oó]n|conchatu|ctm|csm|verga|pinga|chucha|fuck|shit|bitch)'), 'posible ofensa', NULL)
       ) AS motivos
  FROM usuarios
 WHERE REGEXP_LIKE(nombre, '[^\\p{L} ''’-]')
    OR CHAR_LENGTH(TRIM(nombre)) < 5 OR NOT REGEXP_LIKE(TRIM(nombre), ' ')
    OR REGEXP_LIKE(LOWER(nombre), '(aaa|bbb|ccc|ddd|eee|fff|ggg|hhh|iii|jjj|kkk|lll|mmm|nnn|ñññ|ooo|ppp|qqq|rrr|sss|ttt|uuu|vvv|www|xxx|yyy|zzz|ááá|ééé|ííí|óóó|úúú)')
    OR REGEXP_LIKE(LOWER(nombre), '[bcdfghjklmnñpqrstvwxyz]{5,}')
    OR NOT REGEXP_LIKE(LOWER(nombre), '[aeiouáéíóúü]')
    OR REGEXP_LIKE(LOWER(nombre), '(^|[^a-z])(asdf|qwerty|test|prueba|xxx|aaa|nombre|usuario|admin|null|undefined)([^a-z]|$)')
    OR REGEXP_LIKE(LOWER(nombre), '(^|[^a-z])(puta|puto|mierda|carajo|cojud|huev[oó]n|pendej|imb[eé]cil|idiota|est[uú]pid|maric|cabr[oó]n|conchatu|ctm|csm|verga|pinga|chucha|fuck|shit|bitch)')
 ORDER BY id;
