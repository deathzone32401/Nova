# NOVA AI — versión corregida

Aplicación web con Next.js, PostgreSQL, Drizzle y Groq.

## Necesitas

- Node.js 20.9 o superior.
- Una base de datos PostgreSQL accesible desde internet (por ejemplo, una base de datos creada en Neon).
- Una cuenta y una API key de Groq.

**La API key de Groq se puede pegar dentro de NOVA en Ajustes → API KEY.** No hace falta escribirla en el código ni subirla a GitHub.

## Instalación en ordenador

1. Instala Node.js LTS.
2. Descomprime este ZIP y abre la carpeta con Visual Studio Code.
3. Copia `.env.example` y llama a la copia `.env.local`.
4. En `.env.local`, sustituye `DATABASE_URL` por la dirección de tu base de datos PostgreSQL.
5. Abre la terminal en la carpeta y ejecuta:

```bash
npm install
npm run db:push
npm run dev
```

6. Abre `http://localhost:3000`.
7. Regístrate, ve a **Ajustes → API KEY**, pega tu clave `gsk_...` y pulsa **Guardar API KEY**.
8. Pulsa **Probar conexión** y empieza a chatear.

## Configuración necesaria

- `DATABASE_URL`: dirección de PostgreSQL. Es obligatoria para cuentas, historial y ajustes.
- API key de Groq: se introduce desde Ajustes en la propia aplicación. También se puede definir como `GROQ_API_KEY` en el entorno del servidor.
- `APP_SECRET`: opcional. Si no se define, NOVA crea una clave maestra y la guarda en PostgreSQL. En producción conviene definirla y conservarla estable; cambiarla después puede impedir descifrar claves guardadas.

## Usar NOVA desde el móvil

Para abrirla desde tu Redmi sin tener el ordenador encendido, hay que desplegarla en un servicio compatible con Next.js y conectar PostgreSQL alojado. En el despliegue configura `DATABASE_URL` y, opcionalmente, `APP_SECRET`. Después entra en la URL pública desde el móvil.

No basta con abrir `index.html`: el proyecto necesita un servidor Node.js y PostgreSQL.

## Comandos

```bash
npm run dev       # desarrollo
npm run build     # compilación de producción
npm run start     # servidor de producción
npm run lint      # revisión ESLint
npm run typecheck # comprobación TypeScript
npm run db:push   # sincronizar esquema PostgreSQL
```

## Correcciones aplicadas

- Eliminado `.env.local`, que contenía datos ajenos a NOVA y credenciales de un servicio externo.
- Añadido `.env.example` sin secretos y `.gitignore`.
- Drizzle ahora lee `DATABASE_URL` en vez de usar una dirección local fija.
- Añadidos comandos `db:push` y `db:generate`.
- Mejorado el lector del streaming para procesar el último fragmento aunque el flujo termine sin salto de línea.
- Mensaje de error más claro si falta la base de datos.

## Limitación conocida

El límite de mensajes por minuto usa memoria del proceso; en despliegues con varias instancias no es un límite global. El límite diario sí se calcula con los mensajes guardados en PostgreSQL.

La compilación completa debe verificarse en un entorno con dependencias instaladas y PostgreSQL configurado.
