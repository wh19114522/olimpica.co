#!/usr/bin/env node
/** One-off generator for the static legal pages (keeps them consistent). */
import fs from 'node:fs';
import path from 'node:path';

const PAGES = {
  terminos: {
    title: 'Términos y condiciones',
    updated: 'Actualizado el 1 de diciembre de 2026',
    body: `
      <h2>1. Aceptación</h2>
      <p>Al utilizar el sitio <b>olimpica.com</b> y realizar pedidos, el usuario acepta íntegramente estos términos y condiciones, así como el Aviso de Privacidad y la Política de Privacidad de Supertiendas y Droguería Olímpica S.A.</p>
      <h2>2. Productos y precios</h2>
      <p>Los precios publicados están expresados en pesos colombianos (COP), incluyen IVA cuando aplica y pueden variar sin previo aviso. Las promociones tienen vigencia limitada y están sujetas a disponibilidad de inventario en la tienda o centro de distribución que atiende el pedido.</p>
      <ul>
        <li>Las imágenes son de referencia; el empaque puede variar según el proveedor.</li>
        <li>Los descuentos no son acumulables con otras promociones salvo indicación expresa.</li>
        <li>El precio del pedido se congela al momento de la confirmación del pago.</li>
      </ul>
      <h2>3. Pedidos y confirmación</h2>
      <p>El pedido se entiende perfeccionado cuando el pago es aprobado por la entidad financiera y el sistema genera el número de pedido. La confirmación se envía al correo registrado.</p>
      <h2>4. Entrega y envío</h2>
      <p><b>El envío es gratuito en todo el país, sin monto mínimo y sin restricciones por número de productos, peso, volumen o zona.</b> No existen umbrales de compra para obtener el envío gratis: el costo de envío siempre es $ 0 en el checkout. La entrega el mismo día aplica para pedidos confirmados antes de las 4:00 p.m. en las ciudades con cobertura. El retiro en tienda también es gratuito y se confirma por correo o mensaje de texto.</p>
      <h2>5. Medios de pago</h2>
      <p>Aceptamos tarjetas de crédito y débito Visa, Mastercard, American Express y Diners, con autenticación 3D Secure. No ofrecemos pago contraentrega en este canal.</p>
      <h2>6. Cambios y devoluciones</h2>
      <p>Los cambios y devoluciones se rigen por la política de devoluciones y por el Estatuto del Consumidor (Ley 1480 de 2011). El derecho de retracto puede ejercerse dentro de los cinco (5) días hábiles siguientes a la entrega.</p>
      <h2>7. Responsabilidad</h2>
      <p>Olímpica no será responsable por interrupciones del servicio derivadas de fuerza mayor, mantenimientos programados o fallas en las redes de telecomunicaciones del usuario.</p>
      <h2>8. Propiedad intelectual</h2>
      <p>Las marcas, logos, textos e imágenes del sitio son propiedad de sus titulares y no pueden ser reproducidos sin autorización previa.</p>
      <h2>9. Modificaciones</h2>
      <p>Estos términos pueden actualizarse. La versión vigente será siempre la publicada en esta página.</p>
      <h2>10. Contacto</h2>
      <p>Servicio al cliente: servicioalcliente@olimpica.com.co · Teléfono 323 254 09 99 · Calle 53 No. 46-192 local 3-01, Barranquilla.</p>`,
  },

  privacidad: {
    title: 'Política de privacidad',
    updated: 'Actualizado el 1 de diciembre de 2026',
    body: `
      <h2>1. Responsable</h2>
      <p>Supertiendas y Droguería Olímpica S.A., Nit 890.107.487, con domicilio en Calle 53 No. 46-192 local 3-01, Barranquilla, es responsable del tratamiento de los datos personales recolectados a través de este sitio.</p>
      <h2>2. Datos que tratamos</h2>
      <ul>
        <li>Datos de identificación y contacto: nombre, correo, teléfono, dirección de entrega.</li>
        <li>Datos de navegación: páginas visitadas, dispositivo, ciudad de entrega.</li>
        <li>Datos transaccionales: pedidos, medios de pago utilizados, estado del pago.</li>
      </ul>
      <p>Los datos completos de la tarjeta <b>no</b> son almacenados por el sitio: se procesan mediante pasarelas certificadas PCI-DSS con autenticación 3D Secure.</p>
      <h2>3. Finalidades</h2>
      <ul>
        <li>Procesar pedidos, entregas y devoluciones.</li>
        <li>Atender peticiones, quejas y reclamos.</li>
        <li>Enviar comunicaciones comerciales cuando exista autorización.</li>
        <li>Prevenir fraude y cumplir obligaciones legales.</li>
      </ul>
      <h2>4. Derechos del titular</h2>
      <p>El titular puede conocer, actualizar, rectificar y suprimir sus datos, así como revocar la autorización, escribiendo a servicioalcliente@olimpica.com.co o a través de los canales de PQR.</p>
      <h2>5. Transferencias</h2>
      <p>Los datos pueden compartirse con operadores logísticos, pasarelas de pago y proveedores tecnológicos que actúan por cuenta de Olímpica bajo acuerdos de confidencialidad.</p>
      <h2>6. Seguridad</h2>
      <p>Aplicamos medidas técnicas y administrativas razonables: cifrado en tránsito (TLS), control de acceso, registro de auditoría y minimización de datos.</p>
      <h2>7. Vigencia</h2>
      <p>Esta política rige desde su publicación y se mantiene vigente mientras exista tratamiento de datos.</p>`,
  },

  'aviso-privacidad': {
    title: 'Aviso de privacidad',
    updated: 'Actualizado el 1 de diciembre de 2026',
    body: `
      <p>Supertiendas y Droguería Olímpica S.A. informa a los titulares de datos personales que, al registrarse o realizar una compra, autoriza el tratamiento de sus datos para las siguientes finalidades:</p>
      <ul>
        <li>Gestionar la relación comercial y la ejecución del pedido.</li>
        <li>Validar el medio de pago y prevenir fraudes.</li>
        <li>Realizar la entrega o habilitar el retiro en tienda.</li>
        <li>Enviar información de promociones, siempre que el titular lo autorice.</li>
      </ul>
      <p>El titular podrá ejercer sus derechos de conocer, actualizar, rectificar, suprimir y revocar la autorización mediante solicitud escrita a <b>servicioalcliente@olimpica.com.co</b>.</p>
      <p>La autorización se otorga por el término de duración de la relación comercial y mientras se mantengan obligaciones legales o contractuales derivadas de la misma.</p>`,
  },

  cookies: {
    title: 'Política de cookies',
    updated: 'Actualizado el 1 de diciembre de 2026',
    body: `
      <h2>1. ¿Qué son las cookies?</h2>
      <p>Son pequeños archivos que se almacenan en el navegador y permiten recordar preferencias, mantener la sesión y medir el uso del sitio.</p>
      <h2>2. Tipos que usamos</h2>
      <ul>
        <li><b>Esenciales:</b> carrito de compras, sesión, ciudad de entrega y protección antifraude.</li>
        <li><b>De rendimiento:</b> estadísticas agregadas de navegación.</li>
        <li><b>De personalización:</b> recomendaciones y contenido relevante.</li>
        <li><b>Publicitarias:</b> medición y atribución de campañas.</li>
      </ul>
      <h2>3. Control</h2>
      <p>Puede aceptar, rechazar o configurar las cookies desde el aviso que aparece al ingresar al sitio. También puede borrarlas desde la configuración de su navegador; algunas funciones como el carrito de compras podrían dejar de funcionar.</p>
      <h2>4. Duración</h2>
      <p>Las cookies de sesión se eliminan al cerrar el navegador. Las persistentes tienen vigencias de hasta 7 días para preferencias y hasta 24 meses para medición agregada.</p>
      <h2>5. Terceros</h2>
      <p>Algunos proveedores de analítica y medición publicitaria pueden establecer cookies propias, sujetas a sus políticas.</p>`,
  },

  devoluciones: {
    title: 'Envíos y devoluciones',
    updated: 'Actualizado el 1 de diciembre de 2026',
    body: `
      <h2>1. Envíos</h2>
      <ul>
        <li><b>Envío gratis en todo el país, sin monto mínimo</b>: no hay valor a partir del cual el envío sea gratuito, siempre lo es.</li>
        <li>Sin recargos por zona, distancia, peso, volumen ni número de productos.</li>
        <li>Entrega el mismo día para pedidos confirmados antes de las 4:00 p.m. en ciudades con cobertura.</li>
        <li>Franja de entrega: 8:00 a.m. a 6:00 p.m.</li>
        <li>Retiro en tienda sin costo, listo en 2 horas.</li>
        <li>El costo de envío que aparece en el carrito y en el checkout es siempre <b>$ 0</b>.</li>
      </ul>
      <h2>2. Retracto</h2>
      <p>El cliente puede ejercer el derecho de retracto dentro de los cinco (5) días hábiles siguientes a la entrega, siempre que el producto se encuentre en óptimas condiciones y con sus empaques originales.</p>
      <h2>3. Cambios</h2>
      <ul>
        <li>Productos de mercado: cambio o devolución por calidad dentro de los plazos legales.</li>
        <li>Tecnología y electrodomésticos: revisión técnica previa, según garantía del fabricante.</li>
        <li>Medicamentos: no aplican cambios salvo error de despacho.</li>
      </ul>
      <h2>4. Cómo solicitar</h2>
      <p>Escriba a servicioalcliente@olimpica.com.co indicando número de pedido, producto y motivo, o radique su caso desde el canal de PQR. Recibirá un número de radicado y respuesta en los términos de ley.</p>
      <h2>5. Reembolsos</h2>
      <p>Los reembolsos se procesan por el medio de pago original dentro de los quince (15) días hábiles siguientes a la aprobación de la solicitud.</p>`,
  },

  pqr: {
    title: 'Peticiones, quejas, reclamos y sugerencias',
    updated: 'Actualizado el 1 de diciembre de 2026',
    body: `
      <h2>Canales de atención</h2>
      <ul>
        <li>Correo: servicioalcliente@olimpica.com.co</li>
        <li>WhatsApp: 321 358 17 17</li>
        <li>Teléfono: 323 254 09 99</li>
        <li>Dirección: Calle 53 No. 46-192 local 3-01, Barranquilla</li>
        <li>Horario: lunes a domingo, 7:00 a.m. a 9:00 p.m.</li>
      </ul>
      <h2>Términos de respuesta</h2>
      <p>Consultas: 10 días hábiles. Reclamos: 15 días hábiles. Según Ley 1755 de 2015 y Ley 1480 de 2011.</p>
      <div class="card-box" style="margin-top:20px">
        <h2 style="font-size:17px">Radica tu PQR</h2>
        <form class="field-grid" onsubmit="event.preventDefault(); this.querySelector('[data-ok]').style.display='block'; this.querySelector('[data-ok]').textContent='Tu solicitud fue radicada con el número PQR-' + Math.floor(Math.random()*900000+100000) + '. Te responderemos al correo registrado.';">
          <div class="field"><label>Nombre completo</label><input required placeholder="Nombre y apellidos" /></div>
          <div class="field"><label>Correo electrónico</label><input type="email" required placeholder="tucorreo@ejemplo.com" /></div>
          <div class="field"><label>Número de pedido (opcional)</label><input placeholder="OL-XXXXXX-XXXX" /></div>
          <div class="field"><label>Tipo</label><select><option>Petición</option><option>Queja</option><option>Reclamo</option><option>Sugerencia</option></select></div>
          <div class="field full"><label>Descripción</label><textarea required rows="4" placeholder="Cuéntanos qué ocurrió" style="border:1px solid #d2d2d2;border-radius:8px;padding:10px 12px"></textarea></div>
          <div class="field full"><button class="btn btn-red" type="submit">Radicar solicitud</button></div>
          <div class="field full"><div class="form-msg" data-ok style="display:none"></div></div>
        </form>
      </div>`,
  },
};

const tpl = (slug, page) => `<!doctype html>
<html lang="es-CO">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${page.title} | Olímpica</title>
    <link rel="stylesheet" href="/src/css/app.css" />
  </head>
  <body>
    <div id="site-header"></div>
    <main class="wrap">
      <nav class="breadcrumb"><a href="/">Inicio</a><span class="sep">›</span><span>${page.title}</span></nav>
      <article class="legal">
        <h1>${page.title}</h1>
        <div class="upd">${page.updated}</div>
        ${page.body}
      </article>
    </main>
    <div id="site-footer"></div>
    <script type="module" src="/src/js/pages/legal.js"></script>
  </body>
</html>
`;

for (const [slug, page] of Object.entries(PAGES)) {
  const dir = path.join('legal', slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), tpl(slug, page));
  console.log('wrote', dir);
}

